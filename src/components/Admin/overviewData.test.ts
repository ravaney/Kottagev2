import { bookingSeries, customPeriod, presetPeriod } from './overviewData';

jest.mock('../../firebase', () => ({ database: {} }));
jest.mock('firebase/database', () => ({}));

test('month and rolling ranges use Jamaica midnight across UTC day and year boundaries', () => {
  const now = Date.parse('2027-01-01T04:59:59Z');
  expect(presetPeriod('month', now)).toEqual({
    start: Date.parse('2026-12-01T05:00:00Z'),
    end: Date.parse('2027-01-01T05:00:00Z'),
  });
  expect(presetPeriod('30days', now)).toEqual({
    start: Date.parse('2026-12-02T05:00:00Z'),
    end: Date.parse('2027-01-01T05:00:00Z'),
  });
  expect(presetPeriod('previous', now + 1000)).toEqual(presetPeriod('month', now));
});

test('custom dates include the last day and reject impossible and reversed ranges', () => {
  expect(customPeriod('2026-12-02', '2026-12-02')).toEqual({
    start: Date.parse('2026-12-02T05:00:00Z'),
    end: Date.parse('2026-12-03T05:00:00Z'),
  });
  expect(customPeriod('2026-02-29', '2026-03-02')).toBeNull();
  expect(customPeriod('2026-12-03', '2026-12-02')).toBeNull();
});

test('year-to-date includes today and quarters follow the Jamaica calendar', () => {
  const now = Date.parse('2026-12-07T17:00:00Z');
  expect(presetPeriod('ytd', now)).toEqual({ start: Date.parse('2026-01-01T05:00:00Z'), end: Date.parse('2026-12-08T05:00:00Z') });
  expect(presetPeriod('quarter', now)).toEqual({ start: Date.parse('2026-10-01T05:00:00Z'), end: Date.parse('2027-01-01T05:00:00Z') });
  const boundary = Date.parse('2027-04-01T04:59:59Z');
  expect(presetPeriod('quarter', boundary)).toEqual({ start: Date.parse('2027-01-01T05:00:00Z'), end: Date.parse('2027-04-01T05:00:00Z') });
  expect(presetPeriod('quarter', boundary + 1000)).toEqual({ start: Date.parse('2027-04-01T05:00:00Z'), end: Date.parse('2027-07-01T05:00:00Z') });
});

test('booking buckets distinguish verified zeroes from future dates', () => {
  const period = customPeriod('2026-12-01', '2026-12-04')!;
  const series = bookingSeries([
    Date.parse('2026-12-01T04:59:59Z'),
    Date.parse('2026-12-01T05:00:00Z'),
    Date.parse('2026-12-04T06:00:00Z'),
    Date.parse('2026-12-05T05:00:00Z'),
  ], period, Date.parse('2026-12-03T17:00:00Z'));

  expect(series.map(point => point.count)).toEqual([1, 0, 0, null]);
});
