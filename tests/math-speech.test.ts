import { describe, expect, it } from "vitest";
import { prepareTextForSpeech } from "../src/shared/math-speech.js";

describe("prepareTextForSpeech (Deutsch)", () => {
  it("converts fractions, roots, and exponents to natural German", () => {
    const out = prepareTextForSpeech("Die Lösung ist $x = \\frac{a}{b} + \\sqrt{y^2 + 1}$.");
    expect(out).toContain("x gleich a durch b plus die Quadratwurzel aus y hoch 2 plus 1");
  });

  it("verbalizes Greek letters and calculus symbols in German", () => {
    const out = prepareTextForSpeech("$$\\int_0^\\infty e^{-\\alpha x} dx = \\frac{1}{\\alpha}$$");
    expect(out).toContain("das Integral von");
    expect(out).toContain("unendlich");
    expect(out).toContain("Alpha");
    expect(out).toContain("1 durch Alpha");
  });

  it("strips Markdown formatting and fenced code blocks", () => {
    const md = `# Zusammenfassung\n\nHier ist eine **wichtige** Info.\n\n\`\`\`python\nprint(1 + 1)\n\`\`\`\n\n- Punkt eins`;
    const out = prepareTextForSpeech(md);
    expect(out).not.toContain("#");
    expect(out).not.toContain("**");
    expect(out).toContain("wichtige Info");
    expect(out).toContain("(Codeblock übersprungen)");
    expect(out).toContain("Punkt eins");
  });
});
