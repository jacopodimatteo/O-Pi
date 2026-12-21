# O-Pi Tabellen für Hermes Desktop

## Einmalige Einrichtung am Windows-PC

Sie benötigen Windows 11 ab Version 22H2 auf einem PC mit Intel- oder AMD-Prozessor, eine Internetverbindung und den Zugangsschlüssel Ihres KI-Anbieters, zum Beispiel für [Google Gemini](https://hermesagent.com/docs/guides/google-gemini). Melden Sie sich mit dem normalen Windows-Konto Ihres Großvaters an.

1. Laden Sie **O-Pi-Hermes-Windows-x64.zip** von [github.com/jacopodimatteo/O-Pi/releases/latest](https://github.com/jacopodimatteo/O-Pi/releases/latest) herunter. Klicken Sie mit der rechten Maustaste auf die Datei, wählen Sie **Alle extrahieren** und bestätigen Sie.
2. Öffnen Sie im entpackten Ordner O-Pi die Datei **Einrichten.cmd**. Das Paket ist nicht signiert. Fragt Windows nach, wählen Sie **Ausführen** oder **Weitere Informationen** und dann **Trotzdem ausführen**.
3. Fehlt Hermes noch, installiert die Einrichtung es aus dem Microsoft Store. Das dauert einige Minuten. Danach öffnet sich Hermes. Wählen Sie dort Ihren Anbieter, geben Sie den Zugangsschlüssel ein und verwenden Sie den lokalen Agenten auf diesem Gerät. Kehren Sie dann in das schwarze Fenster zurück und drücken Sie eine Taste.
4. Die Einrichtung schließt Hermes kurz, prüft eine kleine Rechnung, installiert die Erweiterung, stellt Hermes ein und öffnet es wieder.
5. Schalten Sie das Tabellenfenster einmalig ein: Klicken Sie in Hermes links auf **Hermes Market**, oben auf **Installed** und dann auf den Schalter bei **O-Pi Tabellen**. Hermes fragt dies bei Erweiterungen von außerhalb seines Katalogs immer selbst.

Die Einrichtung stellt Hermes so ein:

- Hermes erscheint auf Deutsch, denkt kurz nach und zeigt keine englischen Gedankengänge und keine Hinweise zur Selbstverbesserung im Gespräch.
- Grauer Vorschlagstext im Eingabefeld ist ausgeschaltet, damit er nicht versehentlich mitgeschickt wird.
- Werkzeuge, die die Sicherungen umgehen könnten, sind ausgeschaltet: Befehle, allgemeine Dateiänderungen, Programmcode, Browser, Fernsteuerung, Weitergabe an andere Agenten, geplante Aufgaben und Mobilgeräte.
- Die Hinweise für die Antworten stehen am Ende von `%LOCALAPPDATA%\hermes\SOUL.md`, zwischen den Zeilen „O-Pi Tabellen: Anfang“ und „O-Pi Tabellen: Ende“. Der übrige Inhalt der Datei bleibt erhalten.

Verwenden Sie zunächst nur Kopien Ihrer Dateien. Gelesene Zellinhalte gehen an den eingerichteten Anbieter. Eine früher installierte O-Pi-Anwendung wird nicht mehr weiterentwickelt. Sie können sie in den Windows-Einstellungen unter Apps entfernen, sobald die Tabellenfunktion in Hermes läuft.

## Ausprobieren

Sagen oder schreiben Sie nacheinander Folgendes.

- „Erstellen Sie in Probe.xlsx eine Spalte mit den Zahlen 1 bis 10 und daneben die Quadrate als Formeln.“
- „Zeigen Sie mir die Zelle B7.“
- „Markieren Sie B7 fett.“
- „Nehmen Sie die letzte Änderung zurück.“

Prüfen Sie, ob die Tabelle neben dem Gespräch erscheint, die Markierung wechselt und die letzte Änderung verschwindet. Öffnen Sie das Gespräch nach einem Neustart erneut. Prüfen Sie auch die Lesbarkeit mit der üblichen Bildschirmeinstellung.

## Eigene Dateien und Sicherungen

Geben Sie im Explorer `%USERPROFILE%\O-Pi Tabellen` ein. Legen Sie Kopien Ihrer Excel-Dateien direkt dort ab. Schließen Sie eine Datei in Excel, bevor Sie Änderungen beauftragen. Das Fenster zeigt berechnete Werte, die Bearbeitung erfolgt über das Gespräch. Bei mehreren Blättern wählen Sie das Blatt unten im Tabellenfenster oder nennen den Blattnamen. Speichern Sie eine Datei in Excel, zeigt das Tabellenfenster nach wenigen Sekunden den neuen Stand.

Vor Änderungen an einer bestehenden Datei legt die Erweiterung Sicherungen an. Mit „Nehmen Sie die letzte Änderung in Probe.xlsx zurück“ stellen Sie den vorigen Stand wieder her. Eine außerhalb der Erweiterung geänderte Datei wird dabei nicht überschrieben. Das Erstellen einer neuen Datei lässt sich auf diesem Weg nicht rückgängig machen.

Die Erweiterung zeigt bis zu 60.000 belegte Zellen. Manche Funktionen lassen sich nur in Excel berechnen. Prüfen Sie wichtige Ergebnisse dort. Makros werden nicht ausgeführt. Diagramme werden nicht im Tabellenfenster dargestellt. Die früheren Gespräche, die Vorlesefunktion und die Tastenbelegung des bisherigen O-Pi werden nicht übertragen. Hermes selbst zeigt an einigen Stellen weiterhin englische Texte und die vertrauliche Anrede.

## Aktualisierungen und Hilfe

Hermes und die Erweiterung sind getrennt installiert. Nach einer normalen Aktualisierung von Hermes sollte die Erweiterung erhalten bleiben. Prüfen Sie dies zuerst mit Probe.xlsx. Wenn die rechte Spalte ausgeblendet ist, bitten Sie erneut um die Anzeige. Haben Sie das Tabellenfenster ganz geschlossen, aktivieren Sie O-Pi Tabellen erneut.

Für eine neue Version laden Sie das neueste Paket von derselben Seite und öffnen dessen Einrichten.cmd. Die Einrichtung schließt Hermes, ersetzt die Erweiterung, setzt die oben genannten Einstellungen erneut und öffnet Hermes wieder. Ein Neustart des PCs ist nicht nötig. Die Erweiterung aktualisiert sich nicht selbst. Im Standardprofil liegt die Erweiterung unter `%LOCALAPPDATA%\hermes\plugins\tabellen`. Unter `%LOCALAPPDATA%\hermes\plugin-data\tabellen` liegen die Zuordnung der Gespräche, die Sicherungen im Ordner backups und die vorige Version im Ordner Version-… . Bei einem eigenen HERMES_HOME gilt stattdessen dieser Ordner als Ausgangspunkt.

Zur Rückkehr zu einer früheren Version beenden Sie Hermes vollständig. Verschieben Sie den aktuellen Ordner tabellen an einen sicheren Ort außerhalb von plugins. Kopieren Sie den Ordner Version-… als plugins\tabellen zurück. Lassen Sie die Arbeitsdateien und den Ordner plugin-data unverändert.
