import { expect, test } from 'vitest';
import { germanError } from '../../src/main/errors';
import { speechChunks, spokenFormula, spokenText } from '../../src/main/speech/spoken';
import { normaliseMath } from '../../src/shared/markdown';

test('formulas are read in German', async () => {
  await spokenText('');
  expect(spokenFormula('\\int_0^1 x^2\\,dx')).toBe('das Integral von 0 bis 1 über x Quadrat d x');
  expect(spokenFormula('\\lim_{x\\to 0} f(x)')).toMatch(/^Limes für x gegen 0/);
  expect(spokenFormula('\\sum_{n=1}^{\\infty} a_n')).toMatch(
    /^Summe von n gleich 1 bis unendlich über a Index n/,
  );
  expect(spokenFormula('\\binom{n}{k}')).toBe('n über k');
  expect(spokenFormula('a_n > 0 \\text{ für größere } n')).toBe('a Index n größer als 0 für größere n');
  expect(spokenFormula('\\mathbb{R}^n')).toBe('R hoch n');
  expect(spokenFormula('\\frac{')).not.toContain('\\');
});

test('an answer is read without Markdown signs', async () => {
  const text = await spokenText(
    '## Ergebnis\n\nDie Summe ist **5050**, siehe [Gauß](https://x.de).\n\n- erstens $n+1$\n- zweitens\n\n```python\nprint(1)\n```\n',
  );
  expect(text).toBe(
    'Ergebnis.\nDie Summe ist 5050, siehe Gauß.\nerstens n plus 1.\nzweitens.\nDen Programmtext sehen Sie auf dem Bildschirm.',
  );
});

test('a small table is read row by row, a large one is only announced', async () => {
  const table = (rows: number) =>
    `|n|F(n)|\n|-|-|\n${Array.from({ length: rows }, (_, i) => `|${i}|${i}|`).join('\n')}`;
  expect(await spokenText(table(2))).toBe('n: 0, F(n): 0.\nn: 1, F(n): 1.');
  expect(await spokenText(table(30))).toBe('Die Tabelle mit 30 Zeilen sehen Sie auf dem Bildschirm.');
});

test('the first piece is short and no text is lost', () => {
  const text = Array.from({ length: 60 }, (_, i) => `Das ist Satz Nummer ${i} mit dem Wert 1.234,5.`).join(
    ' ',
  );
  const chunks = speechChunks(text);
  expect(chunks[0]!.length).toBeLessThanOrEqual(220);
  expect(chunks.every((chunk) => chunk.endsWith('1.234,5.'))).toBe(true);
  expect(chunks.join(' ')).toBe(text);
  expect(speechChunks(' … \n')).toEqual([]);
});

test.each([
  ['Es gilt \\(x^2\\).', 'Es gilt $x^2$.'],
  ['\\[a+b\\]', '$$\na+b\n$$'],
  ['Text $$a$$ weiter', 'Text $$a$$ weiter'],
  ['Das kostet 5 $ oder 10 $ mehr', 'Das kostet 5 \\$ oder 10 \\$ mehr'],
  ['Mit $n$ und $m$', 'Mit $n$ und $m$'],
  ['`$HOME` und ```\n$x\n```', '`$HOME` und ```\n$x\n```'],
])('%j becomes %j', (input, output) => {
  expect(normaliseMath(input)).toBe(output);
});

test.each([
  [
    Object.assign(new Error('Please check your account'), { data: { reason: 'credits_exhausted' } }),
    /Guthaben/,
  ],
  [new Error('Rate limit exceeded: GenerateRequestsPerDayPerProjectPerModel-FreeTier'), /Für heute/],
  [new Error('Rate limit exceeded: You exceeded your current quota'), /eine Minute/],
  [new Error('Bad request (400): API key not valid.'), /Schlüssel/],
  [
    new TypeError('fetch failed', { cause: Object.assign(new Error('x'), { code: 'ENOTFOUND' }) }),
    /Internet/,
  ],
  [new Error('Server error (503 Service Unavailable)'), /überlastet/],
  [new Error('irgendwas'), /nicht geklappt/],
])('%s gets a clear German message', (error, expected) => {
  expect(germanError(error)).toMatch(expected);
});
