# O-Pi Tabellen für Hermes Desktop

## Einmalige Einrichtung am Windows-PC

1. Verwenden Sie Windows 11 ab Version 22H2 auf einem PC mit Intel- oder AMD-Prozessor. Installieren Sie [Hermes Agent Desktop](https://hermesagent.com/docs/user-guide/desktop) aus dem Microsoft Store. Lassen Sie die automatischen Aktualisierungen im Store eingeschaltet.
2. Starten Sie Hermes mit dem normalen Windows-Konto Ihres Großvaters. Verwenden Sie den lokalen Standardagenten. Stellen Sie die Sprache auf Deutsch und richten Sie [Google Gemini](https://hermesagent.com/docs/guides/google-gemini) oder Ihren bisherigen Anbieter ein. Geben Sie den Zugangsschlüssel nur in den vorgesehenen Einstellungen ein. Eine früher installierte O-Pi-Anwendung wird nicht mehr weiterentwickelt. Sie können sie in den Windows-Einstellungen unter Apps entfernen, sobald die Tabellenfunktion in Hermes läuft.
3. Beenden Sie Hermes vollständig. Entpacken Sie das gesamte Paket. Öffnen Sie im Ordner O-Pi die Datei **Einrichten.cmd**. Die Einrichtung prüft eine kleine Rechnung, bevor sie die Erweiterung installiert. Sie benötigen keine zusätzlichen Programme. Das Paket ist nicht signiert. Verwenden Sie nur ein Paket aus einer vertrauenswürdigen Quelle.
4. Öffnen Sie Hermes. Aktivieren Sie im Bereich für Erweiterungen das lokale Paket **tabellen** für den Standardagenten. Wenn Sie die Befehlszeile von Hermes eingerichtet haben, geht dies auch mit `hermes plugins enable tabellen`. Aktivieren Sie unter **Hermes Market → Installed** auch die Anzeige **O-Pi Tabellen**. Die Bezeichnungen hängen von der Version ab. Starten Sie Hermes und den lokalen Dienst danach neu. Ein Neustart des PCs erledigt beides.
5. Schalten Sie in Hermes unter **Einstellungen → Darstellung → Lesen und Anzeige** den Schalter **Automatische Vorschläge im Eingabefeld** aus. Sonst steht grauer Vorschlagstext im Eingabefeld, der beim Einfügen mitgeschickt werden kann. Tragen Sie außerdem in `%LOCALAPPDATA%\hermes\config.yaml` Folgendes ein, solange Hermes beendet ist:

   ```yaml
   display:
     language: de
     show_reasoning: false
   agent:
     reasoning_effort: low
   auxiliary:
     background_review:
       enabled: false
   ```

   Damit erscheint Hermes auf Deutsch und antwortet schneller. Die englischen Gedankengänge des Modells und die Hinweise zur Selbstverbesserung erscheinen nicht mehr im Gespräch.

6. Lassen Sie für diesen Agenten nur die benötigten Tabellenwerkzeuge zu. Deaktivieren Sie insbesondere allgemeine Dateiänderungen, Befehlsausführung, Programmcode, Fernsteuerung und die Weitergabe an andere Agenten. Diese könnten die Sicherungen umgehen. Verwenden Sie zunächst nur Kopien. Gelesene Zellinhalte können an den eingerichteten Anbieter gehen.
7. Speichern Sie die folgenden Hinweise in den persönlichen Anweisungen des Agenten und öffnen Sie ein neues Gespräch.

> Antworten Sie kurz auf Deutsch und sprechen Sie mich mit Sie an. Verwenden Sie für Excel ausschließlich die Werkzeuge aus O-Pi Tabellen. Wenn der Dateiname fehlt, sehen Sie mit table_list nach. Fragen Sie bei mehreren Möglichkeiten nach. Zeigen Sie die besprochenen Zellen mit table_show. Wiederholen Sie die Tabelle nicht im Gespräch. Ändern Sie Dateien nur auf ausdrücklichen Wunsch. Lesen Sie nur auf Wunsch vor.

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

Für eine neue Version der Erweiterung beenden Sie Hermes und führen die neue Einrichten.cmd aus. Starten Sie danach den PC neu. Erst dann verwendet auch das Tabellenfenster die neue Version. Die Erweiterung aus diesem Paket aktualisiert sich nicht selbst. Die Einrichtung lässt die Hermes-Einstellungen unverändert. Im Standardprofil liegt die Erweiterung unter `%LOCALAPPDATA%\hermes\plugins\tabellen`. Unter `%LOCALAPPDATA%\hermes\plugin-data\tabellen` liegen die Zuordnung der Gespräche, die Sicherungen im Ordner backups und die vorige Version im Ordner Version-… . Bei einem eigenen HERMES_HOME gilt stattdessen dieser Ordner als Ausgangspunkt.

Zur Rückkehr zu einer früheren Version beenden Sie Hermes vollständig. Verschieben Sie den aktuellen Ordner tabellen an einen sicheren Ort außerhalb von plugins. Kopieren Sie den Ordner Version-… als plugins\tabellen zurück. Lassen Sie die Arbeitsdateien und den Ordner plugin-data unverändert.
