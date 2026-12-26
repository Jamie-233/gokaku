"use client";

import { useSyncExternalStore } from "react";
import { sessionUserId } from "@/auth/sessionCookie";
import { mergeDailyTaskRecord, sanitizeDailyTaskRecord } from "@/study/dailyTask";
import { mergeSrsMaps, type SrsMap } from "@/study/srs";
import { mergeProgress, parseProgress } from "./progress";

export type LocalOwner = string | null | undefined;

const RECORD_PREFIX = "gokaku:records:v1:";
const LAST_OWNER_KEY = "gokaku:records-owner:v1";
const CHANGE_EVENT = "gokaku:records-change";
const UNLABELLED_KEY =
  /^gokaku:(?:progress:v1|study:(?:srs:)?(?:vocab|grammar)|study:(?:plan|diagnostic|diagnostic:draft|diagnostic:recent|diagnostic:pretest):n[1-5]|mock-draft:v1:.+)$/;
const GUEST_KEY = /^(gokaku:.+?:v\d+):guest:(.+)$/;
const ACCOUNT_KEY = /^gokaku:(?:synced:v\d+|.+?:v\d+:user):([^:]+)/;

type Fields = Record<string, unknown>;
type Merge = (incoming: unknown, own: unknown) => unknown;

const laterBy = (field: string): Merge => (incoming, own) =>
  Number((incoming as Fields)[field]) > Number((own as Fields)[field]) ? incoming : own;

const MERGES: readonly (readonly [RegExp, Merge])[] = [
  [/:progress:v1$/, (incoming, own) => mergeProgress(parseProgress(incoming), parseProgress(own))],
  [/:study:(?:vocab|grammar)$/, (incoming, own) => ({ ...(own as Fields), ...(incoming as Fields) })],
  [/:study:srs:(?:vocab|grammar)$/, (incoming, own) => mergeSrsMaps(incoming as SrsMap, own as SrsMap)],
  [/:study:diagnostic:n[1-5]$/, laterBy("completedAt")],
  [/:study:diagnostic:draft:n[1-5]$/, laterBy("startedAt")],
  [/^gokaku:mastered:/, (incoming, own) => [...new Set([...(own as string[]), ...(incoming as string[])])]],
  [
    /^gokaku:study:daily:/,
    (incoming, own) => mergeDailyTaskRecord(sanitizeDailyTaskRecord(incoming), sanitizeDailyTaskRecord(own)) ?? own,
  ],
];

let pageOwner: LocalOwner = null;
let ownerRead = false;
let settled = false;
let claimedOwner: string | null = null;

function cookieOwner(): LocalOwner {
  try {
    return sessionUserId(document.cookie);
  } catch {
    return null;
  }
}

export function localOwner(): LocalOwner {
  if (!ownerRead && typeof document !== "undefined") {
    pageOwner = cookieOwner();
    ownerRead = true;
  }
  return pageOwner;
}

export function ownerChangedElsewhere(): boolean {
  return cookieOwner() !== localOwner();
}

function ownerLabel(owner: LocalOwner): string {
  if (owner === undefined) return "unidentified";
  return owner === null ? "guest" : `user:${owner}`;
}

export function recordKey(name: string, owner: LocalOwner): string {
  return `${RECORD_PREFIX}${ownerLabel(owner)}:${name.slice("gokaku:".length)}`;
}

export function localSetting(key: string, persistent = true) {
  let persisted: string | null = null;
  let current: string | null = null;
  let readable = persistent;

  return {
    read() {
      if (!persistent) return current;
      try {
        const raw = window.localStorage.getItem(key);
        if (raw !== persisted) current = raw;
        persisted = raw;
        readable = true;
      } catch {
        readable = false;
      }
      return current;
    },
    write(value: string | null) {
      current = value;
      if (!readable) return false;
      try {
        if (value === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, value);
        persisted = value;
        return true;
      } catch {
        return false;
      }
    },
  };
}

const records = new Map<string, ReturnType<typeof localSetting>>();

function recordSetting(name: string, owner: LocalOwner) {
  const key = recordKey(name, owner);
  const known = records.get(key);
  if (known) return known;
  const setting = localSetting(key, owner !== undefined);
  records.set(key, setting);
  return setting;
}

export function readRecord(name: string, owner: LocalOwner = localOwner()): string | null {
  return recordSetting(name, owner).read();
}

export function writeRecord(name: string, value: string | null, owner: LocalOwner = localOwner()): boolean {
  if (owner !== localOwner()) settled = false;
  const saved = recordSetting(name, owner).write(value);
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return saved;
}

export function parsedRecord<T>(parse: (value: unknown) => T, empty: T) {
  const cache = new Map<string, { raw: string | null; parsed: T }>();
  return (name: string, owner: LocalOwner = localOwner()): T => {
    const key = recordKey(name, owner);
    const raw = readRecord(name, owner);
    const known = cache.get(key);
    if (known && known.raw === raw) return known.parsed;
    let parsed = empty;
    try {
      if (raw !== null) parsed = parse(JSON.parse(raw));
    } catch {
      parsed = empty;
    }
    cache.set(key, { raw, parsed });
    return parsed;
  };
}

function storedKeys(): string[] {
  const { localStorage } = window;
  return Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(
    (key): key is string => key !== null,
  );
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function mergedValue(key: string, incoming: string, own: string): string {
  const merge = MERGES.find(([pattern]) => pattern.test(key))?.[1];
  if (!merge) return own;
  const incomingValue = parseJson(incoming);
  const ownValue = parseJson(own);
  if (ownValue === null) return incoming;
  if (incomingValue === null) return own;
  try {
    return JSON.stringify(merge(incomingValue, ownValue));
  } catch {
    return own;
  }
}

function moveRecord(from: string, to: string): boolean {
  const { localStorage } = window;
  const incoming = localStorage.getItem(from);
  if (incoming === null) return false;
  const own = localStorage.getItem(to);
  const value = own === null ? incoming : mergedValue(to, incoming, own);
  try {
    localStorage.setItem(to, value);
  } catch {
    localStorage.removeItem(from);
    try {
      localStorage.setItem(to, value);
    } catch {
      localStorage.setItem(from, incoming);
      return false;
    }
  }
  localStorage.removeItem(from);
  return true;
}

function labelRecords(): boolean {
  const keys = storedKeys();
  const unlabelled = keys.filter((key) => UNLABELLED_KEY.test(key));
  const accounts = new Set(keys.flatMap((key) => ACCOUNT_KEY.exec(key)?.[1] ?? []));
  if (unlabelled.length === 0 || accounts.size > 1) return false;
  const [owner = null] = accounts;
  return unlabelled.map((key) => moveRecord(key, recordKey(key, owner))).includes(true);
}

function claimGuestRecords(owner: string): boolean {
  return storedKeys()
    .flatMap((key) => {
      const guest = GUEST_KEY.exec(key);
      return guest ? [moveRecord(key, `${guest[1]}:user:${owner}:${guest[2]}`)] : [];
    })
    .includes(true);
}

function announceChange() {
  window.dispatchEvent(new StorageEvent("storage"));
}

export function settleLocalRecords(): void {
  if (settled || typeof document === "undefined") return;
  const owner = localOwner();
  try {
    const labelled = labelRecords();
    const claimed = owner ? claimGuestRecords(owner) : false;
    settled = true;
    if (owner && claimed) claimedOwner = owner;
    if (labelled || claimed) announceChange();
  } catch {
    return;
  }
}

export function takeClaimedOwner(): string | null {
  const owner = claimedOwner;
  claimedOwner = null;
  return owner;
}

export function refreshLocalOwner(): void {
  const previous = localOwner();
  const owner = cookieOwner();
  if (owner !== previous) {
    pageOwner = owner;
    settled = false;
  }
  settleLocalRecords();
  const lastOwner = localSetting(LAST_OWNER_KEY);
  const label = ownerLabel(owner);
  if ((lastOwner.read() ?? ownerLabel(null)) !== label) lastOwner.write(label);
  if (owner !== previous) announceChange();
}

export function accountHoldsRecord(name: string): boolean {
  const suffix = `:${name.slice("gokaku:".length)}`;
  try {
    return storedKeys().some((key) => key.startsWith(`${RECORD_PREFIX}user:`) && key.endsWith(suffix));
  } catch {
    return false;
  }
}

export function subscribeRecords(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(RECORD_PREFIX)) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  settleLocalRecords();
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function useLocalOwner(): LocalOwner {
  return useSyncExternalStore(subscribeRecords, localOwner, () => null);
}
