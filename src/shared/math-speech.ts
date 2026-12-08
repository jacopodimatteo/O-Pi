const GREEK_LETTERS: Record<string, string> = {
  alpha: "alpha",
  beta: "beta",
  gamma: "gamma",
  delta: "delta",
  epsilon: "epsilon",
  varepsilon: "epsilon",
  zeta: "zeta",
  eta: "eta",
  theta: "theta",
  vartheta: "theta",
  iota: "iota",
  kappa: "kappa",
  lambda: "lambda",
  mu: "mu",
  nu: "nu",
  xi: "xi",
  pi: "pi",
  rho: "rho",
  sigma: "sigma",
  tau: "tau",
  upsilon: "upsilon",
  phi: "phi",
  varphi: "phi",
  chi: "chi",
  psi: "psi",
  omega: "omega",
  Gamma: "capital Gamma",
  Delta: "capital Delta",
  Theta: "capital Theta",
  Lambda: "capital Lambda",
  Xi: "capital Xi",
  Pi: "capital Pi",
  Sigma: "capital Sigma",
  Upsilon: "capital Upsilon",
  Phi: "capital Phi",
  Psi: "capital Psi",
  Omega: "capital Omega",
};

const MATH_SYMBOLS: Array<[RegExp, string]> = [
  [/\\infty/g, " infinity "],
  [/\\pm/g, " plus or minus "],
  [/\\mp/g, " minus or plus "],
  [/\\times/g, " times "],
  [/\\cdot/g, " times "],
  [/\\div/g, " divided by "],
  [/\\leq?/g, " is less than or equal to "],
  [/\\geq?/g, " is greater than or equal to "],
  [/\\neq?/g, " is not equal to "],
  [/\\approx/g, " is approximately equal to "],
  [/\\equiv/g, " is equivalent to "],
  [/\\sim/g, " is similar to "],
  [/\\propto/g, " is proportional to "],
  [/\\in\b/g, " in "],
  [/\\notin\b/g, " not in "],
  [/\\subset(?:eq)?\b/g, " subset of "],
  [/\\cup\b/g, " union "],
  [/\\cap\b/g, " intersection "],
  [/\\forall\b/g, " for all "],
  [/\\exists\b/g, " there exists "],
  [/\\implies\b|\\Rightarrow\b/g, " implies "],
  [/\\iff\b|\\Leftrightarrow\b/g, " if and only if "],
  [/\\to\b|\\rightarrow\b/g, " goes to "],
  [/\\mapsto\b/g, " maps to "],
  [/\\partial\b/g, " partial "],
  [/\\nabla\b/g, " del "],
  [/\\sum\b/g, " the sum of "],
  [/\\prod\b/g, " the product of "],
  [/\\int\b/g, " the integral of "],
  [/\\lim\b/g, " the limit of "],
  [/\\sin\b/g, " sine "],
  [/\\cos\b/g, " cosine "],
  [/\\tan\b/g, " tangent "],
  [/\\log\b/g, " log "],
  [/\\ln\b/g, " natural log "],
  [/\\exp\b/g, " exponential "],
  [/\\mathbb\{R\}/g, " the real numbers "],
  [/\\mathbb\{N\}/g, " the natural numbers "],
  [/\\mathbb\{Z\}/g, " the integers "],
  [/\\mathbb\{Q\}/g, " the rational numbers "],
  [/\\mathbb\{C\}/g, " the complex numbers "],
];

function verbalizeLatexExpr(raw: string): string {
  let expr = raw.trim();

  // Strip display/alignment environments and spacing commands
  expr = expr
    .replace(/\\begin\{[^}]+\}|\\end\{[^}]+\}/g, " ")
    .replace(/\\left|\\right/g, "")
    .replace(/\\[,;:!]/g, " ")
    .replace(/\\text\{([^}]*)\}/g, " $1 ")
    .replace(/\\mathrm\{([^}]*)\}/g, " $1 ")
    .replace(/\\mathbf\{([^}]*)\}/g, " $1 ");

  // Handle nested or simple fractions iteratively: \frac{a}{b} -> "a over b"
  for (let i = 0; i < 4; i++) {
    const next = expr.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, " $1 over $2 ");
    if (next === expr) break;
    expr = next;
  }

  // Square roots: \sqrt[n]{x} and \sqrt{x}
  expr = expr
    .replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, " the $1-th root of $2 ")
    .replace(/\\sqrt\{([^{}]+)\}/g, " the square root of $1 ");

  // Common exponents
  expr = expr
    .replace(/\^2\b|\^\{2\}/g, " squared ")
    .replace(/\^3\b|\^\{3\}/g, " cubed ")
    .replace(/\^\{-1\}/g, " inverse ")
    .replace(/\^\{([^{}]+)\}/g, " to the power of $1 ")
    .replace(/\^([a-zA-Z0-9])/g, " to the power of $1 ");

  // Subscripts
  expr = expr
    .replace(/_\{([^{}]+)\}/g, " sub $1 ")
    .replace(/_([a-zA-Z0-9])/g, " sub $1 ");

  // Greek letters
  expr = expr.replace(/\\([a-zA-Z]+)/g, (full, name: string) => {
    if (GREEK_LETTERS[name]) {
      return ` ${GREEK_LETTERS[name]} `;
    }
    return full;
  });

  // Math symbols and operators
  for (const [pattern, spoken] of MATH_SYMBOLS) {
    expr = expr.replace(pattern, spoken);
  }

  // Basic ASCII operators inside math mode
  expr = expr
    .replace(/=/g, " equals ")
    .replace(/\+/g, " plus ")
    .replace(/</g, " is less than ")
    .replace(/>/g, " is greater than ")
    .replace(/\|/g, " ")
    .replace(/[{}]/g, " ")
    .replace(/\\/g, " ");

  return expr.replace(/\s+/g, " ").trim();
}

/**
 * Converts Markdown + LaTeX math into clean, natural spoken prose
 * suitable for Web Speech API `speechSynthesis`.
 */
export function prepareTextForSpeech(markdown: string): string {
  if (!markdown || !markdown.trim()) return "";

  let text = markdown;

  // Replace fenced code blocks with a brief spoken placeholder
  text = text.replace(/```[\s\S]*?```/g, " (code block omitted) ");

  // Replace inline code backticks while keeping content
  text = text.replace(/`([^`]+)`/g, "$1");

  // Replace Markdown links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  // Replace display math $$...$$ and \[...\]
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, math: string) => {
    const spoken = verbalizeLatexExpr(math);
    return spoken ? `, ${spoken}, ` : " ";
  });
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_, math: string) => {
    const spoken = verbalizeLatexExpr(math);
    return spoken ? `, ${spoken}, ` : " ";
  });

  // Replace inline math $...$ and \(...\)
  text = text.replace(/\$([^$\n]+)\$/g, (_, math: string) => {
    const spoken = verbalizeLatexExpr(math);
    return spoken ? ` ${spoken} ` : " ";
  });
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_, math: string) => {
    const spoken = verbalizeLatexExpr(math);
    return spoken ? ` ${spoken} ` : " ";
  });

  // Strip Markdown headings, bold/italic, blockquotes, and list markers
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

  // Clean up whitespace
  return text
    .replace(/\s+\n/g, "\n")
    .replace(/\n{2,}/g, ". ")
    .replace(/\n/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}
