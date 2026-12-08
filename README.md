# O-Pi

**O-Pi** is a simplified, German-localized, voice-first fork of [pi-gui](https://www.pi-gui.com/) (`minghinmatthewlam/pi-gui`), powered by the [Pi coding agent](https://pi.dev/) runtime (`@earendil-works/pi-coding-agent`).

It is designed as an accessible desktop assistant for a mathematician in his late 80s with poor eyesight:

- **Authentic `pi-gui` UI, Stripped of Developer Clutter**: Keeps `pi-gui`'s clean left sidebar (with automatic LLM-generated conversation titles), readable timeline, and native expandable tool cards—without code diffs, terminals, worktree panels, or extension clutter.
- **German Localization & Larger Readable Text**: Defaults to German (`de`) with an increased base reading font size (`20px`).
- **Gemini Voice Dictation & Low-Latency Streaming Read Aloud**:
  - **Sprechen** records microphone audio and transcribes mathematical terms via `gemini-3.5-flash-lite`.
  - **Vorlesen** streams audio chunks directly from `gemini-3.8-flash-lite-tts` (`languageCode: "de-DE"`) via Web Audio API so playback starts in ~1–2 seconds—triggered manually only (no unexpected auto-play).
- **3-Key + Rotary Knob USB Macropad Support**: Global shortcuts for Key 1 (`Cmd/Ctrl+Shift+1` Sprechen), Key 2 (`Cmd/Ctrl+Shift+2` Senden), Key 3 (`Cmd/Ctrl+Shift+3` Vorlesen/Pause), Knob Left/Right (`Cmd/Ctrl+Shift+-` / `=` Scrollen), and Knob Click (`Cmd/Ctrl+Shift+0` Stopp).

---

## Quick Start

```bash
git clone https://github.com/jacopodimatteo/O-Pi.git
cd O-Pi
pnpm install
pnpm build:shared
pnpm dev
```

See [docs/GEMINI_API_SETUP.md](docs/GEMINI_API_SETUP.md) for setting up a free Google AI Studio Gemini API key, and [docs/MACROPAD_SETUP.md](docs/MACROPAD_SETUP.md) for programming the 3-key USB macropad.

---

## Attribution & License

- Forked from [pi-gui](https://github.com/minghinmatthewlam/pi-gui) (MIT License).
- Powered by `@earendil-works/pi-coding-agent`.
- Released under the [MIT License](LICENSE).
