import type { PostHog } from "posthog-js";
import { POSTHOG_PROXY_PATH, cleanProperties, posthogHosts, posthogKey, posthogRegion, type EventProperties } from "./posthog";

const MAX_PENDING = 50;

let client: PostHog | null = null;
let loading = false;
let pending: { event: string; properties: EventProperties }[] = [];

function analyticsEnv() {
  return {
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_REGION: process.env.NEXT_PUBLIC_POSTHOG_REGION,
  };
}

export function analyticsEnabled(): boolean {
  return posthogKey(analyticsEnv()) !== null;
}

export function startAnalytics(): void {
  const env = analyticsEnv();
  const key = posthogKey(env);
  if (!key || loading || typeof window === "undefined") return;
  loading = true;
  void import("posthog-js")
    .then(({ default: posthog }) => {
      posthog.init(key, {
        api_host: POSTHOG_PROXY_PATH,
        ui_host: posthogHosts(posthogRegion(env)).ui,
        cookieless_mode: "always",
        person_profiles: "identified_only",
        capture_pageview: "history_change",
        capture_pageleave: true,
        autocapture: false,
        disable_session_recording: true,
        disable_surveys: true,
      });
      client = posthog;
      for (const item of pending) posthog.capture(item.event, cleanProperties(item.properties));
      pending = [];
    })
    .catch(() => {
      pending = [];
    });
}

export function track(event: string, properties: EventProperties = {}): void {
  if (!analyticsEnabled()) return;
  if (client) {
    client.capture(event, cleanProperties(properties));
    return;
  }
  if (pending.length < MAX_PENDING) pending.push({ event, properties });
}
