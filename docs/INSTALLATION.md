# ChromaLog installieren

Es gibt drei Wege, ChromaLog zu benutzen. Alle zeigen dieselbe Software.

| Weg | Wo | USB zum Arduino | Bluetooth |
| --- | --- | --- | --- |
| Im Browser | https://barneygamble332.github.io/ChromaLog/ in Chrome oder Chromium | ja | ja (unter Linux muss in Chrome „Experimental Web Platform features“ an sein) |
| Linux-Programm | AppImage oder deb-Paket | ja | ja |
| Android-App | APK | ja, mit USB-OTG-Adapter | ja |

Die fertigen Pakete liegen im Repo unter **Releases → „Aktueller Stand“**: https://github.com/BarneyGamble332/ChromaLog/releases/tag/aktuell
Sie werden bei jeder Änderung neu gebaut. Zusätzlich bekommt ab 0.14 jede Versionsnummer ein eigenes, bleibendes Release „Version x.y“; die Versionen 0.11 bis 0.13.1 liegen gesammelt im Release „Ältere Versionen“ (alle unter https://github.com/BarneyGamble332/ChromaLog/releases). So lässt sich jederzeit auf eine frühere Version zurückwechseln, siehe unten.

**Stand der Prüfung:** Die Linux-Version wird beim Bau automatisch gestartet und geprüft (Simulator läuft, serieller Anschluss und Bluetooth sind verfügbar). Am echten Gerät: Das Linux-Programm verbindet sich über USB mit dem Arduino Uno und misst mit dem Detektor aus Stufe 1; die Android-App läuft auf dem Handy, mit Arduino ist sie noch nicht verbunden worden. Im Browser ist mit dem Arduino nichts getestet.

## Linux
**AppImage (ohne Installation)**
1. `ChromaLog-…-x86_64.AppImage` herunterladen.
2. Ausführbar machen: Rechtsklick → Eigenschaften → „Als Programm ausführen“, oder `chmod +x ChromaLog-*.AppImage`.
3. Starten. Meldet das System fehlendes FUSE: `./ChromaLog-*.AppImage --appimage-extract-and-run`.

**deb-Paket (Debian, Ubuntu, Mint)**
`sudo apt install ./ChromaLog-…-amd64.deb`, danach steht ChromaLog im Startmenü.

**Zugriff auf den Arduino:** Der Benutzer muss in der Gruppe `dialout` sein, sonst erscheint der Anschluss nicht:
`sudo usermod -a -G dialout $USER`, danach ab- und wieder anmelden.

Beim Verbinden zeigt das Programm die gefundenen Anschlüsse bzw. nach vier Sekunden Suche die Bluetooth-Geräte zur Auswahl.

Die Daten (Läufe, Methoden, Aufbauten) liegen im Benutzerordner unter `~/.config/ChromaLog`. Sie sind getrennt von den Daten im Browser.

## Android
1. Auf dem Handy die Release-Seite öffnen und `ChromaLog-….apk` herunterladen.
2. Die Datei antippen. Android fragt einmalig, ob der Browser Apps installieren darf: erlauben.
3. Android warnt bei Apps, die nicht aus dem Play Store kommen. Das ist hier erwartet.

**USB:** Arduino über einen USB-OTG-Adapter anstecken, in ChromaLog unter „System“ den Anschluss „USB (seriell)“ wählen und verbinden. Android fragt nach der Erlaubnis für das USB-Gerät.

**Bluetooth:** „Bluetooth (BLE)“ wählen und verbinden; die App zeigt die gefundenen Geräte. Der Arduino Uno braucht dafür ein BLE-Modul (z. B. HM-10); der Sketch unterstützt das noch nicht.

**Besonderheiten der App**
- Der Bildschirm bleibt an, solange die App offen ist. Wird sie in den Hintergrund gelegt, hält Android die Aufzeichnung an.
- Exportierte Dateien landen in „Dokumente/ChromaLog“. Klappt das nicht, öffnet sich „Teilen“.
- Drucken geht in der App nicht; den Messbericht als HTML-Datei speichern und von dort drucken.
- Die Daten der App sind getrennt von denen im Browser. Läufe lassen sich als JSON exportieren und woanders importieren.

**Aktualisieren:** Die neue APK einfach über die alte installieren, die Daten bleiben erhalten. Alle Pakete tragen dieselbe Signatur. Der Schlüssel dafür liegt offen im Repo (`mobile/chromalog-debug.p12`); er taugt nur zum Ausprobieren, nicht für eine Veröffentlichung im Play Store.

## Auf eine frühere Version zurück
Zwei Dinge lassen sich getrennt zurücksetzen.

**1. Einstellungen, ohne das Programm zu wechseln (ab Version 0.14)**
Unter **System → Sicherungspunkte** hält ein Sicherungspunkt alle Einstellungen fest: Methoden mit Kalibrierungen, Aufbauten der Steuerung, Sequenz und die Auswertung jedes Laufs. „Wiederherstellen“ setzt sie auf diesen Stand zurück. Rohdaten der Läufe und das Protokoll werden dabei nie verändert, Läufe nie gelöscht.
- Vor dem Wiederherstellen legt ChromaLog selbst einen Sicherungspunkt an; ein Wiederherstellen lässt sich also auch wieder rückgängig machen.
- Beim ersten Start einer neuen Version entsteht automatisch ein Sicherungspunkt „Vor Update a → b“, bevor die neue Version etwas umstellt.
- Zum freien Ausprobieren: vorher einen Sicherungspunkt mit Namen anlegen, testen, danach wiederherstellen.
- Die letzten zehn automatischen Sicherungspunkte bleiben, von Hand angelegte bleiben, bis man sie löscht.

**2. Das Programm selbst**
Ab 0.14 liegt jede Version als eigenes Release „Version x.y“ unter https://github.com/BarneyGamble332/ChromaLog/releases, die Versionen 0.11 bis 0.13.1 gesammelt im Release „Ältere Versionen (0.11 bis 0.13.1)“ (Versionsnummer im Dateinamen).
- **Linux, AppImage:** die ältere AppImage herunterladen und starten. Sie benutzt dieselben Daten unter `~/.config/ChromaLog`. Danach wieder die neue starten, wenn gewünscht; beim Wiederaufstieg greift der automatische Sicherungspunkt.
- **Linux, deb:** `sudo apt install ./ChromaLog-…-amd64.deb` mit dem älteren Paket; apt fragt nach dem Herabstufen.
- **Android:** Android lässt eine ältere App meist nicht über eine neuere installieren („App nicht installiert“). Dann: in der App unter System **„Vollsicherung speichern“**, App deinstallieren, ältere APK installieren, unter System **„Sicherung einlesen“**. Das Einlesen gibt es erst ab Version 0.14; bei einer noch älteren Version gehen beim Deinstallieren die Einstellungen verloren, Läufe lassen sich dann nur einzeln als JSON mitnehmen.
- **Im Browser** ist immer die neueste Version geladen. Für eine ältere Version das Linux-Programm oder die APK nehmen.

Eine ältere Version kennt Einstellungen nicht, die erst später dazugekommen sind; die bleiben gespeichert, werden aber nicht angezeigt. Vor jedem Wechsel lohnt eine Vollsicherung.

## Selbst bauen
- Linux: `cd desktop && npm install && npm run dist` (Ergebnis in `desktop/dist`), zum Ausprobieren `npm start`.
- Android: siehe `.github/workflows/pakete.yml`; nötig sind Node 22, Java 21 und das Android SDK.
