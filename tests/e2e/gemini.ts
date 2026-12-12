import http from 'node:http';
import type { AddressInfo } from 'node:net';

/** Stands in for Google. Answers with what the test asks for and keeps every request. */

type Part = { text: string } | { functionCall: { name: string; args: unknown } };

interface Request {
  path: string;
  system: string;
  /** What he wrote last, without tool results. */
  question: string;
  toolResults: string[];
  tools: string[];
  body: string;
}

export class FakeGemini {
  requests: Request[] = [];
  keys = new Set<string>();
  title = 'Fibonacci-Zahlen';
  dictated = 'Berechne die Fibonacci-Zahlen.';
  failure: { status: number; message: string } | null = null;
  /** Milliseconds between two pieces of an answer. */
  pause = 0;
  /** The answer to each request of the assistant. */
  answer: (request: Request) => Part[] = () => [{ text: 'Gern.' }];

  private constructor(
    private server: http.Server,
    readonly url: string,
  ) {}

  static async start(): Promise<FakeGemini> {
    const server = http.createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const gemini = new FakeGemini(server, `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    server.on('request', (request, response) => void gemini.handle(request, response));
    return gemini;
  }

  close(): void {
    this.server.close();
    this.server.closeAllConnections();
  }

  get chatRequests(): Request[] {
    return this.requests.filter((request) => request.tools.length > 0);
  }

  private async handle(request: http.IncomingMessage, response: http.ServerResponse): Promise<void> {
    this.keys.add(String(request.headers['x-goog-api-key']));
    let body = '';
    for await (const chunk of request) body += String(chunk);
    const path = request.url ?? '';
    if (request.method === 'GET') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          models: [{ name: 'models/gemini-4-hydrogen', supportedGenerationMethods: ['generateContent'] }],
        }),
      );
      return;
    }
    const json = JSON.parse(body) as {
      systemInstruction?: { parts: { text: string }[] };
      contents: { role: string; parts: { text?: string; functionResponse?: unknown }[] }[];
      tools?: { functionDeclarations: { name: string }[] };
    };
    const questions = json.contents.filter((c) => c.role === 'user' && c.parts.some((p) => p.text));
    const asked = json.contents.lastIndexOf(questions.at(-1)!);
    const entry: Request = {
      path,
      body,
      system: json.systemInstruction?.parts.map((p) => p.text).join('\n') ?? '',
      question:
        questions
          .at(-1)
          ?.parts.map((p) => p.text ?? '')
          .join('') ?? '',
      toolResults: json.contents
        .slice(asked + 1)
        .flatMap((c) =>
          c.parts.filter((p) => p.functionResponse).map((p) => JSON.stringify(p.functionResponse)),
        ),
      tools: json.tools?.functionDeclarations.map((tool) => tool.name) ?? [],
    };
    this.requests.push(entry);
    if (this.failure) {
      const { status, message } = this.failure;
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: { code: status, status: 'ERROR', message } }));
      return;
    }
    if (path.includes('tts'))
      return this.stream(
        response,
        tone().map((data) => ({ inlineData: { mimeType: 'audio/L16;rate=24000', data } })),
      );
    if (path.includes('flash-lite:generateContent')) {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(reply([{ text: this.dictated }])));
      return;
    }
    if (entry.system.startsWith('Generate a short title'))
      return this.stream(response, [{ text: this.title }]);
    return this.stream(
      response,
      this.answer(entry).flatMap((part): Part[] =>
        'text' in part ? (part.text.match(/[\s\S]{1,24}/g) ?? []).map((text) => ({ text })) : [part],
      ),
    );
  }

  private async stream(response: http.ServerResponse, parts: object[]): Promise<void> {
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const [index, part] of parts.entries()) {
      if (response.destroyed) return;
      response.write(`data: ${JSON.stringify(reply([part], index === parts.length - 1))}\r\n\r\n`);
      if (this.pause) await new Promise((resolve) => setTimeout(resolve, this.pause));
    }
    response.end();
  }
}

function reply(parts: object[], isLast = true) {
  return {
    candidates: [{ content: { role: 'model', parts }, index: 0, ...(isLast && { finishReason: 'STOP' }) }],
    usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 5, totalTokenCount: 10 },
  };
}

/** Two seconds of a quiet tone, cut so that one piece ends in the middle of a sample. */
function tone(): string[] {
  const pcm = Buffer.alloc(24_000 * 2 * 2);
  for (let i = 0; i < pcm.length / 2; i += 1) pcm.writeInt16LE(Math.round(Math.sin(i / 10) * 300), i * 2);
  return [pcm.subarray(0, 9601), pcm.subarray(9601, 50_000), pcm.subarray(50_000)].map((part) =>
    part.toString('base64'),
  );
}
