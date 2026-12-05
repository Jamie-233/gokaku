import { AwsClient } from "aws4fetch";

export type R2SignConfig = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
};

export function readR2SignConfig(env: Record<string, string | undefined> = process.env): R2SignConfig | null {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) return null;
  return {
    accountId: R2_ACCOUNT_ID,
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    bucket: R2_BUCKET,
  };
}

function objectUrl(config: R2SignConfig, key: string): string {
  const encodedKey = key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucket}/${encodedKey}`;
}

export type SignedGet = { signedAt: Date; expiresSeconds: number; cacheControl: string };

const MAX_PRESIGN_SECONDS = 7 * 24 * 3600;

function amzDate(date: Date): string {
  return date.toISOString().replace(/[:-]|\.\d{3}/g, "");
}

export async function signR2GetUrl(
  key: string,
  { signedAt, expiresSeconds, cacheControl }: SignedGet,
  config: R2SignConfig | null = readR2SignConfig(),
): Promise<string | null> {
  if (!config) return null;
  const ttl = Math.max(30, Math.min(MAX_PRESIGN_SECONDS, Math.floor(expiresSeconds)));
  const url = new URL(objectUrl(config, key));
  url.searchParams.set("X-Amz-Expires", String(ttl));
  url.searchParams.set("response-cache-control", cacheControl);
  const signed = await createClient(config).sign(new Request(url.toString(), { method: "GET" }), {
    aws: { signQuery: true, datetime: amzDate(signedAt) },
  });
  return signed.url;
}

function createClient(config: R2SignConfig): AwsClient {
  return new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    service: "s3",
    region: "auto",
  });
}

export type R2Metadata = Readonly<Record<string, string>>;

const METADATA_HEADER_PREFIX = "x-amz-meta-";

export async function uploadR2Object(
  key: string,
  body: Uint8Array,
  contentType: string,
  metadata: R2Metadata = {},
  config: R2SignConfig | null = readR2SignConfig(),
): Promise<{ ok: true } | { ok: false; reason: "unconfigured" | "failed" }> {
  if (!config) return { ok: false, reason: "unconfigured" };
  const headers: Record<string, string> = { "Content-Type": contentType };
  for (const [name, value] of Object.entries(metadata)) headers[`${METADATA_HEADER_PREFIX}${name}`] = value;
  const response = await createClient(config).fetch(objectUrl(config, key), {
    method: "PUT",
    headers,
    body: Buffer.from(body),
  });
  return response.ok ? { ok: true } : { ok: false, reason: "failed" };
}

export async function readR2Metadata(key: string, config: R2SignConfig): Promise<R2Metadata | null> {
  const response = await createClient(config).fetch(objectUrl(config, key), { method: "HEAD" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`R2 HEAD ${key} failed with status ${response.status}`);
  const metadata: Record<string, string> = {};
  response.headers.forEach((value, name) => {
    if (name.toLowerCase().startsWith(METADATA_HEADER_PREFIX)) metadata[name.toLowerCase().slice(METADATA_HEADER_PREFIX.length)] = value;
  });
  return metadata;
}
