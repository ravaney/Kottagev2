import Box from '@mui/material/Box';
import NavBar from './NavBar';
import { Outlet, useLocation } from 'react-router-dom';
import Footer from './Footer';
import RouteMetaManager from '../common/RouteMetaManager';
import { useEffect, useRef } from 'react';

export default function Layout() {
  const location = useLocation();
  const isSearchPage = location.pathname === '/search';
  const isEventsPage = /^\/events(?:\/[^/]+)?\/?$/i.test(location.pathname);
  const shellRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isEventsPage) return;
    const shell = shellRef.current;
    const header = shell?.querySelector<HTMLElement>('header.MuiAppBar-root');
    if (!shell || !header) return;
    const measure = () => shell.style.setProperty('--app-header-height', `${header.getBoundingClientRect().height}px`);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure); observer.observe(header);
    return () => observer.disconnect();
  }, [isEventsPage]);
  const isMyAccountPage = location.pathname.includes('/MyAccount');
  const isDashboardPage = location.pathname.startsWith('/MyAccount/Dashboard');
  const isBookRoomPage =
    location.pathname.includes('/book-room') ||
    location.pathname.includes('/booking-confirmation');
  const isAuthPage =
    location.pathname.includes('/Login') ||
    location.pathname.includes('/signup') ||
    location.pathname.includes('/host-login') ||
    location.pathname.includes('/host-signup') ||
    location.pathname.includes('/guest-signup') ||
    location.pathname.includes('/signup-selection') ||
    location.pathname.includes('/CreateAccount') ||
    location.pathname.includes('/login-select');

  const hideNavigation = isBookRoomPage || isAuthPage;
  const hideFooter = hideNavigation || isSearchPage || isMyAccountPage || isEventsPage;

  return (
    <div ref={shellRef} className={isEventsPage ? 'events-public-layout' : undefined}>
      <RouteMetaManager />
      {!hideNavigation && <NavBar />}
      <Box
        component="main"
        sx={{
          minHeight: '100vh',
          ...(isEventsPage && { height: '100dvh', minHeight: 0, boxSizing: 'border-box', overflow: 'hidden' }),
          ...(isDashboardPage && {
            height: '100dvh',
            boxSizing: 'border-box',
            overflow: 'hidden',
          }),
          ...(isSearchPage && {
            height: '100vh',
            boxSizing: 'border-box',
            overflow: 'hidden',
          }),
          pt: isEventsPage ? 'var(--app-header-height, 70px)' : hideNavigation
            ? 0
            : isSearchPage
              ? { xs: '64px', sm: '70px' }
              : { xs: '64px', sm: '70px' },
        }}
      >
        <Outlet />
        {!hideFooter && <Footer />}
      </Box>
    </div>
  );
}
