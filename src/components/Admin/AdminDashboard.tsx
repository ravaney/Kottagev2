import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Skeleton, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import {
  BedOutlined, CalendarMonthOutlined, EventAvailableOutlined, HomeWorkOutlined,
  PeopleOutline, SellOutlined, WalletOutlined,
} from '@mui/icons-material';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { getEventLocationLabel, getEventPrimaryImage, isEventPublic, useEvents } from '../../hooks/eventHooks';
import { useAllProperties } from '../../hooks/propertyHooks';
import { getPortalUrl } from '../../utils/subdomainRouter';
import BoundaryMap from '../BoundaryMap';
import type { BoundaryCollection } from '../BoundaryMap';
import parishData from '../BoundaryMap/jamaicaParishes.json';
import './AdminDashboard.css';
import { AdminContentCard, AdminEmptyState, AdminStatCard, AdminStatusChip, adminWorkspaceSx } from './AdminPrimitives';
import { getParishId, getParishLabel, jamaicaCoverageZones, propertyInCoverageZone, propertyParishId } from './regionalCoverage';
import { bookingSeries, customPeriod, periodLabel, presetPeriod, reportingZone, useOverviewReservations, useMockDashboard } from './overviewData';
import type { RangePreset } from './overviewData';
import { isMockApiEnabled } from '../../mockApi/config';

const boundaries = parishData as BoundaryCollection;
const dateFormat = new Intl.DateTimeFormat('en-JM', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: reportingZone,
});
const presets = [
  { value: 'month', label: 'This month' },
  { value: 'previous', label: 'Last month' },
  { value: '30days', label: 'Last 30 days' },
  { value: 'quarter', label: 'This quarter' },
  { value: 'ytd', label: 'Year to date' },
] as const;
const numberFormat = new Intl.NumberFormat('en-JM');
const singleScreen = '@media (min-width: 1200px) and (min-height: 680px)';
const wideOverview = '@media (min-width: 1200px)';
const usd = (value: number) => new Intl.NumberFormat('en-JM', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

function SampleChart({ title, subtitle, points, percentage = false }: {
  title: string; subtitle: string; points: { date: string; value: number }[]; percentage?: boolean;
}) {
  const theme = useTheme();
  return <AdminContentCard title={title} subtitle={subtitle} compact>
    {points.length ? <Box sx={{ height: 145, width: '100%', minWidth: 0 }}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <AreaChart data={points} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={theme.palette.divider} />
          <XAxis dataKey="date" minTickGap={28} tick={{ fontSize: 10 }} />
          <YAxis width={48} domain={percentage ? [0, 100] : [0, 'auto']} tick={{ fontSize: 10 }} tickFormatter={value => percentage ? `${value}%` : `$${Intl.NumberFormat('en', { notation: 'compact' }).format(value)}`} />
          <Tooltip formatter={value => percentage ? `${Number(value).toFixed(1)}%` : usd(Number(value))} />
          <Area name={percentage ? 'Occupancy' : 'Platform revenue (USD)'} dataKey="value" stroke={percentage ? '#b37b2b' : '#16817e'}
            fill={percentage ? '#b37b2b' : '#16817e'} fillOpacity={0.1} strokeWidth={2} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </Box> : <AdminEmptyState title="No sample activity in this period" />}
  </AdminContentCard>;
}

function ReportingUnavailable({ title, subtitle, icon, children }: {
  title: string; subtitle: string; icon: ReactNode; children: string;
}) {
  return (
    <AdminContentCard title={title} subtitle={subtitle} compact>
      <Stack alignItems="center" justifyContent="center" spacing={0.75} sx={{ minHeight: 100, p: 1.5, textAlign: 'center' }}>
        <Box aria-hidden sx={{ color: 'text.secondary', display: 'flex' }}>{icon}</Box>
        <Typography variant="subtitle2">Reporting unavailable</Typography>
        <Typography variant="caption" color="text.secondary">{children}</Typography>
      </Stack>
    </AdminContentCard>
  );
}

function WidgetError({ children, retry }: { children: string; retry: () => void }) {
  return <Alert severity="error" action={<Button color="inherit" size="small" onClick={retry}>Retry</Button>}>{children}</Alert>;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const mobileNavigation = useOutletContext<ReactNode>();
  const theme = useTheme();
  const now = Date.now();
  const hour = Number(new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric', hourCycle: 'h23', timeZone: reportingZone,
  }).format(now));
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const [preset, setPreset] = useState<RangePreset>('month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [customError, setCustomError] = useState(false);
  const [applied, setApplied] = useState<ReturnType<typeof presetPeriod>>();
  const [chartDataOpen, setChartDataOpen] = useState(false);
  const period = applied ?? presetPeriod('month', now);

  const reservations = useOverviewReservations(period, now);
  const properties = useAllProperties();
  const events = useEvents({ upcomingOnly: false });
  const mock = isMockApiEnabled();
  const dashboard = useMockDashboard(period, now);
  const sample = mock ? dashboard.data : undefined;
  const active = (properties.data ?? []).filter(property => property.isListed && property.approval?.status === 'approved');
  const upcoming = (events.data ?? []).filter(event => isEventPublic(event) && Date.parse(event.startDate) >= now);
  const locations = active.map(property => ({ property, parish: propertyParishId(property, boundaries.features) }));
  const zones = jamaicaCoverageZones.map((zone, index) => ({
    ...zone,
    color: alpha(theme.palette.primary.main, 0.28 + index * 0.1),
    count: locations.filter(({ property, parish }) => propertyInCoverageZone(property, parish, zone) === true).length,
  }));
  const unassigned = locations.filter(({ property, parish }) => (
    !zones.some(zone => propertyInCoverageZone(property, parish, zone) === true)
  )).length;
  const points = reservations.data ? bookingSeries(reservations.data, period, now) : [];

  const metric = (pending: boolean, failed: boolean, count: number) =>
    pending ? <Skeleton width={52} /> : failed ? '—' : numberFormat.format(count);

  const panelGrid = {
    display: 'grid',
    gap: 1,
    gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' },
    '& > *': { minWidth: 0 },
    '@media (min-width: 900px) and (max-width: 1199px)': {
      '& > :nth-child(3)': { gridColumn: '1 / -1' },
    },
    [singleScreen]: {
      minHeight: 0,
      '& > section': { display: 'flex', flexDirection: 'column', minHeight: 0 },
      '& > section > .MuiCardContent-root': { display: 'flex', flexDirection: 'column', flex: '1 1 0', minHeight: 0, overflow: 'auto' },
    },
  };

  function updatePreset(value: RangePreset) {
    setPreset(value);
    setCustomError(false);
    if (value !== 'custom') setApplied(presetPeriod(value, now));
  }

  function applyCustom() {
    const period = customPeriod(startDate, endDate);
    setCustomError(!period);
    if (period) setApplied(period);
  }

  const formattedPeriod = periodLabel(period);

  return (
    <Box className="ad-dashboard" sx={{ ...adminWorkspaceSx, px: 1.5, py: 1.5, width: '100%', boxSizing: 'border-box', maxWidth: 1600, mx: 'auto', display: 'grid', gap: 1.5,
      '& > header': { mb: 0 }, '& > header h1': { fontWeight: 700 },
      [singleScreen]: { minHeight: '100%', gridTemplateRows: 'auto auto minmax(190px, 1fr) minmax(min-content, 1.02fr) minmax(190px, .94fr)' },
    }}>
      <Box component="header" className="ad-header">
        <div className="ad-header-banner">
          <div className="ad-header-copy">
            <div className="ad-header-eyebrow">{mobileNavigation}<span>BLUE KOTTAGE <span className="ad-header-separator">/</span> DASHBOARD</span></div>
            <Typography component="h1">{greeting}.</Typography>
            <Typography className="ad-header-description">Your island, at a glance. Stays, events and everything in between.</Typography>
          </div>
          <div className="ad-header-aside">
            <Typography className="ad-header-date">{dateFormat.format(now)}</Typography>
            <Typography className="ad-header-location">Jamaica · Island operations</Typography>
          </div>
        </div>
        <div className="ad-reporting-strip">
          <div className="ad-reporting-label">
            <CalendarMonthOutlined fontSize="small" aria-hidden />
            <div><Typography variant="body2" fontWeight={600}>Your overview</Typography>
              <Typography variant="caption" color="text.secondary">{formattedPeriod} · Jamaica time</Typography></div>
          </div>
          <Stack spacing={1} alignItems={{ xs: 'stretch', sm: 'flex-end' }} className="ad-reporting-controls">
            <TextField select size="small" label="Reporting period" value={preset}
              onChange={event => updatePreset(event.target.value as RangePreset)} sx={{ minWidth: 174 }}>
              {presets.map(item => <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>)}
              <MenuItem value="custom">Custom range</MenuItem>
            </TextField>
            {preset === 'custom' && (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField size="small" type="date" label="Start date" value={startDate} onChange={event => setStartDate(event.target.value)}
                  error={customError} slotProps={{ inputLabel: { shrink: true } }} />
                <TextField size="small" type="date" label="End date" value={endDate} onChange={event => setEndDate(event.target.value)}
                  error={customError} slotProps={{ inputLabel: { shrink: true } }} />
                <Button variant="outlined" onClick={applyCustom}>Apply</Button>
              </Stack>
            )}
            {customError && <Typography role="alert" color="error.dark">Enter a valid range of up to 366 days.</Typography>}
          </Stack>
        </div>
        {mock && <Alert severity="info" sx={{ borderRadius: 0 }}>Mock dashboard · Sample platform earnings in USD and simulated occupancy. No live financial data.</Alert>}
        {mock && dashboard.isError && <WidgetError retry={() => void dashboard.refetch()}>Dashboard sample data could not be loaded.</WidgetError>}
      </Box>

      <Box className="ad-summary" role="group" aria-label="Overview metrics" sx={{
        display: 'grid', gap: 1, minWidth: 0,
        gridTemplateColumns: 'minmax(0, 1fr)',
        '@media (min-width: 375px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
        '@media (min-width: 1050px)': { gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' },
        [wideOverview]: { gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' },
        '& > *': { minHeight: 60, display: 'flex', alignItems: 'center' },
      }}>
        <AdminStatCard compact label="Total Revenue" value={sample ? usd(sample.revenue) : mock && dashboard.isPending ? <Skeleton width={70} /> : '—'} icon={<WalletOutlined fontSize="small" />} supporting={mock ? 'Sample platform earnings · USD' : 'Ledger not connected'} />
        <AdminStatCard compact label="Occupancy Rate" value={sample ? sample.occupancy == null ? '—' : `${sample.occupancy.toFixed(1)}%` : mock && dashboard.isPending ? <Skeleton width={52} /> : '—'} icon={<BedOutlined fontSize="small" />} supporting={mock ? 'Sample occupied / available nights' : 'History not connected'} />
        <AdminStatCard compact label="Reservations" icon={<EventAvailableOutlined fontSize="small" />}
          value={metric(reservations.isPending, reservations.isError, reservations.data?.length ?? 0)}
          supporting={reservations.isError ? 'Reservation total unavailable' : formattedPeriod} />
        <AdminStatCard compact label="Active Properties" icon={<HomeWorkOutlined fontSize="small" />}
          value={metric(properties.isPending, properties.isError, active.length)}
          supporting={properties.isError ? 'Property totals unavailable' : 'Approved and listed'} />
        <AdminStatCard compact label="Upcoming Events" icon={<SellOutlined fontSize="small" />}
          value={metric(events.isPending, events.isError, upcoming.length)}
          supporting={events.isError ? 'Event totals unavailable' : 'Public listings · current'} />
        <AdminStatCard compact label="Total Users" value={sample ? numberFormat.format(sample.totalUsers) : mock && dashboard.isPending ? <Skeleton width={52} /> : '—'} icon={<PeopleOutline fontSize="small" />} supporting={mock ? 'Guest and host demo accounts' : 'Totals not connected'} />
      </Box>

      <Box sx={{ ...panelGrid, [wideOverview]: { gridTemplateColumns: 'minmax(0, 38fr) minmax(0, 29fr) minmax(0, 33fr)' } }}>
        {mock ? <SampleChart title="Revenue Overview" subtitle="Sample platform earnings · USD" points={sample?.revenueSeries || []} /> : <ReportingUnavailable title="Revenue Overview" subtitle="Revenue over time" icon={<WalletOutlined fontSize="small" />}>
          An authoritative platform revenue ledger is not connected.
        </ReportingUnavailable>}
        {mock ? <SampleChart title="Occupancy Overview" subtitle="Sample occupied unit-nights · Selected period" points={sample?.occupancySeries || []} percentage /> : <ReportingUnavailable title="Occupancy Overview" subtitle="Property utilization" icon={<BedOutlined fontSize="small" />}>
          Historical available and occupied unit-nights are not connected.
        </ReportingUnavailable>}
        <AdminContentCard title="Bookings Overview" subtitle="Reservations over time" compact id="overview-bookings">
          <Typography variant="caption" color="text.secondary">Reservations created · {formattedPeriod} · Jamaica time</Typography>
          {reservations.isPending ? <Skeleton variant="rounded" height={132} /> : reservations.isError ? (
            <WidgetError retry={() => void reservations.refetch()}>
              {reservations.error?.message.startsWith('This period exceeds') ? reservations.error.message : 'Reservations could not be loaded.'}
            </WidgetError>
          ) : points.some(point => point.count !== null) ? (
            <>
              <Box sx={{ height: 132, mt: 0.5, [singleScreen]: { height: 'auto', flex: '1 1 80px', minHeight: 68 } }} aria-label="Reservations over time">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <AreaChart data={points} margin={{ top: 6, right: 12, left: 0, bottom: 6 }}>
                    <CartesianGrid vertical={false} stroke={theme.palette.divider} />
                    <XAxis dataKey="label" tick={{ fill: theme.palette.text.secondary, fontSize: 11 }} minTickGap={16} />
                    <YAxis allowDecimals={false} width={32} tick={{ fill: theme.palette.text.secondary, fontSize: 11 }} />
                    <Tooltip />
                    <Area dataKey="count" name="Reservations" stroke={theme.palette.primary.main}
                      fill={alpha(theme.palette.primary.main, 0.12)} strokeWidth={2} isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </Box>
              <Button size="small" onClick={() => setChartDataOpen(true)} sx={{ alignSelf: 'flex-start', flexShrink: 0 }}>
                View chart data
              </Button>
            </>
          ) : <AdminEmptyState title="No elapsed dates in this period" />}
        </AdminContentCard>
      </Box>

      <Box sx={{ ...panelGrid,
        '& > section[aria-labelledby="overview-regions"] > .MuiCardContent-root': {
          flex: '1 0 auto', overflow: 'visible', minHeight: 'min-content',
        },
        [wideOverview]: { gridTemplateColumns: 'minmax(0, 40fr) minmax(0, 32fr) minmax(0, 28fr)' },
      }}>
        <AdminContentCard title="Jamaica Regions" subtitle="Properties by region" compact id="overview-regions" action={<Button component={Link} to="/regional-assignment" size="small">View regions</Button>}>
          {properties.isPending ? <Skeleton variant="rounded" height={156} /> : properties.isError ? (
            <WidgetError retry={() => void properties.refetch()}>Property counts could not be loaded.</WidgetError>
          ) : (
            <Box sx={{ mt: 0.5, display: 'grid', gap: 0.5, minWidth: 0,
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 3fr) minmax(0, 2fr)' },
              [singleScreen]: { flex: '1 0 auto', minHeight: 144 }, }}>
              <Box sx={{
                minWidth: 0, height: 144,
                '& .boundary-map__heading, & .boundary-map__legend, & .boundary-map__zone-controls': { display: 'none' },
                [singleScreen]: { height: '100%', minHeight: 144, '& .boundary-map__canvas': { minHeight: 144 } },
              }}>
                <BoundaryMap data={boundaries} getFeatureId={getParishId} getFeatureLabel={getParishLabel}
                  title="Jamaica coverage map" instruction="Select a region to view details."
                  zones={zones} zoneFirstSelection
                  onZoneSelect={zone => { if (zone) navigate('/regional-assignment?region=' + encodeURIComponent(zone.id)); }} />
              </Box>
              <Stack component="ul" aria-label="Properties by region" sx={{ m: 0, p: 0, listStyle: 'none' }}>
                {zones.map(zone => (
                  <Box component="li" key={zone.id}>
                    <Button component={Link} size="small" to={'/regional-assignment?region=' + encodeURIComponent(zone.id)}
                      sx={{
                        width: '100%', justifyContent: 'space-between', textAlign: 'left', gap: 0.5,
                        minHeight: { xs: 32, sm: 24 }, py: 0, px: 0.5, fontSize: '0.75rem',
                        [singleScreen]: { minHeight: 20, lineHeight: 1.2 },
                      }}>
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <Box component="span" aria-hidden sx={{ flex: '0 0 8px', height: 8, borderRadius: '50%', bgcolor: zone.color }} />
                        <span>{zone.label}</span>
                      </Stack>
                      <strong>{zone.count}</strong>
                    </Button>
                  </Box>
                ))}
                {unassigned > 0 && <Typography component="li" variant="caption" color="text.secondary">{unassigned} without a confirmed region</Typography>}
              </Stack>
            </Box>
          )}
        </AdminContentCard>
        {mock ? <AdminContentCard title="Revenue by Source" subtitle="Sample platform earnings · USD" compact>
          <Stack spacing={1.5} sx={{ py: 1 }}>
            {(sample?.sources || []).map(source => <Box key={source.name}>
              <Stack direction="row" justifyContent="space-between" gap={1} sx={{ mb: 0.5 }}>
                <Typography variant="body2">{source.name}</Typography><Typography variant="body2" fontWeight={600}>{usd(source.amount)}</Typography>
              </Stack>
              <Box sx={{ height: 7, borderRadius: 2, bgcolor: 'action.hover', overflow: 'hidden' }}>
                <Box sx={{ height: '100%', width: `${sample?.revenue ? source.amount / sample.revenue * 100 : 0}%`, bgcolor: source.color, borderRadius: 2 }} />
              </Box>
            </Box>)}
          </Stack>
        </AdminContentCard> : <ReportingUnavailable title="Revenue by Source" subtitle="Platform earnings by stream" icon={<WalletOutlined fontSize="small" />}>
          Revenue by source is not available without a finance ledger.
        </ReportingUnavailable>}
        {mock ? <SampleChart title="Occupancy Trend" subtitle="Simulated capacity · Last 6 months" points={sample?.occupancyTrend || []} percentage /> : <ReportingUnavailable title="Occupancy Trend" subtitle="Last 6 months" icon={<BedOutlined fontSize="small" />}>
          Monthly occupancy needs historical unit capacity.
        </ReportingUnavailable>}
      </Box>

      <Box sx={{ ...panelGrid, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 47fr) minmax(0, 53fr)' } }}>
        <AdminContentCard title="Recent Activity" subtitle="Latest actions across your platform" compact id="overview-activity">
          {mock ? <Stack spacing={1} sx={{ py: 1 }}>
            {(sample?.activities || []).map(activity => <Stack key={activity.id} direction="row" gap={1} alignItems="flex-start">
              <Box sx={{ width: 7, height: 7, mt: 0.75, flexShrink: 0, borderRadius: '50%', bgcolor: activity.type === 'cancellation' ? 'warning.main' : 'success.main' }} />
              <Box sx={{ minWidth: 0 }}><Typography variant="body2"><strong>{activity.user}</strong> {activity.action}</Typography>
                <Typography variant="caption" color="text.secondary">{activity.details} · {activity.time}</Typography></Box>
            </Stack>)}
            {sample && !sample.activities.length && <Typography variant="body2" color="text.secondary">No recent demo activity.</Typography>}
          </Stack> : <Stack spacing={0.5} sx={{ py: 1 }}>
            <Typography variant="subtitle2">Activity feed unavailable</Typography>
            <Typography variant="caption" color="text.secondary">A platform-wide activity feed is not connected.</Typography>
          </Stack>}
        </AdminContentCard>
        <AdminContentCard title="Upcoming Events" subtitle="Your next experiences" compact id="overview-events" action={
          <Stack direction="row" flexWrap="wrap" useFlexGap gap={1}>
            <Button component={Link} to="/events">View All</Button>
          </Stack>
        }>
          {events.isPending ? <Skeleton variant="rounded" height={155} /> : events.isError ? (
            <WidgetError retry={() => void events.refetch()}>Upcoming events could not be loaded.</WidgetError>
          ) : upcoming.length === 0 ? <AdminEmptyState title="No upcoming events" /> : (
            <Stack component="ul" sx={{ m: 0, p: 0, listStyle: 'none',
              '& > li + li': { borderTop: 1, borderColor: 'divider', pt: 0.5, mt: 0.5 },
            }}>
              {upcoming.slice(0, 3).map(event => {
                const image = getEventPrimaryImage(event);
                return (
                  <Box component="li" key={event.id} sx={{
                    display: 'grid', gridTemplateColumns: { xs: '72px minmax(0, 1fr)', sm: 'minmax(78px, 120px) minmax(0, 1fr) auto' },
                    alignItems: 'center', gap: 0.75,
                  }}>
                    {image ? <Box component="img" src={image} alt="" loading="lazy" sx={{ width: '100%', height: 38, objectFit: 'cover', borderRadius: 1 }} />
                      : <Box sx={{ height: 38, display: 'grid', placeItems: 'center', bgcolor: 'action.hover', borderRadius: 1, color: 'text.secondary' }}><CalendarMonthOutlined aria-hidden /></Box>}
                    <Box sx={{ minWidth: 0 }}>
                      <Typography component="a" href={getPortalUrl(null, '/Events/' + encodeURIComponent(event.id))}
                        target="_blank" rel="noopener" fontWeight={600} color="primary.dark" sx={{ overflowWrap: 'anywhere' }}>
                        {event.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block">
                        {dateFormat.format(new Date(event.startDate))} · {getEventLocationLabel(event)}
                      </Typography>
                    </Box>
                    <Stack direction="row" gap={0.5} flexWrap="wrap" alignItems="center" sx={{ gridColumn: { xs: '2', sm: 'auto' } }}>
                      <AdminStatusChip label={event.status === 'sold_out' ? 'Sold out' : 'Published'} tone={event.status === 'sold_out' ? 'warning' : 'success'} />
                      <Button component={Link} size="small" to={'/events?edit=' + encodeURIComponent(event.id)} aria-label={'Edit ' + event.title}>Edit</Button>
                    </Stack>
                  </Box>
                );
              })}
            </Stack>
          )}
        </AdminContentCard>
      </Box>
      <Dialog open={chartDataOpen} onClose={() => setChartDataOpen(false)} fullWidth maxWidth="sm" aria-labelledby="overview-chart-data">
        <DialogTitle id="overview-chart-data">Reservation counts by period</DialogTitle>
        <DialogContent dividers>
          <Table size="small" aria-label="Reservation counts by period">
            <TableHead><TableRow><TableCell>Period</TableCell><TableCell align="right">Reservations</TableCell></TableRow></TableHead>
            <TableBody>{points.map(point => (
              <TableRow key={point.label}><TableCell>{point.label}</TableCell><TableCell align="right">{point.count ?? 'Future'}</TableCell></TableRow>
            ))}</TableBody>
          </Table>
        </DialogContent>
        <DialogActions><Button onClick={() => setChartDataOpen(false)}>Close</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
