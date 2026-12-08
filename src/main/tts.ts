import type { SynthesisResult } from "../shared/types.js";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const TTS_MODELS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"] as const;

export function pcmToWavBuffer(
  pcm: Buffer,
  sampleRate = 24000,
  channels = 1,
  bitDepth = 16
): Buffer {
  const byteRate = (sampleRate * channels * bitDepth) / 8;
  const blockAlign = (channels * bitDepth) / 8;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // PCM format = 1
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitDepth, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function parseSampleRate(mimeType: string): number {
  const match = /rate=(\d+)/i.exec(mimeType);
  if (match?.[1]) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 24000;
}

export async function synthesizeSpeechWithGemini(
  text: string,
  apiKey: string,
  voiceName = "Kore",
  languageCode = "de-DE"
): Promise<SynthesisResult> {
  const trimmedKey = apiKey.trim();
  const trimmedText = text.trim();

  if (!trimmedKey) {
    return { ok: false, error: "Kein Gemini-API-Schlüssel hinterlegt." };
  }
  if (!trimmedText) {
    return { ok: false, error: "Kein Text zum Vorlesen vorhanden." };
  }

  const bodyJson = JSON.stringify({
    contents: [
      {
        parts: [
          {
            text: trimmedText,
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: voiceName || "Kore",
          },
        },
        languageCode: languageCode || "de-DE",
      },
    },
  });

  try {
    let lastError = "Gemini text-to-speech failed.";
    for (const model of TTS_MODELS) {
      const url = `${GEMINI_API_BASE}/models/${model}:generateContent?key=${encodeURIComponent(
        trimmedKey
      )}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: bodyJson,
      });

      if (response.status === 404) {
        lastError = `TTS model ${model} not available.`;
        continue;
      }

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        if (response.status === 429) {
          return {
            ok: false,
            error: "Gemini-Sprachlimit kurzzeitig erreicht. Bitte warten Sie einen Moment.",
          };
        }
        return {
          ok: false,
          error: `Gemini TTS failed (${response.status}): ${errBody.slice(0, 160)}`,
        };
      }

      const data = (await response.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { mimeType?: string; data?: string };
            }>;
          };
        }>;
      };

      const inline = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)
        ?.inlineData;

      if (!inline?.data) {
        return { ok: false, error: "Gemini returned no audio data." };
      }

      const rawMime = inline.mimeType ?? "audio/L16;rate=24000";
      const lowerMime = rawMime.toLowerCase();
      if (lowerMime.includes("l16") || lowerMime.includes("pcm")) {
        const pcmBuf = Buffer.from(inline.data, "base64");
        const wavBuf = pcmToWavBuffer(pcmBuf, parseSampleRate(rawMime));
        return {
          ok: true,
          audioBase64: wavBuf.toString("base64"),
          mimeType: "audio/wav",
        };
      }

      return {
        ok: true,
        audioBase64: inline.data,
        mimeType: rawMime,
      };
    }

    return { ok: false, error: lastError };
  } catch (err) {
    return {
      ok: false,
      error: `Could not reach Gemini TTS: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
