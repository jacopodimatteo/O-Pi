# Setting Up a Free Gemini API Key for O-Pi

O-Pi uses your own **Google Gemini API key** so there is **no fixed monthly subscription**. Google AI Studio offers a generous **free tier** on Gemini Flash and Pro models, and you can optionally attach a billing account (credit card) so it seamlessly continues if you ever exceed the free daily or per-minute limits.

---

## Step 1: Create Your API Key

1. Open **[Google AI Studio](https://aistudio.google.com/apikey)** in a web browser and sign in with a Google account.
2. Click **Create API key**.
3. Choose an existing Google Cloud project or click **Create API key in new project**.
4. Copy the generated key (it starts with `AIza...`).

---

## Step 2: (Optional) Enable Pay-As-You-Go Backup

By default, a new Google AI Studio key starts on the **Free Tier**:
- No credit card is required.
- You will never be charged.
- If you hit a per-minute or daily limit, O-Pi simply shows a friendly message asking you to wait a moment.

If you want uninterrupted access during heavy research sessions:
1. In Google AI Studio, open **API keys** and click **Set up billing** next to your project.
2. Link a Google Cloud billing account with a credit card.
3. Set a comfortable monthly **budget alert** in Google Cloud Billing (for example, €5 or $5/month) so you always stay in control.

---

## Step 3: Enter the Key in O-Pi

1. Open **O-Pi**.
2. Click **Family Setup** in the top-right corner (or press `Cmd/Ctrl + Shift + ,`).
3. On the **AI & Files** tab, paste the key into **Gemini API Key**.
4. Click **Test Key** to verify the connection.
5. Choose your preferred model:
   - **Gemini 2.5 Flash (Recommended)**: Fast, accurate, great free-tier limits, and used for voice dictation.
   - **Gemini 2.5 Pro (Deep Math)**: Best for long mathematical derivations and proofs.
   - **Gemini 2.5 Flash-Lite**: Highest free-tier daily quota.
6. Click **Save & Close**.
