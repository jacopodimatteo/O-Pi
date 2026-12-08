import katex from "katex";
import { marked } from "marked";
import { useMemo } from "react";
import type { ExcelPreview } from "../../shared/types.js";
import { ExcelPreviewCard } from "./ExcelPreviewCard.js";

interface MathMarkdownProps {
  content: string;
  excelPreviews?: ExcelPreview[];
}

interface ExcelSliceSpec {
  file?: string;
  sheet?: string;
  fromRow?: number;
  toRow?: number;
  mode?: "values" | "formulas";
  title?: string;
}

type Segment =
  | { kind: "markdown"; text: string }
  | { kind: "excel"; spec: ExcelSliceSpec };

function splitSegments(raw: string): Segment[] {
  const regex = /```excel-slice\s*\n([\s\S]*?)```/g;
  const segments: Segment[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ kind: "markdown", text: raw.slice(lastIdx, match.index) });
    }
    try {
      const parsed = JSON.parse((match[1] ?? "").trim()) as ExcelSliceSpec;
      segments.push({ kind: "excel", spec: parsed });
    } catch {
      // Ignore malformed slice JSON
    }
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < raw.length) {
    segments.push({ kind: "markdown", text: raw.slice(lastIdx) });
  }

  return segments;
}

export function hasInlineExcelSlices(content: string): boolean {
  return /```excel-slice\s*\n[\s\S]*?```/.test(content);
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

  const text = raw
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

function matchPreview(
  spec: ExcelSliceSpec,
  previews?: ExcelPreview[]
): ExcelPreview | undefined {
  if (!previews || previews.length === 0) return undefined;
  if (!spec.file) return previews[previews.length - 1];
  const target = spec.file.toLowerCase();
  return (
    previews.find(
      (p) =>
        p.fileName.toLowerCase() === target ||
        p.filePath.toLowerCase().endsWith(target)
    ) ?? previews[previews.length - 1]
  );
}

export function MathMarkdown({ content, excelPreviews }: MathMarkdownProps) {
  const segments = useMemo(() => splitSegments(content), [content]);

  return (
    <div className="opi-markdown">
      {segments.map((seg, idx) => {
        if (seg.kind === "excel") {
          const preview = matchPreview(seg.spec, excelPreviews);
          if (!preview) return null;
          return (
            <ExcelPreviewCard
              key={`slice-${idx}`}
              preview={preview}
              initialMode={seg.spec.mode ?? "values"}
              sheetName={seg.spec.sheet}
              fromRow={seg.spec.fromRow}
              toRow={seg.spec.toRow}
              title={seg.spec.title}
            />
          );
        }
        if (!seg.text.trim()) return null;
        return (
          <div
            key={`md-${idx}`}
            dangerouslySetInnerHTML={{ __html: renderWithKatex(seg.text) }}
          />
        );
      })}
    </div>
  );
}
