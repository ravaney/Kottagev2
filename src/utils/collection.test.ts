import type { Kottage } from '../hooks/propertyHooks';
import { isCollectionProperty, isPublishedCollectionProperty, sortCollectionProperties } from './collection';

const property = (patch: Partial<Kottage> = {}): Kottage => ({ id: 'one', name: 'Test stay', isListed: true,
  approval: { status: 'approved' }, ...patch } as Kottage);

test('Collection eligibility is explicit and requires publication', () => {
  expect(isCollectionProperty(property({ rating: 5, ownerId: 'blu-kottage', host: { superhost: true } as Kottage['host'] }))).toBe(false);
  expect(isCollectionProperty(property({ portfolio: 'select' }))).toBe(false);
  expect(isPublishedCollectionProperty(property({ portfolio: 'collection' }))).toBe(true);
  expect(isPublishedCollectionProperty(property({ portfolio: 'collection', isListed: false }))).toBe(false);
  expect(isPublishedCollectionProperty(property({ portfolio: 'collection', approval: { status: 'pending' } as Kottage['approval'] }))).toBe(false);
});

test('featured order is respected without duplicating or mutating inventory', () => {
  const properties = [property({ id: 'z', name: 'Zebra' }), property({ id: 'b', collectionOrder: 2 }), property({ id: 'a', collectionOrder: 1 })];
  expect(sortCollectionProperties(properties).map(item => item.id)).toEqual(['a', 'b', 'z']);
  expect(properties.map(item => item.id)).toEqual(['z', 'b', 'a']);
});
