import { ArrowForward, ArrowUpward } from '@mui/icons-material';
import { Box, Container, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { COLLECTION_PATH } from '../../utils/collection';
import { analyticsService } from '../../services/analyticsService';
import './Footer.css';

const footerGroups = [
  {
    title: 'Discover',
    links: [
      { label: 'Find a stay', href: '/search' },
      { label: 'The Collection', href: COLLECTION_PATH },
      { label: 'Explore Jamaica', href: '/explore' },
    ],
  },
  {
    title: 'Make it your trip',
    links: [
      { label: 'Nomad stays', href: '/nomad-network' },
      { label: 'Island events', href: '/Events' },
      { label: 'Tickets & perks', href: '/MyAccount/TicketsAndPerks' },
    ],
  },
];

export default function Footer() {
  return (
    <Box component="footer" className="bk-site-footer">
      <Container maxWidth="xl">
        <div className="bk-footer-content">
          <div className="bk-footer-main">
            <div className="bk-footer-brand">
              <Link to="/" aria-label="Blu Kottage home">
                <img
                  src="/bk_brand/bk_whitewordmarkV2.png"
                  alt="Blu Kottage"
                  width={190}
                  height={54}
                  loading="lazy"
                />
              </Link>
              <Typography>
                A place to stay.
                <br />
                An island to discover.
              </Typography>
              <Link className="bk-footer-discover-link" to="/search">
                Find your island escape <ArrowForward fontSize="small" />
              </Link>
            </div>
            {footerGroups.map(group => (
              <nav
                key={group.title}
                aria-label={group.title}
                className="bk-footer-link-group"
              >
                <h2>{group.title}</h2>
                {group.links.map(link => (
                  <Link
                    key={link.href}
                    to={link.href}
                    onClick={() => {
                      if (link.href === COLLECTION_PATH)
                        analyticsService.trackCollectionEntry('footer');
                    }}
                  >
                    {link.label}
                  </Link>
                ))}
              </nav>
            ))}
            <Link
              to="/#home-top"
              className="bk-footer-top"
              aria-label="Back to homepage top"
              onClick={() => {
                if (
                  window.location.pathname === '/' &&
                  window.location.hash === '#home-top'
                ) {
                  const target = document.getElementById('home-top');
                  target?.scrollIntoView({
                    behavior: window.matchMedia(
                      '(prefers-reduced-motion: reduce)'
                    ).matches
                      ? 'auto'
                      : 'smooth',
                    block: 'start',
                  });
                  target?.focus({ preventScroll: true });
                }
              }}
            >
              <ArrowUpward />
            </Link>
          </div>
          <div className="bk-footer-bottom">
            <span>
              © {new Date().getFullYear()} Blu Kottage. All rights reserved.
            </span>
            <span>Jamaica, at your pace.</span>
          </div>
        </div>
      </Container>
    </Box>
  );
}
