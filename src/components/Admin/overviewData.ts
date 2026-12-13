import { useQuery } from '@tanstack/react-query';
import { endBefore, get, limitToFirst, orderByChild, query, ref, startAt } from 'firebase/database';
import { database } from '../../firebase';
import { isMockApiEnabled } from '../../mockApi/config';

export const reportingZone = 'America/Jamaica';
const day = 86_400_000;
const jamaicaOffset = 5 * 60 * 60 * 1000; // Jamaica observes UTC-5 year-round.
const resultLimit = 1000;
export type Period = { start: number; end: number };
export type RangePreset = 'month' | 'previous' | '30days' | 'quarter' | 'ytd' | 'custom';

const localDay = (time: number) => new Date(time - jamaicaOffset).toISOString().slice(0, 10);
const dateStart = (value: string) => Date.parse(`${value}T00:00:00-05:00`);

export function presetPeriod(preset: Exclude<RangePreset, 'custom'>, now: number): Period {
  const today = dateStart(localDay(now));
  if (preset === '30days') return { start: today - 29 * day, end: today + day };
  const local = new Date(today - jamaicaOffset);
  const month = (shift: number) => Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + shift, 1) + jamaicaOffset;
  if (preset === 'ytd') return { start: Date.UTC(local.getUTCFullYear(), 0, 1) + jamaicaOffset, end: today + day };
  if (preset === 'quarter') {
    const startMonth = Math.floor(local.getUTCMonth() / 3) * 3;
    return { start: Date.UTC(local.getUTCFullYear(), startMonth, 1) + jamaicaOffset,
      end: Date.UTC(local.getUTCFullYear(), startMonth + 3, 1) + jamaicaOffset };
  }
  return preset === 'month' ? { start: month(0), end: month(1) } : { start: month(-1), end: month(0) };
}

export function customPeriod(startValue: string, endValue: string): Period | null {
  const start = dateStart(startValue);
  const last = dateStart(endValue);
  if (!Number.isFinite(start) || !Number.isFinite(last) || localDay(start) !== startValue || localDay(last) !== endValue) return null;
  const end = last + day;
  return end > start && end - start <= 366 * day ? { start, end } : null;
}

const dateLabel = new Intl.DateTimeFormat('en-JM', { month: 'short', day: 'numeric', timeZone: reportingZone });

export function periodLabel(period: Period) {
  return `${dateLabel.format(period.start)} – ${dateLabel.format(period.end - 1)}`;
}

export function bookingSeries(timestamps: number[], period: Period, now: number) {
  const interval = period.end - period.start > 62 * day ? 7 * day : day;
  const points: { label: string; count: number | null }[] = [];
  for (let start = period.start; start < period.end; start += interval) {
    const end = Math.min(start + interval, period.end);
    points.push({
      label: interval === day ? dateLabel.format(start) : periodLabel({ start, end }),
      count: start > now ? null : 0,
    });
  }
  timestamps.forEach(time => {
    if (time < period.start || time >= period.end || time > now) return;
    const point = points[Math.floor((time - period.start) / interval)];
    if (point && point.count !== null) point.count += 1;
  });
  return points;
}

export function useOverviewReservations(period: Period, now: number) {
  return useQuery({
    queryKey: ['reservations', 'overview-count', isMockApiEnabled() ? 'mock' : 'verified', period.start, period.end],
    staleTime: 120_000,
    queryFn: async () => {
      if (isMockApiEnabled()) {
        const { mockApi } = await import('../../mockApi');
        return mockApi.listReservationCreatedTimes(period.start, Math.min(period.end, now + 1));
      }
      if (period.start > now) return [];
      // Query the existing reservation collection by the canonical ISO creation timestamp.
      // Keep customer records out of the query cache and reject partial totals.
      const snapshot = await get(query(
        ref(database, 'reservations'),
        orderByChild('createdAt'),
        startAt(new Date(period.start).toISOString()),
        endBefore(new Date(Math.min(period.end, now + 1)).toISOString()),
        limitToFirst(resultLimit + 1)
      ));
      if (snapshot.size > resultLimit) throw new Error('This period exceeds the reporting limit. Select a shorter range.');
      const times: number[] = [];
      snapshot.forEach(item => {
        const timestamp = Date.parse(item.child('createdAt').val());
        if (Number.isFinite(timestamp)) times.push(timestamp);
      });
      return times;
    },
  });
}

export function useMockDashboard(period: Period, now: number) {
  return useQuery({
    queryKey: ['dashboard', 'mock', period.start, period.end],
    enabled: isMockApiEnabled(), staleTime: 120_000,
    queryFn: async () => {
      const { mockApi } = await import('../../mockApi');
      return mockApi.getDashboard(period.start, period.end, now);
    },
  });
}
