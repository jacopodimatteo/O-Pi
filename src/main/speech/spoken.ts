import katex from 'katex';
import type { Nodes, Root, Table } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import * as sre from 'speech-rule-engine';
import { unified } from 'unified';
import { normaliseMath } from '../../shared/markdown';

/** Turns an answer (Markdown with LaTeX) into the German text that is read aloud. */

const MAX_SPOKEN_ROWS = 6;

let engine: Promise<unknown> | undefined;

export async function spokenText(markdown: string): Promise<string> {
  engine ??= sre
    .setupEngine({ locale: 'de', domain: 'clearspeak', modality: 'speech' })
    .then(() => sre.engineReady());
  await engine;
  const tree = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .parse(normaliseMath(markdown)) as Root;
  return speak(tree)
    .replace(/[ \t]+/g, ' ')
    .replace(/ +([.,;:!?])/g, '$1')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

function speak(node: Nodes): string {
  switch (node.type) {
    case 'text':
      return node.value;
    case 'inlineCode':
      return node.value;
    case 'code':
      return '\nDen Programmtext sehen Sie auf dem Bildschirm.\n';
    case 'inlineMath':
      return ` ${spokenFormula(node.value)} `;
    case 'math':
      return `\n${spokenFormula(node.value)}.\n`;
    case 'image':
      return node.alt ?? '';
    case 'html':
    case 'thematicBreak':
    case 'definition':
      return '\n';
    case 'break':
      return '\n';
    case 'table':
      return spokenTable(node);
    case 'heading':
    case 'paragraph':
    case 'listItem':
      return `\n${sentence(node.children.map(speak).join(''))}\n`;
    default:
      return 'children' in node ? node.children.map((child) => speak(child as Nodes)).join('') : '';
  }
}

/** Ends with a full stop, so that the voice pauses after headings and list items. */
function sentence(text: string): string {
  const trimmed = text.trim();
  return trimmed === '' || /[.!?:;,…]["“”«»)]*$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function spokenTable(table: Table): string {
  const rows = table.children.map((row) =>
    row.children.map((cell) => cell.children.map(speak).join('').trim()),
  );
  const [head = [], ...body] = rows;
  if (body.length > MAX_SPOKEN_ROWS) {
    return `\nDie Tabelle mit ${body.length} Zeilen sehen Sie auf dem Bildschirm.\n`;
  }
  return `\n${body.map((row) => `${row.map((cell, i) => (head[i] ? `${head[i]}: ${cell}` : cell)).join(', ')}.`).join('\n')}\n`;
}

export function spokenFormula(latex: string): string {
  // As a matrix, which is how MathML writes it, a binomial coefficient would be unrecognisable.
  // KaTeX splits umlauts into letter and accent, so they travel as plain letters and come back at the end.
  const readable = latex
    .replace(/\\[dt]?binom\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '{$1\\text{ über }$2}')
    .replace(/[äöüÄÖÜß]/g, (letter) => `qx${'abcdefg'['äöüÄÖÜß'.indexOf(letter)]}q`);
  let mathml: string | undefined;
  try {
    mathml = /<math[\s\S]*<\/math>/.exec(katex.renderToString(readable, { output: 'mathml' }))?.[0];
  } catch {
    // Not valid LaTeX. Below it is read as it stands.
  }
  if (!mathml) return latex.replace(/[\\{}$]/g, ' ');
  const speech: string = sre.toSpeech(mathml.replace(/<annotation[\s\S]*?<\/annotation>/g, ''));
  return speech
    .replace(/qx([a-g])q/g, (_, code: string) => 'äöüÄÖÜß'['abcdefg'.indexOf(code)]!)
    .replace(/normales unendlich/g, 'unendlich')
    .replace(/Limes über (\S+) Pfeil nach rechts/g, 'Limes für $1 gegen')
    .replace(/Pfeil nach rechts/g, 'nach')
    .replace(/Summe von (\S+) ist gleich/g, 'Summe von $1 gleich')
    .replace(/Produkt von (\S+) ist gleich/g, 'Produkt von $1 gleich')
    .replace(/Matrize\b/g, 'Matrix')
    .replace(/\bl n\b/g, 'Logarithmus naturalis')
    .replace(/von modulo/g, 'modulo')
    .replace(
      /(^|\s)(\w)-(\w)(?=\s|$)/g,
      (_, space: string, a: string, b: string) => `${space}${a.toUpperCase()} hoch ${b}`,
    );
}

/** A short first piece, so that the voice starts soon, and longer ones after it. */
export function speechChunks(text: string, first = 220, rest = 1200): string[] {
  const sentences = text.match(/[^.!?\n]+(?:[.!?]+(?!\s)[^.!?\n]+)*[.!?]*\s*/g) ?? [];
  const chunks: string[] = [];
  let current = '';
  for (const piece of sentences) {
    const limit = chunks.length === 0 ? first : rest;
    if (current && current.length + piece.length > limit) {
      chunks.push(current.trim());
      current = '';
    }
    current += piece;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.filter((chunk) => /[\p{L}\p{N}]/u.test(chunk));
}
