import { afterEach, describe, expect, it, vi } from "vitest";
import { dispatchAudioGeneration } from "@/admin/audio";
import { fetchEnabledProviders } from "@/auth/server";
import { createServiceClient } from "@/server/admin";
import {
  SupabaseConfigError,
  inspectSupabaseEnvironment,
  readSupabaseConfig,
  readSupabaseScriptConfig,
  readSupabaseServiceConfig,
  type SupabaseConfigErrorCode,
  type SupabaseEnvInput,
} from "./config";

function toBase64Url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function makeSyntheticJwt(payload: Record<string, unknown>): string {
  return `${toBase64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${toBase64Url(JSON.stringify(payload))}.synthetic_sig`;
}

const PROD_REF = "synprod0000000000001";
const PREVIEW_REF = "synprev0000000000002";
const DEV_REF = "syndev00000000000003";
const OTHER_REF = "synothr0000000000004";

const PROD_URL = `https://${PROD_REF}.supabase.co`;
const PREVIEW_URL = `https://${PREVIEW_REF}.supabase.co`;
const DEV_URL = `https://${DEV_REF}.supabase.co`;
const OTHER_URL = `https://${OTHER_REF}.supabase.co`;

const PROD_ANON_JWT = makeSyntheticJwt({ iss: "supabase", ref: PROD_REF, role: "anon" });
const PROD_SERVICE_JWT = makeSyntheticJwt({ iss: "supabase", ref: PROD_REF, role: "service_role" });
const PREVIEW_ANON_JWT = makeSyntheticJwt({ iss: "supabase", ref: PREVIEW_REF, role: "anon" });
const PREVIEW_SERVICE_JWT = makeSyntheticJwt({ iss: "supabase", ref: PREVIEW_REF, role: "service_role" });
const DEV_ANON_JWT = makeSyntheticJwt({ iss: "supabase", ref: DEV_REF, role: "anon" });
const DEV_SERVICE_JWT = makeSyntheticJwt({ iss: "supabase", ref: DEV_REF, role: "service_role" });
const OTHER_SERVICE_JWT = makeSyntheticJwt({ iss: "supabase", ref: OTHER_REF, role: "service_role" });
const DEMO_LOCAL_ANON_JWT = makeSyntheticJwt({ iss: "supabase-demo", role: "anon" });
const DEMO_LOCAL_SERVICE_JWT = makeSyntheticJwt({ iss: "supabase-demo", role: "service_role" });

function expectConfigError(fn: () => unknown, expectedCode: SupabaseConfigErrorCode): SupabaseConfigError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(SupabaseConfigError);
    const typed = error as SupabaseConfigError;
    expect(typed.code).toBe(expectedCode);
    return typed;
  }
  throw new Error(`expected SupabaseConfigError(${expectedCode}) to be thrown`);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Supabase environment and target database isolation", () => {
  it("allows production when VERCEL=1, VERCEL_ENV=production, and SUPABASE_PROD_PROJECT_REF matches URL and keys", () => {
    const env: SupabaseEnvInput = {
      NODE_ENV: "production",
      VERCEL: "1",
      VERCEL_ENV: "production",
      NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
      SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
      SUPABASE_PROD_PROJECT_REF: PROD_REF,
    };
    expect(readSupabaseConfig(env)).toEqual({ url: PROD_URL, anonKey: PROD_ANON_JWT });
    expect(readSupabaseServiceConfig(env)).toEqual({
      url: PROD_URL,
      serviceRoleKey: PROD_SERVICE_JWT,
      environment: "production",
      targetKind: "hosted",
    });
  });

  it("does not treat NODE_ENV=production or pulled VERCEL_ENV=production without VERCEL=1 as Vercel Production", () => {
    expect(
      readSupabaseConfig({
        NODE_ENV: "production",
        VERCEL: "1",
        VERCEL_ENV: "preview",
        NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
        SUPABASE_PROD_PROJECT_REF: PROD_REF,
      }),
    ).toBeNull();

    expectConfigError(
      () =>
        readSupabaseConfig({
          NODE_ENV: "production",
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
        }),
      "nonprod_targets_prod_project",
    );

    expectConfigError(
      () =>
        readSupabaseConfig({
          NODE_ENV: "production",
          VERCEL_ENV: "production",
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
        }),
      "untrusted_production_runtime",
    );
  });

  it("forbids direct browser context resolution so browser-forgeable state cannot bypass server checks", () => {
    expectConfigError(
      () =>
        readSupabaseConfig(
          {
            NEXT_PUBLIC_SUPABASE_URL: DEV_URL,
            NEXT_PUBLIC_SUPABASE_ANON_KEY: DEV_ANON_JWT,
            SUPABASE_DEV_PROJECT_REF: DEV_REF,
            SUPABASE_PROD_PROJECT_REF: PROD_REF,
          },
          { isBrowser: true },
        ),
      "browser_context_forbidden",
    );
  });

  it("blocks preview deployments that inherit production credentials with zero outgoing requests", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", PROD_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", PROD_ANON_JWT);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", PROD_SERVICE_JWT);

    await expect(fetchEnabledProviders()).rejects.toMatchObject({ code: "missing_expected_project_ref" });
    expectConfigError(() => createServiceClient(), "missing_expected_project_ref");
    expect(fetchSpy).not.toHaveBeenCalled();

    expectConfigError(
      () =>
        readSupabaseConfig({
          VERCEL: "1",
          VERCEL_ENV: "preview",
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
          SUPABASE_PREVIEW_PROJECT_REF: PROD_REF,
        }),
      "nonprod_matches_prod_project_ref",
    );
  });

  it("blocks local development pointing at a remote project without matching SUPABASE_DEV_PROJECT_REF", () => {
    expectConfigError(
      () =>
        readSupabaseConfig({
          NODE_ENV: "development",
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
        }),
      "missing_expected_project_ref",
    );

    expectConfigError(
      () =>
        readSupabaseConfig({
          NODE_ENV: "development",
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
          SUPABASE_DEV_PROJECT_REF: DEV_REF,
          SUPABASE_PROD_PROJECT_REF: OTHER_REF,
        }),
      "project_ref_mismatch",
    );
  });

  it("refuses comparing only two inheritable variables when SUPABASE_PROD_PROJECT_REF is absent and isolates 3-env inherited configs", () => {
    expectConfigError(
      () =>
        readSupabaseConfig({
          VERCEL: "1",
          VERCEL_ENV: "preview",
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
          SUPABASE_PREVIEW_PROJECT_REF: PROD_REF,
        }),
      "missing_prod_project_ref_for_nonprod",
    );

    expectConfigError(
      () =>
        readSupabaseConfig({
          NODE_ENV: "development",
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
          SUPABASE_DEV_PROJECT_REF: PROD_REF,
        }),
      "missing_prod_project_ref_for_nonprod",
    );

    const sharedInheritedVercelVars: SupabaseEnvInput = {
      NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
      SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
      SUPABASE_PROD_PROJECT_REF: PROD_REF,
      SUPABASE_PREVIEW_PROJECT_REF: PREVIEW_REF,
      SUPABASE_DEV_PROJECT_REF: DEV_REF,
    };

    expect(
      readSupabaseConfig({
        ...sharedInheritedVercelVars,
        NODE_ENV: "production",
        VERCEL: "1",
        VERCEL_ENV: "production",
      }),
    ).toEqual({ url: PROD_URL, anonKey: PROD_ANON_JWT });

    expectConfigError(
      () =>
        readSupabaseConfig({
          ...sharedInheritedVercelVars,
          NODE_ENV: "production",
          VERCEL: "1",
          VERCEL_ENV: "preview",
        }),
      "nonprod_targets_prod_project",
    );

    expectConfigError(
      () =>
        readSupabaseConfig({
          ...sharedInheritedVercelVars,
          NODE_ENV: "development",
          VERCEL_ENV: "development",
        }),
      "nonprod_targets_prod_project",
    );

    expect(
      readSupabaseConfig({
        SUPABASE_PROD_PROJECT_REF: PROD_REF,
        VERCEL: "1",
        VERCEL_ENV: "preview",
      }),
    ).toBeNull();

    for (const vercelEnv of ["production", "preview", "development"] as const) {
      expectConfigError(
        () =>
          readSupabaseConfig({
            VERCEL: "1",
            VERCEL_ENV: vercelEnv,
            NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
            NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
            SUPABASE_PROD_PROJECT_REF: PROD_REF,
            SUPABASE_PREVIEW_PROJECT_REF: PROD_REF,
          }),
        "nonprod_matches_prod_project_ref",
      );
    }
  });

  it("verifies production against the existing SUPABASE_PROJECT_REF when SUPABASE_PROD_PROJECT_REF is absent", () => {
    const env: SupabaseEnvInput = {
      VERCEL: "1",
      VERCEL_ENV: "production",
      NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
      SUPABASE_URL: PROD_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
      SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
      SUPABASE_PROJECT_REF: PROD_REF,
    };
    expect(readSupabaseServiceConfig(env)).toMatchObject({ url: PROD_URL, environment: "production" });
    expectConfigError(() => readSupabaseConfig({ ...env, SUPABASE_PROJECT_REF: OTHER_REF }), "project_ref_mismatch");
    expectConfigError(() => readSupabaseConfig({ ...env, SUPABASE_PROJECT_REF: undefined }), "missing_expected_project_ref");
    expectConfigError(
      () => readSupabaseConfig({ ...env, SUPABASE_PROD_PROJECT_REF: OTHER_REF }),
      "conflicting_prod_project_refs",
    );
  });

  it("disables Supabase on Vercel Preview only when every inherited target is confirmed as production", async () => {
    const inherited: SupabaseEnvInput = {
      NODE_ENV: "production",
      VERCEL: "1",
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
      SUPABASE_URL: PROD_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
      SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
      SUPABASE_PROJECT_REF: PROD_REF,
    };
    const modernKeys = {
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_synthetic",
      SUPABASE_SERVICE_ROLE_KEY: "sb_secret_synthetic",
    };
    for (const env of [inherited, { ...inherited, ...modernKeys }]) {
      expect(readSupabaseConfig(env)).toBeNull();
      expect(readSupabaseServiceConfig(env)).toBeNull();
      const report = inspectSupabaseEnvironment(env);
      expect(report).toMatchObject({ ok: true, environment: "preview", targetKind: "disabled" });
      expect(report.notes).toContain("inherited_production_target_disabled");
      expect(JSON.stringify(report)).not.toContain(PROD_REF);
    }

    const rejected: [SupabaseEnvInput, SupabaseConfigErrorCode][] = [
      [{ SUPABASE_PROJECT_REF: undefined }, "missing_expected_project_ref"],
      [{ SUPABASE_PREVIEW_PROJECT_REF: PREVIEW_REF }, "nonprod_targets_prod_project"],
      [{ NEXT_PUBLIC_SUPABASE_URL: OTHER_URL, SUPABASE_URL: undefined }, "missing_expected_project_ref"],
      [{ SUPABASE_URL: OTHER_URL }, "conflicting_supabase_urls"],
      [{ NEXT_PUBLIC_SUPABASE_URL: undefined }, "missing_supabase_url"],
      [{ SUPABASE_SERVICE_ROLE_KEY: OTHER_SERVICE_JWT }, "key_project_mismatch"],
      [{ NEXT_PUBLIC_SUPABASE_ANON_KEY: PREVIEW_ANON_JWT }, "key_project_mismatch"],
      [{ NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_SERVICE_JWT }, "service_key_in_public_env"],
      [{ NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_secret_synthetic" }, "service_key_in_public_env"],
      [{ SUPABASE_SERVICE_ROLE_KEY: PROD_ANON_JWT }, "public_key_in_service_env"],
      [{ VERCEL: undefined }, "nonprod_targets_prod_project"],
      [{ VERCEL_ENV: "development" }, "nonprod_targets_prod_project"],
    ];
    for (const [override, code] of rejected) {
      expectConfigError(() => readSupabaseConfig({ ...inherited, ...override }), code);
    }
    expectConfigError(() => readSupabaseScriptConfig(inherited), "nonprod_targets_prod_project");

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    for (const [name, value] of Object.entries(inherited)) vi.stubEnv(name, value);
    await expect(fetchEnabledProviders()).resolves.toEqual([]);
    expect(createServiceClient()).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("allows local loopback in development and rejects hosted project JWTs on loopback or loopback in preview/prod", () => {
    for (const loopbackUrl of ["http://127.0.0.1:54321", "http://localhost:54321", "http://[::1]:54321"]) {
      expect(
        readSupabaseConfig({
          NODE_ENV: "development",
          NEXT_PUBLIC_SUPABASE_URL: loopbackUrl,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: DEMO_LOCAL_ANON_JWT,
          SUPABASE_SERVICE_ROLE_KEY: DEMO_LOCAL_SERVICE_JWT,
        }),
      ).toEqual({ url: loopbackUrl, anonKey: DEMO_LOCAL_ANON_JWT });
    }

    expectConfigError(
      () =>
        readSupabaseConfig({
          NODE_ENV: "development",
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
          NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
        }),
      "key_project_mismatch",
    );

    expectConfigError(
      () =>
        readSupabaseServiceConfig({
          NODE_ENV: "development",
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
          NEXT_PUBLIC_SUPABASE_ANON_KEY: DEMO_LOCAL_ANON_JWT,
          SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
        }),
      "key_project_mismatch",
    );

    expectConfigError(
      () =>
        readSupabaseConfig({
          VERCEL: "1",
          VERCEL_ENV: "preview",
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
          NEXT_PUBLIC_SUPABASE_ANON_KEY: DEMO_LOCAL_ANON_JWT,
        }),
      "loopback_forbidden_in_nondev",
    );

    expectConfigError(
      () =>
        readSupabaseConfig({
          VERCEL: "1",
          VERCEL_ENV: "production",
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
          NEXT_PUBLIC_SUPABASE_ANON_KEY: DEMO_LOCAL_ANON_JWT,
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
        }),
      "loopback_forbidden_in_nondev",
    );
  });

  it("rejects spoofed and lookalike domains as well as malformed expected project refs", () => {
    const spoofedUrls = [
      `https://${DEV_REF}.supabase.co.evil.example`,
      `https://${PROD_REF}.${DEV_REF}.supabase.co`,
      `https://db.${DEV_REF}.supabase.co`,
      "http://127.0.0.1.evil.example:54321",
      "http://0.0.0.0:54321",
      "https://localhost.supabase.co",
      `https://localhost@${PROD_REF}.supabase.co`,
      `http://${DEV_REF}.supabase.co`,
      `https://${DEV_REF}.supabase.co:8443`,
      `https://${DEV_REF}.supabase.co/rest/v1`,
      `https://${DEV_REF}.supabase.co?env=dev`,
    ];
    for (const badUrl of spoofedUrls) {
      expectConfigError(
        () =>
          readSupabaseConfig({
            NODE_ENV: "development",
            NEXT_PUBLIC_SUPABASE_URL: badUrl,
            NEXT_PUBLIC_SUPABASE_ANON_KEY: DEV_ANON_JWT,
            SUPABASE_DEV_PROJECT_REF: DEV_REF,
          }),
        "invalid_supabase_url",
      );
    }

    expectConfigError(
      () =>
        readSupabaseConfig({
          NODE_ENV: "development",
          NEXT_PUBLIC_SUPABASE_URL: DEV_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: DEV_ANON_JWT,
          SUPABASE_DEV_PROJECT_REF: DEV_URL,
        }),
      "invalid_project_ref_format",
    );
  });

  it("allows preview with a dedicated non-production database and blocks cross-project or swapped-tier keys", () => {
    expect(
      readSupabaseConfig({
        NODE_ENV: "production",
        VERCEL: "1",
        VERCEL_ENV: "preview",
        NEXT_PUBLIC_SUPABASE_URL: PREVIEW_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: PREVIEW_ANON_JWT,
        SUPABASE_SERVICE_ROLE_KEY: PREVIEW_SERVICE_JWT,
        SUPABASE_PREVIEW_PROJECT_REF: PREVIEW_REF,
        SUPABASE_PROD_PROJECT_REF: PROD_REF,
      }),
    ).toEqual({ url: PREVIEW_URL, anonKey: PREVIEW_ANON_JWT });

    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", PREVIEW_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", PREVIEW_ANON_JWT);
    vi.stubEnv("SUPABASE_PREVIEW_PROJECT_REF", PREVIEW_REF);
    vi.stubEnv("SUPABASE_PROD_PROJECT_REF", PROD_REF);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", OTHER_SERVICE_JWT);
    expectConfigError(() => createServiceClient(), "key_project_mismatch");

    expectConfigError(
      () =>
        readSupabaseConfig({
          VERCEL: "1",
          VERCEL_ENV: "preview",
          NEXT_PUBLIC_SUPABASE_URL: PREVIEW_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: PREVIEW_SERVICE_JWT,
          SUPABASE_PREVIEW_PROJECT_REF: PREVIEW_REF,
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
        }),
      "service_key_in_public_env",
    );

    expectConfigError(
      () =>
        readSupabaseConfig({
          VERCEL: "1",
          VERCEL_ENV: "preview",
          NEXT_PUBLIC_SUPABASE_URL: PREVIEW_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_secret_synthetic_key",
          SUPABASE_PREVIEW_PROJECT_REF: PREVIEW_REF,
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
        }),
      "service_key_in_public_env",
    );

    expectConfigError(
      () =>
        readSupabaseServiceConfig({
          VERCEL: "1",
          VERCEL_ENV: "preview",
          NEXT_PUBLIC_SUPABASE_URL: PREVIEW_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: PREVIEW_ANON_JWT,
          SUPABASE_SERVICE_ROLE_KEY: "sb_publishable_synthetic_key",
          SUPABASE_PREVIEW_PROJECT_REF: PREVIEW_REF,
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
        }),
      "public_key_in_service_env",
    );
  });

  it("supports modern sb_publishable_ and sb_secret_ keys while explicitly reporting their non-verifiable project boundary", () => {
    const report = inspectSupabaseEnvironment({
      VERCEL: "1",
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_SUPABASE_URL: PREVIEW_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_synthetic_preview",
      SUPABASE_SERVICE_ROLE_KEY: "sb_secret_synthetic_preview",
      SUPABASE_PREVIEW_PROJECT_REF: PREVIEW_REF,
      SUPABASE_PROD_PROJECT_REF: PROD_REF,
    });
    expect(report).toEqual({
      ok: true,
      mode: "app",
      environment: "preview",
      targetKind: "hosted",
      anonKeyFormat: "modern_publishable",
      anonKeyProjectVerifiable: false,
      serviceRoleKeyFormat: "modern_secret",
      serviceRoleKeyProjectVerifiable: false,
      notes: ["anon_key_has_no_embedded_project_ref", "service_role_key_has_no_embedded_project_ref"],
    });
  });

  it("allows credential-less sample mode in development, preview, and CI while rejecting partial or missing prod config", () => {
    expect(readSupabaseConfig({})).toBeNull();
    expect(readSupabaseConfig({ VERCEL: "1", VERCEL_ENV: "preview" })).toBeNull();
    expect(readSupabaseConfig({ CI: "true", GITHUB_ACTIONS: "true" })).toBeNull();

    expect(
      readSupabaseServiceConfig({
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: DEV_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: DEV_ANON_JWT,
        SUPABASE_DEV_PROJECT_REF: DEV_REF,
        SUPABASE_PROD_PROJECT_REF: PROD_REF,
        SUPABASE_SERVICE_ROLE_KEY: "",
      }),
    ).toBeNull();

    expectConfigError(
      () => readSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: DEV_URL, SUPABASE_DEV_PROJECT_REF: DEV_REF, SUPABASE_PROD_PROJECT_REF: PROD_REF }),
      "missing_anon_key",
    );
    expectConfigError(() => readSupabaseServiceConfig({ SUPABASE_SERVICE_ROLE_KEY: DEV_SERVICE_JWT }), "missing_supabase_url");
    expectConfigError(() => readSupabaseConfig({ VERCEL: "1", VERCEL_ENV: "production" }), "missing_supabase_url");
    expectConfigError(
      () =>
        readSupabaseServiceConfig({
          VERCEL: "1",
          VERCEL_ENV: "production",
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          NEXT_PUBLIC_SUPABASE_ANON_KEY: PROD_ANON_JWT,
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
        }),
      "missing_service_role_key",
    );
  });

  it("validates CI and local script configurations strictly", () => {
    expect(
      readSupabaseScriptConfig({
        CI: "true",
        GITHUB_ACTIONS: "true",
        GITHUB_EVENT_NAME: "push",
        GITHUB_REF: "refs/heads/main",
        SUPABASE_TARGET_ENV: "production",
        SUPABASE_PROD_PROJECT_REF: PROD_REF,
        NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
        SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
      }),
    ).toEqual({
      url: PROD_URL,
      serviceRoleKey: PROD_SERVICE_JWT,
      environment: "production",
      targetKind: "hosted",
    });

    expectConfigError(
      () =>
        readSupabaseScriptConfig({
          CI: "true",
          GITHUB_ACTIONS: "true",
          GITHUB_EVENT_NAME: "pull_request",
          GITHUB_REF: "refs/heads/main",
          SUPABASE_TARGET_ENV: "production",
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
        }),
      "untrusted_ci_production_context",
    );

    expectConfigError(
      () =>
        readSupabaseScriptConfig({
          CI: "true",
          GITHUB_ACTIONS: "true",
          GITHUB_EVENT_NAME: "workflow_dispatch",
          GITHUB_REF: "refs/heads/feature-branch",
          SUPABASE_TARGET_ENV: "production",
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
        }),
      "untrusted_ci_production_context",
    );

    expectConfigError(
      () =>
        readSupabaseScriptConfig({
          SUPABASE_TARGET_ENV: "production",
          SUPABASE_PROD_PROJECT_REF: PROD_REF,
          NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
          SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
        }),
      "production_write_confirmation_required",
    );

    expect(
      readSupabaseScriptConfig({
        SUPABASE_TARGET_ENV: "production",
        SUPABASE_PROD_PROJECT_REF: PROD_REF,
        SUPABASE_CONFIRM_PROD_WRITE: PROD_REF,
        NEXT_PUBLIC_SUPABASE_URL: PROD_URL,
        SUPABASE_SERVICE_ROLE_KEY: PROD_SERVICE_JWT,
      }).environment,
    ).toBe("production");
  });

  it("never leaks secret values, URLs, or project refs into thrown errors or diagnostic reports", () => {
    const canaries = [
      "canaryrefalpha991122",
      "canaryrefbravo883344",
      "sb_secret_canary_ultra_sensitive_token_778899",
      "sb_publishable_canary_pub_token_112233",
    ];
    const badEnv: SupabaseEnvInput = {
      VERCEL: "1",
      VERCEL_ENV: "preview",
      NEXT_PUBLIC_SUPABASE_URL: `https://${canaries[0]}.supabase.co`,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: canaries[3],
      SUPABASE_SERVICE_ROLE_KEY: canaries[2],
      SUPABASE_PREVIEW_PROJECT_REF: canaries[1],
      SUPABASE_PROD_PROJECT_REF: canaries[0],
    };

    const err = expectConfigError(() => readSupabaseConfig(badEnv), "nonprod_targets_prod_project");
    const report = inspectSupabaseEnvironment(badEnv);
    const serialized = `${err.message} ${JSON.stringify(report)}`;
    for (const canary of canaries) {
      expect(serialized).not.toContain(canary);
    }
  });

  it("blocks triggering production GitHub Actions audio workflow from preview or local dev", async () => {
    const fetchSpy = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("GITHUB_ACTIONS_TOKEN", "syn_token");
    vi.stubEnv("GITHUB_REPOSITORY", "owner/gokaku");

    const result = await dispatchAudioGeneration(["N5-WORD-0001"]);
    expect(result).toEqual({ ok: false, reason: "unconfigured" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
