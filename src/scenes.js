// -----------------------------------------------------------------------------
// Scene actions: operations a scene author places in a scene. Each one is
// declared in the manifest `scene_actions` field and handled here, keyed by the
// same `key`; index.js registers them with `gladys.onSceneAction`.
//
// Rules: `fields` arrive resolved; resolve an object of the declared scalar
// `outputs`; a thrown error fails THIS action only. Scene TRIGGERS are the
// other direction: see src/stops.js.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { network } from './network.js';
import { formatTime, nextDepartures } from './gtfs.js';
import { findStation } from './stops.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Next departure of a stop, optionally of one line only.
  async next_departure(gladys, { fields, config, now = new Date() }) {
    logger.info(`Scene action next_departure <- ${fields.device}`);
    const schedule = await network.getSchedule(config);
    const station = findStation(gladys, schedule, fields.device);
    const [next] = station
      ? nextDepartures(schedule, station.id, now, { limit: 1, line: fields.line })
      : [];
    // Not a failure: a scene action is never a condition, the scene author
    // gates the following actions on `found`.
    if (!next) {
      return { found: false, minutes: 0, line: '', headsign: '', time: '' };
    }
    return {
      found: true,
      minutes: next.minutes,
      line: next.line,
      headsign: next.headsign,
      time: formatTime(next.at),
    };
  },

  // Download the timetable again (the feed is cached for a day).
  async refresh_schedule(gladys, { config }) {
    logger.info('Scene action refresh_schedule');
    const schedule = await network.getSchedule(config, { force: true });
    return { stops: schedule.stations.length };
  },
};
