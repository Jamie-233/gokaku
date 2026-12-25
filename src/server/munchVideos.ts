import { jlptContent, loadContent } from "@/content/model";
import { readWorkingSnapshot } from "@/content/snapshotFs";
import { munchPosts, type MunchPost } from "@/social/munch/caption";
import { MUNCH_EDITIONS, parseMunchEdition } from "@/social/munch/editions";
import { munchSequence } from "@/social/munch/pick";
import { createServiceClient } from "./admin";
import { signR2GetUrl } from "./r2Sign";

const RECENT_DAYS = 7;

const URL_SECONDS = 300;

export type MunchVideo = { date: string; edition: string; questionId: string; seconds: number; posts: MunchPost[] };

export async function loadMunchVideos(): Promise<MunchVideo[] | null> {
  const service = createServiceClient();
  if (!service) return null;
  const { data, error } = await service
    .from("social_videos")
    .select("post_date, edition, question_id, seconds")
    .order("post_date", { ascending: false })
    .limit(RECENT_DAYS * MUNCH_EDITIONS.length);
  if (error) return null;
  if (data.length === 0) return [];
  const { content } = loadContent(await readWorkingSnapshot(process.cwd()));
  const questions = new Map(munchSequence(jlptContent(content)).map((question) => [question.id, question]));
  return data.flatMap((row) => {
    const edition = parseMunchEdition(String(row.edition));
    const question = questions.get(String(row.question_id));
    if (!edition || !question) return [];
    return [{ date: String(row.post_date), edition: edition.id, questionId: question.id, seconds: Number(row.seconds), posts: munchPosts(question, edition) }];
  });
}

export async function openMunchVideo(date: string, edition: string): Promise<Response | null> {
  const service = createServiceClient();
  if (!service) return null;
  const { data, error } = await service.from("social_videos").select("video_key").eq("post_date", date).eq("edition", edition).maybeSingle();
  if (error || !data) return null;
  const url = await signR2GetUrl(String(data.video_key), { signedAt: new Date(), expiresSeconds: URL_SECONDS, cacheControl: "private, no-store" });
  if (!url) return null;
  const response = await fetch(url, { cache: "no-store" });
  return response.ok ? response : null;
}
