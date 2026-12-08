# Setting Up a Free Gemini API Key for O-Pi

O-Pi uses your own **Google Gemini API key** so there is **no fixed monthly subscription**. Google AI Studio offers a **free tier** on Gemini models, and you can optionally attach a Google Cloud billing account (credit card) for pay-as-you-go usage if you ever hit free rate limits.

---

## Step 1: Create Your API Key

1. Open **[Google AI Studio](https://aistudio.google.com/apikey)** in a web browser and sign in with a Google account.
2. Click **Create API key**.
3. Copy the generated key (it starts with `AIza...`).

---

## Step 2: Free Tier vs. Paid Tier (Are They Really Free?)

- **Free Tier (No credit card required):**
  - You pay **$0.00** for input and output tokens within Google's free per-minute / per-day rate limits.
  - Trade-off: Google may use free-tier prompts/responses to improve its products (outside EEA/UK/Switzerland rules) and rate limits are tighter.
- **Paid Tier (When you attach a credit card):**
  - As soon as a project has billing enabled, **all** requests on that project are billed per token from the first request (not after a free allowance), with higher rate limits and no training on your data.
  - You can set a monthly budget alert in Google Cloud Billing (e.g., €5 or $5/month).

---

## Step 3: Available Models & Estimated Cost (10–20 Prompts / Day)

Assuming **10–20 prompts/day** (with typical ~1,500 input tokens + ~500 output tokens per prompt, plus ~20s voice dictation and ~45s Read Aloud via Gemini TTS per turn):

| Role | Model | Paid Rate (per 1M tokens) | Est. Cost / Day (10–20 prompts) |
|---|---|---|---|
| **Chat / Excel (Default)** | `gemini-3.5-flash-lite` | $0.30 in / $2.50 out | **~$0.017 – $0.034 / day** (~$0.50–$1/mo) |
| **Chat / Excel (Balanced)** | `gemini-3.8-flash` | $0.75 in / $3.75 out | **~$0.03 – $0.06 / day** (~$0.90–$1.80/mo) |
| **Chat / Excel (Strong Math)** | `gemini-4-hydrogen` | $1.50 in / $7.50 out | **~$0.06 – $0.12 / day** (~$1.80–$3.60/mo) |
| **Chat / Excel (Open)** | `gemma-4-31b-it` | $0.00 (Free) | **$0.00 / day** |
| **Voice Dictation (STT)** | `gemini-3.5-flash-lite` | $0.30 in / $2.50 out | **~$0.002 / day** (included above) |
| **Read Aloud (Gemini TTS)** | `gemini-3.8-flash-lite-tts` | $0.50 text in / $6.00 audio out | **~$0.07 – $0.14 / day** (~$2–$4/mo) |

> **Tip:** If you want to keep costs near zero even on a paid account, switch **Voice Engine** in **Setup → Display & Voice** to **Built-in System Voice (Free / Offline)**, which uses your computer's native voice at $0.

---

## Step 4: Enter the Key in O-Pi

1. Open **O-Pi** and click **Setup** in the top-right corner (`Cmd/Ctrl + Shift + ,`).
2. Paste your key into **Google Gemini API Key** and click **Test key**.
3. Pick your preferred model (`Gemini 3.5 Flash-Lite` or `Gemini 4 Hydrogen`) and click **Save**.
