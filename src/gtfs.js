// -----------------------------------------------------------------------------
// GTFS reader: the STRAN (Ycéo) network publishes its timetable as an open
// GTFS feed. No dependency is available for zip files, so this module reads the
// archive with node:zlib, keeps ONLY the rows of the followed stops, and
// computes the next departures from them.
//
// The feed holds the theoretical timetable (no real-time data is published).
// -----------------------------------------------------------------------------

import { inflateRawSync } from 'node:zlib';

// The Ycéo urban network. The feed also holds school lines (STRAN_SCO) and the
// other operators of the area, which would only clutter the departures.
const URBAN_AGENCY = 'STRAN';

const TIME_ZONE = 'Europe/Paris';
const MINUTE_MS = 60_000;
// Furthest departure looked up: a stop with nothing for 24 h reports "none".
export const LOOKAHEAD_MINUTES = 1440;

/**
 * Read the files of a zip archive.
 * @param {Buffer} buffer the archive
 * @returns {Map<string, Buffer>} decompressed content by file name
 */
export function readZip(buffer) {
  const files = new Map();
  // End of central directory record: the last 22 bytes, plus an optional comment.
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 22 - 65_535); i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) {
    throw new Error('Not a zip archive');
  }
  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('Corrupted zip directory');
    }
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
    offset += 46 + nameLength + extraLength + commentLength;

    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const data = buffer.subarray(start, start + compressedSize);
    if (method === 0) {
      files.set(name, data);
    } else if (method === 8) {
      files.set(name, inflateRawSync(data));
    } else {
      throw new Error(`Unsupported zip compression (${method}) for ${name}`);
    }
  }
  return files;
}

function splitLine(line) {
  if (!line.includes('"')) {
    return line.split(',');
  }
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      cells.push(cell);
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell);
  return cells;
}

/**
 * Parse a GTFS csv file into rows keyed by column name.
 * @param {Buffer | undefined} content
 * @returns {Record<string, string>[]}
 */
export function parseCsv(content) {
  if (!content) {
    return [];
  }
  const lines = content
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/);
  const header = splitLine(lines[0] ?? '');
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i] === '') {
      continue;
    }
    const cells = splitLine(lines[i]);
    const row = {};
    header.forEach((name, index) => {
      row[name] = cells[index] ?? '';
    });
    rows.push(row);
  }
  return rows;
}

/**
 * Normalize a name for comparison: no accent, no case, single spaces.
 * @param {string} value
 */
export function normalizeName(value) {
  return String(value)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseTime(value) {
  const [h, m, s] = value.split(':').map(Number);
  return h * 3600 + m * 60 + (s || 0);
}

/**
 * Build the timetable of the followed stops from a GTFS archive.
 * @param {Buffer} zipBuffer the GTFS feed
 * @param {{ stops: string[], lines: string[] }} wanted stop names (exact name
 *   first, then "contains") and line short names to keep (empty = all lines)
 */
export function buildSchedule(zipBuffer, { stops: stopQueries, lines }) {
  const files = readZip(zipBuffer);
  const lineFilter = new Set(lines.map((line) => line.toUpperCase()));

  const routes = new Map();
  for (const route of parseCsv(files.get('routes.txt'))) {
    if (route.agency_id !== URBAN_AGENCY) {
      continue;
    }
    if (lineFilter.size === 0 || lineFilter.has(route.route_short_name.toUpperCase())) {
      routes.set(route.route_id, route.route_short_name);
    }
  }
  const trips = new Map();
  for (const trip of parseCsv(files.get('trips.txt'))) {
    const line = routes.get(trip.route_id);
    if (line !== undefined) {
      trips.set(trip.trip_id, {
        line,
        headsign: trip.trip_headsign,
        serviceId: trip.service_id,
      });
    }
  }

  // Stations (location_type 1) and their platforms.
  const allStops = parseCsv(files.get('stops.txt'));
  const stations = new Map();
  const platformToStation = new Map();
  for (const stop of allStops) {
    if (stop.location_type === '1') {
      stations.set(stop.stop_id, { id: stop.stop_id, name: stop.stop_name });
    }
  }
  for (const stop of allStops) {
    if (stop.location_type !== '1' && stations.has(stop.parent_station)) {
      platformToStation.set(stop.stop_id, stop.parent_station);
    }
  }

  const notFound = [];
  const followed = new Map();
  for (const query of stopQueries) {
    const wanted = normalizeName(query);
    const all = [...stations.values()];
    let matches = all.filter((station) => normalizeName(station.name) === wanted);
    if (matches.length === 0 && wanted) {
      matches = all.filter((station) => normalizeName(station.name).includes(wanted));
    }
    // A name can also exist for other operators: only stations served by the
    // network (rows found below) are kept.
    matches.forEach((station) => followed.set(station.id, { ...station, query }));
    if (matches.length === 0) {
      notFound.push(query);
    }
  }

  const maxSequence = new Map();
  const rows = [];
  for (const time of parseCsv(files.get('stop_times.txt'))) {
    const trip = trips.get(time.trip_id);
    if (!trip) {
      continue;
    }
    const sequence = Number(time.stop_sequence);
    if (sequence > (maxSequence.get(time.trip_id) ?? -1)) {
      maxSequence.set(time.trip_id, sequence);
    }
    const stationId = platformToStation.get(time.stop_id) ?? time.stop_id;
    if (followed.has(stationId) && time.pickup_type !== '1') {
      rows.push({
        stationId,
        trip,
        tripId: time.trip_id,
        sequence,
        seconds: parseTime(time.departure_time),
      });
    }
  }

  const timetable = new Map();
  for (const row of rows) {
    // Nobody boards at the terminus: its "departure" is the end of the trip.
    if (row.sequence === maxSequence.get(row.tripId)) {
      continue;
    }
    if (!timetable.has(row.stationId)) {
      timetable.set(row.stationId, []);
    }
    timetable.get(row.stationId).push({
      seconds: row.seconds,
      tripId: row.tripId,
      line: row.trip.line,
      headsign: row.trip.headsign,
      serviceId: row.trip.serviceId,
    });
  }
  for (const entries of timetable.values()) {
    entries.sort((a, b) => a.seconds - b.seconds);
  }
  for (const [id, station] of followed) {
    if (!timetable.has(id)) {
      followed.delete(id);
      if (![...followed.values()].some((other) => other.query === station.query)) {
        notFound.push(station.query);
      }
    }
  }

  const calendar = new Map();
  for (const service of parseCsv(files.get('calendar.txt'))) {
    calendar.set(service.service_id, service);
  }
  const exceptions = new Map();
  for (const exception of parseCsv(files.get('calendar_dates.txt'))) {
    exceptions.set(`${exception.service_id}|${exception.date}`, exception.exception_type);
  }

  return {
    stations: [...followed.values()],
    notFound: [...new Set(notFound)],
    timetable,
    calendar,
    exceptions,
  };
}

const DAY_COLUMNS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function isServiceRunning(schedule, serviceId, dateKey, weekday) {
  const exception = schedule.exceptions.get(`${serviceId}|${dateKey}`);
  if (exception === '1') {
    return true;
  }
  if (exception === '2') {
    return false;
  }
  const service = schedule.calendar.get(serviceId);
  return (
    service !== undefined &&
    service[DAY_COLUMNS[weekday]] === '1' &&
    service.start_date <= dateKey &&
    dateKey <= service.end_date
  );
}

const zoneFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function zoneParts(epoch) {
  const parts = Object.fromEntries(zoneFormat.formatToParts(epoch).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

/** Offset of the local time zone from UTC at an instant, in milliseconds. */
function zoneOffset(epoch) {
  const p = zoneParts(epoch);
  return (
    Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) -
    Math.floor(epoch / MINUTE_MS) * MINUTE_MS
  );
}

/**
 * Format an instant as HH:MM in the network's time zone.
 * @param {number} epoch milliseconds
 */
export function formatTime(epoch) {
  const p = zoneParts(epoch);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

/**
 * Next departures of a station.
 * @param {ReturnType<typeof buildSchedule>} schedule
 * @param {string} stationId
 * @param {Date} now
 * @param {{ limit?: number, line?: string }} [options] `line` keeps one line
 * @returns {{ at: number, minutes: number, line: string, headsign: string, tripId: string }[]}
 */
export function nextDepartures(schedule, stationId, now, { limit = 5, line } = {}) {
  const entries = schedule.timetable.get(stationId) ?? [];
  const nowMs = now.getTime();
  const wantedLine = line ? line.trim().toUpperCase() : '';
  const horizon = nowMs + LOOKAHEAD_MINUTES * MINUTE_MS;
  const found = [];

  const today = zoneParts(nowMs);
  // Yesterday's services run past midnight (times above 24:00:00).
  for (const dayShift of [-1, 0, 1]) {
    const noonUtc = Date.UTC(today.year, today.month - 1, today.day + dayShift, 12);
    const date = new Date(noonUtc);
    const dateKey = `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(date.getUTCDate()).padStart(2, '0')}`;
    // GTFS times count from "noon minus 12 hours" of the service day.
    const dayStart = noonUtc - zoneOffset(noonUtc) - 12 * 3600_000;
    const running = new Map();
    for (const entry of entries) {
      const at = dayStart + entry.seconds * 1000;
      if (at < nowMs - (nowMs % MINUTE_MS) || at > horizon) {
        continue;
      }
      if (wantedLine && entry.line.toUpperCase() !== wantedLine) {
        continue;
      }
      if (!running.has(entry.serviceId)) {
        running.set(
          entry.serviceId,
          isServiceRunning(schedule, entry.serviceId, dateKey, date.getUTCDay()),
        );
      }
      if (running.get(entry.serviceId)) {
        found.push({
          at,
          minutes: Math.max(0, Math.floor((at - nowMs) / MINUTE_MS)),
          line: entry.line,
          headsign: entry.headsign,
          tripId: entry.tripId,
        });
      }
    }
  }
  found.sort((a, b) => a.at - b.at);
  return found.slice(0, limit);
}
