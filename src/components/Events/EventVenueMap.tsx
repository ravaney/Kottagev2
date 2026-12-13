import { useEffect, useRef, useState } from 'react';
import { Button } from '@mui/material';
import OpenInNew from '@mui/icons-material/OpenInNew';
import type { EventVenue } from '../../hooks/eventHooks';
import 'maplibre-gl/dist/maplibre-gl.css';

export default function EventVenueMap({ venue }: { venue: EventVenue }) {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const located = typeof venue.latitude === 'number' && Number.isFinite(venue.latitude) && Math.abs(venue.latitude) <= 90 && typeof venue.longitude === 'number' && Number.isFinite(venue.longitude) && Math.abs(venue.longitude) <= 180;
  const approximate = venue.locationPrecision === 'area';
  useEffect(() => {
    let active = true;
    let cleanup: (() => void) | undefined;
    setFailed(false);
    import('maplibre-gl').then(({ default: maplibregl }) => {
      if (!active || !container.current) return;
      try {
        const map = new maplibregl.Map({ container: container.current, style: 'https://tiles.openfreemap.org/styles/liberty', center: located ? [venue.longitude!, venue.latitude!] : [-77.2975, 18.1096], zoom: located ? approximate ? 11 : 14 : 6.2, scrollZoom: false, attributionControl: { compact: true } });
        cleanup = () => map.remove();
        // MapLibre initially expands compact credits after source metadata loads.
        // Collapse once on initial load; leave subsequent user toggles untouched.
        map.once('load', () => {
          const attribution = container.current?.querySelector('.maplibregl-ctrl-attrib');
          attribution?.classList.remove('maplibregl-compact-show');
          attribution?.removeAttribute('open');
        });
        if (located) new maplibregl.Marker({ color: '#00838c' }).setLngLat([venue.longitude!, venue.latitude!]).addTo(map);
        map.on('error', () => { if (active) setFailed(true); });
        const observer = new ResizeObserver(() => map.resize());
        observer.observe(container.current);
        cleanup = () => { observer.disconnect(); map.remove(); };
      } catch { if (active) setFailed(true); }
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; cleanup?.(); };
  }, [venue.latitude, venue.longitude, approximate, located]);
  const query = [venue.name, venue.address, venue.city, venue.parish, 'Jamaica'].filter(Boolean).join(', ');
  const url = located ? `https://www.openstreetmap.org/?mlat=${venue.latitude}&mlon=${venue.longitude}#map=${approximate ? 11 : 15}/${venue.latitude}/${venue.longitude}` : `https://www.openstreetmap.org/search?query=${encodeURIComponent(query)}`;
  return <div className="ev-venue-map"><div ref={container} className="ev-venue-map-canvas" role="region" aria-label={located ? approximate ? 'Approximate event area map' : 'Event venue map' : 'Jamaica map'} />{failed && <p role="status">The map could not load. Open it on OpenStreetMap below.</p>}<small>{located ? approximate ? 'Approximate area only. Confirm the venue location with the organizer.' : 'Venue location' : 'Exact venue location not provided. Showing Jamaica.'}</small><Button size="small" href={url} target="_blank" rel="noopener noreferrer" endIcon={<OpenInNew />}>{located ? approximate ? 'View area on map' : 'View venue on map' : 'Search venue on map'}</Button></div>;
}
