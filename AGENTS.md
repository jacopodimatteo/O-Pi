# Repo Guidelines

These rules apply for the full session.

## Product

- O-Pi is for one person: a German mathematician in his late 80s who sees poorly and finds Excel hard. Judge every change by whether it makes his day easier.
- Everything he sees or hears is German, in "Sie" form, without technical terms, prices, model names or English error texts.
- Few controls, all visible and labelled. Do not add panels, settings or hidden features. Delete what is not needed.
- A table appears once, in the panel, in full and with values. The chat does not repeat it.
- Nothing is read aloud unless he asks. There is never more than one voice.
- Never lose his work: every change to a workbook goes through `Backups`, and untouched parts of a file stay byte for byte the same.

## Workflow

- Define success criteria before coding; if unclear, stop and clarify.
- For non-trivial work, plan verification before editing: name the user flow, the observable result and the failure cases.
- Desktop work is not done until it is verified on the real Electron window: `npm run test:e2e`.
- Do not create or switch to new branches unless the user asks.
- Commit in small focused checkpoints; don't batch unrelated changes.
- Before closing non-trivial work, review the diff for unnecessary abstractions, duplicate paths and obsolete code.

## Safety

- Never delete user session history, cached transcripts, screenshots, or temp artifacts without approval.
- Treat files you didn't edit as read-only when multiple agents may be working.
- Ask before destructive commands or history rewrites.

## Structure

- `src/main`: owns all state, files, secrets and network access.
  - `chat/`: runs goose (`goose acp`) and turns its updates into messages. Our system prompt is in `prompts.ts`. Keep it short.
  - `tables/`: `xlsx.ts` edits the file in place, `workbook.ts` adds calculation with IronCalc, `desk.ts` holds the workbook of each chat, `tools.ts` offers it to goose over MCP.
  - `speech/`: dictation and voice from Gemini, and the text that is spoken.
- `src/preload`: the narrow bridge. The window has no access to Node.
- `src/renderer`: shows `AppState` and sends commands. The types are in `src/shared/app.ts`.
- goose stays the published program. Do not fork it or copy its behaviour. Its version is pinned in `package.json`.
- For tests, `O_PI_DATA_DIR`, `O_PI_WORK_DIR`, `O_PI_API_KEY`, `O_PI_GEMINI_URL` and `O_PI_APP` replace his folders, the key, Google and the app under test.

## Source of truth

- Root `AGENTS.md` is the repo instruction source of truth. Root `CLAUDE.md` stays a symlink to it.
