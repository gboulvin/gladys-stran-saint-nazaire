# STRAN Saint-Nazaire

Next bus departures of the Saint-Nazaire network (STRAN / Ycéo), as sensors, scene triggers and a dashboard widget.

> **Scheduled times.** The network only publishes its timetable as open data (GTFS), not real-time positions. The departures are the scheduled ones: a delayed bus is not reported.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **STRAN Saint-Nazaire** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

The integration uses the cloud: it downloads the timetable once a day (about 2.5 MB) and keeps a copy to work if the server is down. No account, no API key.

| Field                    | Meaning                                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stops to follow          | Names of the stops, separated by commas (5 at most), e.g. `Hôtel de Ville, Gavy`. Accents and case do not matter. All the platforms and directions of a stop are grouped. |
| Lines to keep            | Optional, e.g. `H1, 4`. Empty = all the lines of the urban network.                                                                                                       |
| Alert before departure   | Delay in minutes (1 to 30, default 5) of the _Departure soon_ trigger.                                                                                                    |
| Timetable address (GTFS) | Advanced. The default is the official feed.                                                                                                                               |

The **Check the stops and the timetable** button downloads the timetable again and tells which stops were found.

## Devices

Each followed stop is a device, with three sensors refreshed every minute:

- **Next departure (minutes)** and **Following departure (minutes)**: `1440` means nothing in the next 24 hours;
- **Next departure**: text such as `H1 → Montoir l'Ormois, 08:00`.

Open the Discovery tab of the integration and add the stops.

## Scenes and dashboards

**Trigger**

- _Departure soon_: fires once per bus when it is due within the alert delay. Filters: stop, line. Variables: `stop`, `line`, `headsign`, `minutes`, `time`.

**Actions**

- _Get the next departure_: for a stop (and optionally a line). Outputs: `found`, `minutes`, `line`, `headsign`, `time`. When nothing is found, `found` is false (the action does not fail).
- _Refresh the timetable_: downloads the timetable again. Output: `stops` (number of stops followed).

**Widget**

- _Next departures_: the next five buses of a stop (choose it in the widget settings, the first one by default), a live tile of the next departure, and a button to refresh the timetable.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-stran-saint-nazaire/issues).

Data: [STRAN / Ycéo open data](https://transport.data.gouv.fr/datasets/yceo-arrets-horaires-et-lignes-urbaines-et-scolaires-gtfs-1).
