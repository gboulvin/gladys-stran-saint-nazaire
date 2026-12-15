// A tiny GTFS archive built in memory, so the tests never touch the network.

import { deflateRawSync } from 'node:zlib';

function zip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name);
    const data = deflateRawSync(Buffer.from(content));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, data);
    centrals.push(central, nameBuf);
    offset += local.length + nameBuf.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

// Stations: 100 "Hôtel de Ville" (platforms 101, 102), 200 "Gavy" (platform 201),
// 300 "Autre" (operator OTHER only).
// Trips: 1 weekdays 08:00 H1 101 -> 201; 2 weekdays 25:10 (after midnight) H1;
// 3 Saturdays 09:00 H1; 4 weekdays 08:30 line 4, 201 -> 102; 5 other operator.
const files = {
  'routes.txt': [
    'route_id,agency_id,route_short_name,route_long_name',
    'r1,STRAN,H1,"Gavy, Montoir"',
    'r4,STRAN,4,Quatre',
    'rx,OTHER,X,Autre operateur',
  ].join('\n'),
  'trips.txt': [
    'route_id,service_id,trip_id,trip_headsign',
    "r1,week,1,Montoir l'Ormois",
    'r1,week,2,Gavy',
    'r1,sat,3,Gavy',
    'r4,week,4,Hôtel de Ville',
    'rx,week,5,Ailleurs',
  ].join('\n'),
  'stops.txt': [
    'stop_id,stop_name,location_type,parent_station',
    '100,Hôtel de Ville,1,',
    '101,Hôtel de Ville,0,100',
    '102,Hôtel de Ville,0,100',
    '200,Gavy,1,',
    '201,Gavy,0,200',
    '300,Autre,1,',
    '301,Autre,0,300',
  ].join('\n'),
  'stop_times.txt': [
    'trip_id,arrival_time,departure_time,stop_id,stop_sequence,pickup_type',
    '1,08:00:00,08:00:00,101,1,0',
    '1,08:10:00,08:10:00,201,2,0',
    '2,25:10:00,25:10:00,101,1,0',
    '2,25:20:00,25:20:00,201,2,0',
    '3,09:00:00,09:00:00,101,1,0',
    '3,09:10:00,09:10:00,201,2,0',
    '4,08:30:00,08:30:00,201,1,0',
    '4,08:40:00,08:40:00,102,2,0',
    '5,08:05:00,08:05:00,301,1,0',
    '5,08:15:00,08:15:00,101,2,0',
  ].join('\n'),
  'calendar.txt': [
    'service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date',
    'week,1,1,1,1,1,0,0,20260101,20271231',
    'sat,0,0,0,0,0,1,0,20260101,20271231',
  ].join('\n'),
  // Wednesday 2026-12-16: no service.
  'calendar_dates.txt': ['service_id,date,exception_type', 'week,20261216,2'].join('\n'),
};

export const GTFS_ZIP = zip(files);
