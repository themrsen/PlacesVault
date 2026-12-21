import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makePlace } from '../src/places.mjs';
import { calendarPlan, localPlanTime, parsePlanTime, placeShareUrl, planQr, walkShareUrl } from '../src/plan.mjs';

test('phone links contain selected points and stable identities without list or account information', () => {
  const pinned = makePlace({ name: 'Cafe', mapsUrl: 'https://www.google.com/maps?cid=45&authuser=2', note: 'Private', lists: ['Private 2'] });
  assert.equal(placeShareUrl(pinned), 'https://www.google.com/maps?cid=45');
  const a = makePlace({ name: 'Café', placeId: 'ChI123', latitude: 40.12345678, longitude: -3.4 });
  const params = new URL(placeShareUrl(a)).searchParams;
  assert.equal(params.get('query'), '40.123457,-3.4');
  assert.equal(params.get('query_place_id'), 'ChI123');
  const b = makePlace({ name: 'Bakery', latitude: 40.124, longitude: -3.401 });
  const route = new URL(walkShareUrl(a, b));
  assert.equal(route.pathname, '/maps/dir/');
  assert.equal(route.searchParams.get('origin_place_id'), 'ChI123');
  assert.ok(!route.searchParams.has('destination_place_id'));
  assert.equal(route.searchParams.get('destination'), '40.124,-3.401');
  assert.equal(route.searchParams.get('travelmode'), 'walking');
  assert.equal(walkShareUrl(a, pinned), '');
  const named = makePlace({ name: 'Κήπος', city: 'Athens', country: 'GR', address: 'Example address' });
  assert.equal(new URL(placeShareUrl(named)).searchParams.get('query'), 'Κήπος, Example address, Athens, GR');
  const hugeAddress = makePlace({ name: 'Name', address: '街'.repeat(800), city: 'Madrid' });
  assert.equal(new URL(placeShareUrl(hugeAddress)).searchParams.get('query'), 'Name, Madrid');
  const hugeName = makePlace({ name: '🍕'.repeat(500), address: 'x', identities: ['cid:1', 'cid:2', 'google:bad!'] });
  const compact = placeShareUrl(hugeName);
  assert.ok(compact.length < 1200);
  assert.equal([...new URL(compact).searchParams.get('query')].length, 60);
  for (const link of [placeShareUrl(pinned), placeShareUrl(a), route.href, compact]) {
    const data = planQr(link);
    const gif = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    assert.ok(data.startsWith('data:image/gif;base64,'));
    assert.equal(gif.subarray(0, 6).toString(), 'GIF87a');
    assert.equal(gif.readUInt16LE(6), gif.readUInt16LE(8));
  }
});

test('local time input rejects invalid dates, DST gaps and normalizes to the device time zone', t => {
  const old = process.env.TZ;
  process.env.TZ = 'Europe/Madrid';
  t.after(() => { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; });
  assert.equal(parsePlanTime('invalid'), null);
  assert.equal(parsePlanTime('2027-02-31T12:00'), null);
  assert.equal(parsePlanTime('2027-13-01T12:00'), null);
  assert.equal(parsePlanTime('2027-03-28T02:30'), null);
  const local = parsePlanTime('2027-01-03T12:30');
  assert.equal(local.toISOString(), '2027-01-03T11:30:00.000Z');
  assert.equal(localPlanTime(local), '2027-01-03T12:30');
});

test('calendar files encode UTC, escape untrusted names, and fold UTF-8 lines without leaking private notes', () => {
  const first = makePlace({ name: 'Café; test, \\ name\nBEGIN:VEVENT', address: 'Α'.repeat(200), note: 'secret', latitude: 40, longitude: -3 });
  const second = makePlace({ name: 'Second', latitude: 40.002, longitude: -3 });
  const start = new Date('2027-01-03T11:30:00Z');
  const sent = calendarPlan([first, second], start, 120, new Date('2026-12-20T12:00:00Z'), 'test-id');
  for (const line of sent.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  const unfolded = sent.replaceAll('\r\n ', '');
  assert.match(unfolded, /UID:test-id@placesvault.local\r\n/);
  assert.match(unfolded, /DTSTAMP:20261220T120000Z\r\nDTSTART:20270103T113000Z\r\nDTEND:20270103T133000Z/);
  assert.equal(unfolded.split('\r\n').filter(line => line === 'BEGIN:VEVENT').length, 1);
  assert.ok(unfolded.includes('SUMMARY:Café\\; test\\, \\\\ name\\nBEGIN:VEVENT + Second'));
  assert.ok(unfolded.includes(walkShareUrl(first, second)));
  assert.ok(!unfolded.includes('secret'));
  assert.ok(calendarPlan([second], start, 30).replaceAll('\r\n ', '').includes(placeShareUrl(second)));
  assert.throws(() => calendarPlan([second], new Date('9999-12-31T23:59:00Z'), 60), /Calendar year out of range/);
});
