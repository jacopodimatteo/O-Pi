/**
 * Brings every way the model writes formulas into the two forms the Markdown parser knows, $…$ and $$…$$,
 * and escapes dollar signs that mean money.
 */
export function normaliseMath(markdown: string): string {
  return markdown.replace(
    /(```[\s\S]*?(?:```|$)|`[^`\n]*`)|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$\$([\s\S]+?)\$\$|\$(?![\s$])([^$\n]*[^\s$\\])\$(?!\d)|\\\$|\$/g,
    (match, code?: string, block?: string, inline?: string, dollars?: string, single?: string, ...rest) => {
      if (code !== undefined) return match;
      if (inline !== undefined) return `$${inline.trim()}$`;
      if (single !== undefined) return match;
      const display = block ?? dollars;
      if (display !== undefined) {
        const offset = rest[0] as number;
        const lineStart = markdown.lastIndexOf('\n', offset - 1) + 1;
        const before = markdown.slice(lineStart, offset);
        const after = markdown.slice(offset + match.length).split('\n')[0]!;
        // Only a formula on its own line can stand in the middle. Inside a list it keeps the indentation.
        if (before.trim() !== '' || !/^[\s.,;:]*$/.test(after)) return `$$${display.trim()}$$`;
        return `$$\n${before}${display.trim().replace(/\n/g, `\n${before}`)}\n${before}$$`;
      }
      return match === '\\$' ? match : '\\$';
    },
  );
}
