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

export async function signR2GetUrl(
  key: string,
  expiresSeconds = 300,
  config: R2SignConfig | null = readR2SignConfig(),
): Promise<string | null> {
  if (!config) return null;
  const ttl = Math.max(30, Math.min(3600, Math.floor(expiresSeconds)));
  const client = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    service: "s3",
    region: "auto",
  });
  const encodedKey = key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const url = new URL(`https://${config.accountId}.r2.cloudflarestorage.com/${config.bucket}/${encodedKey}`);
  url.searchParams.set("X-Amz-Expires", String(ttl));
  const signed = await client.sign(new Request(url.toString(), { method: "GET" }), {
    aws: { signQuery: true },
  });
  return signed.url;
}
