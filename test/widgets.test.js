import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices } from '../src/stops.js';
import { buildSchedule } from '../src/gtfs.js';
import { normalizeConfig } from '../src/config.js';
import { network } from '../src/network.js';
import { NEXT_DEPARTURES_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { GTFS_ZIP } from './support/gtfsFixture.js';

const gladys = createFakeGladys();
const config = normalizeConfig({ stops: 'Hôtel de Ville, Gavy' });
const schedule = buildSchedule(GTFS_ZIP, { stops: config.stopList, lines: [] });
const widget = WIDGETS[NEXT_DEPARTURES_WIDGET];
const now = new Date('2026-12-14T06:50:00Z');

network.getSchedule = async () => schedule;

const getContent = (settings = {}, at = now) =>
  widget.get(gladys, { settings, language: 'en', units: 'metric', config, now: at });

test('the content is rendered exactly as sent', async () => {
  assert.deepEqual(validateWidgetContent(await getContent()), []);
});

test('the widget lists the departures of the chosen stop', async () => {
  const content = await getContent({ device: gladys.externalIds('stop', '200').device });
  assert.equal(content.components[0].text, 'Gavy');
  const status = content.components.find((c) => c.type === 'status');
  assert.match(status.items[0].label, /^4 → /);
  assert.match(status.items[0].value, /^40 min \(08:30\)$/);
});

test('without a chosen stop the first followed stop is shown', async () => {
  const content = await getContent();
  assert.equal(content.components[0].text, 'Hôtel de Ville');
});

test('the live tile references a feature the integration publishes', async () => {
  const featureIds = new Set(
    buildDiscoveredDevices(gladys, schedule).flatMap((d) => d.features.map((f) => f.external_id)),
  );
  const tiles = (await getContent()).components.filter((c) => c.device_feature);
  assert.ok(tiles.length > 0);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature));
  }
});

test('a stop without departure says so, and the content stays valid', async () => {
  const content = await getContent({}, new Date('2026-12-16T06:50:00Z'));
  assert.deepEqual(validateWidgetContent(content), []);
  assert.ok(!content.components.some((c) => c.type === 'status'));
});

test('no stop at all gives an explanation, not an error', async () => {
  const saved = network.getSchedule;
  network.getSchedule = async () => ({ stations: [], notFound: [], timetable: new Map() });
  try {
    const content = await getContent();
    assert.deepEqual(validateWidgetContent(content), []);
    assert.ok(content.components[0].text.fr);
  } finally {
    network.getSchedule = saved;
  }
});

test('every button action of the content is handled and answers a short toast', async () => {
  const buttons = (await getContent()).components.filter((c) => c.type === 'button' && c.action);
  assert.ok(buttons.length > 0);
  for (const { action } of buttons) {
    const message = await widget.action(gladys, {
      actionKey: action.key,
      params: action.params ?? {},
      settings: {},
      config,
    });
    for (const lang of ['en', 'fr', 'de', 'es']) {
      assert.ok(message[lang] && message[lang].length <= 200);
    }
  }
});

test('an unknown widget action fails, so the user sees the error', async () => {
  await assert.rejects(
    widget.action(gladys, { actionKey: 'unknown', params: {}, settings: {}, config }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
