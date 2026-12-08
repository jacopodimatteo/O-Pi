const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const TTS_MODELS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"] as const;

export interface StreamTtsCallbacks {
  onChunk: (audioBase64: string, sampleRate: number) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

function parseSampleRate(mimeType: string): number {
  const match = /rate=(\d+)/i.exec(mimeType);
  if (match?.[1]) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 24000;
}

/**
 * Streams Gemini TTS audio chunks via SSE (`streamGenerateContent?alt=sse`)
 * so playback starts in ~1-2 seconds instead of waiting for the full audio.
 */
export async function streamSpeechWithGemini(
  text: string,
  apiKey: string,
  voiceName: string,
  languageCode: string,
  signal: AbortSignal,
  callbacks: StreamTtsCallbacks,
): Promise<void> {
  const trimmedKey = apiKey.trim();
  const trimmedText = text.trim();

  if (!trimmedKey) {
    callbacks.onError(
      "Kein Google-Gemini-API-Schlüssel gefunden. Bitte unter Einstellungen → Anbieter eintragen.",
    );
    return;
  }
  if (!trimmedText) {
    callbacks.onDone();
    return;
  }

  const bodyJson = JSON.stringify({
    contents: [{ parts: [{ text: trimmedText }] }],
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
    let lastError = "Vorlesen fehlgeschlagen.";

    for (const model of TTS_MODELS) {
      if (signal.aborted) return;

      const url = `${GEMINI_API_BASE}/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(
        trimmedKey,
      )}`;

      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: bodyJson,
        signal,
      });

      if (response.status === 404) {
        lastError = `TTS-Modell ${model} nicht verfügbar.`;
        continue;
      }

      if (!response.ok) {
        if (response.status === 429) {
          callbacks.onError("Gemini-Sprachlimit kurzzeitig erreicht. Bitte warten Sie einen Moment.");
          return;
        }
        const errBody = await response.text().catch(() => "");
        callbacks.onError(
          `Vorlesen fehlgeschlagen (${response.status}): ${errBody.slice(0, 140)}`,
        );
        return;
      }

      const body = response.body;
      if (!body) {
        callbacks.onError("Keine Audio-Antwort von Gemini erhalten.");
        return;
      }

      const reader = body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let emittedAny = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (signal.aborted) {
          await reader.cancel().catch(() => {});
          return;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === "[DONE]") continue;

          try {
            const parsed = JSON.parse(jsonStr) as {
              candidates?: Array<{
                content?: {
                  parts?: Array<{
                    inlineData?: { mimeType?: string; data?: string };
                  }>;
                };
              }>;
            };
            const parts = parsed.candidates?.[0]?.content?.parts ?? [];
            for (const part of parts) {
              if (part.inlineData?.data) {
                emittedAny = true;
                const sr = parseSampleRate(part.inlineData.mimeType ?? "audio/L16;rate=24000");
                callbacks.onChunk(part.inlineData.data, sr);
              }
            }
          } catch {
            // Ignore partial JSON frames
          }
        }
      }

      if (!signal.aborted) {
        if (!emittedAny) {
          callbacks.onError("Gemini hat keine Audiodaten zurückgegeben.");
        } else {
          callbacks.onDone();
        }
      }
      return;
    }

    if (!signal.aborted) {
      callbacks.onError(lastError);
    }
  } catch (err) {
    if (signal.aborted) return;
    callbacks.onError(
      `Netzwerkfehler beim Vorlesen: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
