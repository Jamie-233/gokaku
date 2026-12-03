export type MarkupNode =
  | { kind: "text"; text: string }
  | { kind: "ruby"; base: string; reading: string }
  | { kind: "underline"; children: MarkupNode[] };

export type MarkupParseResult = { ok: true; nodes: MarkupNode[] } | { ok: false; message: string };

const rubyPattern = /^\{([^{}|[\]]+)\|([^{}|[\]]+)\}/;

export function parseMarkup(input: string): MarkupParseResult {
  const stack: MarkupNode[][] = [[]];
  let text = "";

  const flushText = () => {
    if (text !== "") stack[stack.length - 1].push({ kind: "text", text });
    text = "";
  };

  for (let index = 0; index < input.length; ) {
    const rest = input.slice(index);
    if (rest.startsWith("[[")) {
      if (stack.length > 1) return { ok: false, message: "nested [[ ]] is not allowed" };
      flushText();
      stack.push([]);
      index += 2;
    } else if (rest.startsWith("]]")) {
      if (stack.length === 1) return { ok: false, message: "]] without matching [[" };
      flushText();
      const children = stack.pop() ?? [];
      if (children.length === 0) return { ok: false, message: "empty [[ ]]" };
      stack[stack.length - 1].push({ kind: "underline", children });
      index += 2;
    } else if (rest.startsWith("{")) {
      const match = rubyPattern.exec(rest);
      if (!match) return { ok: false, message: "furigana must be written {漢字|かな}" };
      flushText();
      stack[stack.length - 1].push({ kind: "ruby", base: match[1], reading: match[2] });
      index += match[0].length;
    } else if (rest.startsWith("}") || rest.startsWith("|")) {
      return { ok: false, message: `stray "${rest[0]}"` };
    } else {
      text += input[index];
      index += 1;
    }
  }

  if (stack.length > 1) return { ok: false, message: "[[ without matching ]]" };
  flushText();
  return { ok: true, nodes: stack[0] };
}
