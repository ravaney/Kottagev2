import { getMockDataset } from './dataset';

const day = 86_400_000;
const offset = 5 * 3_600_000;
const localStart = (time: number) => Math.floor((time - offset) / day) * day + offset;
const label = new Intl.DateTimeFormat('en-JM', { month: 'short', day: 'numeric', timeZone: 'America/Jamaica' });
const monthLabel = new Intl.DateTimeFormat('en-JM', { month: 'short', year: '2-digit', timeZone: 'America/Jamaica' });

/** Synthetic USD platform earnings and historical unit capacity for dashboard demos. */
export function buildMockDashboard(start: number, end: number, now = Date.now()) {
  const dataset = getMockDataset();
  const today = localStart(now);
  const rows: { time: number; date: string; available: number; occupied: number; stays: number; events: number; experiences: number }[] = [];
  for (let time = localStart(start); time < Math.min(end, today + day); time += day) {
    const seed = Math.floor(time / day);
    const weekend = [0, 5, 6].includes(new Date(time - offset).getUTCDay());
    const available = 120;
    const occupied = 66 + (weekend ? 20 : 0) + ((seed * 17) % 19);
    rows.push({ time, date: label.format(time), available, occupied,
      stays: occupied * (14 + (seed % 7)), events: 180 + ((seed * 37) % 540),
      experiences: 90 + ((seed * 23) % 260) });
  }
  const sum = (field: 'stays' | 'events' | 'experiences' | 'occupied' | 'available') => rows.reduce((total, row) => total + row[field], 0);
  const revenue = sum('stays') + sum('events') + sum('experiences');
  const occupancyTrend = Array.from({ length: 6 }, (_, index) => {
    const local = new Date(today - offset);
    const month = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 5 + index, 1) + offset;
    const next = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 4 + index, 1) + offset;
    let occupied = 0, available = 0;
    for (let time = month; time < Math.min(next, today + day); time += day) {
      const seed = Math.floor(time / day);
      occupied += 66 + ([0, 5, 6].includes(new Date(time - offset).getUTCDay()) ? 20 : 0) + ((seed * 17) % 19);
      available += 120;
    }
    return { date: monthLabel.format(month), value: available ? Math.round(occupied / available * 1000) / 10 : 0 };
  });
  return { currency: 'USD' as const, revenue, occupancy: sum('available') ? sum('occupied') / sum('available') * 100 : null,
    totalUsers: dataset.users.length,
    revenueSeries: rows.map(row => ({ date: row.date, value: row.stays + row.events + row.experiences })),
    occupancySeries: rows.map(row => ({ date: row.date, value: Math.round(row.occupied / row.available * 1000) / 10 })),
    occupancyTrend,
    sources: [{ name: 'Stays', amount: sum('stays'), color: '#16817e' }, { name: 'Event ticket fees', amount: sum('events'), color: '#8152ad' },
      { name: 'Experiences', amount: sum('experiences'), color: '#b37b2b' }],
    activities: dataset.activities.slice(0, 5),
  };
}
