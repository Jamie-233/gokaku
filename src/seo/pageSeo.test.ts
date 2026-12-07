import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isValidElement, type ReactNode } from "react";
import { createTranslator, type Locale } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { LEVELS } from "@/domain/jlpt";
import { routing } from "@/i18n/routing";
import { JsonLd } from "./JsonLd";

vi.mock("next-intl/server", () => ({
  setRequestLocale: () => {},
  getTranslations: async ({ locale, namespace }: { locale: Locale; namespace: string }) =>
    createTranslator({
      locale,
      namespace,
      messages: JSON.parse(readFileSync(join(process.cwd(), "messages", `${locale}.json`), "utf8")),
    }),
}));

vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

const { generateMetadata: jlptMetadata } = await import("@/app/[locale]/jlpt/page");
const { generateMetadata: levelMetadata } = await import("@/app/[locale]/jlpt/[level]/page");
const { generateMetadata: scoringMetadata } = await import("@/app/[locale]/jlpt/scoring/page");
const { generateMetadata: scheduleMetadata, default: SchedulePage } = await import(
  "@/app/[locale]/jlpt/schedule/page"
);

type MetadataLoader = (props: never) => Promise<{ title?: unknown }>;

function pages(locale: string): Array<[string, MetadataLoader, Record<string, string>]> {
  return [
    ["/jlpt", jlptMetadata as MetadataLoader, { locale }],
    ...LEVELS.map(
      (level): [string, MetadataLoader, Record<string, string>] => [
        `/jlpt/${level}`,
        levelMetadata as MetadataLoader,
        { locale, level },
      ],
    ),
    ["/jlpt/scoring", scoringMetadata as MetadataLoader, { locale }],
    ["/jlpt/schedule", scheduleMetadata as MetadataLoader, { locale }],
  ];
}

function absoluteTitle(title: unknown): string {
  return (title as { absolute: string }).absolute;
}

function jsonLdTypes(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(jsonLdTypes);
  if (!isValidElement<{ children?: ReactNode; data?: { "@type": string } }>(node)) return [];
  const own = node.type === JsonLd && node.props.data ? [node.props.data["@type"]] : [];
  return [...own, ...jsonLdTypes(node.props.children)];
}

describe.each(routing.locales)("%s page SEO", (locale) => {
  it.each(pages(locale))("%s title ends with the site suffix", async (_path, load, params) => {
    const metadata = await load({ params: Promise.resolve(params) } as never);
    expect(absoluteTitle(metadata.title)).toMatch(/\S · gokaku\.me$/);
  });

  it("schedule page emits no Event JSON-LD", async () => {
    const page = await SchedulePage({ params: Promise.resolve({ locale }) } as never);
    expect(jsonLdTypes(page)).not.toContain("Event");
  });
});
