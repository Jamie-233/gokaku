"use client";

import { FileText, ImageOff, LoaderCircle, RotateCw } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Markup } from "@/components/Markup";
import { LOCAL_IMAGE_HEIGHT, LOCAL_IMAGE_WIDTH, localImageSrc } from "@/content/localImages";
import { revealScene } from "@/server/practiceActions";

type SceneImageProps = {
  imageId: string;
  questionId: string;
  scene: string | null;
  lang: string;
};

const sceneCache = new Map<string, string>();
const inFlightScenes = new Map<string, Promise<string | null>>();

function fetchSceneOnce(questionId: string): Promise<string | null> {
  const cached = sceneCache.get(questionId);
  if (cached !== undefined) return Promise.resolve(cached);
  const existing = inFlightScenes.get(questionId);
  if (existing) return existing;
  const pending = revealScene(questionId)
    .then((result) => {
      if (result !== null) sceneCache.set(questionId, result);
      return result;
    })
    .finally(() => {
      inFlightScenes.delete(questionId);
    });
  inFlightScenes.set(questionId, pending);
  return pending;
}

export function SceneImage(props: SceneImageProps) {
  return <SceneImageCard key={`${props.questionId}:${props.imageId}`} {...props} />;
}

function SceneImageCard({ imageId, questionId, scene, lang }: SceneImageProps) {
  const t = useTranslations("practice.scene");
  const src = localImageSrc(imageId);
  const [broken, setBroken] = useState(false);
  const [imageAttempt, setImageAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [fetched, setFetched] = useState<string | null>(null);
  const [fetchFailed, setFetchFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const requestRef = useRef(0);
  const panelId = useId();
  const text = scene ?? fetched;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadScene = async () => {
    if (text !== null || inFlightRef.current) return;
    const cached = sceneCache.get(questionId);
    if (cached !== undefined) {
      setFetched(cached);
      setFetchFailed(false);
      return;
    }
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    inFlightRef.current = true;
    setLoading(true);
    setFetchFailed(false);
    try {
      const result = await fetchSceneOnce(questionId);
      if (!mountedRef.current || requestRef.current !== requestId) return;
      if (result === null) setFetchFailed(true);
      else setFetched(result);
    } catch {
      if (!mountedRef.current || requestRef.current !== requestId) return;
      setFetchFailed(true);
    } finally {
      if (mountedRef.current && requestRef.current === requestId) {
        inFlightRef.current = false;
        setLoading(false);
      }
    }
  };

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    void loadScene();
  };

  const retryImage = () => {
    setBroken(false);
    setImageAttempt((attempt) => attempt + 1);
  };

  return (
    <figure className="card flex flex-col overflow-hidden p-0">
      {src && !broken ? (
        <Image
          key={imageAttempt}
          src={src}
          alt={t("alt")}
          aria-describedby={open && text !== null ? panelId : undefined}
          width={LOCAL_IMAGE_WIDTH}
          height={LOCAL_IMAGE_HEIGHT}
          sizes="(min-width: 768px) 672px, 100vw"
          className="h-auto w-full bg-[var(--surface-subtle)]"
          onError={() => setBroken(true)}
        />
      ) : (
        <div
          role="status"
          className="flex aspect-[3/2] w-full flex-col items-center justify-center gap-3 bg-[var(--surface-subtle)] px-6 text-center text-sm font-semibold text-[var(--text-secondary)]"
        >
          <ImageOff className="size-8 text-[var(--text-muted)]" aria-hidden />
          <span>{t("failed")}</span>
          {src && (
            <button
              type="button"
              onClick={retryImage}
              className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)]"
            >
              <RotateCw className="size-3.5" aria-hidden />
              {t("retry")}
            </button>
          )}
        </div>
      )}
      <figcaption className="flex flex-col gap-2 p-3">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={panelId}
          className={`pressable inline-flex min-h-11 items-center gap-2 self-start rounded-xl border px-3.5 py-2 text-sm font-bold ${
            broken
              ? "border-brand-500 bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
              : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-primary)]"
          }`}
        >
          <FileText className="size-4 text-brand-500" aria-hidden />
          {open ? t("hide") : t("show")}
        </button>
        <div
          id={panelId}
          hidden={!open}
          aria-busy={open && loading && text === null ? true : undefined}
          className="rounded-xl bg-[var(--surface-subtle)] px-3.5 py-3 text-base leading-relaxed text-[var(--text-primary)]"
        >
          {open && (
            <>
              <div aria-live="polite">
                {text !== null ? (
                  <Markup text={text} lang={lang} />
                ) : loading ? (
                  <span className="inline-flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                    <LoaderCircle className="size-4 animate-spin" aria-hidden />
                    {t("loading")}
                  </span>
                ) : null}
              </div>
              {fetchFailed && text === null && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--text-danger)]">{t("error")}</span>
                  <button
                    type="button"
                    onClick={() => void loadScene()}
                    disabled={loading}
                    className="pressable inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] disabled:opacity-50"
                  >
                    <RotateCw className="size-3.5" aria-hidden />
                    {t("retry")}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </figcaption>
    </figure>
  );
}
