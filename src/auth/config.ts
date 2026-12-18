export type SupabaseConfig = { url: string; anonKey: string };

export type SupabaseRuntimeEnvironment = "production" | "preview" | "development";

export type SupabaseResolvedEnvironment = SupabaseRuntimeEnvironment | "ci" | "unknown";

export type SupabaseTargetKind = "disabled" | "loopback" | "hosted" | "invalid";

export type SupabaseKeyFormat = "unset" | "jwt" | "modern_publishable" | "modern_secret" | "opaque" | "invalid";

export type SupabaseServiceConfig = {
  url: string;
  serviceRoleKey: string;
  environment: SupabaseRuntimeEnvironment;
  targetKind: "loopback" | "hosted";
};

export type SupabaseEnvInput = {
  NODE_ENV?: string;
  VERCEL?: string;
  VERCEL_ENV?: string;
  CI?: string;
  GITHUB_ACTIONS?: string;
  GITHUB_REF?: string;
  GITHUB_EVENT_NAME?: string;
  GITHUB_WORKFLOW_HEAD_BRANCH?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_PROD_PROJECT_REF?: string;
  SUPABASE_PROJECT_REF?: string;
  SUPABASE_PREVIEW_PROJECT_REF?: string;
  SUPABASE_DEV_PROJECT_REF?: string;
  SUPABASE_TARGET_ENV?: string;
  SUPABASE_CONFIRM_PROD_WRITE?: string;
};

export type SupabaseConfigErrorCode =
  | "browser_context_forbidden"
  | "invalid_runtime_environment"
  | "invalid_target_environment"
  | "environment_conflict"
  | "untrusted_production_runtime"
  | "ci_target_env_required"
  | "untrusted_ci_production_context"
  | "production_write_confirmation_required"
  | "invalid_project_ref_format"
  | "conflicting_prod_project_refs"
  | "nonprod_matches_prod_project_ref"
  | "conflicting_supabase_urls"
  | "missing_supabase_url"
  | "invalid_supabase_url"
  | "loopback_forbidden_in_nondev"
  | "nonprod_targets_prod_project"
  | "missing_expected_project_ref"
  | "missing_prod_project_ref_for_nonprod"
  | "project_ref_mismatch"
  | "missing_anon_key"
  | "invalid_anon_key"
  | "service_key_in_public_env"
  | "missing_service_role_key"
  | "invalid_service_role_key"
  | "public_key_in_service_env"
  | "key_project_mismatch";

const ERROR_MESSAGES: Record<SupabaseConfigErrorCode, string> = {
  browser_context_forbidden:
    "Direct Supabase configuration resolution in browser context is forbidden; use server actions or route handlers.",
  invalid_runtime_environment:
    "VERCEL / VERCEL_ENV is invalid or incomplete; expected VERCEL_ENV to be production, preview, or development.",
  invalid_target_environment:
    "SUPABASE_TARGET_ENV must be production, preview, or development when set.",
  environment_conflict:
    "Runtime environment indicators conflict (for example VERCEL_ENV disagrees with SUPABASE_TARGET_ENV or CI).",
  untrusted_production_runtime:
    "Production database access in app runtime is only permitted inside Vercel Production (VERCEL=1 and VERCEL_ENV=production).",
  ci_target_env_required:
    "CI runs with Supabase credentials must explicitly set SUPABASE_TARGET_ENV to declare the target environment.",
  untrusted_ci_production_context:
    "GitHub Actions jobs targeting production database are restricted to non-pull-request runs on refs/heads/main.",
  production_write_confirmation_required:
    "Local script execution targeting production requires SUPABASE_CONFIRM_PROD_WRITE matching SUPABASE_PROD_PROJECT_REF.",
  invalid_project_ref_format:
    "Expected Supabase project ref variable has invalid format; pass only the lowercase project identifier, not a URL.",
  conflicting_prod_project_refs:
    "SUPABASE_PROD_PROJECT_REF and SUPABASE_PROJECT_REF are both set with different identifiers.",
  nonprod_matches_prod_project_ref:
    "Non-production expected project ref (SUPABASE_PREVIEW_PROJECT_REF or SUPABASE_DEV_PROJECT_REF) must not match the production project ref.",
  conflicting_supabase_urls:
    "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_URL are both set and point to different origins.",
  missing_supabase_url:
    "Supabase target URL is missing while other Supabase configuration is present or required.",
  invalid_supabase_url:
    "Supabase URL must be https://<project-ref>.supabase.co or (in local development only) a strict loopback origin without path, query, or userinfo.",
  loopback_forbidden_in_nondev:
    "Loopback Supabase URLs are only permitted in local development, never in preview or production.",
  nonprod_targets_prod_project:
    "Non-production environment attempted to target the production Supabase project.",
  missing_expected_project_ref:
    "Independent expected project ref is required for remote Supabase targets (SUPABASE_PROD_PROJECT_REF, SUPABASE_PREVIEW_PROJECT_REF, or SUPABASE_DEV_PROJECT_REF).",
  missing_prod_project_ref_for_nonprod:
    "Hosted non-production Supabase targets also require SUPABASE_PROD_PROJECT_REF set to a distinct identifier so two inherited variables cannot silently match production.",
  project_ref_mismatch:
    "Supabase target URL does not match the independent expected project ref for the active environment.",
  missing_anon_key:
    "NEXT_PUBLIC_SUPABASE_ANON_KEY is required when Supabase is enabled in app runtime.",
  invalid_anon_key:
    "NEXT_PUBLIC_SUPABASE_ANON_KEY is malformed or carries an unexpected JWT role.",
  service_key_in_public_env:
    "NEXT_PUBLIC_SUPABASE_ANON_KEY contains a privileged service/secret key, which must never be exposed in a NEXT_PUBLIC_ variable.",
  missing_service_role_key:
    "SUPABASE_SERVICE_ROLE_KEY is required for production service access and CLI scripts.",
  invalid_service_role_key:
    "SUPABASE_SERVICE_ROLE_KEY is malformed.",
  public_key_in_service_env:
    "SUPABASE_SERVICE_ROLE_KEY contains a public/anon key instead of a service-role or secret key.",
  key_project_mismatch:
    "Supabase API key JWT project claim does not match the verified target project (or carries a hosted project claim against local loopback).",
};

export class SupabaseConfigError extends Error {
  readonly code: SupabaseConfigErrorCode;
  readonly environment: SupabaseResolvedEnvironment;

  constructor(code: SupabaseConfigErrorCode, environment: SupabaseResolvedEnvironment) {
    super(`[supabase-config:${code}] (${environment}) ${ERROR_MESSAGES[code]}`);
    this.name = "SupabaseConfigError";
    this.code = code;
    this.environment = environment;
  }
}

export type SupabaseResolutionOptions = {
  isBrowser?: boolean;
};

export type SupabaseValidationMode = "app" | "script";

export type SupabaseEnvironmentReport =
  | {
      ok: true;
      mode: SupabaseValidationMode;
      environment: SupabaseResolvedEnvironment;
      targetKind: "disabled" | "loopback" | "hosted";
      anonKeyFormat: SupabaseKeyFormat;
      anonKeyProjectVerifiable: boolean;
      serviceRoleKeyFormat: SupabaseKeyFormat;
      serviceRoleKeyProjectVerifiable: boolean;
      notes: string[];
    }
  | {
      ok: false;
      mode: SupabaseValidationMode;
      environment: SupabaseResolvedEnvironment;
      code: SupabaseConfigErrorCode;
      message: string;
      targetKind: SupabaseTargetKind;
      anonKeyFormat: SupabaseKeyFormat;
      anonKeyProjectVerifiable: boolean;
      serviceRoleKeyFormat: SupabaseKeyFormat;
      serviceRoleKeyProjectVerifiable: boolean;
      notes: string[];
    };

export const INHERITED_PRODUCTION_TARGET_NOTE = "inherited_production_target_disabled";

const PROJECT_REF_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const BASE64URL_SEGMENT_PATTERN = /^[A-Za-z0-9_-]+$/;
const RESERVED_PROJECT_REFS = new Set(["localhost", "www", "api", "app", "db", "studio"]);
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const RUNTIME_ENVIRONMENTS = new Set<string>(["production", "preview", "development"]);

type ParsedRef = { state: "unset" } | { state: "invalid" } | { state: "valid"; ref: string };

type ParsedTargetUrl =
  | { state: "unset" }
  | { state: "invalid" }
  | { state: "valid"; kind: "loopback"; url: string; projectRef: null }
  | { state: "valid"; kind: "hosted"; url: string; projectRef: string };

type KeyTier = "unset" | "public" | "service" | "other" | "unknown" | "invalid";

type InspectedKey = {
  format: SupabaseKeyFormat;
  tier: KeyTier;
  projectRef: string | null;
  projectRefVerifiable: boolean;
};

function isTruthyFlag(raw?: string): boolean {
  const trimmed = raw?.trim().toLowerCase() ?? "";
  return trimmed !== "" && trimmed !== "0" && trimmed !== "false";
}

function isRuntimeEnvironment(value: string): value is SupabaseRuntimeEnvironment {
  return RUNTIME_ENVIRONMENTS.has(value);
}

function parseProjectRef(raw?: string): ParsedRef {
  const trimmed = raw?.trim() ?? "";
  if (trimmed === "") return { state: "unset" };
  if (trimmed.length < 2 || !PROJECT_REF_PATTERN.test(trimmed) || RESERVED_PROJECT_REFS.has(trimmed)) {
    return { state: "invalid" };
  }
  return { state: "valid", ref: trimmed };
}

function parseSupabaseTargetUrl(raw?: string): ParsedTargetUrl {
  const trimmed = raw?.trim() ?? "";
  if (trimmed === "") return { state: "unset" };
  if (/\s/.test(trimmed) || trimmed.includes("\\")) return { state: "invalid" };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { state: "invalid" };
  }

  if (
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.search !== "" ||
    parsed.hash !== "" ||
    (parsed.pathname !== "/" && parsed.pathname !== "")
  ) {
    return { state: "invalid" };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (LOOPBACK_HOSTS.has(hostname)) {
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return { state: "invalid" };
    return { state: "valid", kind: "loopback", url: parsed.origin, projectRef: null };
  }

  if (parsed.protocol !== "https:" || parsed.port !== "") return { state: "invalid" };
  const labels = hostname.split(".");
  if (labels.length !== 3 || labels[1] !== "supabase" || labels[2] !== "co") {
    return { state: "invalid" };
  }
  const ref = parseProjectRef(labels[0]);
  if (ref.state !== "valid") return { state: "invalid" };
  return { state: "valid", kind: "hosted", url: parsed.origin, projectRef: ref.ref };
}

function parseJwtJsonSegment(segment: string): Record<string, unknown> | null {
  if (!BASE64URL_SEGMENT_PATTERN.test(segment)) return null;
  try {
    const decoded = Buffer.from(segment, "base64url").toString("utf8");
    const parsed: unknown = JSON.parse(decoded);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function inspectSupabaseKey(raw?: string): InspectedKey {
  const trimmed = raw?.trim() ?? "";
  if (trimmed === "") {
    return { format: "unset", tier: "unset", projectRef: null, projectRefVerifiable: false };
  }
  if (/\s/.test(trimmed)) {
    return { format: "invalid", tier: "invalid", projectRef: null, projectRefVerifiable: false };
  }
  if (trimmed.startsWith("sb_publishable_")) {
    if (trimmed.length <= "sb_publishable_".length) {
      return { format: "invalid", tier: "invalid", projectRef: null, projectRefVerifiable: false };
    }
    return { format: "modern_publishable", tier: "public", projectRef: null, projectRefVerifiable: false };
  }
  if (trimmed.startsWith("sb_secret_")) {
    if (trimmed.length <= "sb_secret_".length) {
      return { format: "invalid", tier: "invalid", projectRef: null, projectRefVerifiable: false };
    }
    return { format: "modern_secret", tier: "service", projectRef: null, projectRefVerifiable: false };
  }
  if (trimmed.startsWith("eyJ") || trimmed.includes(".")) {
    const parts = trimmed.split(".");
    if (parts.length !== 3 || !BASE64URL_SEGMENT_PATTERN.test(parts[2])) {
      return { format: "invalid", tier: "invalid", projectRef: null, projectRefVerifiable: false };
    }
    const header = parseJwtJsonSegment(parts[0]);
    const payload = parseJwtJsonSegment(parts[1]);
    if (!header || !payload) {
      return { format: "invalid", tier: "invalid", projectRef: null, projectRefVerifiable: false };
    }
    let tier: KeyTier = "unknown";
    if (payload.role === "anon") tier = "public";
    else if (payload.role === "service_role") tier = "service";
    else if (payload.role !== undefined) tier = "other";

    let projectRef: string | null = null;
    if (payload.ref !== undefined) {
      if (typeof payload.ref !== "string" || payload.ref.trim() === "") {
        return { format: "invalid", tier: "invalid", projectRef: null, projectRefVerifiable: false };
      }
      projectRef = payload.ref.trim();
    }
    return {
      format: "jwt",
      tier,
      projectRef,
      projectRefVerifiable: projectRef !== null,
    };
  }
  return { format: "opaque", tier: "unknown", projectRef: null, projectRefVerifiable: false };
}

export type RuntimePlatformEnv = {
  VERCEL?: string;
  VERCEL_ENV?: string;
  GITHUB_ACTIONS?: string;
  [key: string]: string | undefined;
};

export function isVercelProductionRuntime(env: RuntimePlatformEnv = process.env): boolean {
  return isTruthyFlag(env.VERCEL) && env.VERCEL_ENV?.trim() === "production" && !isTruthyFlag(env.GITHUB_ACTIONS);
}

type ResolvedState =
  | {
      status: "disabled";
      environment: "preview" | "development" | "ci";
      inheritedProductionTarget: boolean;
      anonInfo: InspectedKey;
      serviceInfo: InspectedKey;
    }
  | {
      status: "enabled";
      environment: SupabaseRuntimeEnvironment;
      targetKind: "loopback" | "hosted";
      url: string;
      anonKey: string;
      serviceRoleKey: string;
      anonInfo: InspectedKey;
      serviceInfo: InspectedKey;
    };

function resolveEnvironment(
  env: SupabaseEnvInput,
  mode: SupabaseValidationMode,
  hasAnySupabaseInput: boolean,
  isBrowser: boolean,
): { environment: SupabaseResolvedEnvironment; requiresProdWriteConfirmation: boolean } {
  if (isBrowser) {
    throw new SupabaseConfigError("browser_context_forbidden", "unknown");
  }

  const vercelFlag = isTruthyFlag(env.VERCEL);
  const vercelEnv = env.VERCEL_ENV?.trim() ?? "";
  const targetEnv = env.SUPABASE_TARGET_ENV?.trim() ?? "";
  const inGithubActions = isTruthyFlag(env.GITHUB_ACTIONS);
  const inCi = isTruthyFlag(env.CI) || inGithubActions;

  if (vercelEnv !== "" && !isRuntimeEnvironment(vercelEnv)) {
    throw new SupabaseConfigError("invalid_runtime_environment", "unknown");
  }
  if (vercelFlag && vercelEnv === "") {
    throw new SupabaseConfigError("invalid_runtime_environment", "unknown");
  }
  if (targetEnv !== "" && !isRuntimeEnvironment(targetEnv)) {
    throw new SupabaseConfigError("invalid_target_environment", "unknown");
  }
  if (vercelEnv !== "" && targetEnv !== "" && vercelEnv !== targetEnv) {
    throw new SupabaseConfigError("environment_conflict", vercelEnv);
  }
  if (vercelEnv === "production" && inGithubActions) {
    throw new SupabaseConfigError("environment_conflict", "production");
  }

  if (mode === "app") {
    if (vercelEnv === "production") {
      if (!vercelFlag) throw new SupabaseConfigError("untrusted_production_runtime", "production");
      return { environment: "production", requiresProdWriteConfirmation: false };
    }
    if (targetEnv === "production") {
      throw new SupabaseConfigError("untrusted_production_runtime", "unknown");
    }
    if (vercelEnv === "preview" || targetEnv === "preview") {
      return { environment: "preview", requiresProdWriteConfirmation: false };
    }
    if (vercelEnv === "development") {
      return { environment: "development", requiresProdWriteConfirmation: false };
    }
    if (inCi) {
      if (targetEnv === "development") {
        return { environment: "development", requiresProdWriteConfirmation: false };
      }
      if (!hasAnySupabaseInput && targetEnv === "") {
        return { environment: "ci", requiresProdWriteConfirmation: false };
      }
      throw new SupabaseConfigError("ci_target_env_required", "ci");
    }
    return { environment: "development", requiresProdWriteConfirmation: false };
  }

  if (vercelEnv !== "") {
    if (vercelEnv === "production" && !vercelFlag) {
      throw new SupabaseConfigError("untrusted_production_runtime", "production");
    }
    return {
      environment: vercelEnv,
      requiresProdWriteConfirmation: vercelEnv === "production" && !vercelFlag,
    };
  }

  if (inCi) {
    if (targetEnv === "") {
      throw new SupabaseConfigError("ci_target_env_required", "ci");
    }
    if (targetEnv === "production") {
      if (inGithubActions) {
        const eventName = env.GITHUB_EVENT_NAME?.trim() ?? "";
        const gitRef = env.GITHUB_REF?.trim() ?? "";
        const workflowHeadBranch = env.GITHUB_WORKFLOW_HEAD_BRANCH?.trim() ?? "";
        if (
          eventName === "pull_request" ||
          eventName === "pull_request_target" ||
          gitRef !== "refs/heads/main" ||
          (eventName === "workflow_run" && workflowHeadBranch !== "" && workflowHeadBranch !== "main")
        ) {
          throw new SupabaseConfigError("untrusted_ci_production_context", "production");
        }
        return { environment: "production", requiresProdWriteConfirmation: false };
      }
      return { environment: "production", requiresProdWriteConfirmation: true };
    }
    return { environment: targetEnv, requiresProdWriteConfirmation: false };
  }

  if (targetEnv === "production") {
    return { environment: "production", requiresProdWriteConfirmation: true };
  }
  if (targetEnv === "preview") {
    return { environment: "preview", requiresProdWriteConfirmation: false };
  }
  return { environment: "development", requiresProdWriteConfirmation: false };
}

function resolveSupabaseState(
  env: SupabaseEnvInput,
  mode: SupabaseValidationMode,
  requireServiceRole: boolean,
  options?: SupabaseResolutionOptions,
): ResolvedState {
  const isBrowser = options?.isBrowser ?? typeof window !== "undefined";
  const publicUrlRaw = env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const serverUrlRaw = env.SUPABASE_URL?.trim() ?? "";
  const anonKeyRaw = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";
  const serviceRoleKeyRaw = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";

  const hasCredentialsOrUrls =
    publicUrlRaw !== "" || serverUrlRaw !== "" || anonKeyRaw !== "" || serviceRoleKeyRaw !== "";
  const hasNonProdExpectedRef =
    (env.SUPABASE_PREVIEW_PROJECT_REF?.trim() ?? "") !== "" ||
    (env.SUPABASE_DEV_PROJECT_REF?.trim() ?? "") !== "";

  const { environment, requiresProdWriteConfirmation } = resolveEnvironment(
    env,
    mode,
    hasCredentialsOrUrls || hasNonProdExpectedRef,
    isBrowser,
  );

  const prodRefDirect = parseProjectRef(env.SUPABASE_PROD_PROJECT_REF);
  const prodRefLegacy = parseProjectRef(env.SUPABASE_PROJECT_REF);
  const previewRef = parseProjectRef(env.SUPABASE_PREVIEW_PROJECT_REF);
  const devRef = parseProjectRef(env.SUPABASE_DEV_PROJECT_REF);

  if (
    prodRefDirect.state === "invalid" ||
    prodRefLegacy.state === "invalid" ||
    previewRef.state === "invalid" ||
    devRef.state === "invalid"
  ) {
    throw new SupabaseConfigError("invalid_project_ref_format", environment);
  }

  if (
    prodRefDirect.state === "valid" &&
    prodRefLegacy.state === "valid" &&
    prodRefDirect.ref !== prodRefLegacy.ref
  ) {
    throw new SupabaseConfigError("conflicting_prod_project_refs", environment);
  }

  const knownProdRef =
    prodRefDirect.state === "valid"
      ? prodRefDirect.ref
      : prodRefLegacy.state === "valid"
        ? prodRefLegacy.ref
        : null;

  if (knownProdRef !== null) {
    if (previewRef.state === "valid" && previewRef.ref === knownProdRef) {
      throw new SupabaseConfigError("nonprod_matches_prod_project_ref", environment);
    }
    if (devRef.state === "valid" && devRef.ref === knownProdRef) {
      throw new SupabaseConfigError("nonprod_matches_prod_project_ref", environment);
    }
  }

  const anonInfo = inspectSupabaseKey(anonKeyRaw);
  const serviceInfo = inspectSupabaseKey(serviceRoleKeyRaw);

  if (mode === "app" && environment !== "production") {
    const activeExpected =
      environment === "preview"
        ? previewRef
        : environment === "development"
          ? devRef
          : ({ state: "unset" } as const);
    if (!hasCredentialsOrUrls && activeExpected.state === "unset") {
      return {
        status: "disabled",
        environment: environment as "preview" | "development" | "ci",
        inheritedProductionTarget: false,
        anonInfo,
        serviceInfo,
      };
    }
  }

  if (environment === "ci" || environment === "unknown") {
    throw new SupabaseConfigError("ci_target_env_required", environment);
  }

  if (requiresProdWriteConfirmation) {
    if (!knownProdRef) {
      throw new SupabaseConfigError("missing_expected_project_ref", environment);
    }
    const confirmation = env.SUPABASE_CONFIRM_PROD_WRITE?.trim() ?? "";
    if (confirmation !== knownProdRef) {
      throw new SupabaseConfigError("production_write_confirmation_required", environment);
    }
  }

  const parsedPublicUrl = parseSupabaseTargetUrl(publicUrlRaw);
  const parsedServerUrl = parseSupabaseTargetUrl(serverUrlRaw);

  if (parsedPublicUrl.state === "invalid" || parsedServerUrl.state === "invalid") {
    throw new SupabaseConfigError("invalid_supabase_url", environment);
  }
  if (
    parsedPublicUrl.state === "valid" &&
    parsedServerUrl.state === "valid" &&
    parsedPublicUrl.url !== parsedServerUrl.url
  ) {
    throw new SupabaseConfigError("conflicting_supabase_urls", environment);
  }

  const target =
    mode === "app"
      ? parsedPublicUrl
      : parsedPublicUrl.state === "valid"
        ? parsedPublicUrl
        : parsedServerUrl;

  if (target.state !== "valid") {
    throw new SupabaseConfigError("missing_supabase_url", environment);
  }

  const inheritedProductionTarget =
    mode === "app" &&
    environment === "preview" &&
    isTruthyFlag(env.VERCEL) &&
    previewRef.state === "unset" &&
    knownProdRef !== null &&
    target.projectRef === knownProdRef;

  if (environment === "production") {
    if (target.kind === "loopback") {
      throw new SupabaseConfigError("loopback_forbidden_in_nondev", environment);
    }
    if (!knownProdRef) {
      throw new SupabaseConfigError("missing_expected_project_ref", environment);
    }
    if (target.projectRef !== knownProdRef) {
      throw new SupabaseConfigError("project_ref_mismatch", environment);
    }
  } else if (environment === "preview" && !inheritedProductionTarget) {
    if (target.kind === "loopback") {
      throw new SupabaseConfigError("loopback_forbidden_in_nondev", environment);
    }
    if (knownProdRef && target.projectRef === knownProdRef) {
      throw new SupabaseConfigError("nonprod_targets_prod_project", environment);
    }
    if (previewRef.state !== "valid") {
      throw new SupabaseConfigError("missing_expected_project_ref", environment);
    }
    if (!knownProdRef) {
      throw new SupabaseConfigError("missing_prod_project_ref_for_nonprod", environment);
    }
    if (target.projectRef !== previewRef.ref) {
      throw new SupabaseConfigError("project_ref_mismatch", environment);
    }
  } else if (environment === "development") {
    if (target.kind === "loopback") {
      if (devRef.state === "valid") {
        throw new SupabaseConfigError("project_ref_mismatch", environment);
      }
    } else {
      if (knownProdRef && target.projectRef === knownProdRef) {
        throw new SupabaseConfigError("nonprod_targets_prod_project", environment);
      }
      if (devRef.state !== "valid") {
        throw new SupabaseConfigError("missing_expected_project_ref", environment);
      }
      if (!knownProdRef) {
        throw new SupabaseConfigError("missing_prod_project_ref_for_nonprod", environment);
      }
      if (target.projectRef !== devRef.ref) {
        throw new SupabaseConfigError("project_ref_mismatch", environment);
      }
    }
  }

  if (mode === "app" && anonInfo.format === "unset") {
    throw new SupabaseConfigError("missing_anon_key", environment);
  }

  if (anonInfo.format !== "unset") {
    if (anonInfo.format === "invalid") {
      throw new SupabaseConfigError("invalid_anon_key", environment);
    }
    if (anonInfo.tier === "service") {
      throw new SupabaseConfigError("service_key_in_public_env", environment);
    }
    if (anonInfo.tier === "other") {
      throw new SupabaseConfigError("invalid_anon_key", environment);
    }
    if (anonInfo.projectRef !== null) {
      if (knownProdRef && environment !== "production" && !inheritedProductionTarget && anonInfo.projectRef === knownProdRef) {
        throw new SupabaseConfigError("nonprod_targets_prod_project", environment);
      }
      if (target.kind === "loopback" || target.projectRef !== anonInfo.projectRef) {
        throw new SupabaseConfigError("key_project_mismatch", environment);
      }
    }
  }

  if ((mode === "script" || requireServiceRole) && serviceInfo.format === "unset") {
    throw new SupabaseConfigError("missing_service_role_key", environment);
  }

  if (serviceInfo.format !== "unset") {
    if (serviceInfo.format === "invalid") {
      throw new SupabaseConfigError("invalid_service_role_key", environment);
    }
    if (serviceInfo.tier === "public" || serviceInfo.tier === "other") {
      throw new SupabaseConfigError("public_key_in_service_env", environment);
    }
    if (serviceInfo.projectRef !== null) {
      if (knownProdRef && environment !== "production" && !inheritedProductionTarget && serviceInfo.projectRef === knownProdRef) {
        throw new SupabaseConfigError("nonprod_targets_prod_project", environment);
      }
      if (target.kind === "loopback" || target.projectRef !== serviceInfo.projectRef) {
        throw new SupabaseConfigError("key_project_mismatch", environment);
      }
    }
    if (
      anonInfo.projectRef !== null &&
      serviceInfo.projectRef !== null &&
      anonInfo.projectRef !== serviceInfo.projectRef
    ) {
      throw new SupabaseConfigError("key_project_mismatch", environment);
    }
  }

  if (inheritedProductionTarget) {
    return { status: "disabled", environment: "preview", inheritedProductionTarget, anonInfo, serviceInfo };
  }

  return {
    status: "enabled",
    environment,
    targetKind: target.kind,
    url: target.url,
    anonKey: anonKeyRaw,
    serviceRoleKey: serviceRoleKeyRaw,
    anonInfo,
    serviceInfo,
  };
}

function currentProcessSupabaseEnv(): SupabaseEnvInput {
  return {
    NODE_ENV: process.env.NODE_ENV,
    VERCEL: process.env.VERCEL,
    VERCEL_ENV: process.env.VERCEL_ENV,
    CI: process.env.CI,
    GITHUB_ACTIONS: process.env.GITHUB_ACTIONS,
    GITHUB_REF: process.env.GITHUB_REF,
    GITHUB_EVENT_NAME: process.env.GITHUB_EVENT_NAME,
    GITHUB_WORKFLOW_HEAD_BRANCH: process.env.GITHUB_WORKFLOW_HEAD_BRANCH,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_URL: process.env.SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    SUPABASE_PROD_PROJECT_REF: process.env.SUPABASE_PROD_PROJECT_REF,
    SUPABASE_PROJECT_REF: process.env.SUPABASE_PROJECT_REF,
    SUPABASE_PREVIEW_PROJECT_REF: process.env.SUPABASE_PREVIEW_PROJECT_REF,
    SUPABASE_DEV_PROJECT_REF: process.env.SUPABASE_DEV_PROJECT_REF,
    SUPABASE_TARGET_ENV: process.env.SUPABASE_TARGET_ENV,
    SUPABASE_CONFIRM_PROD_WRITE: process.env.SUPABASE_CONFIRM_PROD_WRITE,
  };
}

export function readSupabaseConfig(
  env: SupabaseEnvInput,
  options?: SupabaseResolutionOptions,
): SupabaseConfig | null {
  const resolved = resolveSupabaseState(env, "app", false, options);
  if (resolved.status === "disabled") return null;
  return { url: resolved.url, anonKey: resolved.anonKey };
}

export function supabaseConfig(): SupabaseConfig | null {
  return readSupabaseConfig(currentProcessSupabaseEnv());
}

export function readSupabaseServiceConfig(
  env: SupabaseEnvInput,
  options?: SupabaseResolutionOptions,
): SupabaseServiceConfig | null {
  const isProd = isVercelProductionRuntime(env);
  const resolved = resolveSupabaseState(env, "app", isProd, options);
  if (resolved.status === "disabled" || resolved.serviceRoleKey === "") return null;
  return {
    url: resolved.url,
    serviceRoleKey: resolved.serviceRoleKey,
    environment: resolved.environment,
    targetKind: resolved.targetKind,
  };
}

export function supabaseServiceConfig(): SupabaseServiceConfig | null {
  return readSupabaseServiceConfig(currentProcessSupabaseEnv());
}

export function readSupabaseScriptConfig(
  env: SupabaseEnvInput,
  options?: SupabaseResolutionOptions,
): SupabaseServiceConfig {
  const resolved = resolveSupabaseState(env, "script", true, options);
  if (resolved.status === "disabled") {
    throw new SupabaseConfigError("missing_supabase_url", resolved.environment);
  }
  return {
    url: resolved.url,
    serviceRoleKey: resolved.serviceRoleKey,
    environment: resolved.environment,
    targetKind: resolved.targetKind,
  };
}

export function supabaseScriptConfig(): SupabaseServiceConfig {
  return readSupabaseScriptConfig(currentProcessSupabaseEnv());
}

function buildKeyNotes(anonInfo: InspectedKey, serviceInfo: InspectedKey): string[] {
  const notes: string[] = [];
  if (
    anonInfo.format === "modern_publishable" ||
    anonInfo.format === "opaque" ||
    (anonInfo.format === "jwt" && !anonInfo.projectRefVerifiable)
  ) {
    notes.push("anon_key_has_no_embedded_project_ref");
  }
  if (
    serviceInfo.format === "modern_secret" ||
    serviceInfo.format === "opaque" ||
    (serviceInfo.format === "jwt" && !serviceInfo.projectRefVerifiable)
  ) {
    notes.push("service_role_key_has_no_embedded_project_ref");
  }
  return notes;
}

function chooseInspectionMode(env: SupabaseEnvInput, requested: "auto" | SupabaseValidationMode): SupabaseValidationMode {
  if (requested !== "auto") return requested;
  const hasAnonKey = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "") !== "";
  const hasServiceKey = (env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "") !== "";
  const hasVercelEnv = (env.VERCEL_ENV?.trim() ?? "") !== "";
  const hasTargetEnv = (env.SUPABASE_TARGET_ENV?.trim() ?? "") !== "";
  if (!hasVercelEnv && hasTargetEnv && !hasAnonKey && hasServiceKey) {
    return "script";
  }
  return "app";
}

export function inspectSupabaseEnvironment(
  env: SupabaseEnvInput = currentProcessSupabaseEnv(),
  requestedMode: "auto" | SupabaseValidationMode = "auto",
  options?: SupabaseResolutionOptions,
): SupabaseEnvironmentReport {
  const mode = chooseInspectionMode(env, requestedMode);
  const anonInfo = inspectSupabaseKey(env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const serviceInfo = inspectSupabaseKey(env.SUPABASE_SERVICE_ROLE_KEY);
  const notes = buildKeyNotes(anonInfo, serviceInfo);
  const rawUrl = (env.NEXT_PUBLIC_SUPABASE_URL?.trim() || env.SUPABASE_URL?.trim()) ?? "";
  const parsedUrl = parseSupabaseTargetUrl(rawUrl);
  const fallbackTargetKind: SupabaseTargetKind =
    parsedUrl.state === "unset" ? "disabled" : parsedUrl.state === "invalid" ? "invalid" : parsedUrl.kind;

  try {
    const requireService = mode === "script" || isVercelProductionRuntime(env);
    const resolved = resolveSupabaseState(env, mode, requireService, options);
    if (resolved.status === "disabled" && resolved.inheritedProductionTarget) {
      notes.push(INHERITED_PRODUCTION_TARGET_NOTE);
    }
    return {
      ok: true,
      mode,
      environment: resolved.environment,
      targetKind: resolved.status === "disabled" ? "disabled" : resolved.targetKind,
      anonKeyFormat: anonInfo.format,
      anonKeyProjectVerifiable: anonInfo.projectRefVerifiable,
      serviceRoleKeyFormat: serviceInfo.format,
      serviceRoleKeyProjectVerifiable: serviceInfo.projectRefVerifiable,
      notes,
    };
  } catch (error) {
    if (error instanceof SupabaseConfigError) {
      return {
        ok: false,
        mode,
        environment: error.environment,
        code: error.code,
        message: error.message,
        targetKind: fallbackTargetKind,
        anonKeyFormat: anonInfo.format,
        anonKeyProjectVerifiable: anonInfo.projectRefVerifiable,
        serviceRoleKeyFormat: serviceInfo.format,
        serviceRoleKeyProjectVerifiable: serviceInfo.projectRefVerifiable,
        notes,
      };
    }
    throw error;
  }
}
