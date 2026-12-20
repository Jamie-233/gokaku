import { describe, expect, it, vi } from "vitest";
import {
  CHOICE_LABEL_MAX_ATTEMPTS,
  CHOICE_LABEL_MIN_SIGNAL_MS,
  CHOICE_LABEL_SIGNAL_RMS_DB,
  createRequestThrottle,
  decideR2AudioAction,
  ensureTargetAudio,
  findMissingAudioIds,
  isGuardedChoiceLabelSegment,
  measurePcm16WavSignal,
  parseGenerateAudioCliArgs,
  renderAudioTarget,
  selectTargetsForGeneration,
  validateChoiceLabelPcm,
  type RenderAudioDeps,
} from "./generation.ts";
import { audioFingerprint, buildAudioTargets, generatedAudioMetadata, MANUAL_AUDIO_METADATA, type AudioTarget } from "./targets.ts";

function buildPcm16Wav(options: {
  sampleRate?: number;
  channels?: number;
  segments: readonly { durationMs: number; amplitudeDb: number; frequencyHz?: number }[];
  includeListChunk?: boolean;
}): Uint8Array {
  const sampleRate = options.sampleRate ?? 24000;
  const channels = options.channels ?? 1;
  const totalFrames = options.segments.reduce((sum, segment) => sum + Math.round((sampleRate * segment.durationMs) / 1000), 0);
  const dataBytes = totalFrames * channels * 2;
  const listChunk = options.includeListChunk ? Buffer.from("LIST\x04\x00\x00\x00INFO", "ascii") : Buffer.alloc(0);
  const headerSize = 12 + 24 + listChunk.length + 8;
  const buffer = Buffer.alloc(headerSize + dataBytes);

  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVE", 8, "ascii");

  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * channels * 2, 28);
  buffer.writeUInt16LE(channels * 2, 32);
  buffer.writeUInt16LE(16, 34);

  let offset = 36;
  if (listChunk.length > 0) {
    listChunk.copy(buffer, offset);
    offset += listChunk.length;
  }

  buffer.write("data", offset, "ascii");
  buffer.writeUInt32LE(dataBytes, offset + 4);
  offset += 8;

  for (const segment of options.segments) {
    const frames = Math.round((sampleRate * segment.durationMs) / 1000);
    const rmsLinear = segment.amplitudeDb === Number.NEGATIVE_INFINITY ? 0 : 10 ** (segment.amplitudeDb / 20) * 32768;
    const peakLinear = Math.min(32767, Math.round(rmsLinear * Math.SQRT2));
    const frequencyHz = segment.frequencyHz ?? 440;
    for (let frame = 0; frame < frames; frame += 1) {
      const value =
        peakLinear === 0
          ? 0
          : Math.max(-32768, Math.min(32767, Math.round(peakLinear * Math.sin((2 * Math.PI * frequencyHz * frame) / sampleRate))));
      for (let channel = 0; channel < channels; channel += 1) {
        buffer.writeInt16LE(value, offset);
        offset += 2;
      }
    }
  }

  return buffer;
}

function constantAmplitudeWav(durationMs: number, amplitudeDb: number, sampleRate = 24000): Uint8Array {
  const frames = Math.round((sampleRate * durationMs) / 1000);
  const sampleValue = amplitudeDb === Number.NEGATIVE_INFINITY ? 0 : Math.min(32767, Math.round(10 ** (amplitudeDb / 20) * 32768));
  const dataBytes = frames * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataBytes, 40);
  for (let frame = 0; frame < frames; frame += 1) {
    buffer.writeInt16LE(frame % 2 === 0 ? sampleValue : -sampleValue, 44 + frame * 2);
  }
  return buffer;
}

function toeicPart2Target(audioId = "TOEIC-LIS-G018"): AudioTarget {
  return buildAudioTargets([
    {
      kind: "passage",
      exam: "toeic",
      id: audioId,
      level: "all",
      section: "LIS",
      body: null,
      transcript:
        "M-US: Is Mr. Watanabe flying back tonight?\nW-GB:\n(A) Yes, by train.\n(B) At Terminal 3.\n(C) Tomorrow morning.",
      audioId,
    },
  ]).targets[0];
}

function toeicPart1Target(audioId = "TOEIC-LIS-G053"): AudioTarget {
  return buildAudioTargets([
    {
      kind: "passage",
      exam: "toeic",
      id: audioId,
      level: "all",
      section: "LIS",
      body: null,
      transcript: "M-GB:\n(A) Adjusting microphones.\n(B) Rows of seats.\n(C) Filing out.\n(D) Folding chairs.",
      audioId,
    },
  ]).targets[0];
}

function jlptListeningTarget(audioId = "N2-LIS-G009"): AudioTarget {
  return buildAudioTargets([
    {
      kind: "passage",
      exam: "jlpt",
      id: audioId,
      level: "n2",
      section: "LIS",
      body: null,
      transcript: "男：明日、会えますか。\n女：\n1. 午後なら大丈夫です。\n2. はい、昨日会いました。\n3. まだ会っていません。",
      audioId,
    },
  ]).targets[0];
}

function eikenListeningTarget(audioId = "EIKEN-2-LIS-G001"): AudioTarget {
  return buildAudioTargets([
    {
      kind: "passage",
      exam: "eiken",
      id: audioId,
      level: "2",
      section: "LIS",
      body: null,
      transcript: "M: Which one?\nW:\n1. The red one.\n2. The blue one.",
      audioId,
    },
  ]).targets[0];
}

describe("isGuardedChoiceLabelSegment", () => {
  it("matches only TOEIC English listening standalone narrator A/B/C/D segments", () => {
    const toeic = toeicPart1Target();
    const matched = toeic.segments.filter((segment) => isGuardedChoiceLabelSegment(toeic, segment));
    expect(matched).toEqual([
      { kind: "speech", role: "narrator", text: "A" },
      { kind: "speech", role: "narrator", text: "B" },
      { kind: "speech", role: "narrator", text: "C" },
      { kind: "speech", role: "narrator", text: "D" },
    ]);
  });

  it("matches JLPT standalone narrator number segments but not other Japanese speech", () => {
    const jlpt = jlptListeningTarget();
    const matched = jlpt.segments.filter((segment) => isGuardedChoiceLabelSegment(jlpt, segment));
    expect(matched).toEqual([
      { kind: "speech", role: "narrator", text: "いち" },
      { kind: "speech", role: "narrator", text: "に" },
      { kind: "speech", role: "narrator", text: "さん" },
    ]);
    expect(isGuardedChoiceLabelSegment(jlpt, { kind: "speech", role: "female", text: "に" })).toBe(false);
    expect(isGuardedChoiceLabelSegment(jlpt, { kind: "speech", role: "narrator", text: "二人は何を話していますか。" })).toBe(false);
    expect(
      isGuardedChoiceLabelSegment({ exam: "jlpt", level: "n2", kind: "example" }, { kind: "speech", role: "narrator", text: "に" }),
    ).toBe(false);
  });

  it("ignores non-label TOEIC segments, accented narrator lines, and other exams", () => {
    const toeic = toeicPart2Target();
    expect(isGuardedChoiceLabelSegment(toeic, { kind: "pause", seconds: 1 })).toBe(false);
    expect(isGuardedChoiceLabelSegment(toeic, { kind: "speech", role: "narrator", text: "Question one." })).toBe(false);
    expect(isGuardedChoiceLabelSegment(toeic, { kind: "speech", role: "narrator", text: "E" })).toBe(false);
    expect(isGuardedChoiceLabelSegment(toeic, { kind: "speech", role: "narrator", text: "B", accent: "GB" })).toBe(false);
    expect(isGuardedChoiceLabelSegment(toeic, { kind: "speech", role: "male", text: "B" })).toBe(false);
    expect(isGuardedChoiceLabelSegment(toeic, { kind: "speech", role: "female", text: "A", accent: "US" })).toBe(false);
    expect(
      isGuardedChoiceLabelSegment(
        { exam: "toeic", level: "all", kind: "reading" },
        { kind: "speech", role: "narrator", text: "B" },
      ),
    ).toBe(false);
    expect(
      isGuardedChoiceLabelSegment(
        { exam: "jlpt", level: "n2", kind: "listening" },
        { kind: "speech", role: "narrator", text: "B" },
      ),
    ).toBe(false);
    expect(
      isGuardedChoiceLabelSegment(
        { exam: "eiken", level: "2", kind: "listening" },
        { kind: "speech", role: "narrator", text: "One" },
      ),
    ).toBe(false);
  });
});

describe("measurePcm16WavSignal and validateChoiceLabelPcm", () => {
  it("accepts normal spoken choice label PCM including WAVs with LIST metadata chunks", () => {
    const wav = buildPcm16Wav({
      includeListChunk: true,
      segments: [{ durationMs: 360, amplitudeDb: -16 }],
    });
    const measured = measurePcm16WavSignal(wav);
    expect(measured.ok).toBe(true);
    if (measured.ok) {
      expect(measured.durationMs).toBeCloseTo(360, 1);
      expect(measured.signalMs).toBeCloseTo(360, 1);
    }
    expect(validateChoiceLabelPcm(wav).ok).toBe(true);
  });

  it("rejects 20-40ms faint short bursts matching the defective TOEIC B label waveform", () => {
    const faintShort = buildPcm16Wav({
      segments: [{ durationMs: 25, amplitudeDb: -33 }],
    });
    const shortBurst = buildPcm16Wav({
      segments: [{ durationMs: 40, amplitudeDb: -25 }],
    });
    expect(validateChoiceLabelPcm(faintShort).ok).toBe(false);
    expect(validateChoiceLabelPcm(shortBurst).ok).toBe(false);
  });

  it("rejects long faint noise below the RMS threshold and sparse clicks separated by silence", () => {
    const faintHum = constantAmplitudeWav(400, CHOICE_LABEL_SIGNAL_RMS_DB - 3);
    const twoClicks = buildPcm16Wav({
      segments: [
        { durationMs: 25, amplitudeDb: -18 },
        { durationMs: 300, amplitudeDb: Number.NEGATIVE_INFINITY },
        { durationMs: 25, amplitudeDb: -18 },
      ],
    });
    const emptyData = buildPcm16Wav({ segments: [] });

    expect(validateChoiceLabelPcm(faintHum).ok).toBe(false);
    expect(validateChoiceLabelPcm(twoClicks).ok).toBe(false);
    expect(validateChoiceLabelPcm(emptyData).ok).toBe(false);
  });

  it("enforces exact duration and amplitude boundaries", () => {
    const exactMin = constantAmplitudeWav(CHOICE_LABEL_MIN_SIGNAL_MS, CHOICE_LABEL_SIGNAL_RMS_DB + 1);
    const justBelowDuration = constantAmplitudeWav(CHOICE_LABEL_MIN_SIGNAL_MS - 10, CHOICE_LABEL_SIGNAL_RMS_DB + 1);
    const justBelowAmplitude = constantAmplitudeWav(CHOICE_LABEL_MIN_SIGNAL_MS + 100, CHOICE_LABEL_SIGNAL_RMS_DB - 1);

    expect(validateChoiceLabelPcm(exactMin).ok).toBe(true);
    expect(validateChoiceLabelPcm(justBelowDuration).ok).toBe(false);
    expect(validateChoiceLabelPcm(justBelowAmplitude).ok).toBe(false);
  });

  it("rejects invalid or truncated WAV buffers", () => {
    expect(validateChoiceLabelPcm(new Uint8Array(0)).ok).toBe(false);
    expect(validateChoiceLabelPcm(Buffer.from("not a wav file")).ok).toBe(false);
  });
});

describe("createRequestThrottle", () => {
  it("enforces minimum interval across consecutive calls including retries", async () => {
    let currentTime = 1000;
    const sleeps: number[] = [];
    const waitTurn = createRequestThrottle(1100, {
      now: () => currentTime,
      sleep: async (ms) => {
        sleeps.push(ms);
        currentTime += ms;
      },
    });

    await waitTurn();
    currentTime += 100;
    await waitTurn();
    currentTime += 1500;
    await waitTurn();

    expect(sleeps).toEqual([1000]);
  });
});

describe("renderAudioTarget and ensureTargetAudio", () => {
  const goodWav = constantAmplitudeWav(340, -16);
  const badShortWav = constantAmplitudeWav(25, -32);

  function createFakeDeps(options: {
    onSynthesize: (segment: { role: string; text: string }, attemptForSegment: number) => Uint8Array;
    throttleMs?: number;
  }) {
    let now = 0;
    const sleeps: number[] = [];
    const waitTurn = createRequestThrottle(options.throttleMs ?? 1100, {
      now: () => now,
      sleep: async (ms) => {
        sleeps.push(ms);
        now += ms;
      },
    });
    const files = new Map<string, Uint8Array>();
    const calls: { text: string; role: string; atMs: number }[] = [];
    const attemptsByKey = new Map<string, number>();
    const concatCalls: string[][] = [];
    const deps: RenderAudioDeps = {
      writePause: async (_seconds, file) => {
        files.set(file, constantAmplitudeWav(10, Number.NEGATIVE_INFINITY));
      },
      synthesizeSpeech: async (segment, _language, file) => {
        await waitTurn();
        const key = `${segment.role}:${segment.text}`;
        const attempt = (attemptsByKey.get(key) ?? 0) + 1;
        attemptsByKey.set(key, attempt);
        calls.push({ role: segment.role, text: segment.text, atMs: now });
        files.set(file, options.onSynthesize(segment, attempt));
        now += 50;
      },
      trimSilence: async (rawFile, trimmedFile) => {
        files.set(trimmedFile, files.get(rawFile) ?? new Uint8Array(0));
      },
      readFile: async (file) => files.get(file) ?? new Uint8Array(0),
      concatToMp3: async (parts, outputFile) => {
        concatCalls.push([...parts]);
        files.set(outputFile, Buffer.from("fake-mp3"));
      },
      onRetry: vi.fn(),
    };
    return { deps, calls, sleeps, concatCalls };
  }

  it("renders normal TOEIC Part 1 and Part 2 targets offline in one pass without retries", async () => {
    const target = toeicPart1Target();
    const { deps, calls, concatCalls } = createFakeDeps({
      onSynthesize: () => goodWav,
    });

    const output = await renderAudioTarget(target, "/virtual", deps);
    expect(output).toBe("/virtual/output.mp3");
    expect(calls.map((call) => `${call.role}:${call.text}`)).toEqual([
      "narrator:A",
      "male:Adjusting microphones.",
      "narrator:B",
      "male:Rows of seats.",
      "narrator:C",
      "male:Filing out.",
      "narrator:D",
      "male:Folding chairs.",
    ]);
    expect(concatCalls).toHaveLength(1);
    expect(deps.onRetry).not.toHaveBeenCalled();
  });

  it("retries anomalous TOEIC B choice labels with throttling and succeeds when a retry produces valid signal", async () => {
    const target = toeicPart2Target("TOEIC-LIS-G018");
    const { deps, calls, sleeps, concatCalls } = createFakeDeps({
      onSynthesize: (segment, attempt) => {
        if (segment.role === "narrator" && segment.text === "B" && attempt < 3) return badShortWav;
        return goodWav;
      },
    });

    await renderAudioTarget(target, "/virtual", deps);

    const bCalls = calls.filter((call) => call.role === "narrator" && call.text === "B");
    expect(bCalls).toHaveLength(3);
    expect(bCalls[1].atMs - bCalls[0].atMs).toBeGreaterThanOrEqual(1100);
    expect(bCalls[2].atMs - bCalls[1].atMs).toBeGreaterThanOrEqual(1100);
    expect(sleeps.length).toBeGreaterThanOrEqual(calls.length - 1);
    expect(deps.onRetry).toHaveBeenCalledTimes(2);
    expect(concatCalls).toHaveLength(1);
  });

  it("fails with target and choice label and blocks publish after consecutive retries fail", async () => {
    const target = toeicPart2Target("TOEIC-LIS-G021");
    const { deps, calls, concatCalls } = createFakeDeps({
      onSynthesize: (segment) => (segment.role === "narrator" && segment.text === "B" ? badShortWav : goodWav),
    });
    const publish = vi.fn();

    await expect(
      ensureTargetAudio(target, {
        readStoredMetadata: async () => null,
        render: async (currentTarget) => renderAudioTarget(currentTarget, "/virtual", deps),
        publish,
      }),
    ).rejects.toThrow(/TOEIC-LIS-G021.*choice label "B"/);

    const bCalls = calls.filter((call) => call.role === "narrator" && call.text === "B");
    const cCalls = calls.filter((call) => call.role === "narrator" && call.text === "C");
    expect(bCalls).toHaveLength(CHOICE_LABEL_MAX_ATTEMPTS);
    expect(cCalls).toHaveLength(0);
    expect(concatCalls).toHaveLength(0);
    expect(publish).not.toHaveBeenCalled();
  });

  it("checks the trimmed PCM output rather than the raw pre-trim TTS audio", async () => {
    const target = toeicPart2Target("TOEIC-LIS-G030");
    const files = new Map<string, Uint8Array>();
    const rawSegmentText = new Map<string, string>();
    let bTrimCount = 0;
    const deps: RenderAudioDeps = {
      writePause: async (_seconds, file) => {
        files.set(file, constantAmplitudeWav(10, Number.NEGATIVE_INFINITY));
      },
      synthesizeSpeech: async (segment, _language, rawFile) => {
        rawSegmentText.set(rawFile, segment.text);
        files.set(rawFile, goodWav);
      },
      trimSilence: async (rawFile, trimmedFile) => {
        const text = rawSegmentText.get(rawFile);
        if (text === "B") {
          bTrimCount += 1;
          files.set(trimmedFile, bTrimCount === 1 ? badShortWav : (files.get(rawFile) ?? new Uint8Array(0)));
          return;
        }
        files.set(trimmedFile, files.get(rawFile) ?? new Uint8Array(0));
      },
      readFile: async (file) => files.get(file) ?? new Uint8Array(0),
      concatToMp3: async (_parts, outputFile) => {
        files.set(outputFile, Buffer.from("fake-mp3"));
      },
      onRetry: vi.fn(),
    };

    await renderAudioTarget(target, "/virtual", deps);
    expect(bTrimCount).toBe(2);
    expect(deps.onRetry).toHaveBeenCalledTimes(1);
    expect(deps.onRetry).toHaveBeenCalledWith(
      expect.objectContaining({ audioId: "TOEIC-LIS-G030", label: "B", attempt: 1, maxAttempts: 3 }),
    );
  });

  it.each([
    ["empty", constantAmplitudeWav(0, Number.NEGATIVE_INFINITY)],
    ["80ms near-silent", constantAmplitudeWav(80, -42)],
    ["30ms burst", constantAmplitudeWav(30, -38)],
  ])("retries a JLPT choice number that comes back %s", async (_name, defectiveWav) => {
    const { deps, calls, concatCalls } = createFakeDeps({
      onSynthesize: (segment, attempt) => (segment.role === "narrator" && segment.text === "に" && attempt === 1 ? defectiveWav : goodWav),
    });

    await renderAudioTarget(jlptListeningTarget("N2-LIS-G009"), "/virtual", deps);

    expect(calls.filter((call) => call.role === "narrator").map((call) => call.text)).toEqual(["いち", "に", "に", "さん"]);
    expect(deps.onRetry).toHaveBeenCalledWith(expect.objectContaining({ audioId: "N2-LIS-G009", label: "に", attempt: 1 }));
    expect(concatCalls).toHaveLength(1);
  });

  it("blocks publishing JLPT audio when a choice number stays silent", async () => {
    const { deps, concatCalls } = createFakeDeps({
      onSynthesize: (segment) => (segment.role === "narrator" && segment.text === "いち" ? badShortWav : goodWav),
    });
    const publish = vi.fn();

    await expect(
      ensureTargetAudio(jlptListeningTarget("N2-LIS-G009"), {
        readStoredMetadata: async () => null,
        render: async (target) => renderAudioTarget(target, "/virtual", deps),
        publish,
      }),
    ).rejects.toThrow(/N2-LIS-G009.*choice label "いち"/);
    expect(concatCalls).toHaveLength(0);
    expect(publish).not.toHaveBeenCalled();
  });

  it("keeps existing generated N2 audio when the third choice label fails all three attempts during regeneration", async () => {
    const target = jlptListeningTarget("N2-LIS-G077");
    const stored = generatedAudioMetadata(audioFingerprint(target));
    const { deps, calls, concatCalls } = createFakeDeps({
      onSynthesize: (segment) => (segment.role === "narrator" && segment.text === "さん" ? badShortWav : goodWav),
    });
    const publish = vi.fn();

    await expect(
      ensureTargetAudio(target, {
        regenerateGenerated: true,
        readStoredMetadata: async () => stored,
        render: async (current) => renderAudioTarget(current, "/virtual", deps),
        publish,
      }),
    ).rejects.toThrow(/N2-LIS-G077.*choice label "さん".*after 3 attempts/);
    expect(calls.filter((call) => call.role === "narrator").map((call) => call.text)).toEqual(["いち", "に", "さん", "さん", "さん"]);
    expect(deps.onRetry).toHaveBeenCalledTimes(2);
    expect(concatCalls).toHaveLength(0);
    expect(publish).not.toHaveBeenCalled();
  });

  it("does not validate or retry non-label segments or Eiken choice labels", async () => {
    const eiken = eikenListeningTarget();
    const eikenRun = createFakeDeps({ onSynthesize: () => badShortWav });
    await renderAudioTarget(eiken, "/virtual", eikenRun.deps);
    expect(eikenRun.calls).toHaveLength(eiken.segments.filter((segment) => segment.kind === "speech").length);
    expect(eikenRun.deps.onRetry).not.toHaveBeenCalled();

    const toeic = toeicPart2Target("TOEIC-LIS-G019");
    const { deps, calls } = createFakeDeps({
      onSynthesize: (segment) => (segment.role === "narrator" ? goodWav : badShortWav),
    });
    await renderAudioTarget(toeic, "/virtual", deps);
    const expectedSpeechCount = toeic.segments.filter((segment) => segment.kind === "speech").length;
    expect(calls).toHaveLength(expectedSpeechCount);
    expect(deps.onRetry).not.toHaveBeenCalled();
  });

  it("preserves TOEIC audio fingerprints unchanged", () => {
    expect(audioFingerprint(toeicPart2Target("TOEIC-LIS-G018"))).toBe(
      audioFingerprint(toeicPart2Target("TOEIC-LIS-G018")),
    );
    expect(toeicPart2Target().segments.every((segment) => Object.keys(segment).every((key) => ["kind", "role", "text", "accent", "seconds"].includes(key)))).toBe(true);
  });
});

describe("safe manual regeneration (--regenerate-generated)", () => {
  it("requires --upload and explicit valid audio IDs and forbids --kind/--level", () => {
    expect(parseGenerateAudioCliArgs(["--upload", "--regenerate-generated"]).ok).toBe(false);
    expect(parseGenerateAudioCliArgs(["--regenerate-generated", "TOEIC-LIS-G018"]).ok).toBe(false);
    expect(parseGenerateAudioCliArgs(["--upload", "--regenerate-generated", "--kind", "listening", "TOEIC-LIS-G018"]).ok).toBe(false);
    expect(parseGenerateAudioCliArgs(["--upload", "--regenerate-generated", "--level", "all", "TOEIC-LIS-G018"]).ok).toBe(false);
    expect(parseGenerateAudioCliArgs(["--upload", "--regenerate-generated", "not-an-id"]).ok).toBe(false);

    const parsed = parseGenerateAudioCliArgs(["--upload", "--regenerate-generated", "TOEIC-LIS-G018", "TOEIC-LIS-G018", "TOEIC-LIS-G053"]);
    expect(parsed).toEqual({
      ok: true,
      value: {
        kind: null,
        level: null,
        upload: true,
        regenerateGenerated: true,
        ids: ["TOEIC-LIS-G018", "TOEIC-LIS-G053"],
      },
    });
  });

  it("keeps original filtering untouched in default mode and restricts --regenerate-generated to exact IDs", () => {
    const { targets } = buildAudioTargets([
      {
        kind: "vocab",
        exam: "jlpt",
        id: "N5-WORD-0001",
        level: "n5",
        word: "食べる",
        reading: "たべる",
        examples: ["パンを {食|た}べます。"],
      },
      {
        kind: "passage",
        exam: "toeic",
        id: "TOEIC-LIS-G018",
        level: "all",
        section: "LIS",
        body: null,
        transcript: "M-US: Ready?\nW-GB:\n(A) Yes.\n(B) No.",
        audioId: "TOEIC-LIS-G018",
      },
    ]);

    expect(
      selectTargetsForGeneration(targets, { kind: null, level: null, ids: ["N5-WORD-0001"], regenerateGenerated: false }).map((item) => item.audioId),
    ).toEqual(["N5-WORD-0001", "N5-WORD-0001-EX1"]);

    expect(
      selectTargetsForGeneration(targets, { kind: null, level: null, ids: ["N5-WORD-0001"], regenerateGenerated: true }).map((item) => item.audioId),
    ).toEqual(["N5-WORD-0001"]);

    expect(
      findMissingAudioIds(["TOEIC-LIS-G018", "TOEIC-LIS-G999"], targets, []),
    ).toEqual(["TOEIC-LIS-G999"]);
  });

  it("protects manual uploads and non-generated objects while regenerating explicitly targeted generated audio", async () => {
    expect(decideR2AudioAction("fp1", MANUAL_AUDIO_METADATA, { regenerateGenerated: true })).toEqual({
      action: "skip",
      reason: "manual",
    });
    expect(decideR2AudioAction("fp1", null, { regenerateGenerated: true })).toEqual({
      action: "skip",
      reason: "not_generated",
    });
    expect(decideR2AudioAction("fp1", {}, { regenerateGenerated: true })).toEqual({
      action: "skip",
      reason: "not_generated",
    });
    expect(decideR2AudioAction("fp1", generatedAudioMetadata("fp1"), { regenerateGenerated: true })).toEqual({
      action: "generate",
    });
    expect(decideR2AudioAction("fp1", generatedAudioMetadata("fp1"), { regenerateGenerated: false })).toEqual({
      action: "skip",
      reason: "current",
    });
    expect(decideR2AudioAction("fp1", null, { regenerateGenerated: false })).toEqual({
      action: "generate",
    });

    const target = toeicPart2Target("TOEIC-LIS-G018");
    const fingerprint = audioFingerprint(target);
    const render = vi.fn(async () => "/virtual/output.mp3");
    const publish = vi.fn(async () => {});

    const manualOutcome = await ensureTargetAudio(target, {
      regenerateGenerated: true,
      readStoredMetadata: async () => MANUAL_AUDIO_METADATA,
      render,
      publish,
    });
    expect(manualOutcome).toEqual({ outcome: "unchanged", reason: "manual" });
    expect(render).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();

    const missingOutcome = await ensureTargetAudio(target, {
      regenerateGenerated: true,
      readStoredMetadata: async () => null,
      render,
      publish,
    });
    expect(missingOutcome).toEqual({ outcome: "unchanged", reason: "not_generated" });
    expect(render).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();

    const generatedOutcome = await ensureTargetAudio(target, {
      regenerateGenerated: true,
      readStoredMetadata: async () => generatedAudioMetadata(fingerprint),
      render,
      publish,
    });
    expect(generatedOutcome).toEqual({ outcome: "generated" });
    expect(render).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith(target, fingerprint, "/virtual/output.mp3");
  });
});
