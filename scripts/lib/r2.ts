import { AwsClient } from "aws4fetch";
import type { AssetStore } from "../../src/content/validate.ts";

export type R2Config = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };

export function readR2Config(env: NodeJS.ProcessEnv): R2Config | null {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) return null;
  return { accountId: R2_ACCOUNT_ID, accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, bucket: R2_BUCKET };
}

export function createR2AssetStore(config: R2Config): AssetStore {
  const client = new AwsClient({
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    service: "s3",
    region: "auto",
  });
  const baseUrl = `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucket}`;
  return {
    async exists(key) {
      const response = await client.fetch(`${baseUrl}/${encodeURIComponent(key)}`, { method: "HEAD" });
      if (response.status === 404) return false;
      if (!response.ok) throw new Error(`R2 HEAD ${key} failed with status ${response.status}`);
      return true;
    },
  };
}
