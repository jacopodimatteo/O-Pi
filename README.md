# O-Pi

## Hermes Desktop

Use the [German setup guide](hermes/README.md) with the **O-Pi-Hermes-Windows-x64** artifact from the Windows workflow. Extract both archives if GitHub wraps the package in another ZIP. The plugin adds a workbook pane and six tools to the original Hermes app. It keeps its data separate from both app installations. The stand-alone O-Pi app remains available below.

To build the plugin on a development machine, run `npm ci`, `node hermes/test.mjs`, then `node hermes/windows.mjs`. The output is `dist/O-Pi-Hermes-Windows-x64.zip`. Use a local, single-user Hermes profile with no remote clients. The plugin limits its own tools to the workbook folder. Other tools in the host have their own permissions.

## Stand-alone O-Pi

O-Pi is a German desktop assistant for a retired mathematician who still does research, sees poorly and finds Excel hard to use. He speaks a question, O-Pi answers, and the workbook it works on lies beside the chat in large type.

![O-Pi with a workbook beside the chat](docs/o-pi.png)

## What it does

- **Sprechen, Senden, Vorlesen.** Three large buttons, also on a small USB keypad. Dictation and voice come from Gemini. Nothing is read aloud until he asks.
- **Excel without Excel's menus.** O-Pi creates, reads and changes `.xlsx` and `.xlsm` files itself. The panel shows the whole sheet with calculated values and marks the cells an answer is about. He can mark cells and ask about them, type into cells in German notation, and open the file in Excel with one button.
- **Safe changes.** O-Pi copies a workbook before every change, and "Rückgängig" takes the last change back. Charts, comments and other parts that O-Pi does not touch stay as they were.
- **Mathematics.** Formulas are typeset, and read aloud as German sentences. O-Pi can run Python (SymPy and others) for exact results.
- **Chats.** All chats stay in the list on the left, with titles written by the model.

## Install on Windows

1. Get `O-Pi-Setup-2.0.0.exe`, from the "Windows" workflow of this repository or by running `npm run package:win`.
2. Run it. It needs no administrator rights. The file is not signed, so Windows shows "Der Computer wurde durch Windows geschützt". Choose "Weitere Informationen", then "Trotzdem ausführen".
3. O-Pi asks once for a Google key. See [docs/GEMINI_API_SETUP.md](docs/GEMINI_API_SETUP.md).
4. Set up the keypad with [docs/MACROPAD_SETUP.md](docs/MACROPAD_SETUP.md).

Excel is only needed for the button "In Excel öffnen". While a workbook is open in Excel, Windows locks it, and O-Pi asks him to close it there before it changes the file.

## Good to know

- The assistant may read files and run programs on the computer without asking for each step. It is told to ask before it deletes or replaces a file or sends anything. That is an instruction to the model and not a technical barrier.
- The panel does not draw charts. They appear in Excel.
- Old `.xls` files have to be saved as `.xlsx` in Excel first.
- The first calculation in Python downloads Python and takes longer.
- Everything O-Pi stores is in `%APPDATA%\O-Pi`: chats, settings, copies of changed workbooks in `backups`, and technical error reports in `o-pi.log`.

## Development

```sh
npm install
npm run dev          # start with live reload
npm run typecheck
npm test             # Excel files, formulas, speech text, error messages
npm run test:e2e     # the real app with real goose against a simulated Gemini
npm run package:win  # dist/O-Pi-Setup-<version>.exe, also works on a Mac
```

The answers come from [goose](https://github.com/aaif-goose/goose), which O-Pi runs unchanged as a child process. [AGENTS.md](AGENTS.md) explains how the code is organised.

## Licence

MIT. [NOTICE](NOTICE) lists the software by others that O-Pi contains.
