# ChromaLog – Anforderungen und Nachweise

Stand: 30.11.2026 · gilt für Version 0.15

Dieses Dokument hält fest, was die Software können muss, und womit jede Anforderung nachgewiesen ist. Es ist die Grundlage für eine spätere Validierung. Bei jeder Änderung an der Software wird es mitgepflegt.

## Wie der Nachweis geführt wird
- **Automatisch:** Test der Rechenkerne in `tests/chromalog.test.js` mit derselben Nummer (`npm test`).
- **Automatisch im Browser:** Test der Oberfläche in `tests/e2e.test.js`; ein echter Browser bedient die App mit dem Simulator (`npm run test:ui`).
- **Logiktest am PC:** Der Arduino-Sketch wird mit einer nachgebildeten Arduino-Umgebung für den PC übersetzt und in `tests/firmware/test_fw.cpp` geprüft (`npm run test:fw`). Das prüft Befehle, Grenzen und Abschaltungen, nicht die Elektrik und nicht das Zeitverhalten am echten Gerät.
- **Offen:** noch nicht nachgewiesen.

Alle drei Testarten und die Übersetzung des Sketches für den Uno laufen bei jedem Push auf GitHub (Reiter „Actions“, Workflow „Tests“).

Die Referenzdaten der Rechenkern-Tests sind berechnete Chromatogramme aus Gauß-Peaks mit bekannter Fläche, Lage und Breite, dazu Rauschen (σ = 0,05 mAU) und Drift. Der Zufall ist fest eingestellt, jeder Testlauf rechnet mit denselben Zahlen.

## 1 Datenerfassung und Gerät
| Nr. | Anforderung | Nachweis | Status |
| --- | --- | --- | --- |
| A-01 | Der Gradient wird zwischen den Tabellenzeilen linear interpoliert; vor der ersten und nach der letzten Zeile gilt deren Wert. | Automatisch | erfüllt |
| A-02 | Datenzeilen des Geräts (`D,…`) werden vollständig und richtig gelesen; ein leeres UV-Feld gilt als „kein Wert“. | Automatisch | erfüllt |
| A-03 | Der Stufe-1-Sketch (7 Spalten) wird erkannt; Kopfzeilen und Text werden nicht als Messwert gewertet. | Automatisch | erfüllt |
| A-04 | Ein Lauf läuft in der Reihenfolge Equilibrieren, Autozero, Injektion, Gradient, Ende ab und wird gespeichert. | Automatisch im Browser (Simulator) | erfüllt im Simulator |
| A-05 | Überschreitet der Druck die Grenze der Methode, stoppt die Software die Pumpen und bricht ab – im Lauf und schon beim Equilibrieren. | Automatisch im Browser (Simulator) | erfüllt im Simulator |
| A-06 | Verbindung über USB seriell: im Browser (Web Serial), im Linux-Programm und in der Android-App (Plugin). | Linux: Selbsttest beim Bau (Anschluss verfügbar). Android: automatisch im Browser mit nachgebildeter Plugin-Brücke. Am Gerät offen. | am Gerät ungetestet |
| A-07 | Verbindung über Bluetooth Low Energy: im Browser, im Linux-Programm und in der Android-App (Plugin); Nordic UART und HM-10. | Android: automatisch im Browser mit nachgebildeter Plugin-Brücke. Am Gerät offen. | am Gerät ungetestet |
| A-08 | Eine Sequenz arbeitet die Probenliste der Reihe nach ab und wartet auf Wunsch vor jeder Probe auf Bestätigung. | Automatisch im Browser (Simulator) | erfüllt im Simulator |

## 2 Auswertung
| Nr. | Anforderung | Toleranz | Nachweis | Status |
| --- | --- | --- | --- | --- |
| A-10 | Alle Peaks über der Schwelle werden gefunden, die Retentionszeit stimmt. | ±0,01 min | Automatisch | erfüllt |
| A-11 | Die Peakfläche stimmt auch auf driftender Basislinie; die Flächenprozente ergeben 100 %. | ±2 % | Automatisch | erfüllt |
| A-12 | Höhe, Halbwertsbreite, Bodenzahl und Tailing stimmen. | ±3 % / ±5 % / ±10 % / 0,9–1,1 | Automatisch | erfüllt |
| A-13 | Die Auflösung zwischen Nachbarpeaks stimmt. | ±5 % | Automatisch | erfüllt |
| A-14 | Ein Blindwert (nur Rauschen) ergibt keinen Peak. | 5 Rauschfolgen | Automatisch | erfüllt |
| A-15 | Peaks unter der eingestellten Signal/Rausch-Schwelle werden nicht gemeldet. | – | Automatisch | erfüllt |
| A-16 | Die Auswertung verändert die Rohdaten nicht. | exakt | Automatisch | erfüllt |
| A-17 | Manuelle Integrationsgrenzen ersetzen den automatischen Peak, entfernte Peaks fehlen im Ergebnis, der manuelle Peak ist gekennzeichnet. | Fläche ±2 % | Automatisch | erfüllt |
| A-18 | Peaks werden über Retentionszeit und Fenster dem Stoff zugeordnet. | – | Automatisch | erfüllt |
| A-19 | Überlappende Peaks werden per Lot getrennt. | ±5 % | Automatisch | erfüllt |

## 3 Kalibrierung und Quantifizierung
| Nr. | Anforderung | Toleranz | Nachweis | Status |
| --- | --- | --- | --- | --- |
| A-20 | Die Kalibriergerade liefert Steigung, Achsenabschnitt und R² richtig, wahlweise durch den Nullpunkt. | rechnerisch exakt | Automatisch | erfüllt |
| A-21 | Mit zu wenigen Punkten entsteht keine Gerade. | – | Automatisch | erfüllt |
| A-22 | Die Konzentration wird aus Fläche, Steigung und Achsenabschnitt berechnet; Werte außerhalb des kalibrierten Bereichs sind markiert. | exakt | Automatisch | erfüllt |
| A-23 | Ändern sich Fluss, Gradient, Säule, Laufmittel oder Stoffliste einer Methode, wird ihre Kalibrierung verworfen. | – | Automatisch im Browser (Simulator) | erfüllt |
| A-30 | Gesamtkette: Standards 1, 5 und 20 mg/l kalibrieren, eine Probe mit 3 mg/l wird richtig bestimmt. | ±5 %, R² > 0,999 | Automatisch (Simulator) | erfüllt |

## 4 Nachvollziehbarkeit und Bericht
| Nr. | Anforderung | Nachweis | Status |
| --- | --- | --- | --- |
| A-40 | Jeder Lauf trägt eine SHA-256-Prüfsumme der Rohdaten. | Automatisch im Browser (Simulator), im Test A-04 | erfüllt |
| A-41 | Die Methode wird mit jedem Lauf mitgespeichert. | Automatisch im Browser (Simulator), im Test A-04 | erfüllt |
| A-42 | Auswertung und manuelle Änderungen werden getrennt von den Rohdaten gespeichert und bleiben nach dem Neuladen erhalten. | Automatisch im Browser (Simulator) | erfüllt |
| A-43 | Verbinden, Läufe, Methodenänderungen, Kalibrierungen, Auswertungen, Exporte und Löschungen stehen im Protokoll. | Teilweise Browser-Test | teilweise |
| A-44 | Der Messbericht enthält Probe, Methode, Chromatogramm, Ergebnis, Kalibrierung, Integrationsparameter, Prüfsumme mit Prüfergebnis und Software-Version; simulierte Daten sind gekennzeichnet. | Automatisch im Browser (Simulator) | erfüllt |
| A-45 | Das Protokoll hält fest, wer eine Aktion ausgeführt hat (Anmeldung, Rollen, elektronische Unterschrift). | – | nicht umgesetzt |
| A-46 | Daten und Protokoll liegen manipulationssicher und mit Sicherung vor. | – | nicht umgesetzt (Browser-Speicher) |
| A-47 | Beim Öffnen und beim Importieren eines Laufs wird die Prüfsumme nachgerechnet. Veränderte Rohdaten werden markiert, im Protokoll vermerkt und im Bericht ausgewiesen. | Automatisch (Rechenkern und Browser) | erfüllt |

## 5 Steuerung (Fließbild, Bauteile, Abläufe)
| Nr. | Anforderung | Nachweis | Status |
| --- | --- | --- | --- |
| A-50 | Jedes Bauteil sendet den richtigen Befehl: Standard `SET kurzname wert`, eigener Befehl mit `{v}`, Taster ohne Wert. | Automatisch | erfüllt |
| A-51 | Bauteile ohne eigenen Befehl werden beim Gerät angemeldet (`CFG`); Anzeigen aus der Datenzeile und Bauteile mit eigenem Befehl nicht. | Automatisch | erfüllt |
| A-52 | „Alles stopp“ sendet für jedes Bauteil den hinterlegten sicheren Wert; Bauteile ohne sicheren Wert bleiben unverändert. | Automatisch | erfüllt |
| A-53 | Ablauf-Schritte „Stellen“, „Warten“ und „Warten bis“ schalten richtig weiter; eine Zeitüberschreitung bricht ab; ohne Messwert wird gewartet. | Automatisch | erfüllt |
| A-54 | Messwerte werden aus der Datenzeile (`D:`) oder von einem Bauteil (`V:`) gelesen; fehlende Werte gelten als „kein Wert“. | Automatisch | erfüllt |
| A-55 | Kurznamen sind je Aufbau eindeutig; Stellungen werden aus „Name=Wert“ gelesen. | Automatisch | erfüllt |
| A-56 | Eine Leitung verlässt das Symbol an der Seite, die zum Ziel zeigt, und wird rechtwinklig geführt. | Automatisch (Tests A-56 und A-76) | erfüllt |
| A-57 | Simulator: Spritzenpumpe fördert das eingestellte Volumen und hält leer an; Heizung erreicht den Sollwert; Messwertzeilen werden gelesen. | Automatisch | erfüllt |
| A-58 | Im Modus „Bearbeiten“ lassen sich Symbole mit dem Werkzeug „Verschieben“ ziehen, mit „Leitung ziehen“ verbinden und mit „Löschen“ samt Leitungen entfernen; Leitungen sind nur mit „Löschen“ antippbar. Der Aufbau bleibt nach dem Neuladen erhalten. | Automatisch im Browser (Simulator), mit Maus | erfüllt im Simulator |
| A-59 | „Alles stopp“ beendet einen laufenden Ablauf und stoppt die Pumpen. | Automatisch im Browser (Simulator) | erfüllt im Simulator |
| A-60 | Während eines Methodenlaufs sind die Bauteile gesperrt, die die Methode selbst fährt (Rolle oder Methodenbefehl); alle anderen bleiben bedienbar. „Alles stopp“ bricht auch den Methodenlauf ab. | Automatisch (Rechenkern und Browser) | erfüllt im Simulator |
| A-61 | Allgemeiner Sketch für den Arduino Uno (`firmware/chromalog_uno`), der `CLEAR`, `CFG` und `SET` versteht, Pin-Regeln prüft und Messwerte als `V`-Zeilen meldet. | Übersetzung für den Uno und Logiktest am PC (F-01 bis F-12, F-60 bis F-70) | Logik geprüft, am Gerät ungetestet |
| A-62 | Heizung: Regelung, Begrenzung des Sollwerts und Abschaltung bei Fühlerfehler oder Übertemperatur laufen im Gerät, auch ohne Verbindung zur App. | Logiktest am PC (F-30 bis F-32, F-50) | Logik geprüft, am Gerät ungetestet |
| A-63 | Lecksensor: Der Sketch stoppt Pumpen und Heizungen selbst und meldet es; die App führt daraufhin „Alles stopp“ aus. | Logiktest am PC (F-40) und automatisch im Browser | Logik geprüft, am Gerät ungetestet |
| A-64 | Anzeigen rechnen den Rohwert um (Faktor und Versatz), z. B. Volt in bar; Abläufe können auf den umgerechneten Wert warten. | Automatisch (im Test A-54) | erfüllt |
| A-65 | Nach dem Neustart des Arduino (`READY`) meldet die App alle Bauteile des Aufbaus neu an und schaltet die Verbindungsüberwachung ein. | Automatisch im Browser (nachgestellte READY-Zeile) | am Gerät ungetestet |
| A-66 | Endschalter halten eine Pumpe in der eingestellten Richtung an und berichtigen den Füllstand. Bleibt das Lebenszeichen der App aus, halten die Pumpen an; die Heizung regelt weiter. | Logiktest am PC (F-20, F-21, F-50, F-51) | Logik geprüft, am Gerät ungetestet |
| A-67 | Ein Methodenlauf fährt die Bauteile mit Rolle: Pumpe A und B teilen den Fluss nach dem Anteil B, das Injektionsventil schaltet zwischen erster und zweiter Stellung; ohne Rollen gehen die Befehle unverändert ans Gerät. | Automatisch (Rechenkern und Browser) | erfüllt im Simulator |
| A-68 | Endschalter und Lecksensor werden nach ihrem Ziel angemeldet; Ereigniszeilen des Geräts (`E,STOP`, `E,LIMIT`) werden gelesen. | Automatisch | erfüllt |
| A-73 | Die Bauteile des gewählten Aufbaus erscheinen im Reiter „Messen“ mit ihren Bedienelementen und laufenden Messwerten; einzelne Bauteile lassen sich ausblenden; ohne Bauteile erscheint die feste Handsteuerung. | Automatisch im Browser (Simulator) | erfüllt im Simulator |
| A-74 | Im Fließbild zeigt jedes Symbol den Zustand des Bauteils (farbig, wenn in Betrieb); ein Tipp wählt es an und öffnet ein Fenster mit seinen Bedienelementen. Anzeigen und Symbole ohne Funktion öffnen kein Fenster. | Automatisch im Browser (Simulator) | erfüllt im Simulator |
| A-75 | Bedienung am Handy: Werkzeuge als große Schalter; Leitungen entstehen durch Antippen von Start und Ziel und lassen sich als Kette fortsetzen; Symbole ohne Funktion (Säule, T-Stück, Flasche, Probe, SPE-Kartusche, Probenschleife, Abfall) lassen sich einfügen und werden weder beim Gerät angemeldet noch im Reiter „Messen“ gezeigt; das Symbol eines Bauteils ist wählbar; ein breiter Aufbau wird beim Öffnen lesbar verkleinert. | Automatisch im Browser mit nachgestelltem Handy (Fingertipps, 400 px Breite). Das Ziehen mit dem Finger und das Zoomen mit zwei Fingern sind nicht automatisch geprüft. | erfüllt im Simulator; Ziehen und Zwei-Finger-Zoom am Handy ungetestet |
| A-76 | „Aufräumen“ ordnet verbundene Symbole als Kette von links nach rechts passend zur Bildschirmbreite an, unverbundene in einer eigenen Zeile; nichts liegt übereinander. | Automatisch (Rechenkern und Browser) | erfüllt |

## 6 Linux-Programm und Android-App
| Nr. | Anforderung | Nachweis | Status |
| --- | --- | --- | --- |
| A-69 | Eintreffender Text wird auch aus Bruchstücken zu Zeilen zusammengesetzt; Bluetooth-Daten werden richtig in Hex gewandelt. | Automatisch | erfüllt |
| A-70 | Linux-Programm (AppImage, deb): startet, zeigt die App, der Simulator läuft, Daten werden dauerhaft gespeichert, serieller Anschluss und Bluetooth stehen zur Auswahl. | Selbsttest bei jedem Bau (Workflow „Pakete“) | erfüllt; Geräteauswahl von Hand ungetestet |
| A-71 | Android-App: lässt sich bauen und installieren; Bildschirm bleibt an; Dateien werden in „Dokumente/ChromaLog“ gespeichert, sonst über „Teilen“. | Bau bei jedem Push; Verhalten automatisch im Browser mit nachgebildeter Plugin-Brücke (Tests A-06, A-07) | gebaut, auf keinem Handy getestet |
| A-72 | Eine neue APK lässt sich über die alte installieren, die Daten bleiben erhalten (gleiche Signatur, steigender Versionscode). | – | offen |

## 7 Betrieb mit dem echten Gerät
| Nr. | Anforderung | Nachweis | Status |
| --- | --- | --- | --- |
| A-77 | Zu jedem Lauf stehen Mittelwert, Rauschen, Drift je 10 min und Spanne der Basislinie bei den Laufdaten und im Bericht. Seit 0.13 ist „Rauschen“ die Standardabweichung um die Trendlinie (dieselbe Gerade wie für die Drift); die Rauschschätzung der Peakerkennung steht getrennt darunter. | Automatisch (A-77, A-84) | erfüllt |
| A-78 | Die App startet ohne Simulator und ohne Beispieldaten und bietet das Verbinden mit dem Gerät an. Der Simulator läuft nur auf ausdrücklichen Wunsch (oder mit `?demo=1` in der Adresse), ist dann deutlich gekennzeichnet und startet nicht von selbst wieder. Simulierte Läufe lassen sich gesammelt löschen. | Automatisch im Browser | erfüllt |
| A-79 | Über USB verbunden zeigt die App die Werte des Sketches (Extinktion, Temperatur, Diodenspannungen), bedient LED, Autozero und Dunkelwert, zeichnet einen Lauf auf, der nicht als simuliert gilt, und verbindet sich nach dem Neustart von selbst wieder. | Automatisch im Browser mit nachgebildetem seriellen Anschluss | am Gerät ungetestet |
| A-80 | Der Sketch meldet die Spannungen an Mess- und Referenzdiode und warnt bei Übersteuerung (kurz vor dem Ende des Messbereichs). | Logiktest am PC (F-63, F-64) | Spannungen am Gerät bestätigt (16.11.2026, Rückmeldung des Nutzers); Warnung am Gerät ungetestet |
| A-81 | Kalibriergerade aus Küvetten-Messungen (Mittelwert gegen Konzentration) mit Nachweisgrenze für den statischen Detektortest. | UI-Test A-88 | umgesetzt (0.15): Methoden mit „Küvettenmessung“ speichern je Lauf die mittlere Extinktion; der Reiter „Kalibrierung“ rechnet damit die Gerade, Wasser (Blindwert) zählt als 0 mg/l, Nachweis- und Bestimmungsgrenze aus der Reststreuung (3 s / 10 s durch Steigung) |
| A-82 | Bei der Wahl des seriellen Anschlusses stehen USB-Geräte vorn; im Browser werden zuerst nur Arduino-Boards und übliche USB-Wandler angeboten, alle Anschlüsse auf Wunsch. Im Linux-Programm wird ein einzelner erkannter Arduino ohne Nachfrage genommen, die alten Anschlüsse (ttyS…) erscheinen erst auf Wunsch. | Automatisch (Sortierung im Rechenkern, Filter im Browser mit nachgebildetem Anschluss). Das Auswahlfenster des Linux-Programms selbst ist nicht automatisch geprüft. | Linux-Programm: am 15.11.2026 mit Arduino Uno verbunden (Rückmeldung des Nutzers). Browser: am Gerät ungetestet |
| A-83 | Der Messbereich des ADS1115 lässt sich in fünf Stufen einstellen (4,096 bis 0,256 V, Befehl `GAIN`), als Bauteil „Messbereich“ im Aufbau Stufe 1 und in der Bibliothek. Die App merkt sich die Stufe und sendet sie nach jedem Neustart des Arduino erneut; ein gespeicherter Aufbau aus älteren Versionen erhält das Bauteil. Ungültige Stufen lehnt der Sketch ab. | Automatisch (A-83, Oberflächentest A-79 / A-83 mit nachgebildetem Anschluss, Logiktest am PC F-64); Übernahme eines Aufbaus aus Version 0.11 einmalig von Hand im Browser geprüft | am Gerät ungetestet |
| A-84 | Zu jedem Lauf stehen zusätzlich Drift je Stunde sowie Kurzzeitrauschen (Abschnitte von etwa 1 min, ab 10 min Laufzeit) und Langzeitrauschen (Abschnitte von 10 min, ab 60 min), angelehnt an ASTM E685: Trendlinie abgezogen, je Abschnitt größter minus kleinster Wert, gemittelt. Gekennzeichnet als „angelehnt, nicht normgerecht geprüft“. Dazu die Methode „Detektortest ASTM (60 min, ohne Pumpe)“. | Automatisch (A-84, mit Daten bekannter Drift und bekannten Rauschens) | erfüllt im Rechenkern; Normtreue nicht geprüft (Norm liegt nicht vor) |
| A-85 | Sicherungspunkte: Die Einstellungen (Methoden mit Kalibrierungen, Aufbauten der Steuerung, Sequenz, übrige Einstellungen, Auswertung jedes Laufs) lassen sich unter einem Namen festhalten und wiederherstellen. Rohdaten, Läufe und Protokoll bleiben dabei unverändert; Läufe, die jünger sind als der Sicherungspunkt, behalten ihre Auswertung. Vor dem Wiederherstellen und beim ersten Start einer neuen Programmversion entsteht automatisch ein Sicherungspunkt (die letzten zehn automatischen bleiben). Anlegen, Wiederherstellen und Löschen stehen im Protokoll. Während eines Laufs oder einer Sequenz ist Wiederherstellen gesperrt. | Automatisch (Oberflächentest A-85 / A-86) | erfüllt |
| A-86 | Vollsicherung: Eine Datei mit Läufen, Methoden, Einstellungen, Protokoll und Sicherungspunkten lässt sich speichern und wieder einlesen. Beim Einlesen werden fehlende Läufe und Protokolleinträge ergänzt, nie gelöscht; die Einstellungen werden ersetzt, vorher entsteht ein Sicherungspunkt. Einzelne Sicherungspunkte lassen sich als Datei speichern und übernehmen. | Automatisch (Oberflächentest A-85 / A-86, Einlesen in ein leeres Profil) | erfüllt im Browser; in Linux-Programm und Android-App ungetestet |
| A-88 | Ablauf der Küvetten-Kalibrierreihe: Vorlage „Kalibrierreihe Küvette“ (Wasser, 0,5 bis 20 mg/l, Wasser). Lampe an, Aufwärmzeit (Standard 30 s), Messen (Standard 30 s), Lampe aus. Vor jeder Probe fragt ChromaLog „Probe gewechselt?“, die Lampe bleibt dabei aus. Autozero nur beim ersten Lauf der Reihe. Die Auswertung zeigt die mittlere Extinktion und die Konzentration. | UI-Test A-88 | umgesetzt |
| A-87 | Jede Programmversion bleibt als eigenes Release mit APK, AppImage und deb erhalten (Tag `v<version>`); ein älterer Stand lässt sich nachbauen. Die Installationsanleitung beschreibt den Wechsel auf eine frühere Version. | Ablauf „Pakete“ (je Version), Ablauf „Nachbau“ (ältere Stände aus `tools/nachbau.txt`) | Release v0.14.0 automatisch angelegt; Nachbau 0.11 bis 0.13.1 siehe Releases |

## Bekannte Grenzen
- Die Browser-Tests decken die wichtigsten Abläufe ab, nicht jede Schaltfläche. Die Bedienung am Handy ist nicht getestet.
- Referenzdaten sind berechnet. Ein Vergleich mit einer etablierten Chromatographie-Software an echten Messdaten steht aus.
- Mit echter Hardware ist noch nichts geprüft.
- Die Toleranzen gelten für Peaks mit Signal/Rausch-Verhältnis deutlich über der Schwelle; nahe der Nachweisgrenze sind sie nicht nachgewiesen.

## Änderungsverlauf
| Datum | Version | Änderung |
| --- | --- | --- |
| 12.11.2026 | 0.3 | Erste Fassung: 31 Anforderungen, davon 17 mit automatischem Test. |
| 12.11.2026 | 0.4 | Abschnitt 5 „Steuerung“ ergänzt: 14 Anforderungen, davon 8 mit automatischem Test. Insgesamt 45 Anforderungen, 25 automatische Tests. |
| 12.11.2026 | 0.5 | Uno-Sketch ergänzt (A-61, A-62 umgesetzt, ungetestet), A-64 bis A-66 neu. Insgesamt 48 Anforderungen. |
| 13.11.2026 | 0.6 | Prüfsummen-Prüfung (A-47), Rollen im Methodenlauf (A-67), Endschalter, Lecksensor und Verbindungsüberwachung im Sketch (A-63, A-66, A-68). Neu: 9 Browser-Tests und 48 Prüfungen der Sketch-Logik am PC; die bisherigen Browser-Prüfungen von Hand sind damit automatisch. Insgesamt 50 Anforderungen. |
| 13.11.2026 | 0.7 | Linux-Programm und Android-App (A-69 bis A-72); A-06 und A-07 um die neuen Wege erweitert. Insgesamt 54 Anforderungen. |
| 14.11.2026 | 0.8 | Bauteile im Reiter „Messen“ (A-73), Bedienfenster im Fließbild (A-74), Sperre im Lauf nur noch für von der Methode gefahrene Bauteile (A-60). Insgesamt 56 Anforderungen. |
| 14.11.2026 | 0.9 | Fließbild mit Symbolen statt Kacheln, Werkzeuge für die Bedienung am Handy, Symbole ohne Funktion, Zoom, „Aufräumen“ (A-75, A-76; A-56, A-58, A-74 angepasst). Insgesamt 58 Anforderungen. |
| 14.11.2026 | 0.10 | Betrieb ohne Simulation (A-78), Weg über USB geprüft mit nachgebildetem Anschluss (A-79), Kennzahlen der Basislinie (A-77), Diodenspannungen im Sketch 0.3 (A-80). Anleitung `docs/INBETRIEBNAHME-STUFE1.md`. Insgesamt 63 Anforderungen. |
| 14.11.2026 | 0.11 | Auswahl des seriellen Anschlusses überarbeitet (A-82), nachdem der Arduino in der Liste nicht zu finden war. Insgesamt 64 Anforderungen. |
| 15.11.2026 | 0.11 | Verbindung des Linux-Programms mit dem Arduino Uno über USB vom Nutzer bestätigt (A-82). Neu: `docs/ENTWICKLUNG.md` als Übergabe für die Weiterentwicklung. Keine Änderung am Programm. |
| 20.11.2026 | 0.12 | Einstellbare Verstärkung des ADS1115 (A-83, Sketch 0.4), weil die Dioden am ersten Aufbau nur etwa 0,1 V liefern. Insgesamt 65 Anforderungen. |
| 23.11.2026 | 0.13 | Rauschen als Streuung um die Trendlinie (A-77 geändert), weil die bisherige Anzeige bei sehr ruhigem Signal 0,000 mAU zeigte. Kennzahlen angelehnt an ASTM E685 und Methode „Detektortest ASTM (60 min)“ (A-84). Insgesamt 66 Anforderungen. |
| 23.11.2026 | 0.13.1 | Darstellung: Laufdaten in der Auswertung stehen jetzt in der breiten Spalte unter der Peaktabelle, als Kacheln (Bezeichnung über dem Wert); vorher waren die Werte in der schmalen Seitenspalte umgebrochen. Keine Änderung an Berechnungen. |
| 30.11.2026 | 0.14 | Zurücksetzen: Sicherungspunkte der Einstellungen (A-85), Vollsicherung (A-86), bleibende Releases je Version (A-87). Insgesamt 69 Anforderungen. |
| 30.11.2026 | 0.15 | Kalibriergerade in der Küvette: neue Methode „Kalibriergerade Küvette“, Ablauf mit Lampe aus beim Probenwechsel und Nachfrage (A-88), Gerade aus der mittleren Extinktion mit Nachweis- und Bestimmungsgrenze (A-81 umgesetzt). Insgesamt 70 Anforderungen. |
