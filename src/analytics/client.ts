import type { PostHog } from "posthog-js";
import { POSTHOG_PROXY_PATH, cleanProperties, posthogHosts, posthogKey, posthogRegion, type EventProperties } from "./posthog";

const MAX_PENDING = 50;
export const ANALYTICS_OPT_OUT_KEY = "gk_analytics_off";

let client: PostHog | null = null;
let loading = false;
let pending: { event: string; properties: EventProperties }[] = [];

function analyticsEnv() {
  return {
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_REGION: process.env.NEXT_PUBLIC_POSTHOG_REGION,
  };
}

function optedOut(): boolean {
  try {
    return window.localStorage.getItem(ANALYTICS_OPT_OUT_KEY) === "1";
  } catch {
    return false;
  }
}

export function analyticsEnabled(): boolean {
  return typeof window !== "undefined" && posthogKey(analyticsEnv()) !== null && !optedOut();
}

export function excludeThisBrowser(): void {
  try {
    window.localStorage.setItem(ANALYTICS_OPT_OUT_KEY, "1");
  } catch {
    return;
  }
  pending = [];
  client?.opt_out_capturing();
}

export function reportDiagnosticFinish(locale: string): void {
  if (optedOut()) return;
  const campaign = new URLSearchParams(window.location.search).get("utm_campaign");
  void fetch("/api/diagnostic/finish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ locale, campaign }),
    keepalive: true,
  }).catch(() => undefined);
}

export function startAnalytics(): void {
  const env = analyticsEnv();
  const key = posthogKey(env);
  if (!key || loading || !analyticsEnabled()) return;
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
