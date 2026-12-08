const GREEK_LETTERS: Record<string, string> = {
  alpha: "Alpha",
  beta: "Beta",
  gamma: "Gamma",
  delta: "Delta",
  epsilon: "Epsilon",
  varepsilon: "Epsilon",
  zeta: "Zeta",
  eta: "Eta",
  theta: "Theta",
  vartheta: "Theta",
  iota: "Iota",
  kappa: "Kappa",
  lambda: "Lambda",
  mu: "Mü",
  nu: "Nü",
  xi: "Xi",
  pi: "Pi",
  rho: "Rho",
  sigma: "Sigma",
  tau: "Tau",
  upsilon: "Ypsilon",
  phi: "Phi",
  varphi: "Phi",
  chi: "Chi",
  psi: "Psi",
  omega: "Omega",
  Gamma: "groß Gamma",
  Delta: "groß Delta",
  Theta: "groß Theta",
  Lambda: "groß Lambda",
  Xi: "groß Xi",
  Pi: "groß Pi",
  Sigma: "groß Sigma",
  Upsilon: "groß Ypsilon",
  Phi: "groß Phi",
  Psi: "groß Psi",
  Omega: "groß Omega",
};

const MATH_SYMBOLS: Array<[RegExp, string]> = [
  [/\\infty/g, " unendlich "],
  [/\\pm/g, " plus minus "],
  [/\\mp/g, " minus plus "],
  [/\\times/g, " mal "],
  [/\\cdot/g, " mal "],
  [/\\div/g, " geteilt durch "],
  [/\\leq?/g, " kleiner oder gleich "],
  [/\\geq?/g, " größer oder gleich "],
  [/\\neq?/g, " ungleich "],
  [/\\approx/g, " ungefähr gleich "],
  [/\\equiv/g, " identisch mit "],
  [/\\sim/g, " ähnlich zu "],
  [/\\propto/g, " proportional zu "],
  [/\\in\b/g, " in "],
  [/\\notin\b/g, " nicht in "],
  [/\\subset(?:eq)?\b/g, " Teilmenge von "],
  [/\\cup\b/g, " vereinigt mit "],
  [/\\cap\b/g, " geschnitten mit "],
  [/\\forall\b/g, " für alle "],
  [/\\exists\b/g, " es existiert "],
  [/\\implies\b|\\Rightarrow\b/g, " daraus folgt "],
  [/\\iff\b|\\Leftrightarrow\b/g, " genau dann wenn "],
  [/\\to\b|\\rightarrow\b/g, " gegen "],
  [/\\mapsto\b/g, " wird abgebildet auf "],
  [/\\partial\b/g, " partiell "],
  [/\\nabla\b/g, " Nabla "],
  [/\\sum\b/g, " die Summe von "],
  [/\\prod\b/g, " das Produkt von "],
  [/\\int\b/g, " das Integral von "],
  [/\\lim\b/g, " der Grenzwert von "],
  [/\\sin\b/g, " Sinus "],
  [/\\cos\b/g, " Kosinus "],
  [/\\tan\b/g, " Tangens "],
  [/\\log\b/g, " Logarithmus "],
  [/\\ln\b/g, " natürlicher Logarithmus "],
  [/\\exp\b/g, " Exponentialfunktion "],
  [/\\mathbb\{R\}/g, " die reellen Zahlen "],
  [/\\mathbb\{N\}/g, " die natürlichen Zahlen "],
  [/\\mathbb\{Z\}/g, " die ganzen Zahlen "],
  [/\\mathbb\{Q\}/g, " die rationalen Zahlen "],
  [/\\mathbb\{C\}/g, " die komplexen Zahlen "],
];

function verbalizeLatexExpr(raw: string): string {
  let expr = raw.trim();

  expr = expr
    .replace(/\\begin\{[^}]+\}|\\end\{[^}]+\}/g, " ")
    .replace(/\\left|\\right/g, "")
    .replace(/\\[,;:!]/g, " ")
    .replace(/\\text\{([^}]*)\}/g, " $1 ")
    .replace(/\\mathrm\{([^}]*)\}/g, " $1 ")
    .replace(/\\mathbf\{([^}]*)\}/g, " $1 ");

  for (let i = 0; i < 4; i++) {
    const next = expr.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, " $1 durch $2 ");
    if (next === expr) break;
    expr = next;
  }

  expr = expr
    .replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, " die $1-te Wurzel aus $2 ")
    .replace(/\\sqrt\{([^{}]+)\}/g, " die Quadratwurzel aus $1 ");

  expr = expr
    .replace(/\^2\b|\^\{2\}/g, " hoch 2 ")
    .replace(/\^3\b|\^\{3\}/g, " hoch 3 ")
    .replace(/\^\{-1\}/g, " hoch minus 1 ")
    .replace(/\^\{([^{}]+)\}/g, " hoch $1 ")
    .replace(/\^([a-zA-Z0-9])/g, " hoch $1 ");

  expr = expr
    .replace(/_\{([^{}]+)\}/g, " Index $1 ")
    .replace(/_([a-zA-Z0-9])/g, " Index $1 ");

  expr = expr.replace(/\\([a-zA-Z]+)/g, (full, name: string) => {
    if (GREEK_LETTERS[name]) {
      return ` ${GREEK_LETTERS[name]} `;
    }
    return full;
  });

  for (const [pattern, spoken] of MATH_SYMBOLS) {
    expr = expr.replace(pattern, spoken);
  }

  expr = expr
    .replace(/=/g, " gleich ")
    .replace(/\+/g, " plus ")
    .replace(/</g, " kleiner als ")
    .replace(/>/g, " größer als ")
    .replace(/\|/g, " ")
    .replace(/[{}]/g, " ")
    .replace(/\\/g, " ");

  return expr.replace(/\s+/g, " ").trim();
}

/**
 * Converts Markdown + LaTeX math into clean, natural German spoken prose.
 */
export function prepareTextForSpeech(markdown: string): string {
  if (!markdown || !markdown.trim()) return "";

  let text = markdown;

  text = text.replace(/```excel-slice[\s\S]*?```/g, " ");
  text = text.replace(/```[\s\S]*?```/g, " (Codeblock übersprungen) ");
  text = text.replace(/`([^`]+)`/g, "$1");
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, math: string) => {
    const spoken = verbalizeLatexExpr(math);
    return spoken ? `, ${spoken}, ` : " ";
  });
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_, math: string) => {
    const spoken = verbalizeLatexExpr(math);
    return spoken ? `, ${spoken}, ` : " ";
  });

  text = text.replace(/\$([^$\n]+)\$/g, (_, math: string) => {
    const spoken = verbalizeLatexExpr(math);
    return spoken ? ` ${spoken} ` : " ";
  });
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_, math: string) => {
    const spoken = verbalizeLatexExpr(math);
    return spoken ? ` ${spoken} ` : " ";
  });

  text = text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/^---+$/gm, " ");

  return text
    .replace(/\s+\n/g, "\n")
    .replace(/\n{2,}/g, ". ")
    .replace(/\n/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}
