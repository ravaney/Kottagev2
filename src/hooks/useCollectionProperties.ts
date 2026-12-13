import { useQuery } from '@tanstack/react-query';
import { equalTo, get, orderByChild, query, ref } from 'firebase/database';
import { database } from '../firebase';
import type { Kottage } from './propertyHooks';
import type { KottageWithId } from './usePropertySearch';
import { isMockApiEnabled } from '../mockApi/config';
import { isPublishedCollectionProperty, sortCollectionProperties } from '../utils/collection';

export function useCollectionProperties() {
  const mock = isMockApiEnabled();
  return useQuery({
    queryKey: ['properties', 'collection', mock ? 'mock' : 'verified'],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<KottageWithId[]> => {
      if (mock) {
        const { mockApi } = await import('../mockApi');
        return sortCollectionProperties((await mockApi.listProperties()).filter(isPublishedCollectionProperty).map(property => ({ ...property, key: property.id })));
      }
      const snapshot = await get(query(ref(database, 'properties'), orderByChild('portfolio'), equalTo('collection')));
      const properties: KottageWithId[] = [];
      snapshot.forEach(child => {
        const property = { ...child.val() as Kottage, id: child.key!, key: child.key! };
        if (isPublishedCollectionProperty(property)) properties.push(property);
      });
      return sortCollectionProperties(properties);
    },
  });
}
