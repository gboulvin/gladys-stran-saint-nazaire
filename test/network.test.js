import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNetwork } from '../src/network.js';
import { normalizeConfig } from '../src/config.js';
import { GTFS_ZIP } from './support/gtfsFixture.js';

function setup() {
  const calls = [];
  const network = createNetwork({
    loadFeed: async (url, options) => {
      calls.push({ url, force: Boolean(options.force) });
      return { buffer: GTFS_ZIP, fetchedAt: Date.now() };
    },
  });
  return { network, calls };
}

test('the timetable is built once for a config, and shared by concurrent callers', async () => {
  const { network, calls } = setup();
  const config = normalizeConfig({ stops: 'Gavy' });
  const [a, b] = await Promise.all([network.getSchedule(config), network.getSchedule(config)]);
  assert.equal(a, b);
  await network.getSchedule(config);
  assert.equal(calls.length, 1);
  assert.equal(network.current(), a);
});

test('a new config rebuilds the timetable, force downloads again', async () => {
  const { network, calls } = setup();
  await network.getSchedule(normalizeConfig({ stops: 'Gavy' }));
  const other = await network.getSchedule(normalizeConfig({ stops: 'Hôtel de Ville' }));
  assert.deepEqual(
    other.stations.map((s) => s.id),
    ['100'],
  );
  await network.getSchedule(normalizeConfig({ stops: 'Hôtel de Ville' }), { force: true });
  assert.deepEqual(
    calls.map((c) => c.force),
    [false, false, true],
  );
});
