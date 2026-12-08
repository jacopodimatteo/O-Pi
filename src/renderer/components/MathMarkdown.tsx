import katex from "katex";
import { marked } from "marked";
import { useMemo } from "react";

interface MathMarkdownProps {
  content: string;
}

function renderWithKatex(raw: string): string {
  const placeholders: string[] = [];

  const stash = (math: string, displayMode: boolean): string => {
    const idx = placeholders.length;
    try {
      const rendered = katex.renderToString(math.trim(), {
        displayMode,
        throwOnError: false,
      });
      placeholders.push(rendered);
    } catch {
      placeholders.push(math);
    }
    return `@@OPI_MATH_${idx}@@`;
  };

  let text = raw
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, m: string) => stash(m, true))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, m: string) => stash(m, true))
    .replace(/\$([^$\n]+?)\$/g, (_, m: string) => stash(m, false))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_, m: string) => stash(m, false));

  let html = marked.parse(text, { async: false, breaks: true }) as string;

  html = html.replace(/@@OPI_MATH_(\d+)@@/g, (_, idxStr: string) => {
    return placeholders[Number(idxStr)] ?? "";
  });

  return html;
}

export function MathMarkdown({ content }: MathMarkdownProps) {
  const html = useMemo(() => renderWithKatex(content), [content]);
  return <div className="opi-markdown" dangerouslySetInnerHTML={{ __html: html }} />;
}
