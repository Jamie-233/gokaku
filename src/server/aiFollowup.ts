import { hasLocale } from "next-intl";
import { aiProviderConfig, streamChatCompletion, type ChatMessage, type ChatStreamEvent, type ChatUsage } from "@/ai/chatStream";
import {
  AI_FOLLOWUP_MAX_OUTPUT_TOKENS,
  AI_FOLLOWUP_MAX_TURNS,
  AI_FOLLOWUP_SITE_DAILY_REQUESTS,
  AI_FOLLOWUP_SITE_DAILY_USD,
  REFUSAL_STATUS,
  dailyLimit,
  followupContextText,
  followupSystemPrompt,
  jstDayStart,
  parseFollowupInput,
  type FollowupContext,
  type FollowupRefusal,
} from "@/ai/followup";
import { contentScope, type Scope } from "@/domain/access";
import { parseExamId } from "@/domain/exams";
import { routing } from "@/i18n/routing";
import { isLanguageCode, LANGUAGES, pickExplanation, type Explanations, type LanguageCode } from "@/i18n/languages";
import { createServiceClient } from "./admin";
import { getSignedInUser, hasAccess } from "./access";

const AI_FOLLOWUP_SETTING_KEY = "ai_followup_enabled";

export type FollowupTurn = { question: string; answer: string };
export type Reservation = { status: "ok"; id: number } | { status: "quota" } | { status: "site_cap" } | { status: "turn_limit" };
export type FollowupQuestion = { scope: Scope; isFree: boolean; context: FollowupContext };

export type FollowupDeps = {
  enabled: () => Promise<boolean>;
  getUser: () => Promise<{ id: string } | null>;
  loadQuestion: (questionId: string, locale: LanguageCode) => Promise<FollowupQuestion | null>;
  hasAccess: (userId: string, scope: Scope) => Promise<boolean>;
  hasAnswered: (userId: string, questionId: string) => Promise<boolean>;
  history: (userId: string, questionId: string, since: Date) => Promise<FollowupTurn[]>;
  reserve: (input: { userId: string; questionId: string; locale: LanguageCode; question: string; limit: number; maxTurns: number; dayStart: Date; reservedUsage: ChatUsage }) => Promise<Reservation | null>;
  generate: (messages: ChatMessage[]) => AsyncIterable<ChatStreamEvent>;
  finish: (id: number, answer: string, usage: ChatUsage) => Promise<void>;
  release: (id: number) => Promise<void>;
  now: () => Date;
};

function refuse(reason: FollowupRefusal): Response {
  return Response.json({ error: reason }, { status: REFUSAL_STATUS[reason] });
}

export function estimateUsage(messages: ChatMessage[], answer: string): ChatUsage {
  return {
    inputTokens: messages.reduce((total, message) => total + message.content.length, 0),
    outputTokens: answer.length,
  };
}

export function maximumUsage(messages: ChatMessage[]): ChatUsage {
  return {
    inputTokens: messages.reduce((total, message) => total + Buffer.byteLength(message.content), 0),
    outputTokens: AI_FOLLOWUP_MAX_OUTPUT_TOKENS,
  };
}

export async function handleFollowup(request: Request, deps: FollowupDeps): Promise<Response> {
  if (!(await deps.enabled())) return refuse("not_found");
  const user = await deps.getUser();
  if (!user) return refuse("unauthorized");
  const input = parseFollowupInput(await request.json().catch(() => null));
  if (!input || !hasLocale(routing.locales, input.locale) || !isLanguageCode(input.locale)) return refuse("invalid");
  const locale = input.locale;

  const question = await deps.loadQuestion(input.questionId, locale);
  if (!question) return refuse("not_found");
  const hasPass = await deps.hasAccess(user.id, question.scope);
  if (!question.isFree && !hasPass) return refuse("forbidden");
  if (!(await deps.hasAnswered(user.id, input.questionId))) return refuse("not_answered");

  const dayStart = jstDayStart(deps.now());
  const history = await deps.history(user.id, input.questionId, dayStart);
  if (history.length >= AI_FOLLOWUP_MAX_TURNS) return refuse("turn_limit");

  const messages: ChatMessage[] = [
    { role: "system", content: `${followupSystemPrompt(LANGUAGES[locale].nativeName)}\n\n${followupContextText(question.context)}` },
    ...history.flatMap((turn): ChatMessage[] => [
      { role: "user", content: turn.question },
      { role: "assistant", content: turn.answer },
    ]),
    { role: "user", content: input.question },
  ];

  const limit = dailyLimit(hasPass);
  const reservation = await deps.reserve({
    userId: user.id,
    questionId: input.questionId,
    locale,
    question: input.question,
    limit,
    maxTurns: AI_FOLLOWUP_MAX_TURNS,
    dayStart,
    reservedUsage: maximumUsage(messages),
  });
  if (!reservation) return refuse("unavailable");
  if (reservation.status === "site_cap") return refuse("site_cap");
  if (reservation.status === "turn_limit") return refuse("turn_limit");
  if (reservation.status === "quota") return refuse(hasPass ? "fair_use" : "quota");

  const encoder = new TextEncoder();
  const reservedId = reservation.id;

  let clientGone = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let answer = "";
      let usage: ChatUsage | null = null;
      let failed = false;
      try {
        for await (const event of deps.generate(messages)) {
          if (event.type === "usage") {
            usage = event.usage;
            continue;
          }
          answer += event.text;
          if (!clientGone) controller.enqueue(encoder.encode(event.text));
        }
      } catch {
        failed = true;
      }
      if (failed && answer === "") {
        await deps.release(reservedId);
      } else {
        await deps.finish(reservedId, answer, usage ?? estimateUsage(messages, answer));
      }
      if (clientGone) return;
      if (failed) controller.error(new Error("generation_failed"));
      else controller.close();
    },
    cancel() {
      clientGone = true;
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Followup-Id": String(reservedId),
    },
  });
}

export async function isAiFollowupEnabled(): Promise<boolean> {
  if (!aiProviderConfig(process.env)) return false;
  const service = createServiceClient();
  if (!service) return false;
  const { data, error } = await service.from("app_settings").select("value").eq("key", AI_FOLLOWUP_SETTING_KEY).maybeSingle();
  return !error && data?.value === true;
}

type DbFollowupQuestionRow = {
  exam: string;
  level: string;
  group_id: string | null;
  stem: string | null;
  choices: string[];
  answer: number;
  is_free: boolean;
};

export function liveFollowupDeps(): FollowupDeps {
  const service = createServiceClient();
  const config = aiProviderConfig(process.env);
  return {
    enabled: isAiFollowupEnabled,
    getUser: getSignedInUser,
    now: () => new Date(),
    hasAccess: (userId, scope) => hasAccess({ id: userId }, scope),
    async loadQuestion(questionId, locale) {
      if (!service) return null;
      const { data, error } = await service
        .from("questions")
        .select("exam, level, group_id, stem, choices, answer, is_free")
        .eq("id", questionId)
        .eq("is_active", true)
        .maybeSingle();
      if (error || !data) return null;
      const row = data as DbFollowupQuestionRow;
      const exam = parseExamId(row.exam);
      if (!exam) return null;
      const [{ data: explanationRows }, { data: passageRow }] = await Promise.all([
        service.from("question_explanations").select("language, body").eq("question_id", questionId),
        row.group_id ? service.from("passages").select("body, transcript").eq("id", row.group_id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      const explanations: Explanations = {};
      for (const item of (explanationRows ?? []) as { language: string; body: string }[]) {
        if (isLanguageCode(item.language)) explanations[item.language] = item.body;
      }
      const explanation = pickExplanation(explanations, locale);
      if (!explanation) return null;
      const passage = passageRow as { body: string | null; transcript: string | null } | null;
      return {
        scope: contentScope({ exam, level: row.level }),
        isFree: row.is_free,
        context: {
          stem: row.stem ?? "",
          passage: passage?.body ?? passage?.transcript ?? null,
          choices: row.choices,
          answer: row.answer,
          explanation: explanation.text,
        },
      };
    },
    async hasAnswered(userId, questionId) {
      if (!service) return false;
      const { count, error } = await service
        .from("attempts")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("question_id", questionId)
        .is("mock_session_id", null);
      return !error && (count ?? 0) > 0;
    },
    async history(userId, questionId, since) {
      if (!service) return [];
      const { data } = await service
        .from("ai_followups")
        .select("question, answer")
        .eq("user_id", userId)
        .eq("question_id", questionId)
        .gte("created_at", since.toISOString())
        .not("answer", "is", null)
        .order("created_at", { ascending: true });
      return ((data ?? []) as { question: string | null; answer: string | null }[])
        .filter((row): row is FollowupTurn => row.question !== null && row.answer !== null);
    },
    async reserve({ userId, questionId, locale, question, limit, maxTurns, dayStart, reservedUsage }) {
      if (!service || !config) return null;
      const { data, error } = await service.rpc("reserve_ai_followup", {
        p_user_id: userId,
        p_question_id: questionId,
        p_locale: locale,
        p_question: question,
        p_model: config.model,
        p_daily_limit: limit,
        p_max_turns: maxTurns,
        p_day_start: dayStart.toISOString(),
        p_input_usd_per_mtok: config.prices?.input ?? null,
        p_output_usd_per_mtok: config.prices?.output ?? null,
        p_site_daily_usd: AI_FOLLOWUP_SITE_DAILY_USD,
        p_site_daily_requests: AI_FOLLOWUP_SITE_DAILY_REQUESTS,
        p_reserved_input_tokens: reservedUsage.inputTokens,
        p_reserved_output_tokens: reservedUsage.outputTokens,
      });
      if (error || !data) return null;
      const result = data as { status: string; id?: number };
      if (result.status === "ok" && typeof result.id === "number") return { status: "ok", id: result.id };
      if (result.status === "quota" || result.status === "site_cap" || result.status === "turn_limit") return { status: result.status };
      return null;
    },
    generate(messages) {
      if (!config) throw new Error("ai provider is not configured");
      return streamChatCompletion(config, messages, AI_FOLLOWUP_MAX_OUTPUT_TOKENS);
    },
    async finish(id, answer, usage) {
      if (!service) return;
      await service
        .from("ai_followups")
        .update({ answer, input_tokens: usage.inputTokens, output_tokens: usage.outputTokens })
        .eq("id", id);
    },
    async release(id) {
      if (!service) return;
      await service.from("ai_followups").delete().eq("id", id);
    },
  };
}

export async function flagAiFollowup(userId: string, id: number): Promise<boolean> {
  const service = createServiceClient();
  if (!service) return false;
  const { error, count } = await service
    .from("ai_followups")
    .update({ flagged: true }, { count: "exact" })
    .eq("id", id)
    .eq("user_id", userId);
  return !error && (count ?? 0) > 0;
}
