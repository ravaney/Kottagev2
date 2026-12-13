import type { Kottage } from '../hooks/propertyHooks';

export const COLLECTION_PATH = '/collection';
export const COLLECTION_ARTWORK = '/bk_icon_pack/Blu_kottage_collection.png';

/** Explicit company ownership and operation, never inferred from listing attributes. */
export const isCollectionProperty = (property: Pick<Kottage, 'portfolio'>) => property.portfolio === 'collection';
export const isPublishedCollectionProperty = (property: Kottage) =>
  isCollectionProperty(property) && property.isListed === true && property.approval?.status === 'approved';

export function sortCollectionProperties<T extends Kottage>(properties: T[]): T[] {
  return [...properties].sort((a, b) => (a.collectionOrder ?? Number.MAX_SAFE_INTEGER) - (b.collectionOrder ?? Number.MAX_SAFE_INTEGER)
    || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
