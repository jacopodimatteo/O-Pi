import type { ApiKeyTestResult, TranscriptionResult } from "../shared/types.js";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const STT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"] as const;

export async function transcribeAudioWithGemini(
  audioBase64: string,
  mimeType: string,
  apiKey: string,
  languageHint = "de-DE"
): Promise<TranscriptionResult> {
  if (!apiKey.trim()) {
    return {
      ok: false,
      error: "Kein Gemini-API-Schlüssel hinterlegt. Bitte unter „Einstellungen“ eintragen.",
    };
  }

  if (!audioBase64.trim()) {
    return {
      ok: false,
      error: "Es wurde kein Ton aufgenommen. Bitte versuchen Sie es erneut.",
    };
  }

  const cleanMimeType = mimeType.split(";")[0]?.trim() || "audio/webm";
  const prompt = [
    `Transcribe the user's spoken audio verbatim.`,
    `Language hint: ${languageHint}.`,
    `The speaker is a mathematician, so pay careful attention to mathematical terms, Greek letters, variable names, and spreadsheet references (like "column B", "sheet 2", "integral", "matrix", "eigenvalue").`,
    `Return ONLY the transcribed text, with natural punctuation and no commentary or quotation marks.`,
    `If the audio is silent or unintelligible, return an empty string.`,
  ].join(" ");

  const bodyJson = JSON.stringify({
    contents: [
      {
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: cleanMimeType,
              data: audioBase64,
            },
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
    },
  });

  try {
    let lastError = "Voice transcription failed.";
    for (const model of STT_MODELS) {
      const url = `${GEMINI_API_BASE}/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey.trim()
      )}`;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: bodyJson,
      });

      if (response.status === 404) {
        lastError = `Model ${model} was not found.`;
        continue;
      }

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        if (response.status === 400 || response.status === 401 || response.status === 403) {
          return {
            ok: false,
            error: "Der Gemini-API-Schlüssel ist ungültig oder hat keine Berechtigung.",
          };
        }
        if (response.status === 429) {
          return {
            ok: false,
            error: "Das Gemini-Anfragelimit wurde kurzzeitig erreicht. Bitte warten Sie einen Moment.",
          };
        }
        return {
          ok: false,
          error: `Spracherkennung fehlgeschlagen (${response.status}): ${errBody.slice(0, 180)}`,
        };
      }

      const data = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? "")
          .join("")
          .trim() ?? "";

      return { ok: true, text };
    }

    return { ok: false, error: lastError };
  } catch (err) {
    return {
      ok: false,
      error: `Could not reach Gemini for transcription: ${
        err instanceof Error ? err.message : String(err)
      }`,
    };
  }
}

export async function testGeminiApiKey(apiKey: string): Promise<ApiKeyTestResult> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, message: "Please enter a Gemini API key first." };
  }

  try {
    const url = `${GEMINI_API_BASE}/models?key=${encodeURIComponent(trimmed)}`;
    const response = await fetch(url, { method: "GET" });
    if (response.ok) {
      return { ok: true, message: "API-Schlüssel ist gültig und mit Google Gemini verbunden." };
    }
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      return { ok: false, message: "Ungültiger API-Schlüssel. Bitte prüfen Sie den Schlüssel in Google AI Studio." };
    }
    return { ok: false, message: `Gemini antwortete mit Status ${response.status}.` };
  } catch (err) {
    return {
      ok: false,
      message: `Network error testing key: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
