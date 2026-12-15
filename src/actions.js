// -----------------------------------------------------------------------------
// Manifest actions: buttons of the Configuration screen. The resolved message
// (multi-language object) is displayed under the button, a thrown error too.
// -----------------------------------------------------------------------------

import { network } from './network.js';

/**
 * `check_stops` action: download the timetable again and tell which of the
 * configured stops were found.
 */
export async function checkStops(config) {
  const schedule = await network.getSchedule(config, { force: true });
  const found = schedule.stations.map((station) => station.name);
  const list = found.length > 0 ? [...new Set(found)].join(', ') : '-';
  const missing = schedule.notFound.join(', ');
  const suffix = (words) => (missing ? ` ${words} ${missing}` : '');
  return {
    en: `Timetable OK. Stops followed: ${list}.${suffix('Not found:')}`,
    fr: `Horaires OK. Arrêts suivis : ${list}.${suffix('Introuvables :')}`,
    de: `Fahrplan OK. Verfolgte Haltestellen: ${list}.${suffix('Nicht gefunden:')}`,
    es: `Horarios OK. Paradas seguidas: ${list}.${suffix('No encontradas:')}`,
  };
}
