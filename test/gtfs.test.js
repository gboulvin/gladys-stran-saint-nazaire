import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSchedule,
  formatTime,
  nextDepartures,
  normalizeName,
  parseCsv,
  readZip,
} from '../src/gtfs.js';
import { GTFS_ZIP } from './support/gtfsFixture.js';

const wanted = (stops, lines = []) => ({ stops, lines });
// Paris is UTC+1 in winter, UTC+2 in summer.
const paris = (iso) => new Date(iso);

test('readZip decompresses every file of the archive', () => {
  const files = readZip(GTFS_ZIP);
  assert.ok(files.has('stops.txt'));
  assert.match(files.get('routes.txt').toString(), /Gavy, Montoir/);
});

test('readZip refuses something that is not a zip', () => {
  assert.throws(() => readZip(Buffer.from('not a zip archive at all, really not')), /Not a zip/);
});

test('parseCsv handles quoted cells, BOM and missing files', () => {
  const rows = parseCsv(Buffer.from('﻿a,b\n1,"x, ""y"""\n\n'));
  assert.deepEqual(rows, [{ a: '1', b: 'x, "y"' }]);
  assert.deepEqual(parseCsv(undefined), []);
});

test('normalizeName ignores accents, case and punctuation', () => {
  assert.equal(normalizeName('  Hôtel-de-Ville '), 'hotel de ville');
});

test('buildSchedule follows the stops by name and the network only', () => {
  const schedule = buildSchedule(GTFS_ZIP, wanted(['hotel de ville', 'Gavy', 'Autre', 'Nowhere']));
  assert.deepEqual(schedule.stations.map((s) => s.id).sort(), ['100', '200']);
  // "Autre" is only served by another operator, "Nowhere" does not exist.
  assert.deepEqual(schedule.notFound.sort(), ['Autre', 'Nowhere']);
});

test('buildSchedule matches a part of the name when no stop has exactly that name', () => {
  const schedule = buildSchedule(GTFS_ZIP, wanted(['ville']));
  assert.deepEqual(
    schedule.stations.map((s) => s.id),
    ['100'],
  );
});

test('nextDepartures lists the departures in order, for all platforms of a stop', () => {
  const schedule = buildSchedule(GTFS_ZIP, wanted(['Gavy', 'Hôtel de Ville']));
  // Monday 2026-12-14, 07:50 in Paris.
  const now = paris('2026-12-14T06:50:00Z');
  const list = nextDepartures(schedule, '100', now, { limit: 3 });
  assert.equal(list[0].line, 'H1');
  assert.equal(list[0].minutes, 10);
  assert.equal(formatTime(list[0].at), '08:00');
  assert.equal(list[0].headsign, "Montoir l'Ormois");
  assert.ok(list.every((d, i) => i === 0 || list[i - 1].at <= d.at));
});

test('the terminus is not a departure', () => {
  const schedule = buildSchedule(GTFS_ZIP, wanted(['Gavy', 'Hôtel de Ville']));
  const list = nextDepartures(schedule, '100', paris('2026-12-14T06:50:00Z'), { limit: 10 });
  // Trip 4 ends at the Hôtel de Ville (08:40): it must not be listed there.
  assert.ok(!list.some((d) => d.tripId === '4'));
});

test('summer time is handled', () => {
  const schedule = buildSchedule(GTFS_ZIP, wanted(['Hôtel de Ville']));
  // Tuesday 2026-07-14, 07:50 in Paris = 05:50 UTC.
  const [next] = nextDepartures(schedule, '100', paris('2026-07-14T05:50:00Z'));
  assert.equal(next.minutes, 10);
  assert.equal(formatTime(next.at), '08:00');
});

test('times past 24:00:00 belong to the service day before', () => {
  const schedule = buildSchedule(GTFS_ZIP, wanted(['Hôtel de Ville']));
  // Tuesday 2026-12-15, 00:50: trip 2 of Monday's service leaves at 01:10.
  const [next] = nextDepartures(schedule, '100', paris('2026-12-14T23:50:00Z'));
  assert.equal(next.tripId, '2');
  assert.equal(next.minutes, 20);
  assert.equal(formatTime(next.at), '01:10');
});

test('a calendar exception removes the service of that day only', () => {
  const schedule = buildSchedule(GTFS_ZIP, wanted(['Hôtel de Ville']));
  // Tuesday 2026-12-15, 10:00: the night trip of Tuesday's service (01:10 on
  // the 16th) still runs, but Wednesday's own services are removed.
  const list = nextDepartures(schedule, '100', paris('2026-12-15T09:00:00Z'), { limit: 5 });
  assert.deepEqual(
    list.map((d) => formatTime(d.at)),
    ['01:10'],
  );
});

test('nothing within 24 hours gives an empty list', () => {
  const schedule = buildSchedule(GTFS_ZIP, wanted(['Hôtel de Ville']));
  // Wednesday 07:50: no service on the 16th, Thursday 08:00 is past 24 h.
  assert.deepEqual(nextDepartures(schedule, '100', paris('2026-12-16T06:50:00Z')), []);
});

test('the line filter keeps one line', () => {
  const schedule = buildSchedule(GTFS_ZIP, wanted(['Gavy']));
  const now = paris('2026-12-14T06:50:00Z');
  const [next] = nextDepartures(schedule, '200', now, { line: '4' });
  assert.equal(next.line, '4');
  assert.equal(next.minutes, 40);
  assert.deepEqual(nextDepartures(schedule, '200', now, { line: 'zz' }), []);
});

test('lines can be filtered when the schedule is built', () => {
  const schedule = buildSchedule(GTFS_ZIP, wanted(['Gavy'], ['4']));
  const list = nextDepartures(schedule, '200', paris('2026-12-14T06:50:00Z'), { limit: 10 });
  assert.ok(list.length > 0 && list.every((d) => d.line === '4'));
});
