import test from 'node:test';
import assert from 'node:assert/strict';
import { zonedToUtc, dayKey, clockKey, nextFreeSlot, addDays } from '../public/js/time.js';

const tz = 'Europe/Sofia';
test('wall-clock times survive clock changes', () => {
  assert.equal(new Date(zonedToUtc('2027-01-11', '18:30', tz)).toISOString(), '2027-01-11T16:30:00.000Z');
  assert.equal(new Date(zonedToUtc('2027-07-11', '18:30', tz)).toISOString(), '2027-07-11T15:30:00.000Z');
  for (const day of ['2027-03-27', '2027-03-28', '2027-03-29', '2027-10-30', '2027-10-31', '2027-11-01']) {
    for (const time of ['00:00', '02:30', '05:00', '18:30', '23:59']) {
      const at = zonedToUtc(day, time, tz);
      assert.equal(`${dayKey(at, tz)} ${clockKey(at, tz)}`, `${day} ${time}`);
    }
  }
  // 03:30 does not exist on the spring change day; it moves forward and stays on that day.
  assert.equal(clockKey(zonedToUtc('2027-03-28', '03:30', tz), tz), '04:30');
  assert.equal(clockKey(zonedToUtc('2027-06-01', '18:30', 'America/Los_Angeles'), 'America/Los_Angeles'), '18:30');
});
test('next free slot skips taken times and unticked days', () => {
  const slots = [{ time: '18:30', days: [1, 3] }, { time: '09:00', days: [3] }];
  const monday = zonedToUtc('2027-01-11', '12:00', tz);
  const first = nextFreeSlot(slots, [], monday, tz);
  assert.equal(first, zonedToUtc('2027-01-11', '18:30', tz));
  const second = nextFreeSlot(slots, [first], monday, tz);
  assert.equal(second, zonedToUtc('2027-01-13', '09:00', tz));
  assert.equal(nextFreeSlot([], [], monday, tz), null);
  const many = Array.from({ length: 300 }, (_, i) => zonedToUtc(addDays('2027-01-11', i), '18:30', tz));
  assert.equal(nextFreeSlot([{ time: '18:30', days: [0, 1, 2, 3, 4, 5, 6] }], many, monday, tz), zonedToUtc(addDays('2027-01-11', 300), '18:30', tz));
});
