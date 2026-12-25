export type PostStatus = "posting" | "published" | "failed";

export type StoredAccount = { id: string; token: string; sealed: string };

export type AccessResult = { ok: true; accessToken: string } | { ok: false; revoked: boolean };

export type SendResult = { ok: true; externalId: string } | { ok: false; confirmed: boolean; reason: string };

export type SendVideo = (access: { accountId: string; accessToken: string }) => Promise<SendResult>;

export type DayPost = { questionId: string; prepare: () => Promise<SendVideo | null> };

export type AccountPorts = {
  loadAccount: () => Promise<{ kind: "none" } | { kind: "reconnect" } | { kind: "ready"; account: StoredAccount }>;
  markReconnect: () => Promise<void>;
  claim: (questionId: string) => Promise<PostStatus | "claimed">;
  finish: (outcome: { status: PostStatus; externalId?: string; reason?: string }) => Promise<void>;
};

export type PublishPorts = AccountPorts & {
  authorize: (account: StoredAccount) => Promise<AccessResult>;
  loadDay: () => Promise<DayPost | null>;
};

export type PublishResult =
  | { status: "not_connected" | "already_published" }
  | { status: "published"; externalId: string }
  | { status: "needs_reconnect" | "token_failed" | "no_video" | "unconfirmed" }
  | { status: "failed"; reason: string };

export type DayResult = PublishResult | { status: "not_configured" } | { status: "unavailable" };

export type AccountActionStatus = DayResult["status"] | "disconnected";

const HEALTHY: readonly DayResult["status"][] = ["published", "already_published", "not_connected", "not_configured"];

export function isHealthy(result: DayResult): boolean {
  return HEALTHY.includes(result.status);
}

export async function publishDay(ports: PublishPorts): Promise<PublishResult> {
  const stored = await ports.loadAccount();
  if (stored.kind === "none") return { status: "not_connected" };
  if (stored.kind === "reconnect") {
    await ports.markReconnect();
    return { status: "needs_reconnect" };
  }
  const access = await ports.authorize(stored.account);
  if (!access.ok) {
    if (!access.revoked) return { status: "token_failed" };
    await ports.markReconnect();
    return { status: "needs_reconnect" };
  }
  const day = await ports.loadDay();
  const send = await day?.prepare();
  if (!day || !send) return { status: "no_video" };
  const claim = await ports.claim(day.questionId);
  if (claim === "published") return { status: "already_published" };
  if (claim !== "claimed") return { status: "unconfirmed" };
  const sent = await send({ accountId: stored.account.id, accessToken: access.accessToken });
  const recorded = await ports
    .finish(
      sent.ok
        ? { status: "published", externalId: sent.externalId }
        : { status: sent.confirmed ? "failed" : "posting", reason: sent.reason },
    )
    .then(
      () => true,
      () => false,
    );
  if (!recorded) return { status: "unconfirmed" };
  if (sent.ok) return { status: "published", externalId: sent.externalId };
  return sent.confirmed ? { status: "failed", reason: sent.reason } : { status: "unconfirmed" };
}
