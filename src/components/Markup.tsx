import { parseMarkup, type MarkupNode } from "@/content/markup";

export function renderNodes(nodes: readonly MarkupNode[]) {
  return nodes.map((node, index) => {
    if (node.kind === "text") return <span key={index}>{node.text}</span>;
    if (node.kind === "ruby") {
      return (
        <ruby key={index}>
          {node.base}
          <rp>(</rp>
          <rt>{node.reading}</rt>
          <rp>)</rp>
        </ruby>
      );
    }
    return (
      <span key={index} className="underline decoration-brand-400 decoration-2 underline-offset-[6px]">
        {renderNodes(node.children)}
      </span>
    );
  });
}

export function Markup({ text, className, lang = "ja" }: { text: string; className?: string; lang?: string }) {
  const parsed = parseMarkup(text);
  return (
    <span lang={lang} className={`whitespace-pre-line ${className ?? ""}`}>
      {parsed.ok ? renderNodes(parsed.nodes) : text}
    </span>
  );
}
