# O-Pi

**O-Pi** is a simplified, high-contrast, voice-first desktop AI assistant inspired by [pi-gui](https://www.pi-gui.com/) and powered by the [Pi coding agent](https://pi.dev/) runtime (`@earendil-works/pi-coding-agent`).

It was built as a gift for a mathematician in his late 80s who still does active research, has poor eyesight, and wants a calm, readable assistant that can **listen by voice**, **read answers aloud** (including mathematical notation), **do mathematical calculations**, and **inspect or edit Excel spreadsheets** on his behalf—all controllable from a **3-key + rotary knob USB macropad**.

---

## Why O-Pi?

Standard AI coding GUIs are packed with sidebars, terminal panes, git worktrees, and tiny text. O-Pi strips away all visual clutter and keeps only what matters:

- **Extra-large, high-contrast reading view**: Adjustable text size (`20pt`–`42pt`) with three high-contrast themes (Warm Ivory, Deep Charcoal, and Pure Black & White) and crisp KaTeX math rendering.
- **Voice Dictation + Read Aloud**:
  - **Speak** into the microphone; Gemini transcribes mathematical terms, Greek letters, and spreadsheet references accurately into the text box.
  - **Read Aloud** speaks responses naturally using a built-in **Math-to-Speech** engine (e.g., `\frac{a}{b}` becomes *"a over b"*, `x^2` becomes *"x squared"*, `\int` becomes *"the integral of"*).
- **Real Computer & Excel Access**:
  - Powered by Pi's agent runtime (`read`, `write`, `edit`, `bash`) plus dedicated **Excel tools** (`inspect_excel`, `edit_excel`, `open_file_on_screen`) using `exceljs`.
  - Automatically saves a timestamped backup in `.opi-backups/` before modifying any existing `.xlsx` file.
  - Can open modified spreadsheets directly in Excel so the user never has to hunt through folders or menus.
- **Free-Tier Gemini API Support (No Fixed Monthly Subscription)**:
  - Works out of the box with a free Google AI Studio **Gemini API key** (`gemini-2.5-flash`, `gemini-2.5-pro`, `gemini-2.5-flash-lite`), with optional pay-as-you-go billing on Google's side if usage grows.
- **3-Key + Rotary Knob USB Macropad Support**:
  - Designed for a programmable 3-key + 1-knob USB macropad (such as Amazon ASIN `B0GL7YG52T`), with global shortcuts so pressing a key brings O-Pi to the front and starts listening, sending, or reading aloud.

---

## Quick Start

### Prerequisites

- **Node.js 20+** and **npm**
- A free **Google Gemini API key** (see [docs/GEMINI_API_SETUP.md](docs/GEMINI_API_SETUP.md))

### Run in Development

```bash
git clone https://github.com/jacopodimatteo/O-Pi.git
cd O-Pi
npm install
npm run dev
```

On first launch, **Family Setup** opens so you (or a family member) can paste the Gemini API key, choose the workspace folder (e.g., `Documents`), pick a voice and text size, and test the macropad.

### Build & Package

```bash
# Typecheck, test, and build production bundles
npm run typecheck
npm test
npm run build

# Package an installer for macOS or Windows
npm run package:mac
npm run package:win
```

---

## Default Macropad Controls

| Physical Control | Action | Default Shortcut |
|---|---|---|
| **Key 1** | **Speak** (Start / Stop dictation) | `Ctrl/Cmd + Shift + 1` |
| **Key 2** | **Send** (or stop dictating & send) | `Ctrl/Cmd + Shift + 2` |
| **Key 3** | **Read Aloud** (Play / Pause / Replay) | `Ctrl/Cmd + Shift + 3` |
| **Knob Left** | Scroll Up / Smaller Text / Slower Speech | `Ctrl/Cmd + Shift + -` |
| **Knob Right** | Scroll Down / Larger Text / Faster Speech | `Ctrl/Cmd + Shift + =` |
| **Knob Click** | **Stop Reading** | `Ctrl/Cmd + Shift + 0` |

See [docs/MACROPAD_SETUP.md](docs/MACROPAD_SETUP.md) for programming instructions and a printable desk cheat sheet.

---

## Project Structure

```text
src/
├── main/           # Electron main process, Pi agent runtime, Excel tools, Gemini dictation, macropad
├── preload/        # Minimal contextBridge IPC API
├── renderer/       # Accessible React UI, high-contrast themes, KaTeX renderer, voice hooks
└── shared/         # Shared types, macropad defaults, LaTeX-to-speech converter
tests/              # Vitest unit tests (math-speech, Excel tools, macropad, config store)
docs/               # Family setup guides for Gemini API & 3-key USB macropad
```

---

## Attribution & License

- Built on the [Pi coding agent](https://pi.dev/) (`@earendil-works/pi-coding-agent`).
- Inspired by [pi-gui](https://www.pi-gui.com/) (`minghinmatthewlam/pi-gui`).
- Released under the [MIT License](LICENSE).
