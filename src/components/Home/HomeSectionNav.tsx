import { useEffect, useState } from 'react';
import { Box, Container, useMediaQuery } from '@mui/material';
import { ArrowUpward, ExploreOutlined, HomeOutlined, LayersOutlined, MapOutlined, RouteOutlined } from '@mui/icons-material';
import { Link, useLocation } from 'react-router-dom';

export const homeSections = [
  { id: 'home-top', label: 'Find a stay', icon: HomeOutlined },
  { id: 'collection', label: 'Collection', icon: LayersOutlined },
  { id: 'content-section', label: 'Popular stays', icon: ExploreOutlined },
  { id: 'destinations', label: 'Destinations', icon: MapOutlined },
  { id: 'plan-your-stay', label: 'Plan your stay', icon: RouteOutlined },
] as const;

export function scrollToHomeSection(id: string, reducedMotion: boolean) {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  target.focus({ preventScroll: true });
}

export default function HomeSectionNav() {
  const { hash } = useLocation();
  const [active, setActive] = useState<string>('home-top');
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const scrollTo = (id: string) => {
    setActive(id);
    scrollToHomeSection(id, reducedMotion);
  };

  useEffect(() => {
    const id = hash.slice(1);
    if (!homeSections.some(section => section.id === id)) return;
    setActive(id);
    scrollToHomeSection(id, reducedMotion);
  }, [hash, reducedMotion]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActive(visible[0].target.id);
    }, { rootMargin: '-140px 0px -45% 0px', threshold: 0 });
    homeSections.forEach(({ id }) => { const target = document.getElementById(id); if (target) observer.observe(target); });
    return () => observer.disconnect();
  }, []);

  return <Box component="nav" aria-label="Homepage sections" className="home-section-nav">
    <Container maxWidth="xl"><div className="home-section-nav-inner">
      <span className="home-section-nav-label">YOUR ISLAND STARTS HERE</span>
      <div className="home-section-nav-links">
        {homeSections.map(({ id, label, icon: Icon }) => <Link key={id} to={`/#${id}`} preventScrollReset
          aria-current={active === id ? 'location' : undefined}
          onClick={() => { if (hash === `#${id}`) scrollTo(id); }}>
          <Icon aria-hidden="true" /><span>{label}</span>
        </Link>)}
      </div>
      <Link className="home-back-to-top" to="/#home-top" aria-label="Back to top" onClick={() => { if (hash === '#home-top') scrollTo('home-top'); }}><ArrowUpward fontSize="small" /></Link>
    </div></Container>
  </Box>;
}
