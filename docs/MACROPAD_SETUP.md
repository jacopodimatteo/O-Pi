# 3-Key + Rotary Knob USB Macropad Setup Guide

O-Pi is designed to pair with a programmable **3-key + 1-rotary-knob USB macropad** (such as the mini mechanical macropad on Amazon, ASIN `B0GL7YG52T`).

Because the macropad stores keystrokes directly in its onboard memory, **you only need to program it once**—after that, it works on your grandfather's Mac or Windows PC automatically without running any extra background software.

---

## 1. Recommended Key Mapping

Program the macropad using its vendor configuration utility (or QMK/VIA if supported) with the following shortcuts:

### On Windows (`Ctrl`)
| Physical Input | O-Pi Action | Shortcut to Program |
|---|---|---|
| **Key 1** | **Speak** (Start / Stop dictation) | `Ctrl + Shift + 1` |
| **Key 2** | **Send** (Send or stop dictating & send) | `Ctrl + Shift + 2` |
| **Key 3** | **Read Aloud** (Play / Pause / Replay) | `Ctrl + Shift + 3` |
| **Knob Left (CCW)** | Scroll Up / Smaller Text / Slower Speech | `Ctrl + Shift + -` |
| **Knob Right (CW)** | Scroll Down / Larger Text / Faster Speech | `Ctrl + Shift + =` |
| **Knob Press (Click)** | **Stop Reading** | `Ctrl + Shift + 0` |

### On macOS (`Cmd` / `⌘`)
If you are programming the macropad for a Mac, use `Cmd` (`Win`/`Command` key in most macropad configurators) instead of `Ctrl`:

| Physical Input | O-Pi Action | Shortcut to Program |
|---|---|---|
| **Key 1** | **Speak** | `Cmd + Shift + 1` |
| **Key 2** | **Send** | `Cmd + Shift + 2` |
| **Key 3** | **Read Aloud** | `Cmd + Shift + 3` |
| **Knob Left (CCW)** | Scroll Up / Smaller Text / Slower Speech | `Cmd + Shift + -` |
| **Knob Right (CW)** | Scroll Down / Larger Text / Faster Speech | `Cmd + Shift + =` |
| **Knob Press (Click)** | **Stop Reading** | `Cmd + Shift + 0` |

> **Tip:** You can also customize any of these shortcuts inside **Family Setup → Macropad** in O-Pi, and use the **Live Macropad Tester** to confirm every button and knob turn registers properly.

---

## 2. Printable Desk Cheat Sheet (For Grandpa)

Cut or print this box and tape it right next to the 3-key keypad:

```text
+-------------------------------------------------------+
|                    O-PI KEYPAD                        |
|                                                       |
|   [ Key 1 ]   SPEAK      Press once to talk.          |
|                          Press again to stop.         |
|                                                       |
|   [ Key 2 ]   SEND       Send your question to O-Pi.  |
|                          (Also stops talking & sends) |
|                                                       |
|   [ Key 3 ]   READ       Hear the answer aloud,       |
|                          or pause / resume reading.   |
|                                                       |
|   ( Knob  )   TURN       Scroll page (or text size)   |
|               PRESS      Stop reading immediately     |
+-------------------------------------------------------+
```
