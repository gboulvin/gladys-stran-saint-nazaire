import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, MAX_STOPS, normalizeConfig } from '../src/config.js';

test('the defaults apply to an empty config', () => {
  const config = normalizeConfig();
  assert.deepEqual(config.stopList, ['Hôtel de Ville']);
  assert.deepEqual(config.lineList, []);
  assert.equal(config.alert_minutes, DEFAULT_CONFIG.alert_minutes);
});

test('stops and lines are split on commas and semicolons', () => {
  const config = normalizeConfig({ stops: ' Gavy ; Océanis 1,, ', lines: 'h1, 4' });
  assert.deepEqual(config.stopList, ['Gavy', 'Océanis 1']);
  assert.deepEqual(config.lineList, ['h1', '4']);
});

test('at most five stops are followed', () => {
  const config = normalizeConfig({ stops: 'a,b,c,d,e,f,g' });
  assert.equal(config.stopList.length, MAX_STOPS);
});

test('the alert delay is a number kept between 1 and 30 minutes', () => {
  assert.equal(normalizeConfig({ alert_minutes: '10' }).alert_minutes, 10);
  assert.equal(normalizeConfig({ alert_minutes: 0 }).alert_minutes, 1);
  assert.equal(normalizeConfig({ alert_minutes: 500 }).alert_minutes, 30);
  assert.equal(normalizeConfig({ alert_minutes: 'abc' }).alert_minutes, 5);
});

test('an empty feed address falls back to the official one', () => {
  assert.equal(normalizeConfig({ gtfs_url: '' }).gtfs_url, DEFAULT_CONFIG.gtfs_url);
});
