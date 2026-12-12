import type { Voice } from '../../shared/app';

/** Dictation and reading aloud, straight from Google without a detour through the assistant. */

const BASE_URL = process.env.O_PI_GEMINI_URL ?? 'https://generativelanguage.googleapis.com';
const DICTATION_MODEL = 'gemini-3.5-flash-lite';
const VOICE_MODEL = 'gemini-3.8-flash-lite-tts';
const ANSWER_TIMEOUT = 20_000;
/** A long dictation is written down in one piece before the answer begins. */
const DICTATION_TIMEOUT = 90_000;

const DICTATION_PROMPT =
  'Schreibe dieses deutsche Diktat wörtlich auf. Der Sprecher ist Mathematiker und arbeitet mit Excel. ' +
  'Setze Satzzeichen. Lass Füllwörter und Versprecher weg. Schreibe Zahlen als Ziffern, Zelladressen wie „B4“ ' +
  'und einfache Formeln mit den üblichen Zeichen, zum Beispiel „x² + 1“. Beantworte nichts und ergänze nichts. ' +
  'Gib nur den aufgeschriebenen Text aus. Ist nichts Verständliches zu hören, gib nichts aus.';

interface GeminiReply {
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean; inlineData?: { data: string } }[] };
  }[];
}

async function request(
  key: string,
  path: string,
  { body, signal, timeout = ANSWER_TIMEOUT }: { body?: unknown; signal?: AbortSignal; timeout?: number } = {},
): Promise<Response> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(new Error('timed out')), timeout);
  const response = await fetch(`${BASE_URL}/v1beta/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
    ...(body !== undefined && { body: JSON.stringify(body) }),
    signal: signal ? AbortSignal.any([abort.signal, signal]) : abort.signal,
  }).finally(() => clearTimeout(timer));
  if (!response.ok) throw new Error(`Gemini ${response.status}: ${(await response.text()).slice(0, 2000)}`);
  return response;
}

/** Throws when Google refuses the key. Costs nothing. */
export async function checkKey(key: string): Promise<void> {
  await request(key, 'models?pageSize=1');
}

export async function transcribe(key: string, wav: Uint8Array): Promise<string> {
  const response = await request(key, `models/${DICTATION_MODEL}:generateContent`, {
    timeout: DICTATION_TIMEOUT,
    body: {
      contents: [
        {
          role: 'user',
          parts: [
            { text: DICTATION_PROMPT },
            { inlineData: { mimeType: 'audio/wav', data: Buffer.from(wav).toString('base64') } },
          ],
        },
      ],
      generationConfig: { temperature: 0 },
    },
  });
  const reply = (await response.json()) as GeminiReply;
  const parts = reply.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((part) => !part.thought)
    .map((part) => part.text ?? '')
    .join('')
    .trim();
}

/** Streams the voice as 16 bit mono samples at 24 kHz. */
export async function* speak(
  key: string,
  text: string,
  voice: Voice,
  signal: AbortSignal,
): AsyncGenerator<Uint8Array> {
  const response = await request(key, `models/${VOICE_MODEL}:streamGenerateContent?alt=sse`, {
    signal,
    body: {
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { languageCode: 'de-DE', voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
      },
    },
  });
  let received = false;
  let buffer = '';
  for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    const events = buffer.split(/\r?\n\r?\n/);
    buffer = events.pop()!;
    for (const event of events) {
      for (const pcm of samples(event)) {
        received = true;
        yield pcm;
      }
    }
  }
  for (const pcm of samples(buffer)) {
    received = true;
    yield pcm;
  }
  if (!received) throw new Error('Gemini sent no audio.');
}

function* samples(event: string): Generator<Uint8Array> {
  const data = event.replace(/^data: ?/gm, '').trim();
  if (!data) return;
  for (const part of (JSON.parse(data) as GeminiReply).candidates?.[0]?.content?.parts ?? []) {
    if (part.inlineData) yield Buffer.from(part.inlineData.data, 'base64');
  }
}
