"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { Hanko } from "./Hanko";
import { SakuraRain } from "./fx/SakuraRain";

const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
const LOGO_TAPS = 5;
const TAP_WINDOW_MS = 2000;

export function EasterEggs() {
  const t = useTranslations("eggs");
  const [sakura, setSakura] = useState(false);
  const [dance, setDance] = useState(false);
  const taps = useRef<number[]>([]);
  const keys = useRef<string[]>([]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest("[data-logo]")) return;
      const now = Date.now();
      taps.current = [...taps.current.filter((time) => now - time < TAP_WINDOW_MS), now];
      if (taps.current.length >= LOGO_TAPS) {
        taps.current = [];
        event.preventDefault();
        setSakura(true);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      keys.current = [...keys.current, event.key.length === 1 ? event.key.toLowerCase() : event.key].slice(-KONAMI.length);
      if (keys.current.join(",") === KONAMI.join(",")) {
        keys.current = [];
        setDance(true);
      }
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (!dance) return;
    const timer = window.setTimeout(() => setDance(false), 4500);
    return () => window.clearTimeout(timer);
  }, [dance]);

  const endSakura = useCallback(() => setSakura(false), []);

  return (
    <>
      {sakura && <SakuraRain onDone={endSakura} />}
      {sakura && (
        <p role="status" className="fixed inset-x-0 top-20 z-50 mx-auto w-fit animate-rise rounded-full bg-pink-100 px-4 py-2 text-sm font-semibold text-pink-700 shadow-lg">
          {t("sakura")}
        </p>
      )}
      {dance && (
        <div role="status" className="fixed inset-x-0 bottom-28 z-50 mx-auto flex w-fit animate-rise items-center gap-3 rounded-3xl bg-white px-5 py-3 shadow-2xl ring-1 ring-ink-900/5 dark:bg-ink-900">
          <Hanko mood="cheer" className="size-14 animate-dance text-ink-900 dark:text-white" />
          <span className="font-bold">{t("konami")}</span>
        </div>
      )}
    </>
  );
}
