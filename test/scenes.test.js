import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { network } from '../src/network.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { checkStops } from '../src/actions.js';
import { GTFS_ZIP } from './support/gtfsFixture.js';
import { buildSchedule } from '../src/gtfs.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const gladys = createFakeGladys();
const config = normalizeConfig({ stops: 'Hôtel de Ville, Gavy, Nowhere' });
const now = new Date('2026-12-14T06:50:00Z');

// The scenes and the widget go through the shared network: serve the fixture.
const schedule = buildSchedule(GTFS_ZIP, { stops: config.stopList, lines: [] });
network.getSchedule = async () => schedule;

const deviceId = (stationId) => gladys.externalIds('stop', stationId).device;
const declaredOutputs = (key) =>
  manifest.scene_actions.find((a) => a.key === key).outputs.map((o) => o.key);

test('next_departure returns the next bus and the declared outputs', async () => {
  const outputs = await SCENE_ACTIONS.next_departure(gladys, {
    fields: { device: deviceId('100') },
    config,
    now,
  });
  assert.deepEqual(outputs, {
    found: true,
    minutes: 10,
    line: 'H1',
    headsign: "Montoir l'Ormois",
    time: '08:00',
  });
  assert.deepEqual(Object.keys(outputs).sort(), declaredOutputs('next_departure').sort());
});

test('next_departure filters on a line', async () => {
  const outputs = await SCENE_ACTIONS.next_departure(gladys, {
    fields: { device: deviceId('200'), line: '4' },
    config,
    now,
  });
  assert.equal(outputs.line, '4');
  assert.equal(outputs.minutes, 40);
});

test('next_departure reports "not found" through its output, never by failing', async () => {
  for (const fields of [{ device: 'unknown' }, { device: deviceId('100'), line: 'zz' }]) {
    const outputs = await SCENE_ACTIONS.next_departure(gladys, { fields, config, now });
    assert.equal(outputs.found, false);
    assert.deepEqual(Object.keys(outputs).sort(), declaredOutputs('next_departure').sort());
  }
});

test('refresh_schedule returns the number of followed stops', async () => {
  let forced = false;
  network.getSchedule = async (_config, options) => {
    forced = Boolean(options?.force);
    return schedule;
  };
  const outputs = await SCENE_ACTIONS.refresh_schedule(gladys, { fields: {}, config });
  assert.deepEqual(outputs, { stops: 2 });
  assert.ok(forced, 'the feed is downloaded again');
  assert.deepEqual(Object.keys(outputs), declaredOutputs('refresh_schedule'));
});

test('check_stops lists the followed and the missing stops in four languages', async () => {
  network.getSchedule = async () => schedule;
  const message = await checkStops(config);
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.match(message[lang], /Hôtel de Ville/);
    assert.match(message[lang], /Nowhere/);
  }
});
