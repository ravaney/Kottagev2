import { useEffect, useRef, useState } from 'react';
import {
  Avatar, Box, Breadcrumbs, Button, Collapse, Divider, Drawer, IconButton, Link,
  List, ListItem, ListItemButton, ListItemIcon, ListItemText, Menu, MenuItem, Stack,
  Typography, useMediaQuery, useTheme,
} from '@mui/material';
import {
  AssignmentIndOutlined, BarChartOutlined, CalendarMonthOutlined, DashboardOutlined,
  EventNoteOutlined, ExpandLess, ExpandMore, HomeWorkOutlined, LocationOnOutlined,
  LogoutOutlined, MenuOutlined, PaymentOutlined, PeopleOutline, PersonOutline,
  RateReviewOutlined, SecurityOutlined, SettingsOutlined, WorkOutline,
} from '@mui/icons-material';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useUserClaims } from '../../hooks/useUserClaims';
import { useSignOut } from '../../hooks/useSignOut';
import { AdminPanelProvider } from './AdminHeaderContext';

const consoleRoutes = [
  { name: 'Dashboard', icon: DashboardOutlined, path: '/dashboard' },
  { name: 'Events', icon: EventNoteOutlined, path: '/events' },
  { name: 'Regional Assignment', icon: LocationOnOutlined, path: '/regional-assignment' },
  { name: 'Employee Management', icon: AssignmentIndOutlined, path: '/employee-management' },
  { name: 'Analytics', icon: BarChartOutlined, path: '/analytics' },
  { name: 'Settings', icon: SettingsOutlined, path: '/settings' },
];

const operationsRoutes = [
  { name: 'Properties', icon: HomeWorkOutlined, path: '/properties' },
  { name: 'Bookings', icon: CalendarMonthOutlined, path: '/bookings' },
  { name: 'Reservation Support', icon: EventNoteOutlined, path: '/reservation-support' },
  { name: 'Guests/Hosts', icon: PeopleOutline, path: '/guests' },
  { name: 'Review Moderation', icon: RateReviewOutlined, path: '/review-moderation' },
  { name: 'Platform Integrity', icon: SecurityOutlined, path: '/platform-integrity' },
  { name: 'Payout & Disputes', icon: PaymentOutlined, path: '/payout-dispute' },
];

const matchesRoute = (pathname: string, route: string) =>
  pathname === route || pathname.startsWith(route + '/');

export default function AdminLanding() {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up('md'));
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const { sidebar, layout } = theme.admin;
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { firebaseUser, appUser } = useAuth();
  const { claims } = useUserClaims();
  const signOut = useSignOut();
  const [mobileOpen, setMobileOpen] = useState(false);
  const inOperations = operationsRoutes.some(route => matchesRoute(pathname, route.path));
  const [operationsOpen, setOperationsOpen] = useState(inOperations);
  const [accountAnchor, setAccountAnchor] = useState<HTMLElement | null>(null);
  const workspace = useRef<HTMLElement>(null);
  const current = [...consoleRoutes, ...operationsRoutes].find(route => matchesRoute(pathname, route.path));
  const isOverview = current?.path === '/dashboard';
  // The Events route renders its own full-bleed hero, so the shared top bar is omitted there.
  const isFlushRoute = current?.path === '/events';
  const hidesTopBar = isOverview || isFlushRoute;
  const userName = appUser?.firstName
    ? [appUser.firstName, appUser.lastName].filter(Boolean).join(' ')
    : firebaseUser?.email?.split('@')[0] || 'Admin User';

  useEffect(() => {
    setMobileOpen(false);
    setAccountAnchor(null);
    if (inOperations) setOperationsOpen(true);
    workspace.current?.scrollTo?.(0, 0);
  }, [pathname, inOperations]);

  const handleLogout = async () => {
    try {
      await signOut.mutateAsync();
      navigate('/');
    } catch (error) {
      console.error('Error signing out:', error);
    }
    setAccountAnchor(null);
  };

  const navItemSx = {
    minHeight: 44,
    px: 1.5,
    mb: 0.5,
    borderRadius: 1,
    color: sidebar.text,
    '&:hover': { bgcolor: 'rgba(255,255,255,.08)', color: sidebar.activeText },
    '&.Mui-selected, &.Mui-selected:hover': {
      bgcolor: sidebar.selected,
      color: sidebar.activeText,
    },
    '&.Mui-focusVisible': { outlineColor: sidebar.activeText, outlineOffset: -2 },
  };

  const links = (routes: typeof consoleRoutes) => routes.map(({ path, name, icon: Icon }) => (
    <ListItem key={path} disablePadding>
      <ListItemButton component={NavLink} to={path} selected={matchesRoute(pathname, path)}
        onClick={() => setMobileOpen(false)} sx={navItemSx}>
        <ListItemIcon sx={{ color: 'inherit', minWidth: 36 }}><Icon fontSize="small" /></ListItemIcon>
        <ListItemText primary={name} slotProps={{ primary: { variant: 'body2', fontWeight: 500 } }} />
      </ListItemButton>
    </ListItem>
  ));

  const mobileNavigation = !wide ? (
    <IconButton aria-label="Open admin navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>
      <MenuOutlined />
    </IconButton>
  ) : null;

  const accountButton = (inSidebar: boolean) => (
    <Button aria-label="Admin account" aria-haspopup="menu" aria-expanded={Boolean(accountAnchor)}
      onClick={event => setAccountAnchor(event.currentTarget)}
      sx={{ minWidth: 0, gap: 1, color: inSidebar ? 'inherit' : 'text.primary',
        width: inSidebar ? '100%' : 'auto', justifyContent: inSidebar ? 'flex-start' : 'center',
        '&.Mui-focusVisible': { outlineColor: inSidebar ? sidebar.activeText : undefined },
      }}>
      <Avatar sx={{ width: 32, height: 32, bgcolor: 'primary.dark' }}><PersonOutline fontSize="small" /></Avatar>
      <Box sx={{ display: inSidebar ? 'block' : { xs: 'none', sm: 'block' }, textAlign: 'left', maxWidth: 150, minWidth: 0, flexGrow: inSidebar ? 1 : 0 }}>
        <Typography noWrap variant="body2" fontWeight={600}>{userName}</Typography>
        <Typography variant="caption" color={inSidebar ? sidebar.text : 'text.secondary'}>{claims?.role === 'super_admin' ? 'Super Admin' : 'Admin'}</Typography>
      </Box>
      <ExpandMore fontSize="small" />
    </Button>
  );

  const navigation = (
    <Box component="nav" aria-label="Admin navigation" sx={{
      width: layout.sidebarWidth, height: '100%', flexShrink: 0, display: 'flex', flexDirection: 'column',
      color: sidebar.activeText, bgcolor: sidebar.background,
    }}>
      <Box sx={{ px: 2.5, height: layout.topBandHeight, boxSizing: 'border-box', flexShrink: 0,
        display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 0.25,
        borderBottom: '1px solid', borderColor: sidebar.divider }}>
        <Box component="img" src="/bk_brand/bk_whitewordmarkV2.png" alt="Blue Kottage"
          sx={{ display: 'block', width: 150, height: 38, objectFit: 'contain', objectPosition: 'left' }} />
        <Typography variant="caption" color={sidebar.text}>Kottage Console</Typography>
      </Box>
      <Box sx={{ flex: 1, overflowY: 'auto', px: 1.5, py: 1.5 }}>
        <List disablePadding>{links(consoleRoutes)}</List>
        <Divider sx={{ borderColor: sidebar.divider, my: 1.5 }} />
        <ListItemButton onClick={() => setOperationsOpen(open => !open)}
          aria-expanded={operationsOpen} aria-controls="admin-operations-nav" sx={navItemSx}>
          <ListItemIcon sx={{ color: 'inherit', minWidth: 36 }}><WorkOutline fontSize="small" /></ListItemIcon>
          <ListItemText primary="Staff Operations" slotProps={{ primary: { variant: 'body2', fontWeight: 500 } }} />
          {operationsOpen ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />}
        </ListItemButton>
        <Collapse in={operationsOpen} timeout={reducedMotion ? 0 : 'auto'} unmountOnExit>
          <List id="admin-operations-nav" disablePadding sx={{ pl: 0.5 }}>{links(operationsRoutes)}</List>
        </Collapse>
      </Box>
      {hidesTopBar && <Box sx={{ p: 1, borderTop: '1px solid', borderColor: sidebar.divider }}>{accountButton(true)}</Box>}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', height: '100dvh', bgcolor: 'background.default', overflow: 'hidden' }}>
      {wide ? navigation : (
        <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)}
          transitionDuration={reducedMotion ? 0 : undefined}
          slotProps={{ paper: { sx: { maxWidth: '100vw' } } }}>
          {navigation}
        </Drawer>
      )}
      <Box sx={{ display: 'flex', flex: '1 1 0', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
        {!hidesTopBar && <Box component="header" sx={{
          minHeight: { xs: layout.compactTopBarHeight, md: layout.topBarHeight },
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          px: layout.workspacePadding, gap: 1, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider',
        }}>
          <Stack direction="row" alignItems="center" spacing={1} minWidth={0}>
            {mobileNavigation}
            <Breadcrumbs aria-label="Breadcrumb" sx={{ display: { xs: 'none', sm: 'block' } }}>
              <Link component={NavLink} to="/dashboard" underline="hover" color="text.secondary">Console</Link>
              <Typography color="text.primary" aria-current="page">{current?.name || 'Admin'}</Typography>
            </Breadcrumbs>
            <Typography noWrap sx={{ display: { xs: 'block', sm: 'none' } }}>{current?.name || 'Admin'}</Typography>
          </Stack>
          {accountButton(false)}
        </Box>}
        <Menu anchorEl={accountAnchor} open={Boolean(accountAnchor)} onClose={() => setAccountAnchor(null)}
          anchorOrigin={{ vertical: hidesTopBar ? 'top' : 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: hidesTopBar ? 'bottom' : 'top', horizontal: 'right' }}>
          <MenuItem onClick={handleLogout}>
            <ListItemIcon><LogoutOutlined fontSize="small" /></ListItemIcon>
            <ListItemText primary="Sign Out" />
          </MenuItem>
        </Menu>
        <Box component="main" ref={workspace} aria-label="Admin workspace"
          sx={{ flex: '1 1 0', minWidth: 0, minHeight: 0, overflow: 'auto' }}>
          <AdminPanelProvider><Outlet context={hidesTopBar ? mobileNavigation : null} /></AdminPanelProvider>
        </Box>
      </Box>
    </Box>
  );
}
