// -----------------------------------------------------------------------------
// The "driver" of the integration: it holds the timetable of the followed
// stops, loaded from the GTFS feed, and answers the questions the devices, the
// scene actions and the widget ask ("which departures next at this stop?").
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { FEED_MAX_AGE_MS, loadFeed } from './feed.js';
import { buildSchedule } from './gtfs.js';

const logger = createLogger({ name: 'network' });

/**
 * Create a network: its timetable is rebuilt when the config (stops, lines,
 * feed address) changes, or when the feed is a day old.
 * @param {{ loadFeed?: typeof loadFeed }} [deps] injected by the tests
 */
export function createNetwork({ loadFeed: load = loadFeed } = {}) {
  let schedule = null;
  let key = '';
  let loadedAt = 0;
  let pending = null;

  const keyOf = (config) => JSON.stringify([config.stopList, config.lineList, config.gtfs_url]);

  async function build(config, force) {
    const feed = await load(config.gtfs_url, { force });
    schedule = buildSchedule(feed.buffer, { stops: config.stopList, lines: config.lineList });
    key = keyOf(config);
    loadedAt = Date.now();
    logger.info(
      `Timetable ready: ${schedule.stations.length} stop(s), ${schedule.notFound.length} not found`,
    );
    return schedule;
  }

  return {
    /**
     * The timetable for this config, loaded when needed.
     * @param {ReturnType<typeof import('./config.js').normalizeConfig>} config
     * @param {{ force?: boolean }} [options] `force` downloads the feed again
     */
    async getSchedule(config, { force = false } = {}) {
      const fresh = schedule && key === keyOf(config) && Date.now() - loadedAt < FEED_MAX_AGE_MS;
      if (fresh && !force) {
        return schedule;
      }
      // One build at a time: the poll of every stop asks at once.
      pending ??= build(config, force).finally(() => {
        pending = null;
      });
      return pending;
    },

    /** The timetable already in memory, if any (never loads). */
    current() {
      return schedule;
    },
  };
}

export const network = createNetwork();
