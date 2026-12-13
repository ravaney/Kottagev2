import { getMockDataset } from './dataset';
import { mockApi } from './index';

describe('mock dataset', () => {
  const dataset = getMockDataset();

  test('builds a large dataset once and reuses it', () => {
    expect(getMockDataset()).toBe(dataset);
    expect(dataset.properties.length).toBeGreaterThanOrEqual(150);
    expect(dataset.events.length).toBeGreaterThanOrEqual(120);
    expect(dataset.reservations.length).toBeGreaterThanOrEqual(800);
    expect(dataset.users.length).toBeGreaterThanOrEqual(250);
    expect(dataset.employees.length).toBeGreaterThanOrEqual(50);
    expect(dataset.reviews.length).toBeGreaterThanOrEqual(300);
    expect(dataset.inquiries.length).toBeGreaterThanOrEqual(100);
  });

  test('spreads properties across all 14 parishes with usable map coordinates', () => {
    const parishNames = new Set(dataset.properties.map(property => property.address.state));
    expect(parishNames.size).toBe(14);
    dataset.properties.forEach(property => {
      expect(property.address.country).toBe('Jamaica');
      expect(property.images.length).toBeGreaterThan(0);
      expect(property.roomTypes?.length).toBeGreaterThan(0);
      expect(property.rating).toBeGreaterThanOrEqual(1);
      expect(property.rating).toBeLessThanOrEqual(5);
      expect(Number.isFinite(property.coordinates?.latitude)).toBe(true);
      expect(Number.isFinite(property.coordinates?.longitude)).toBe(true);
    });
  });

  test('keeps related records internally consistent', () => {
    const propertyIds = new Set(dataset.properties.map(property => property.id));
    dataset.reservations.forEach(reservation => {
      expect(propertyIds.has(reservation.propertyId)).toBe(true);
      expect(reservation.property.id).toBe(reservation.propertyId);
      expect(reservation.guests.length).toBeGreaterThan(0);
      expect(reservation.totalPrice).toBeGreaterThan(0);
      expect(Number.isFinite(Date.parse(reservation.createdAt))).toBe(true);
    });
    dataset.employees.forEach(employee => {
      expect(employee.customClaims.permissions.length).toBeGreaterThan(0);
      expect(employee.customClaims.userType).toBe('employee');
    });
    dataset.inquiries.forEach(inquiry => {
      expect(propertyIds.has(inquiry.propertyId)).toBe(true);
    });
    expect(Object.keys(dataset.analytics)).toHaveLength(dataset.properties.length);
    expect(dataset.userStats.totalUsers).toBe(dataset.users.length);
  });

  test('exposes pending, approved and flagged reviews for moderation', () => {
    const statuses = new Set(dataset.reviews.map(review => review.status));
    expect(statuses).toContain('pending');
    expect(statuses).toContain('approved');
    expect(statuses).toContain('flagged');
  });
});

describe('mock api', () => {
  test('resolves list endpoints asynchronously with dataset records', async () => {
    const dataset = getMockDataset();
    const properties = await mockApi.listProperties();
    expect(properties).toHaveLength(dataset.properties.length);
    expect(await mockApi.getPropertyById('missing-property')).toBeNull();
    expect(await mockApi.getPropertyById(properties[0].id)).toEqual(properties[0]);
  });

  test('filters and paginates employees for the directory screen', async () => {
    const page = await mockApi.listEmployees({ pageSize: 10 });
    expect(page.employees).toHaveLength(10);
    expect(page.totalCount).toBe(getMockDataset().employees.length);
    expect(page.hasMore).toBe(true);

    const next = await mockApi.listEmployees({ pageSize: 10, afterUid: page.lastDocId });
    expect(next.employees[0].uid).not.toBe(page.employees[0].uid);

    const admins = await mockApi.listEmployees({ filters: { role: 'admin' }, pageSize: 100 });
    expect(admins.employees.every(employee => employee.customClaims.role === 'admin')).toBe(true);
  });

  test('reports reservation timestamps inside the requested window', async () => {
    const dataset = getMockDataset();
    const times = dataset.reservations.map(reservation => Date.parse(reservation.createdAt)).sort((a, b) => a - b);
    const start = times[Math.floor(times.length / 2)];
    const end = start + 7 * 24 * 60 * 60 * 1000;
    const within = await mockApi.listReservationCreatedTimes(start, end);
    expect(within.length).toBeGreaterThan(0);
    expect(within.every(time => time >= start && time < end)).toBe(true);
  });

  test('summarises every dataset for the debug dialog', () => {
    const dataset = getMockDataset();
    const summary = mockApi.summary();
    expect(summary.find(entry => entry.label === 'Properties')?.count).toBe(dataset.properties.length);
    expect(summary.find(entry => entry.label === 'Reviews')?.count).toBe(dataset.reviews.length);
  });
});
