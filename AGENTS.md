# Repo Guidelines

These rules apply for the full session.

## Product

- O-Pi Tabellen is a plugin for Hermes Desktop. It is for one person: a German mathematician in his late 80s who sees poorly and finds Excel hard. Judge every change by whether it makes his day easier.
- Everything he sees or hears is German, in "Sie" form, without technical terms, prices, model names or English error texts.
- Few controls, all visible and labelled. Do not add panes, settings or hidden features. Delete what is not needed.
- A table appears once, in the pane, in full and with values. The chat does not repeat it.
- Nothing is read aloud unless he asks. There is never more than one voice.
- Never lose his work: every change to a workbook goes through `Backups`, and untouched parts of a file stay byte for byte the same.

## Workflow

- Define success criteria before coding; if unclear, stop and clarify.
- For non-trivial work, plan verification before editing: name the user flow, the observable result and the failure cases.
- Work is not done until `npm run typecheck` and `npm test` pass. Check changes he can see in Hermes on Windows, with the package from `npm run package`.
- Do not create or switch to new branches unless the user asks.
- Commit in small focused checkpoints; don't batch unrelated changes.
- Before closing non-trivial work, review the diff for unnecessary abstractions, duplicate paths and obsolete code.

## Safety

- Never delete user session history, cached transcripts, screenshots, or temp artifacts without approval.
- Treat files you didn't edit as read-only when multiple agents may be working.
- Ask before destructive commands or history rewrites.

## Structure

- `src`: the workbook code that the worker and the pane share.
  - `xlsx.ts` edits the file in place. `workbook.ts` adds calculation with IronCalc. `backups.ts` copies a workbook before every change.
  - `desk.ts` holds the workbook of each chat. `tools.ts` defines the tools the model calls. `errors.ts` turns problems into German sentences.
  - `Grid.tsx` and `grid.css` draw a sheet in the pane.
- `hermes`: the plugin.
  - `__init__.py` registers the tools and runs `worker.mjs` with the bundled Node for each call. It stores what the pane shows per chat.
  - `pane.jsx` is the table pane. `dashboard/plugin_api.py` gives it the current view.
  - `install.cjs` and `Einrichten.cmd` install the plugin. `windows.mjs` builds the Windows package. `test.mjs` tests the worker and the installer.
  - `README.md` is the German setup guide for his family.
- Hermes stays the published program. Do not patch it. Use its plugin interface and its settings.

## Source of truth

- Root `AGENTS.md` is the repo instruction source of truth. Root `CLAUDE.md` stays a symlink to it.
