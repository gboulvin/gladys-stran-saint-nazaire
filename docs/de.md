# STRAN Saint-Nazaire

Nächste Busabfahrten im Netz von Saint-Nazaire (STRAN / Ycéo): als Sensoren, Szenenauslöser und Dashboard-Widget.

> **Fahrplanzeiten.** Das Netz veröffentlicht als Open Data nur den Fahrplan (GTFS), keine Echtzeitpositionen. Die Abfahrten sind die planmäßigen: Verspätungen werden nicht gemeldet.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **STRAN Saint-Nazaire** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: die Integration erscheint in der Liste.

## Konfiguration

Die Integration nutzt die Cloud: Sie lädt den Fahrplan einmal täglich herunter (etwa 2,5 MB) und behält eine Kopie, falls der Server nicht erreichbar ist. Kein Konto, kein API-Schlüssel.

| Feld                        | Bedeutung                                                                                                                                                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Zu verfolgende Haltestellen | Haltestellennamen, durch Kommas getrennt (höchstens 5), z. B. `Hôtel de Ville, Gavy`. Akzente und Groß-/Kleinschreibung egal. Alle Steige und Richtungen einer Haltestelle werden zusammengefasst. |
| Linien beibehalten          | Optional, z. B. `H1, 4`. Leer = alle Linien des Stadtnetzes.                                                                                                                                       |
| Warnung vor Abfahrt         | Zeit in Minuten (1 bis 30, Standard 5) für den Auslöser _Abfahrt bald_.                                                                                                                            |
| Fahrplanadresse (GTFS)      | Erweitert. Standard ist der offizielle Feed.                                                                                                                                                       |

Die Schaltfläche **Haltestellen und Fahrplan prüfen** lädt den Fahrplan erneut und zeigt, welche Haltestellen gefunden wurden.

## Geräte

Jede verfolgte Haltestelle ist ein Gerät mit drei Sensoren, die jede Minute aktualisiert werden:

- **Nächste Abfahrt (Minuten)** und **Folgende Abfahrt (Minuten)**: `1440` bedeutet keine Abfahrt in den nächsten 24 Stunden;
- **Nächste Abfahrt**: Text wie `H1 → Montoir l'Ormois, 08:00`.

Öffnen Sie den Tab Erkennung der Integration und fügen Sie die Haltestellen hinzu.

## Szenen und Dashboards

**Auslöser**

- _Abfahrt bald_: wird einmal pro Bus ausgelöst, wenn er innerhalb der Warnzeit fährt. Filter: Haltestelle, Linie. Variablen: `stop`, `line`, `headsign`, `minutes`, `time`.

**Aktionen**

- _Nächste Abfahrt abrufen_: für eine Haltestelle (optional eine Linie). Ausgaben: `found`, `minutes`, `line`, `headsign`, `time`. Wird nichts gefunden, ist `found` falsch (die Aktion schlägt nicht fehl).
- _Fahrplan aktualisieren_: lädt den Fahrplan erneut. Ausgabe: `stops` (Anzahl verfolgter Haltestellen).

**Widget**

- _Nächste Abfahrten_: die nächsten fünf Busse einer Haltestelle (in den Widget-Einstellungen wählbar, standardmäßig die erste), eine Live-Kachel der nächsten Abfahrt und eine Schaltfläche zum Aktualisieren des Fahrplans.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-stran-saint-nazaire/issues).

Daten: [Open Data STRAN / Ycéo](https://transport.data.gouv.fr/datasets/yceo-arrets-horaires-et-lignes-urbaines-et-scolaires-gtfs-1).
