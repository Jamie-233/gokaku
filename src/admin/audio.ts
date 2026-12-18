import { parseAudioId } from "@/audio/keys";
import { audioFingerprint, buildAudioTargets, isAudioCurrent, type AudioSource } from "@/audio/targets";
import { isVercelProductionRuntime } from "@/auth/config";
import type { Content } from "@/content/model";
import { readR2Metadata, readR2SignConfig } from "@/server/r2Sign";
import type { StudyBundle } from "@/study/model";

const HEAD_BATCH_SIZE = 16;
const AUDIO_WORKFLOW = "audio-generate.yml";

export type AudioStatus = { total: number; missing: string[]; command: string | null };

export function contentAudioSources(content: Content): AudioSource[] {
  return content.passages
    .filter((passage) => passage.isActive)
    .map((passage) => ({
      kind: "passage",
      id: passage.id,
      exam: passage.exam,
      level: passage.level,
      section: passage.section,
      body: passage.body,
      transcript: passage.transcript,
      audioId: passage.audioId,
    }));
}

export function studyAudioSources(bundle: StudyBundle): AudioSource[] {
  return [
    ...bundle.vocab
      .filter((entry) => entry.isActive)
      .map((entry): AudioSource => ({
        kind: "vocab",
        id: entry.id,
        exam: "jlpt",
        level: entry.level,
        word: entry.word,
        reading: entry.reading,
        examples: entry.examples.map((example) => example.ja),
      })),
    ...bundle.grammar
      .filter((entry) => entry.isActive)
      .map((entry): AudioSource => ({
        kind: "grammar",
        id: entry.id,
        exam: "jlpt",
        level: entry.level,
        examples: entry.examples.map((example) => example.ja),
      })),
  ];
}

function dispatchConfig(): { token: string; repository: string } | null {
  if (!isVercelProductionRuntime()) return null;
  const token = process.env.GITHUB_ACTIONS_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY;
  return token && repository ? { token, repository } : null;
}

export function generateAudioCommand(audioIds: readonly string[]): string {
  return ["pnpm generate:audio --upload", ...audioIds].join(" ");
}

export async function readAudioStatus(sources: readonly AudioSource[]): Promise<AudioStatus> {
  const { targets } = buildAudioTargets(sources);
  const r2 = readR2SignConfig();
  const missing: string[] = [];
  for (let start = 0; start < targets.length; start += HEAD_BATCH_SIZE) {
    const batch = targets.slice(start, start + HEAD_BATCH_SIZE);
    const current = await Promise.all(
      batch.map(async (target) => (r2 ? isAudioCurrent(audioFingerprint(target), await readR2Metadata(target.key, r2)) : false)),
    );
    batch.forEach((target, index) => {
      if (!current[index]) missing.push(target.audioId);
    });
  }
  return { total: targets.length, missing, command: dispatchConfig() || missing.length === 0 ? null : generateAudioCommand(missing) };
}

export type AudioDispatchResult = { ok: true } | { ok: false; reason: "invalid" | "unconfigured" | "failed" };

export async function dispatchAudioGeneration(audioIds: readonly string[]): Promise<AudioDispatchResult> {
  if (audioIds.length === 0 || audioIds.some((id) => parseAudioId(id) === null)) return { ok: false, reason: "invalid" };
  const config = dispatchConfig();
  if (!config) return { ok: false, reason: "unconfigured" };
  const response = await fetch(`https://api.github.com/repos/${config.repository}/actions/workflows/${AUDIO_WORKFLOW}/dispatches`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${config.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({ ref: "main", inputs: { keys: audioIds.join(" ") } }),
  });
  return response.ok ? { ok: true } : { ok: false, reason: "failed" };
}
