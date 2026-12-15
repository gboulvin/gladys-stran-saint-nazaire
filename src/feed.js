// -----------------------------------------------------------------------------
// GTFS feed download, cached under /data (the only writable location of the
// container): the timetable changes a few times a year, so it is fetched once a
// day at most, and the cached copy keeps the integration working when the
// server of the network is down.
// -----------------------------------------------------------------------------

import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'feed' });

export const DATA_DIR = process.env.DATA_DIR ?? '/data';
export const FEED_MAX_AGE_MS = 24 * 3600_000;

const CACHE_FILE = 'stran-gtfs.zip';

/**
 * Get the GTFS archive: from the cache when it is recent, from the network
 * otherwise (the stale cache is the fallback when the download fails).
 * @param {string} url
 * @param {{ force?: boolean, dataDir?: string, fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<{ buffer: Buffer, fetchedAt: number }>}
 */
export async function loadFeed(url, { force = false, dataDir = DATA_DIR, fetchImpl = fetch } = {}) {
  const cachePath = path.join(dataDir, CACHE_FILE);
  const metaPath = `${cachePath}.url`;
  let cached = null;
  try {
    const [info, cachedUrl] = await Promise.all([stat(cachePath), readFile(metaPath, 'utf8')]);
    // A cache downloaded from another address is not the feed the user asks for.
    if (cachedUrl === url) {
      cached = { buffer: await readFile(cachePath), fetchedAt: info.mtimeMs };
    }
  } catch {
    // No cache yet.
  }
  if (cached && !force && Date.now() - cached.fetchedAt < FEED_MAX_AGE_MS) {
    return cached;
  }

  try {
    logger.info('Downloading the GTFS timetable');
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    try {
      await mkdir(dataDir, { recursive: true });
      await writeFile(cachePath, buffer);
      await writeFile(metaPath, url);
    } catch (err) {
      logger.warn(`The timetable could not be cached: ${err.message}`);
    }
    return { buffer, fetchedAt: Date.now() };
  } catch (err) {
    if (cached) {
      logger.warn(`Download failed (${err.message}), using the cached timetable`);
      return cached;
    }
    throw new Error(`Timetable download failed: ${err.message}`, { cause: err });
  }
}
