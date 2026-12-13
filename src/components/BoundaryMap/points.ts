import { BoundaryZoneArea, Position, isPointInBoundaryGeometry, isWithinBoundaryBand } from './geometry';
import type { MapZone } from './BoundaryMap';

export interface BoundaryMapPoint {
  id: string;
  label: string;
  featureId: string;
  coordinates: Position;
  category: 'capital' | 'town';
}
export function pointInZone(point: BoundaryMapPoint, zone: MapZone): boolean {
  const containsArea = (area: BoundaryZoneArea) => area.featureIds.includes(point.featureId) && isPointInBoundaryGeometry(point.coordinates, area.geometry);
  const included = zone.members.includes(point.featureId)
    || (zone.areas ?? []).some(containsArea)
    || (zone.partialMembers ?? []).some(part => part.featureId === point.featureId && isWithinBoundaryBand(point.coordinates, part));
  return included && !(zone.excludedAreas ?? []).some(containsArea)
    && !(zone.excludedParts ?? []).some(part => part.featureId === point.featureId && isWithinBoundaryBand(point.coordinates, part));
}

export interface MapPointLayoutOptions {
  /** Map-unit multiplier applied to the SVG; label metrics shrink by its inverse so text keeps its on-screen size. */
  scale?: number;
  /** Visible map-unit rectangle; labels outside it are dropped. */
  bounds?: { minX: number; minY: number; maxX: number; maxY: number };
}

/** Place labels without collisions; keep every eligible point even when its label will not fit. */
export function layoutMapPoints(points: BoundaryMapPoint[], project: (position: Position) => number[], selectedZone?: MapZone, focusZone?: MapZone,
  { scale = 1, bounds = { minX: 6, minY: 6, maxX: 994, maxY: 454 } }: MapPointLayoutOptions = {}) {
  const unit = 1 / scale;
  const visible = points.filter(point => point.category === 'capital' || Boolean(selectedZone && pointInZone(point, selectedZone)))
    .map(point => ({ point, x: project(point.coordinates)[0], y: project(point.coordinates)[1] }))
    .sort((a, b) => Number(Boolean(selectedZone && pointInZone(b.point, selectedZone))) - Number(Boolean(selectedZone && pointInZone(a.point, selectedZone))) || Number(a.point.category === 'town') - Number(b.point.category === 'town'));
  const occupied = visible.map(({ x, y }) => ({ left: x - 6 * unit, top: y - 6 * unit, right: x + 6 * unit, bottom: y + 6 * unit }));
  return visible.map(({ point, x, y }) => {
    const dimmed = Boolean(focusZone && !pointInZone(point, focusZone));
    const width = point.label.length * 6.3 * unit;
    const placements = [[x + 8 * unit, y - 8 * unit], [x + 8 * unit, y + 17 * unit], [x - width - 8 * unit, y - 8 * unit], [x - width - 8 * unit, y + 17 * unit]];
    const labelPosition = dimmed ? undefined : placements.find(([left, baseline]) => {
      const box = { left: left - 2 * unit, top: baseline - 12 * unit, right: left + width + 2 * unit, bottom: baseline + 3 * unit };
      if (box.left < bounds.minX || box.right > bounds.maxX || box.top < bounds.minY || box.bottom > bounds.maxY) return false;
      if (occupied.some(other => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top)) return false;
      occupied.push(box);
      return true;
    });
    return { point, x, y, dimmed, labelPosition };
  });
}
