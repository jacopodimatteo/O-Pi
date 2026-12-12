# The Google key for O-Pi

O-Pi uses Gemini through a key from Google AI Studio. There is no subscription. You do this once, for him.

## Create the key

1. Open [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and sign in with a Google account.
2. Create a key in a project **without billing** to stay on the free tier, or in a project with billing to pay per use.
3. Open O-Pi, paste the key and choose "Speichern". O-Pi checks it with Google and stores it encrypted for this Windows account. To replace it later, use "Einstellungen".

## Free or paid

| | Free tier | Paid |
|---|---|---|
| Cost | none | per use, no monthly fee |
| Limits | a fixed number of requests per minute and per day | much higher |
| Your data | Google may use it to improve its products | not used for that |

- Google shows the current limits of your project in AI Studio and the prices on its [pricing page](https://ai.google.dev/gemini-api/docs/pricing). Both change, so they are not repeated here.
- A project with prepaid credit stops working when the credit is used up, even for models that have a free tier. O-Pi then says "Das Guthaben bei Google ist aufgebraucht". Add credit, or use a key from a project without billing.
- On the free tier O-Pi says "Für heute ist das kostenlose Kontingent bei Google aufgebraucht" when the daily limit is reached.
- With billing, set a budget alert so that no bill surprises you.

## Models

| Purpose | Model | Where in the code |
|---|---|---|
| Answers and Excel | `gemini-4-hydrogen` | `src/main/chat/engine.ts` |
| Dictation | `gemini-3.5-flash-lite` | `src/main/speech/gemini.ts` |
| Reading aloud | `gemini-3.8-flash-lite-tts` | `src/main/speech/gemini.ts` |
