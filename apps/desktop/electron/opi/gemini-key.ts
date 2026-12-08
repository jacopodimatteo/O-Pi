import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";

export function resolveGoogleApiKey(): string {
  const envKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  if (envKey) return envKey;

  const candidates = [
    join(os.homedir(), ".pi", "agent", "auth.json"),
    process.env.PI_CODING_AGENT_DIR ? join(process.env.PI_CODING_AGENT_DIR, "auth.json") : "",
  ].filter(Boolean);

  for (const authPath of candidates) {
    try {
      if (!existsSync(authPath)) continue;
      const parsed = JSON.parse(readFileSync(authPath, "utf8")) as Record<
        string,
        { key?: string; apiKey?: string } | undefined
      >;
      const cred = parsed.google;
      if (cred?.key?.trim()) return cred.key.trim();
      if (cred?.apiKey?.trim()) return cred.apiKey.trim();
    } catch {
      // Ignore unreadable auth.json
    }
  }

  return "";
}
