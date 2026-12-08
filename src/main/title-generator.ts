const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

/**
 * Generates a concise, searchable German title (2-5 words) for a conversation
 * using gemini-3.5-flash-lite. Returns null if generation fails.
 */
export async function generateConversationTitle(
  userText: string,
  assistantText: string,
  apiKey: string
): Promise<string | null> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey || !userText.trim()) return null;

  const prompt = [
    "Erstelle einen kurzen, prägnanten deutschen Titel (2 bis 5 Wörter) für dieses Gespräch.",
    "Keine Anführungszeichen, kein Punkt am Ende, keine Erklärung — nur den Titel.",
    "",
    `Nutzer: ${userText.slice(0, 400)}`,
    `Assistent: ${assistantText.slice(0, 400)}`,
  ].join("\n");

  try {
    const url = `${GEMINI_API_BASE}/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
      trimmedKey
    )}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 24,
        },
      }),
    });

    if (!response.ok) return null;

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const raw =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .replace(/["'„“‚‘.\n\r]+/g, " ")
        .replace(/\s+/g, " ")
        .trim() ?? "";

    if (!raw) return null;
    return raw.length > 56 ? raw.slice(0, 55) + "…" : raw;
  } catch {
    return null;
  }
}
