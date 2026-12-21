# O-Pi Tabellen

O-Pi Tabellen is a plugin for Hermes Agent Desktop on Windows. It is made for a retired German mathematician who still does research, sees poorly and finds Excel hard to use. He asks in the chat, and the workbook the answer is about appears beside the chat in large type, with the cells marked.

## What it does

- **Tools for the model.** Six tools list, read, show, write, format and undo changes in `.xlsx` and `.xlsm` files in `%USERPROFILE%\O-Pi Tabellen`. Formulas are calculated with IronCalc, without Excel.
- **A table pane.** It shows the whole sheet with calculated values and marks the cells the answer is about. It has a button for each sheet, and it shows the new state a few seconds after the file is saved in Excel.
- **Safe changes.** The plugin copies a workbook before every change, and an undo takes the last change back. It refuses an undo after the file was changed elsewhere. Charts, comments and other parts it does not touch stay byte for byte the same.

## Install

Download **O-Pi-Hermes-Windows-x64.zip** from the [latest release](https://github.com/jacopodimatteo/O-Pi/releases/latest), extract it and open `O-Pi\Einrichten.cmd`. The script installs Hermes from the Microsoft Store if it is missing, waits while someone enters the model provider key in Hermes, then installs the plugin, applies the Hermes settings and opens Hermes again. Hermes asks once before it shows a pane from a local plugin, so one switch in Hermes Market stays manual. The [German setup guide](hermes/README.md) has the steps for his family.

The script turns off the Hermes tools that change files, run programs or act elsewhere, because they could get around the backups. The plugin limits its own tools to the workbook folder.

To publish a new version, raise `version` in `package.json`, then push a tag such as `v1.0.1`. The Windows workflow tests the package and attaches it to a GitHub release.

## Development

```sh
npm ci
npm run typecheck
npm test          # workbook unit tests, then the worker and the installer
npm run package   # dist/O-Pi-Hermes-Windows-x64.zip, also works on a Mac
```

[AGENTS.md](AGENTS.md) explains how the code is organised.

## Licence

MIT. [NOTICE](NOTICE) lists the software by others that the package contains.
