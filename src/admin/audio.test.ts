import { afterEach, describe, expect, it, vi } from "vitest";
import type { StudyBundle } from "@/study/model";
import { dispatchAudioGeneration, readAudioStatus, studyAudioSources } from "./audio";

const bundle: StudyBundle = {
  textbooks: [],
  vocab: [
    {
      id: "N5-WORD-0001",
      exam: "jlpt",
      level: "n5",
      word: "食べる",
      reading: "たべる",
      pitchAccent: null,
      partOfSpeech: "",
      meaning: {},
      usageNotes: {},
      examples: [{ ja: "パンを {食|た}べます。", translations: {} }],
      audioId: null,
      frequencyTier: "high",
      frequencyRank: null,
      tags: [],
      textbookSlug: null,
      lessonNo: null,
      sortOrder: 1,
      isFree: true,
      isActive: true,
    },
  ],
  grammar: [],
};

function withoutR2() {
  for (const name of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]) vi.stubEnv(name, "");
}

function stubVercelProductionDispatch() {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("GITHUB_ACTIONS", "");
  vi.stubEnv("GITHUB_ACTIONS_TOKEN", "token");
  vi.stubEnv("GITHUB_REPOSITORY", "owner/gokaku");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("readAudioStatus", () => {
  it("lists every imported audio id as missing and offers the command when nothing is configured", async () => {
    withoutR2();
    vi.stubEnv("GITHUB_ACTIONS_TOKEN", "");
    const status = await readAudioStatus(studyAudioSources(bundle));
    expect(status).toEqual({
      total: 2,
      missing: ["N5-WORD-0001", "N5-WORD-0001-EX1"],
      command: "pnpm generate:audio --upload N5-WORD-0001 N5-WORD-0001-EX1",
    });
  });

  it("offers the workflow button instead of a command when dispatch is configured in Vercel production", async () => {
    withoutR2();
    stubVercelProductionDispatch();
    expect((await readAudioStatus(studyAudioSources(bundle))).command).toBeNull();
  });

  it("falls back to local CLI command in preview or local development even if GITHUB_ACTIONS_TOKEN is present", async () => {
    withoutR2();
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("GITHUB_ACTIONS_TOKEN", "token");
    vi.stubEnv("GITHUB_REPOSITORY", "owner/gokaku");
    expect((await readAudioStatus(studyAudioSources(bundle))).command).toBe(
      "pnpm generate:audio --upload N5-WORD-0001 N5-WORD-0001-EX1",
    );
  });
});

describe("dispatchAudioGeneration", () => {
  it("starts the audio workflow on main with the requested ids in Vercel production", async () => {
    stubVercelProductionDispatch();
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await dispatchAudioGeneration(["N5-WORD-0001", "N3-LIS-G001"])).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.github.com/repos/owner/gokaku/actions/workflows/audio-generate.yml/dispatches");
    expect(JSON.parse(String(init.body))).toEqual({ ref: "main", inputs: { keys: "N5-WORD-0001 N3-LIS-G001" } });
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer token");
  });

  it("never dispatches from a GitHub Actions runner even with Vercel production variables", async () => {
    stubVercelProductionDispatch();
    vi.stubEnv("GITHUB_ACTIONS", "true");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await dispatchAudioGeneration(["N5-WORD-0001"])).toEqual({ ok: false, reason: "unconfigured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses ids that are not audio ids and reports a missing token", async () => {
    vi.stubEnv("GITHUB_ACTIONS_TOKEN", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await dispatchAudioGeneration(["N5-WORD-0001; rm -rf /"])).toEqual({ ok: false, reason: "invalid" });
    expect(await dispatchAudioGeneration([])).toEqual({ ok: false, reason: "invalid" });
    expect(await dispatchAudioGeneration(["N5-WORD-0001"])).toEqual({ ok: false, reason: "unconfigured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
