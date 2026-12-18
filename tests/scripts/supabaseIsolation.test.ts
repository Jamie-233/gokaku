import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as oauthCallback } from "@/app/api/auth/callback/route";
import { sendCode, startOAuth } from "@/auth/actions";
import proxy from "@/proxy";

vi.mock("next-intl/middleware", () => ({
  default: () => () => NextResponse.next(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [],
    set: () => {},
  }),
  headers: async () =>
    new Headers({
      host: "preview-gokaku.vercel.app",
      "x-forwarded-proto": "https",
    }),
}));

function toBase64Url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function makeSyntheticJwt(payload: Record<string, unknown>): string {
  return `${toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${toBase64Url(JSON.stringify(payload))}.synthetic_sig`;
}

const PROD_REF = "synprod0000000000001";
const PREVIEW_REF = "synprev0000000000002";
const PROD_URL = `https://${PROD_REF}.supabase.co`;
const PREVIEW_URL = `https://${PREVIEW_REF}.supabase.co`;
const PROD_ANON_JWT = makeSyntheticJwt({ iss: "supabase", ref: PROD_REF, role: "anon" });
const PROD_SERVICE_JWT = makeSyntheticJwt({ iss: "supabase", ref: PROD_REF, role: "service_role" });
const PREVIEW_ANON_JWT = makeSyntheticJwt({ iss: "supabase", ref: PREVIEW_REF, role: "anon" });
const PREVIEW_SERVICE_JWT = makeSyntheticJwt({ iss: "supabase", ref: PREVIEW_REF, role: "service_role" });

function runNodeScript(
  scriptPath: string,
  args: string[],
  env: Record<string, string>,
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [scriptPath, ...args],
      {
        cwd: process.cwd(),
        env: {
          PATH: process.env.PATH ?? "",
          HOME: process.env.HOME ?? "",
          NODE_ENV: "production",
          ...env,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

async function withRequestCounterServer<T>(fn: (baseUrl: string, getCount: () => number) => Promise<T>): Promise<T> {
  let count = 0;
  const server = http.createServer((_req, res) => {
    count += 1;
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ message: "unexpected request reached server" }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`, () => count);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Middleware, OAuth, server actions, self-check, and CLI zero-request/zero-write isolation", () => {
  it("blocks middleware session refresh before issuing requests when preview inherits production config", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", PROD_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", PROD_ANON_JWT);

    const request = new NextRequest("https://preview-gokaku.vercel.app/en/jlpt/n3", {
      headers: { cookie: `sb-${PROD_REF}-auth-token=synthetic` },
    });

    await expect(proxy(request)).rejects.toMatchObject({ code: "missing_expected_project_ref" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("blocks OAuth callback and auth server actions before issuing requests when preview inherits production config", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", PROD_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", PROD_ANON_JWT);

    const request = new NextRequest("https://preview-gokaku.vercel.app/api/auth/callback?code=synthetic_oauth_code&next=/account");
    await expect(oauthCallback(request)).rejects.toMatchObject({ code: "missing_expected_project_ref" });
    await expect(sendCode("learner@example.com")).rejects.toMatchObject({ code: "missing_expected_project_ref" });
    await expect(startOAuth("google", "/account")).rejects.toMatchObject({ code: "missing_expected_project_ref" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("serves Preview without Supabase requests when inherited production settings are disabled", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", PROD_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", PROD_ANON_JWT);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", PROD_SERVICE_JWT);
    vi.stubEnv("SUPABASE_PROJECT_REF", PROD_REF);

    const page = new NextRequest("https://preview-gokaku.vercel.app/en/jlpt/n3", {
      headers: { cookie: `sb-${PROD_REF}-auth-token=synthetic` },
    });
    const callback = new NextRequest("https://preview-gokaku.vercel.app/api/auth/callback?code=synthetic_oauth_code");
    expect((await proxy(page)).status).toBe(200);
    expect((await oauthCallback(callback)).status).toBeLessThan(400);
    await expect(sendCode("learner@example.com")).resolves.toMatchObject({ ok: false });
    await expect(startOAuth("google", "/account")).resolves.toEqual({ ok: false, error: "unavailable" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects import-questions, import-study, and generate-audio with zero HTTP requests and zero writes when misconfigured", async () => {
    await withRequestCounterServer(async (loopbackUrl, getCount) => {
      const scripts = ["scripts/import-questions.ts", "scripts/import-study.ts", "scripts/generate-audio.ts"];

      for (const script of scripts) {
        const ciPr = await runNodeScript(script, [], {
          CI: "true",
          GITHUB_ACTIONS: "true",
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_REF: "refs/pull/99/merge",
          SUPABASE_TARGET_ENV: "production",
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
          NEXT_PUBLIC_SUPABASE_URL: loopbackUrl,
          SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
          GOOGLE_TTS_API_KEY: "syn_tts_key",
        });
        expect(ciPr.code).toBe(1);
        expect(ciPr.stderr).toContain("untrusted_ci_production_context");
        expect(ciPr.stderr).not.toContain(PROD_SERVICE_JWT);
        expect(ciPr.stderr).not.toContain(PROD_REF);

        const hostedJwtAgainstLoopback = await runNodeScript(script, [], {
          NEXT_PUBLIC_SUPABASE_URL: loopbackUrl,
          SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
          GOOGLE_TTS_API_KEY: "syn_tts_key",
        });
        expect(hostedJwtAgainstLoopback.code).toBe(1);
        expect(hostedJwtAgainstLoopback.stderr).toContain("key_project_mismatch");
        expect(hostedJwtAgainstLoopback.stderr).not.toContain(PROD_SERVICE_JWT);

        const localUnconfirmedProd = await runNodeScript(script, [], {
          SUPABASE_TARGET_ENV: "production",
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
          GOOGLE_TTS_API_KEY: "syn_tts_key",
        });
        expect(localUnconfirmedProd.code).toBe(1);
        expect(localUnconfirmedProd.stderr).toContain("production_write_confirmation_required");
        expect(localUnconfirmedProd.stderr).not.toContain(PROD_REF);

        const devWrongRemote = await runNodeScript(script, [], {
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
          GOOGLE_TTS_API_KEY: "syn_tts_key",
        });
        expect(devWrongRemote.code).toBe(1);
        expect(devWrongRemote.stderr).toContain("missing_expected_project_ref");
        expect(devWrongRemote.stderr).not.toContain(PROD_REF);

        const previewInheritedProd = await runNodeScript(script, [], {
          VERCEL: "1",
          VERCEL_ENV: "preview",
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
          GOOGLE_TTS_API_KEY: "syn_tts_key",
        });
        expect(previewInheritedProd.code).toBe(1);
        expect(previewInheritedProd.stderr).toContain("missing_expected_project_ref");
        expect(previewInheritedProd.stderr).not.toContain(PROD_REF);
      }

      expect(getCount()).toBe(0);
    });
  }, 30_000);

  it("provides a read-only check-supabase-env CLI that reports redacted diagnostics without network calls", async () => {
    const sampleCheck = await runNodeScript("scripts/check-supabase-env.ts", ["--json"], {});
    expect(sampleCheck.code).toBe(0);
    expect(JSON.parse(sampleCheck.stdout)).toMatchObject({
      ok: true,
      mode: "app",
      environment: "development",
      targetKind: "disabled",
    });

    const previewOk = await runNodeScript("scripts/check-supabase-env.ts", ["--json"], {
      VERCEL: "1",
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_SUPABASE_URL: PREVIEW_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: PREVIEW_ANON_JWT,
      SUPABASE_SERVICE_ROLE_KEY: PREVIEW_SERVICE_JWT,
      SUPABASE_PREVIEW_PROJECT_REF: PREVIEW_REF,
      SUPABASE_PROD_PROJECT_REF: PROD_REF,
    });
    expect(previewOk.code).toBe(0);
    expect(previewOk.stdout).not.toContain(PREVIEW_REF);
    expect(previewOk.stdout).not.toContain(PREVIEW_SERVICE_JWT);
    expect(JSON.parse(previewOk.stdout)).toMatchObject({
      ok: true,
      mode: "app",
      environment: "preview",
      targetKind: "hosted",
      anonKeyProjectVerifiable: true,
      serviceRoleKeyProjectVerifiable: true,
    });

    const previewInheritedProd = await runNodeScript("scripts/check-supabase-env.ts", ["--json"], {
      VERCEL: "1",
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
      SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
    });
    expect(previewInheritedProd.code).toBe(1);
    expect(previewInheritedProd.stderr).not.toContain(PROD_REF);
    expect(previewInheritedProd.stderr).not.toContain(PROD_SERVICE_JWT);
    expect(JSON.parse(previewInheritedProd.stderr)).toMatchObject({
      ok: false,
      environment: "preview",
      code: "missing_expected_project_ref",
    });

    const previewDisabled = await runNodeScript("scripts/check-supabase-env.ts", [], {
      VERCEL: "1",
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
      SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
      SUPABASE_PROJECT_REF: PROD_REF,
    });
    expect(previewDisabled.code).toBe(0);
    expect(previewDisabled.stdout).toContain("target=disabled");
    expect(previewDisabled.stderr).toContain("[supabase-env:warning]");
    for (const value of [PROD_REF, PROD_ANON_JWT, PROD_SERVICE_JWT]) {
      expect(previewDisabled.stdout + previewDisabled.stderr).not.toContain(value);
    }
  }, 20_000);

  it("exposes production secrets only to the self-check and the scripts that use them", async () => {
    const supabaseSecrets = ["SUPABASE_PROJECT_REF", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_URL"];
    const audioSecrets = ["GOOGLE_TTS_API_KEY", "R2_ACCESS_KEY_ID", "R2_ACCOUNT_ID", "R2_BUCKET", "R2_SECRET_ACCESS_KEY"];
    const expected: Record<string, Record<string, string[]>> = {
      "content-import.yml": {
        "pnpm check:supabase-env": supabaseSecrets,
        "pnpm import:questions": supabaseSecrets,
        "pnpm import:study": supabaseSecrets,
      },
      "audio-generate.yml": {
        "pnpm check:supabase-env": supabaseSecrets,
        "pnpm generate:audio": [...audioSecrets, ...supabaseSecrets],
      },
    };
    for (const [file, commands] of Object.entries(expected)) {
      const yml = await readFile(path.join(process.cwd(), ".github/workflows", file), "utf8");
      const [beforeSteps, stepList] = yml.split("\n    steps:");
      const steps = stepList.split(/\n {6}- /);
      expect(beforeSteps).not.toContain("secrets.");
      const exposed: Record<string, string[]> = {};
      for (const step of steps) {
        const secrets = [...step.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((match) => match[1]).sort();
        if (secrets.length > 0) exposed[step.match(/pnpm [a-z:-]+/)?.[0] ?? step] = secrets;
      }
      expect(exposed).toEqual(commands);
    }
  });

  it("preserves compatibility across the automated Migrate database -> Import content -> Generate audio chain", async () => {
    const workflowsDir = path.join(process.cwd(), ".github/workflows");
    const [migrateYml, importYml, audioYml] = await Promise.all([
      readFile(path.join(workflowsDir, "db-migrate.yml"), "utf8"),
      readFile(path.join(workflowsDir, "content-import.yml"), "utf8"),
      readFile(path.join(workflowsDir, "audio-generate.yml"), "utf8"),
    ]);

    expect(migrateYml).toContain("name: Migrate database");
    expect(migrateYml).toContain("environment: production");
    expect(importYml).toContain("name: Import content");
    expect(importYml).toContain("workflows: [Migrate database]");
    expect(importYml).toContain("SUPABASE_TARGET_ENV: production");
    expect(importYml).toContain("SUPABASE_PROD_PROJECT_REF: ${{ secrets.SUPABASE_PROJECT_REF }}");
    expect(importYml).toContain("NEXT_PUBLIC_SUPABASE_URL: ${{ secrets.SUPABASE_URL }}");
    expect(importYml).toContain("SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}");
    expect(importYml).toContain("GITHUB_WORKFLOW_HEAD_BRANCH: ${{ github.event.workflow_run.head_branch }}");

    expect(audioYml).toContain("name: Generate audio");
    expect(audioYml).toContain("workflows: [Import content]");
    expect(audioYml).toContain("SUPABASE_TARGET_ENV: production");
    expect(audioYml).toContain("SUPABASE_PROD_PROJECT_REF: ${{ secrets.SUPABASE_PROJECT_REF }}");
    expect(audioYml).toContain("NEXT_PUBLIC_SUPABASE_URL: ${{ secrets.SUPABASE_URL }}");
    expect(audioYml).toContain("SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}");
    expect(audioYml).toContain("GITHUB_WORKFLOW_HEAD_BRANCH: ${{ github.event.workflow_run.head_branch }}");

    const guardBlock = migrateYml.match(/ {6}- run: \|\n((?: {10}.*\n)+)/)?.[1] ?? "";
    const migrateGuardScript = guardBlock.replace(/^ {10}/gm, "");
    expect(migrateGuardScript).toContain("SUPABASE_URL does not match SUPABASE_PROJECT_REF");

    const runBashGuard = (env: Record<string, string>) =>
      new Promise<number | null>((resolve, reject) => {
        const child = spawn("bash", ["-eo", "pipefail", "-c", migrateGuardScript], {
          env: { PATH: process.env.PATH ?? "", NODE_ENV: "production", ...env },
          stdio: "ignore",
        });
        child.on("error", reject);
        child.on("close", resolve);
      });

    expect(
      await runBashGuard({
        GITHUB_REF: "refs/heads/main",
        SUPABASE_PROJECT_REF: `${PROD_REF}\n`,
        SUPABASE_URL: `${PROD_URL}/ `,
      }),
    ).toBe(0);

    expect(
      await runBashGuard({
        GITHUB_REF: "refs/heads/main",
        SUPABASE_PROJECT_REF: PROD_REF,
        SUPABASE_URL: PREVIEW_URL,
      }),
    ).toBe(1);

    const chainedWorkflowRunEnv = {
      CI: "true",
      GITHUB_ACTIONS: "true",
      GITHUB_EVENT_NAME: "workflow_run",
      GITHUB_REF: "refs/heads/main",
      GITHUB_WORKFLOW_HEAD_BRANCH: "main",
      SUPABASE_TARGET_ENV: "production",
      SUPABASE_PROD_PROJECT_REF: PROD_REF,
      NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
      SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
    };

    const chainedCheck = await runNodeScript("scripts/check-supabase-env.ts", ["--mode", "script", "--json"], chainedWorkflowRunEnv);
    expect(chainedCheck.code).toBe(0);
    expect(JSON.parse(chainedCheck.stdout)).toMatchObject({
      ok: true,
      mode: "script",
      environment: "production",
      targetKind: "hosted",
    });

    const nonMainWorkflowRun = await runNodeScript("scripts/check-supabase-env.ts", ["--mode", "script", "--json"], {
      ...chainedWorkflowRunEnv,
      GITHUB_WORKFLOW_HEAD_BRANCH: "feature-c12",
    });
    expect(nonMainWorkflowRun.code).toBe(1);
    expect(JSON.parse(nonMainWorkflowRun.stderr)).toMatchObject({
      ok: false,
      code: "untrusted_ci_production_context",
    });
  }, 20_000);
});
