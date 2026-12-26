import { Markup } from "@/components/Markup";
import { splitAtBlank } from "@/content/blank";

type BlankStemProps = { stem: string; lang: string; answer?: string | null; className?: string };

export function BlankStem({ stem, lang, answer = null, className = "" }: BlankStemProps) {
  const parts = splitAtBlank(stem);
  if (!parts) return <Markup text={stem} lang={lang} className={`block ${className}`} />;
  return (
    <p lang={lang} className={className}>
      <Markup text={parts.before} lang={lang} />
      <span className={`mx-[0.15em] inline-block border-b-3 border-[var(--scene-accent)] text-center leading-[1.3] text-[var(--scene-right-mark)] ${answer ? "px-[0.3em]" : "w-[3.4em]"}`}>
        {answer ? <Markup text={answer} lang={lang} /> : <span className="opacity-0">____</span>}
      </span>
      <Markup text={parts.after} lang={lang} />
    </p>
  );
}
