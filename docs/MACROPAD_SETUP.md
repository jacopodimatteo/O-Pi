# The small keypad

O-Pi works with a USB keypad with three keys and a knob, such as ASIN `B0GL7YG52T`. The keys also work while Excel is in front.

| Keypad | What it does | Default |
|---|---|---|
| Key 1 | Sprechen: start and end dictation | `Ctrl+Alt+Shift+F1` |
| Key 2 | Senden: send, also straight from dictation. Stops a running answer | `Ctrl+Alt+Shift+F2` |
| Key 3 | Vorlesen: read, pause, continue | `Ctrl+Alt+Shift+F3` |
| Press the knob | stop reading | `Ctrl+Alt+Shift+F4` |
| Turn the knob left | scroll the chat up | `Ctrl+Alt+Shift+F5` |
| Turn the knob right | scroll the chat down | `Ctrl+Alt+Shift+F6` |

Earlier versions used `Ctrl+Shift+1` and similar. Excel uses some of those itself, so a keypad programmed for them needs new settings.

There are two ways to match keypad and O-Pi. One is enough.

**Program the keypad.** Enter the combinations above in the program of the manufacturer. The keypad remembers them, so any computer will do for this step.

**Teach O-Pi.** Open "Einstellungen", then "Kleines Tastenfeld". Click a field and press the key or turn the knob. O-Pi accepts combinations with Ctrl or Alt, the function keys, and the volume and media keys. It refuses plain letters and digits, because he needs them for writing.

If O-Pi shows "Diese Tasten benutzt schon ein anderes Programm", choose another combination.

## For the desk

```text
+--------------------------------------------------+
|  1  SPRECHEN   einmal drücken und sprechen,      |
|                noch einmal drücken: fertig       |
|  2  SENDEN     die Frage abschicken              |
|  3  VORLESEN   Antwort anhören, Pause, weiter    |
|                                                  |
|  KNOPF DREHEN    im Gespräch blättern            |
|  KNOPF DRÜCKEN   Vorlesen beenden                |
+--------------------------------------------------+
```
