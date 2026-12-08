import { describe, expect, it } from "vitest";
import { prepareTextForSpeech } from "../src/shared/math-speech.js";

describe("prepareTextForSpeech", () => {
  it("converts fractions, roots, and exponents to natural spoken English", () => {
    const out = prepareTextForSpeech("The solution is $x = \\frac{a}{b} + \\sqrt{y^2 + 1}$.");
    expect(out).toContain("x equals a over b plus the square root of y squared plus 1");
  });

  it("verbalizes Greek letters and calculus symbols", () => {
    const out = prepareTextForSpeech("$$\\int_0^\\infty e^{-\\alpha x} dx = \\frac{1}{\\alpha}$$");
    expect(out).toContain("the integral of");
    expect(out).toContain("infinity");
    expect(out).toContain("alpha");
    expect(out).toContain("1 over alpha");
  });

  it("strips Markdown formatting and fenced code blocks", () => {
    const md = `# Summary\n\nHere is **important** news.\n\n\`\`\`python\nprint(1 + 1)\n\`\`\`\n\n- Item one`;
    const out = prepareTextForSpeech(md);
    expect(out).not.toContain("#");
    expect(out).not.toContain("**");
    expect(out).toContain("important news");
    expect(out).toContain("(code block omitted)");
    expect(out).toContain("Item one");
  });
});
