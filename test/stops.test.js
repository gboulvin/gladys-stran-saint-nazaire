import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildSchedule } from '../src/gtfs.js';
import { normalizeConfig } from '../src/config.js';
import {
  DEPARTURE_SOON_TRIGGER,
  FEATURE,
  buildDiscoveredDevices,
  createDepartureNotifier,
  findStation,
  publishStop,
} from '../src/stops.js';
import { GTFS_ZIP } from './support/gtfsFixture.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const schedule = buildSchedule(GTFS_ZIP, { stops: ['Hôtel de Ville', 'Gavy'], lines: [] });
const config = normalizeConfig({ alert_minutes: 15 });
// Monday 2026-12-14, 07:50 in Paris.
const now = new Date('2026-12-14T06:50:00Z');

test('Gladys accepts the discovery payload: one device per stop', async () => {
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, schedule));
  assert.equal(gladys.fake.discoveredDevices.length, 2);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, schedule)) {
    assert.ok(device.should_poll && device.poll_frequency);
    for (const feature of device.features) {
      assert.ok(feature.name.length > 0);
      assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max));
      assert.ok(feature.min <= feature.max);
      assert.equal(typeof feature.read_only, 'boolean');
      assert.equal(typeof feature.has_feedback, 'boolean');
    }
  }
});

test('external ids come from the station id, not from its name', () => {
  const gladys = createFakeGladys();
  const [device] = buildDiscoveredDevices(gladys, schedule);
  assert.equal(device.external_id, gladys.externalIds('stop', '100').device);
  assert.equal(findStation(gladys, schedule, device.external_id).id, '100');
  assert.equal(findStation(gladys, schedule, 'unknown'), undefined);
});

test('publishStop publishes the minutes and the text of the next departures', async () => {
  const gladys = createFakeGladys();
  const station = schedule.stations.find((s) => s.id === '100');
  await publishStop(gladys, schedule, station, now);
  const ids = gladys.externalIds('stop', '100');
  const byFeature = Object.fromEntries(
    gladys.fake.states.map((s) => [s.device_feature_external_id, s]),
  );
  assert.equal(byFeature[ids.feature(FEATURE.NEXT_MINUTES)].state, 10);
  assert.equal(byFeature[ids.feature(FEATURE.FOLLOWING_MINUTES)].state > 10, true);
  assert.equal(byFeature[ids.feature(FEATURE.NEXT_DEPARTURE)].text, "H1 → Montoir l'Ormois, 08:00");
});

test('a stop without departure publishes the "none" value', async () => {
  const gladys = createFakeGladys();
  const station = schedule.stations.find((s) => s.id === '100');
  // Wednesday 2026-12-16: no service for 24 h.
  await publishStop(gladys, schedule, station, new Date('2026-12-16T06:50:00Z'));
  const ids = gladys.externalIds('stop', '100');
  const next = gladys.fake.states.find(
    (s) => s.device_feature_external_id === ids.feature(FEATURE.NEXT_MINUTES),
  );
  assert.equal(next.state, 1440);
});

test('departure_soon fires once per departure inside the alert window', async () => {
  const gladys = createFakeGladys();
  const notify = createDepartureNotifier();
  const station = schedule.stations.find((s) => s.id === '100');
  await notify(gladys, schedule, station, config, now);
  assert.equal(gladys.fake.sceneEvents.length, 1);
  assert.equal(gladys.fake.sceneEvents[0].key, DEPARTURE_SOON_TRIGGER);
  // The next poll, a minute later: the same bus is not announced again.
  await notify(gladys, schedule, station, config, new Date(now.getTime() + 60_000));
  assert.equal(gladys.fake.sceneEvents.length, 1);
});

test('nothing fires when the departure is outside the alert window', async () => {
  const gladys = createFakeGladys();
  const notify = createDepartureNotifier();
  const station = schedule.stations.find((s) => s.id === '100');
  await notify(gladys, schedule, station, normalizeConfig({ alert_minutes: 5 }), now);
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('departure_soon data only carries declared keys, as primitives', async () => {
  const gladys = createFakeGladys();
  const station = schedule.stations.find((s) => s.id === '100');
  await createDepartureNotifier()(gladys, schedule, station, config, now);
  const [{ data }] = gladys.fake.sceneEvents;
  const trigger = manifest.scene_triggers.find((t) => t.key === DEPARTURE_SOON_TRIGGER);
  const declared = [...trigger.fields, ...trigger.variables].map((entry) => entry.key);
  for (const [key, value] of Object.entries(data)) {
    assert.ok(declared.includes(key), `data.${key} is not declared, the core would drop it`);
    assert.ok(value === null || typeof value !== 'object');
  }
  assert.equal(data.device, gladys.externalIds('stop', '100').device);
  assert.equal(data.line, 'H1');
  assert.equal(data.minutes, 10);
  assert.equal(data.time, '08:00');
});
