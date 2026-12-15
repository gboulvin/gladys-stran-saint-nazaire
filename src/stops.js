// -----------------------------------------------------------------------------
// Device type: STOP. One device per followed stop (a station of the network,
// all its platforms and directions together), with three read-only sensors:
// minutes before the next departure, minutes before the following one, and a
// text describing the next departure. Refreshed by polling, from the timetable.
//
// The stop is also the source of the `departure_soon` scene trigger.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { LOOKAHEAD_MINUTES, formatTime, nextDepartures } from './gtfs.js';

const logger = createLogger({ name: 'stop' });

export const DEVICE_TYPE = 'stop';

// Scene trigger key, as declared in the manifest. Keys are forever.
export const DEPARTURE_SOON_TRIGGER = 'departure_soon';

// Feature keys, kept in one place so discovery and polling always agree.
export const FEATURE = {
  NEXT_MINUTES: 'next_minutes',
  FOLLOWING_MINUTES: 'following_minutes',
  NEXT_DEPARTURE: 'next_departure',
};

/** Text of a departure, e.g. "H1 → Gavy, 14:32". */
export function describeDeparture(departure) {
  return `${departure.line} → ${departure.headsign}, ${formatTime(departure.at)}`;
}

/** Device external_id of a station (the platform id is the GTFS station id). */
export function stopDeviceId(gladys, station) {
  return gladys.externalIds(DEVICE_TYPE, station.id).device;
}

/** Find the followed station a device external_id belongs to. */
export function findStation(gladys, schedule, externalId) {
  return schedule?.stations.find((station) => stopDeviceId(gladys, station) === externalId);
}

export function buildStopDevice(gladys, station) {
  const ids = gladys.externalIds(DEVICE_TYPE, station.id);
  const minutes = (key, name) => ({
    name,
    external_id: ids.feature(key),
    category: DEVICE_FEATURE_CATEGORIES.DURATION,
    type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
    unit: DEVICE_FEATURE_UNITS.MINUTES,
    // 1440 means "nothing in the next 24 hours".
    min: 0,
    max: LOOKAHEAD_MINUTES,
    read_only: true,
    has_feedback: false,
    keep_history: false,
  });
  return {
    name: `STRAN ${station.name}`,
    external_id: ids.device,
    // Gladys polls once a minute: the departures are computed from the
    // timetable in memory, so there is no network call behind a poll.
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: [
      minutes(FEATURE.NEXT_MINUTES, 'Next departure (minutes)'),
      minutes(FEATURE.FOLLOWING_MINUTES, 'Following departure (minutes)'),
      {
        name: 'Next departure',
        external_id: ids.feature(FEATURE.NEXT_DEPARTURE),
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
        min: 0,
        max: 0,
        read_only: true,
        has_feedback: false,
        keep_history: false,
      },
    ],
  };
}

/** The discovery payload: one device per followed stop. */
export function buildDiscoveredDevices(gladys, schedule) {
  return schedule.stations.map((station) => buildStopDevice(gladys, station));
}

/** Publish the states of a stop. */
export async function publishStop(gladys, schedule, station, now = new Date()) {
  const ids = gladys.externalIds(DEVICE_TYPE, station.id);
  const [next, following] = nextDepartures(schedule, station.id, now, { limit: 2 });
  await gladys.publishStates([
    {
      device_feature_external_id: ids.feature(FEATURE.NEXT_MINUTES),
      state: next ? next.minutes : LOOKAHEAD_MINUTES,
    },
    {
      device_feature_external_id: ids.feature(FEATURE.FOLLOWING_MINUTES),
      state: following ? following.minutes : LOOKAHEAD_MINUTES,
    },
    {
      device_feature_external_id: ids.feature(FEATURE.NEXT_DEPARTURE),
      text: next ? describeDeparture(next) : '-',
    },
  ]);
  return next;
}

/**
 * Create the notifier of the `departure_soon` trigger: it fires ONE event per
 * departure, when it enters the alert window (never one per poll: the core
 * admits 300 events a minute).
 */
export function createDepartureNotifier() {
  const notified = new Map();
  return async function notify(gladys, schedule, station, config, now = new Date()) {
    for (const [key, at] of notified) {
      if (at < now.getTime() - 3600_000) {
        notified.delete(key);
      }
    }
    const soon = nextDepartures(schedule, station.id, now, { limit: 5 }).filter(
      (departure) => departure.minutes <= config.alert_minutes,
    );
    for (const departure of soon) {
      const key = `${station.id}|${departure.tripId}|${departure.at}`;
      if (notified.has(key)) {
        continue;
      }
      notified.set(key, departure.at);
      logger.info(`departure_soon: ${station.name} ${describeDeparture(departure)}`);
      // `data` is flat; only the keys declared in the trigger `fields` and
      // `variables` are kept by the core.
      await gladys.publishSceneEvent(DEPARTURE_SOON_TRIGGER, {
        device: stopDeviceId(gladys, station),
        stop: station.name,
        line: departure.line,
        headsign: departure.headsign,
        minutes: departure.minutes,
        time: formatTime(departure.at),
      });
    }
  };
}
