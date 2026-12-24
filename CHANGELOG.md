# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-15

### Added

- First version of the STRAN Saint-Nazaire integration, created from the Gladys JavaScript template.
- Followed stops as devices (next and following departure in minutes, next departure as text), computed every minute from the official GTFS timetable of the network, cached under `/data`.
- `departure_soon` scene trigger, `next_departure` and `refresh_schedule` scene actions, `next_departures` dashboard widget, `check_stops` configuration button.
- Manifest: `cloud` transport, `countries: ["FR"]` (Gladys 5.3.0 or later), descriptions and texts in English, French, German and Spanish; documentation in the four languages.
- Cover image drawn for the integration.

### Changed

- The SDK `@gladysassistant/integration-sdk` is at its latest version (0.16.1).

### Removed

- The template demo code (weather station, plug, light, switch, motion sensor, camera, Open-Meteo driver) with its manifest entries, tests and documentation.

[Unreleased]: https://github.com/gboulvin/gladys-stran-saint-nazaire/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-stran-saint-nazaire/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-stran-saint-nazaire/releases/tag/v1.1.0
