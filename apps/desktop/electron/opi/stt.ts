const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const STT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"] as const;

export interface SttResult {
  ok: boolean;
  text?: string;
  error?: string;
}

export async function transcribeAudioWithGemini(
  audioBase64: string,
  mimeType: string,
  apiKey: string,
  languageHint = "de-DE",
): Promise<SttResult> {
  if (!apiKey.trim()) {
    return {
      ok: false,
      error: "Kein Google-Gemini-API-Schlüssel gefunden. Bitte unter Einstellungen → Anbieter eintragen.",
    };
  }
  if (!audioBase64.trim()) {
    return { ok: false, error: "Es wurde kein Ton aufgenommen." };
  }

  const cleanMimeType = mimeType.split(";")[0]?.trim() || "audio/webm";
  const prompt = [
    "Transcribe the user's spoken audio verbatim.",
    `Language hint: ${languageHint}.`,
    "The speaker is a mathematician, so pay careful attention to mathematical terms, Greek letters, variable names, and spreadsheet references.",
    "Return ONLY the transcribed text with natural punctuation and no commentary.",
    "If the audio is silent or unintelligible, return an empty string.",
  ].join(" ");

  const bodyJson = JSON.stringify({
    contents: [
      {
        parts: [
          { text: prompt },
          { inlineData: { mimeType: cleanMimeType, data: audioBase64 } },
        ],
      },
    ],
    generationConfig: { temperature: 0 },
  });

  try {
    let lastError = "Spracherkennung fehlgeschlagen.";
    for (const model of STT_MODELS) {
      const url = `${GEMINI_API_BASE}/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey.trim(),
      )}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: bodyJson,
      });

      if (response.status === 404) {
        lastError = `Modell ${model} nicht verfügbar.`;
        continue;
      }

      if (!response.ok) {
        if (response.status === 400 || response.status === 401 || response.status === 403) {
          return { ok: false, error: "Der Gemini-API-Schlüssel ist ungültig." };
        }
        if (response.status === 429) {
          return {
            ok: false,
            error: "Gemini-Limit kurzzeitig erreicht. Bitte warten Sie einen Moment.",
          };
        }
        const errBody = await response.text().catch(() => "");
        return {
          ok: false,
          error: `Spracherkennung fehlgeschlagen (${response.status}): ${errBody.slice(0, 140)}`,
        };
      }

      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("")
          .trim() ?? "";

      return { ok: true, text };
    }
    return { ok: false, error: lastError };
  } catch (err) {
    return {
      ok: false,
      error: `Netzwerkfehler bei Spracherkennung: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
