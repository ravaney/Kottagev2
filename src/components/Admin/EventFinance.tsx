import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  LinearProgress, MenuItem, Pagination, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Tabs, Tab, TextField, Typography,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { ArrowBack, BarChartOutlined, DownloadOutlined } from '@mui/icons-material';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { useUserClaims } from '../../hooks/useUserClaims';
import { getEventLocationLabel, getEventPrimaryImage, isEventPublic, useEventById } from '../../hooks/eventHooks';
import type { EventTicketTier } from '../../hooks/eventHooks';
import { compactJmd, downloadFinanceReport, formatJmd, mayViewFinance, percent, useEventFinance, useFinanceAction } from '../../hooks/useEventFinance';
import type { FinanceEvent, FinanceFilters, FinanceOrder, FinanceReport, FinanceTotals } from '../../hooks/useEventFinance';
import { AdminContentCard, AdminEmptyState, AdminFilterBar, AdminStatusChip } from './AdminPrimitives';
import { adminTokens } from '../../adminTheme';
import { getPortalUrl } from '../../utils/subdomainRouter';
import './EventManagement.css';
import './EventFinance.css';

const dates = new Intl.DateTimeFormat('en-JM', { dateStyle: 'medium', timeZone: 'America/Jamaica' });
const dateOnly = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Jamaica' });
const timeLabel = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? dates.format(new Date(value)) : '—';
const count = (value: number | null | undefined) => value == null ? '—' : value.toLocaleString();
const days = 86_400_000;
const midnight = (value: string) => Date.parse(value + 'T00:00:00-05:00');
function rangeFilter(preset: string, start: string, end: string): Pick<FinanceFilters,'from'|'to'> | null {
  const today = midnight(dateOnly.format(new Date()));
  if (preset === 'all') return { from: 'all' };
  if (preset === 'custom') {
    const from = midnight(start), to = midnight(end) + days;
    return Number.isFinite(from) && Number.isFinite(to) && from < to ? { from: new Date(from).toISOString(), to: new Date(to).toISOString() } : null;
  }
  const beginning = preset === 'ytd' ? midnight(dateOnly.format(new Date()).slice(0,4) + '-01-01') : today - (Number(preset) - 1) * days;
  return { from: new Date(beginning).toISOString(), to: new Date(today + days).toISOString() };
}

type Column<T> = { label: string; cell: (row: T) => ReactNode; numeric?: boolean };
function DataTable<T>({ rows, columns, id, empty = 'No records in this view' }: {
  rows: T[]; columns: Column<T>[]; id: (row: T) => string; empty?: string;
}) {
  if (!rows.length) return <AdminEmptyState title={empty} />;
  return <TableContainer><Table size="small">
    <TableHead><TableRow>{columns.map(column => <TableCell key={column.label} align={column.numeric ? 'right' : 'left'}>{column.label}</TableCell>)}</TableRow></TableHead>
    <TableBody>{rows.map(row => <TableRow key={id(row)}>{columns.map(column => (
      <TableCell key={column.label} align={column.numeric ? 'right' : 'left'}>{column.cell(row)}</TableCell>
    ))}</TableRow>)}</TableBody>
  </Table></TableContainer>;
}

function Hero({ title, description, actions }: { title: string; description: string; actions: ReactNode }) {
  const mobileNavigation = useOutletContext<ReactNode>();
  return <Box component="header" className="em-hero">
    <div className="em-hero-leading">
      {mobileNavigation && <span className="em-hero-menu">{mobileNavigation}</span>}
      <span className="em-hero-icon" aria-hidden><BarChartOutlined /></span>
      <div className="em-hero-copy"><h1>{title}</h1><p className="em-hero-subtitle">{description}</p></div>
    </div>
    <div className="em-hero-actions">{actions}</div>
  </Box>;
}
const back = <Button component={Link} to="/events" variant="outlined" className="em-hero-secondary" startIcon={<ArrowBack />}>Back to Events</Button>;
type MoneyTone = 'sales' | 'fees' | 'profit' | 'cost' | 'organizer';
const moneyTone = (label: string): MoneyTone => /profit/i.test(label) ? 'profit'
  : /refund|processing|cost|expense/i.test(label) ? 'cost'
  : /organizer|payable|payout|reserve|in progress/i.test(label) ? 'organizer'
  : /commission|fixed|platform|fee/i.test(label) ? 'fees' : 'sales';
function Money({ value, tone = 'sales', compact = false }: {
  value: number | null | undefined; tone?: MoneyTone; compact?: boolean;
}) {
  return <span className={`ef-money ef-money--${value == null ? 'empty' : value < 0 ? 'loss' : tone}`}
    title={compact ? formatJmd(value) : undefined} aria-label={compact ? formatJmd(value) : undefined}>
    {compact ? compactJmd(value) : formatJmd(value)}
  </span>;
}
function Metrics({ items }: { items: [string, ReactNode, string, ReactNode?][] }) {
  return <Box className="ef-metrics" role="group" aria-label="Financial metrics">
    {items.map(([label, value, caption, action]) => <div key={label} className={`${typeof value === 'object' && value !== null ? `ef-metric ef-tone--${moneyTone(label)}` : ''}${action ? ' ef-metric-with-action' : ''}`}>
      <Typography color="text.secondary" variant="caption">{label}</Typography>
      <Box className="ef-metric-value-row">
        <Typography className="ef-metric-value" fontSize="1.2rem" fontWeight={600} component="div">{value}</Typography>
        {action}
      </Box>
      <Typography color="text.secondary" variant="caption">{caption}</Typography>
    </div>)}
  </Box>;
}
const profit = (value: number | null | undefined) => <Money value={value} tone="profit" />;
const shortMoney = (value: number | null | undefined, tone: MoneyTone = 'sales') => <Money value={value} tone={tone} compact />;
function Waterfall({ data }: { data: FinanceTotals }) {
  const rows: [string, ReactNode][] = [
    ['Gross ticket sales', <Money value={data.gross} tone="sales" />], ['Ticket refunds', <Money value={data.refunds} tone="cost" />],
    ['Net ticket sales', <Money value={data.net} tone="sales" />], ['Commission revenue', <Money value={data.commission} tone="fees" />],
    ['Fixed service fees', <Money value={data.fixed} tone="fees" />], ['Platform fee revenue', <Money value={data.platform} tone="fees" />],
    ['Card processing fees (organizer)', <Money value={data.pendingFees ? null : data.processing} tone="cost" />], ['Other recorded direct costs', <Money value={data.direct} tone="cost" />],
    ['BK profit', profit(data.profit)], ['Platform fee margin', percent(data.margin)],
    ['Organizer proceeds', <Money value={data.organizer} tone="organizer" />], ['Organizer payable (period flow)', <Money value={data.payable} tone="organizer" />],
    ['Payouts', <Money value={data.payouts} tone="organizer" />], ['Taxes collected, net', <Money value={data.tax} tone="sales" />],
  ];
  return <AdminContentCard title="Financial waterfall" subtitle="Organizer proceeds are separate from BK profit" compact>
    {data.pendingFees > 0 && <Alert severity="warning">{data.pendingFees} captures still need processing-fee reconciliation.</Alert>}
    <Stack component="dl" sx={{ m: 0 }} divider={<Box sx={{ borderBottom: 1, borderColor: 'divider' }} />}>
      {rows.map(([label,value]) => <Stack direction="row" justifyContent="space-between" gap={1} key={label} sx={{ py: 0.5 }}>
        <Typography component="dt" variant="body2">{label}</Typography><Typography component="dd" variant="body2" sx={{ m: 0, textAlign: 'right' }}>{value}</Typography>
      </Stack>)}
    </Stack>
  </AdminContentCard>;
}
const trendFields = ['gross','net','paid','platform','processing','profit'] as const;
const trendLabels = { gross: 'Gross sales', net: 'Net sales', paid: 'Paid ticket change', platform: 'Platform fees', processing: 'Organizer processing fees', profit: 'BK profit' };
function Trend({ report, interval, setInterval }: { report: FinanceReport; interval: FinanceFilters['interval']; setInterval: (value: FinanceFilters['interval']) => void }) {
  const theme = useTheme();
  const [field, setField] = useState<typeof trendFields[number]>('gross');
  const chartColor = `var(--ef-${moneyTone(trendLabels[field])})`;
  const display = field === 'paid' ? count : formatJmd;
  const points = report.series.map(point => ({ ...point, processing: point.pendingFees ? null : point.processing }));
  return <AdminContentCard title="Sales & Profit Trend" subtitle="Amounts posted in each interval" compact action={
    <Stack direction="row" gap={0.5} flexWrap="wrap">
      <TextField select size="small" label="Measure" value={field} onChange={event => setField(event.target.value as typeof field)}>
        {trendFields.map(key => <MenuItem key={key} value={key}>{trendLabels[key]}</MenuItem>)}
      </TextField>
      <TextField select size="small" label="Interval" value={interval || 'day'}
        onChange={event => setInterval(event.target.value as FinanceFilters['interval'])}>
        <MenuItem value="day">Daily</MenuItem><MenuItem value="week">Weekly</MenuItem><MenuItem value="month">Monthly</MenuItem>
      </TextField>
    </Stack>
  }>
    {points.length ? <>
      <Box sx={{ height: 205, minWidth: 0 }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart data={points} margin={{ top: 6, left: 12, right: 14, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={theme.palette.divider} /><XAxis dataKey="date" minTickGap={20} tick={{ fontSize: 11 }} />
            <YAxis width={76} tick={{ fontSize: 11 }} tickFormatter={value => field === 'paid' ? String(value) : 'J$' + Intl.NumberFormat('en-JM', { notation: 'compact' }).format(value / 100)} />
            <Tooltip formatter={value => display(value == null ? null : Number(value))} />
            <Area dataKey={field} name={trendLabels[field]} stroke={chartColor} fill={chartColor} fillOpacity={0.1} strokeWidth={2} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </Box>
      <Box component="details"><Typography component="summary" variant="caption">View chart data</Typography>
        <Box sx={{ maxHeight: 220, overflow: 'auto' }}>
          <DataTable id={row => row.date} rows={points} columns={[
            { label: 'Date', cell: row => row.date }, { label: trendLabels[field], numeric: true, cell: row => display(row[field]) },
          ]} />
        </Box>
      </Box>
    </> : <AdminEmptyState title="No verified postings for this range" />}
  </AdminContentCard>;
}

type EditField = { name: string; label: string; type?: string; value?: string; optional?: boolean };
type RequestForm = { title: string; action: string; fixed?: Record<string, unknown>; fields: EditField[]; description?: string; submitLabel?: string };
function ActionDialog({ form, close }: { form: RequestForm; close: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(Object.fromEntries(form.fields.map(field => [field.name, field.value || ''])));
  const [requestId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState('');
  const write = useFinanceAction();
  function submit(event: React.FormEvent) {
    event.preventDefault(); setError('');
    const data: Record<string, unknown> = { ...form.fixed, action: form.action, requestId };
    const tiers: Record<string, number> = {};
    const lines: { tierId: string; quantity: number }[] = [];
    form.fields.forEach(field => {
      const value = values[field.name] || '';
      if (field.name.startsWith('tier:')) tiers[field.name.slice(5)] = Number(value);
      else if (field.name.startsWith('quantity:')) lines.push({ tierId: field.name.slice(9), quantity: Number(value) });
      else if (field.type === 'money') data[field.name] = Math.round(Number(value) * 100);
      else if (field.type === 'number') data[field.name] = Number(value);
      else if (field.type === 'datetime-local') data[field.name] = new Date(value + '-05:00').toISOString();
      else if (field.type === 'verified') data[field.name] = value === 'yes';
      else data[field.name] = value;
    });
    if (Object.keys(tiers).length) data.tiers = tiers;
    if (lines.length) data.lines = lines;
    write.mutate(data, { onSuccess: close, onError: failure => setError(failure instanceof Error ? failure.message : 'Could not save the request.') });
  }
  return <Dialog open onClose={write.isPending ? undefined : close} maxWidth="sm" fullWidth aria-labelledby="finance-action-title">
    <Box component="form" onSubmit={submit}>
      <DialogTitle id="finance-action-title">{form.title}</DialogTitle>
      <DialogContent>
        <Stack spacing={1} sx={{ pt: 0.5 }}>
          {form.description && <Alert severity="info">{form.description}</Alert>}
          {error && <Alert severity="error">{error}</Alert>}
          {form.fields.map(field => field.type === 'verified' ? (
            <TextField select key={field.name} label={field.label} value={values[field.name]}
              onChange={event => setValues(prev => ({ ...prev, [field.name]: event.target.value }))}>
              <MenuItem value="no">Unverified</MenuItem><MenuItem value="yes">Verified by reviewer</MenuItem>
            </TextField>
          ) : <TextField key={field.name} label={field.label} required={!field.optional}
            type={field.type === 'money' ? 'number' : field.type || 'text'} value={values[field.name]}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: field.type === 'money' || field.type === 'number' ? { min: 0, step: field.type === 'money' ? '0.01' : 1 } : {} }}
            onChange={event => setValues(prev => ({ ...prev, [field.name]: event.target.value }))} />)}
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={close} disabled={write.isPending}>Cancel</Button><Button type="submit" disabled={write.isPending} variant="contained">{write.isPending ? 'Saving…' : form.submitLabel || 'Save record'}</Button></DialogActions>
    </Box>
  </Dialog>;
}
const reasonField: EditField = { name: 'reason', label: 'Reason' };
function ExportButton({ filters, kind = 'sales', enabled, onError, inHeader = false }: {
  filters: FinanceFilters; kind?: 'sales' | 'ledger' | 'payouts'; enabled: boolean; onError: (value: string) => void; inHeader?: boolean;
}) {
  const [pending, setPending] = useState(false);
  if (!enabled) return null;
  return <Button variant="outlined" className={inHeader ? 'em-hero-secondary' : undefined} startIcon={<DownloadOutlined />} disabled={pending} onClick={() => {
    setPending(true); onError('');
    void downloadFinanceReport(filters, kind).catch(error => onError(error.message || 'Unable to export the report.')).finally(() => setPending(false));
  }}>
    {pending ? 'Exporting…' : kind === 'ledger' ? 'Export ledger' : kind === 'payouts' ? 'Export payouts' : 'Export report'}
  </Button>;
}
function Pager({ total, page, update }: { total: number; page: number; update: (number: number) => void }) {
  return total > 20 ? <Pagination sx={{ py: 1 }} count={Math.ceil(total / 20)} page={page + 1} onChange={(_, value) => update(value - 1)} /> : null;
}
function usePeriod(initial: string) {
  const [preset, setPreset] = useState(initial);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const range = rangeFilter(preset, start, end);
  const control = <Stack direction="row" gap={0.75} useFlexGap flexWrap="wrap">
    <TextField select size="small" label="Transaction period" value={preset} onChange={event => setPreset(event.target.value)}>
      {[['1','Today'],['7','Last 7 days'],['30','Last 30 days'],['90','Last 90 days'],['ytd','Year to date'],['all','All time'],['custom','Custom dates']]
        .map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
    </TextField>
    {preset === 'custom' && <>
      <TextField size="small" type="date" label="From" value={start} slotProps={{ inputLabel: { shrink: true } }} onChange={event => setStart(event.target.value)} />
      <TextField size="small" type="date" label="Through" value={end} slotProps={{ inputLabel: { shrink: true } }} onChange={event => setEnd(event.target.value)} />
    </>}
  </Stack>;
  return { range, control };
}

const detailLink = (id: string) => '/events/' + encodeURIComponent(id) + '/details';
const eventLink = (row: FinanceEvent) => <Link to={detailLink(row.eventId)}>{row.title}</Link>;
function FinanceEventTable({ report }: { report: FinanceReport }) {
  return <DataTable rows={report.eventRows} id={row => row.eventId} columns={[
    { label: 'Event', cell: row => <>{eventLink(row)}<Typography display="block" variant="caption">{row.organizer} · {row.parish}</Typography></> },
    { label: 'Event date', cell: row => timeLabel(row.startDate) },
    { label: 'Gross sales', cell: row => <Money value={row.totals.gross} tone="sales" />, numeric: true },
    { label: 'Refunds', cell: row => <Money value={row.totals.refunds} tone="cost" />, numeric: true },
    { label: 'Net sales', cell: row => <Money value={row.totals.net} tone="sales" />, numeric: true },
    { label: 'Tickets / capacity (current)', cell: row => count(row.sold) + ' / ' + count(row.capacity), numeric: true },
    { label: 'Sell-through', cell: row => percent(row.sellThrough), numeric: true },
    { label: 'Platform fees', cell: row => <Money value={row.totals.platform} tone="fees" />, numeric: true },
    { label: 'Commission', cell: row => <Money value={row.totals.commission} tone="fees" />, numeric: true },
    { label: 'Fixed fees', cell: row => <Money value={row.totals.fixed} tone="fees" />, numeric: true },
    { label: 'Processing', cell: row => <Money value={row.totals.pendingFees ? null : row.totals.processing} tone="cost" />, numeric: true },
    { label: 'BK profit', cell: row => profit(row.totals.profit), numeric: true },
    { label: 'Organizer payable', cell: row => <Money value={row.balance} tone="organizer" />, numeric: true },
    { label: 'Payout', cell: row => row.payoutStatus || '—' },
    { label: 'Details', cell: row => <Button size="small" component={Link} to={detailLink(row.eventId)}>View details</Button> },
  ]} />;
}
function Orders({ report, open }: { report: FinanceReport; open: (order: FinanceOrder) => void }) {
  return <DataTable rows={report.orders} id={row => row.id} empty="No matching finance orders" columns={[
    { label: 'Order', cell: row => row.id.slice(0,12) },
    { label: 'Event / buyer', cell: row => <><Link to={detailLink(row.eventId)}>{row.event}</Link><Typography display="block" variant="caption">{row.buyer}</Typography></> },
    { label: 'Status', cell: row => <AdminStatusChip label={row.status} tone={row.status === 'captured' ? 'success' : 'neutral'} /> },
    { label: 'Captured in period', cell: row => <Money value={row.totals.gross + row.totals.tax} tone="sales" />, numeric: true },
    { label: 'Platform fees', cell: row => <Money value={row.totals.platform} tone="fees" />, numeric: true },
    { label: 'Refunds', cell: row => <Money value={row.totals.refunds} tone="cost" />, numeric: true },
    { label: 'Processor reference', cell: row => row.payments.map(payment => payment.id).join(', ') || row.failureReference || '—' },
    { label: 'Details', cell: row => <Button size="small" onClick={() => open(row)}>View order</Button> },
  ]} />;
}
function PayoutRows({ report, action }: { report: FinanceReport; action: (form: RequestForm) => void }) {
  return <DataTable rows={report.payouts} id={row => row.id} empty="No recorded payout requests" columns={[
    { label: 'Organizer', cell: row => row.event.organizer }, { label: 'Event', cell: row => row.event.title },
    { label: 'Amount', cell: row => <Money value={row.amount} tone="sales" />, numeric: true }, { label: 'Eligible', cell: row => timeLabel(row.eligibleAt) },
    { label: 'Status', cell: row => <AdminStatusChip label={row.status} tone={row.status === 'paid' ? 'success' : row.status === 'failed' ? 'error' : 'neutral'} /> },
    { label: 'Settlement', cell: row => row.reference ? row.reference : 'No provider settlement' },
    { label: 'Review', cell: row => report.permissions.payout && row.status === 'pending' && <Button size="small" onClick={() => action({
      title: 'Approve payout request', action: 'approvePayout', fixed: { id: row.id }, fields: [reasonField],
    })}>Review request</Button> },
  ]} />;
}
function Balances({ report, action }: { report: FinanceReport; action: (form: RequestForm) => void }) {
  return <DataTable rows={report.organizers} id={row => row.eventId} empty="No organizer balances are recorded" columns={[
    { label: 'Organizer account', cell: row => <>{row.organizer}<Typography display="block" variant="caption">{row.organizerId}</Typography></> },
    { label: 'Event', cell: eventLink }, { label: 'Verification', cell: row => row.verification },
    { label: 'Agreement', cell: row => row.agreement || 'Not recorded' },
    { label: 'Payable (current)', numeric: true, cell: row => <Money value={row.balance} tone="organizer" /> },
    { label: 'In progress', numeric: true, cell: row => <Money value={row.inFlight} tone="organizer" /> },
    { label: 'Reserve', numeric: true, cell: row => <Money value={row.reserve} tone="organizer" /> },
    { label: 'Request', cell: row => report.permissions.payout && row.verification === 'verified' && (row.balance || 0) > 0 &&
      <Button size="small" onClick={() => action({ title: 'Request payout', action: 'requestPayout',
        fixed: { eventId: row.eventId }, fields: [{ name: 'amount', label: 'Amount (JMD)', type: 'money' }, reasonField] })}>Request payout</Button> },
  ]} />;
}
function NetPayout({ report, event }: { report: FinanceReport; event?: FinanceEvent }) {
  const [open, setOpen] = useState(false);
  const [issuedAt, setIssuedAt] = useState<string | null>(null);
  const [requestId, setRequestId] = useState('');
  const write = useFinanceAction();
  const amount = event?.balance == null || event.reserve == null ? null : Math.max(0, event.balance - event.inFlight - event.reserve);
  const mock = report.source === 'mock';
  const status = write.isSuccess ? 'paid' : write.isPending ? 'processing' : event?.payoutStatus;
  const payoutLocked = ['paid', 'pending', 'approved', 'processing'].includes(status || '');
  const enabled = mock && report.permissions.payout && !!event && !!amount && !payoutLocked;
  const close = () => { if (!write.isPending) setOpen(false); };
  return <>
    {payoutLocked ? <Box role="status" aria-live="polite">
      <Typography variant="caption" color="text.secondary" display="block">
        {issuedAt || event?.payoutIssuedAt ? `Payment issued on ${timeLabel(issuedAt || event?.payoutIssuedAt)}` : 'Payment submitted'}
      </Typography>
      <Typography variant="body2" fontWeight={600} color={status === 'paid' ? 'success.main' : 'warning.main'}>
        {status === 'paid' ? 'Completed' : 'Pending'}
      </Typography>
    </Box> : <Button variant="contained" color="success" disabled={!enabled} onClick={() => {
      write.reset(); setRequestId(crypto.randomUUID()); setOpen(true);
    }}>Pay organizer</Button>}
    <Dialog open={open} onClose={close} maxWidth="xs" fullWidth aria-labelledby="net-payout-title">
      <DialogTitle id="net-payout-title">Confirm organizer payout</DialogTitle>
      <DialogContent>
      <Stack spacing={2}>
        <Box>
          <Typography variant="body2" color="text.secondary">{event?.organizer} · {event?.title}</Typography></Box>
        <Box><Typography variant="body2" color="text.secondary">Net payout amount</Typography>
          <Typography variant="h4"><Money value={amount} tone="organizer" /></Typography></Box>
        <Stack spacing={1} component="dl" sx={{ m: 0 }}>
          {([['Current organizer balance', event?.balance], ['Reserved funds', event?.reserve], ['Payouts in progress', event?.inFlight]] as const).map(([label, value]) =>
            <Stack key={label} direction="row" justifyContent="space-between" gap={1}>
              <Typography component="dt" variant="body2">{label}</Typography><Typography component="dd" variant="body2" sx={{ m: 0 }}>{formatJmd(value)}</Typography>
            </Stack>)}
        </Stack>
        <Typography variant="body2" color="text.secondary">Platform fees, card processing fees and previous payouts are already deducted from the organizer balance.</Typography>
        <Alert severity="info">{mock ? 'Mock payout: confirming updates the demo balance and payout history. No money is transferred.' : 'Connect a payout provider to send payments.'}</Alert>
        {!amount && <Alert severity="info">No net balance is currently available for payout.</Alert>}
        {write.isError && <Alert severity="error">{write.error instanceof Error ? write.error.message : 'Could not issue payout.'}</Alert>}
      </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
          <Button onClick={close} disabled={write.isPending}>Cancel</Button>
          <Button variant="contained" color="success" disabled={!enabled || write.isPending} onClick={() => {
            if (!enabled || !event) return;
            write.mutate({ action: 'mockNetPayout', eventId: event.eventId, amount, requestId }, { onSuccess: () => { setIssuedAt(new Date().toISOString()); setOpen(false); } });
          }}>{write.isPending ? 'Processing…' : 'Confirm mock payout'}</Button>
      </DialogActions>
    </Dialog>
  </>;
}
function Cases({ report, action }: { report: FinanceReport; action: (form: RequestForm) => void }) {
  return <DataTable rows={report.cases} id={row => row.id} empty="No refunds or disputes recorded" columns={[
    { label: 'Type', cell: row => row.kind }, { label: 'Event', cell: row => row.event.title },
    { label: 'Order', cell: row => row.orderId.slice(0,12) },
    { label: 'Ticket face value', numeric: true, cell: row => <Money value={row.face} tone="sales" /> },
    { label: 'Tax', numeric: true, cell: row => <Money value={row.tax} tone="sales" /> },
    { label: 'Status', cell: row => <AdminStatusChip label={row.status} /> },
    { label: 'Reason', cell: row => row.reason },
    { label: 'Review', cell: row => report.permissions.refund && row.status === 'requested' && <Button size="small" onClick={() => action({
      title: 'Approve refund request', action: 'approveRefund', fixed: { id: row.id }, fields: [reasonField],
    })}>Review request</Button> },
  ]} />;
}
function Ledger({ report }: { report: FinanceReport }) {
  return <DataTable rows={report.ledger} id={row => row.id} empty="No verified journal entries for this period" columns={[
    { label: 'Posted', cell: row => timeLabel(row.postedAt) }, { label: 'Category / event', cell: row => <>{row.kind.replaceAll('_',' ')}<br />{row.event.title}</> },
    { label: 'Reference', cell: row => row.sourceId },
    { label: 'Journal entries (JMD)', cell: row => <Stack>{row.entries?.map(entry =>
      <Typography variant="caption" key={entry.account}>{entry.account.replaceAll('_',' ')} · {entry.debit ? 'DR ' + formatJmd(entry.debit) : 'CR ' + formatJmd(entry.credit)}</Typography>)}</Stack> },
    { label: 'Balance', cell: row => {
      const balanced = (row.entries || []).reduce((sum, entry) => sum + entry.debit - entry.credit, 0) === 0;
      return <AdminStatusChip label={balanced ? 'Balanced' : 'Unbalanced'} tone={balanced ? 'success' : 'error'} />;
    } },
  ]} />;
}
function Policies({ report, action }: { report: FinanceReport; action: (form: RequestForm) => void }) {
  const [price, setPrice] = useState('5000');
  const now = new Date().toISOString();
  const current = report.policies.find(row => row.effectiveAt <= now) || report.policies[0];
  const face = Math.max(0, Math.round(Number(price) * 100)) || 0;
  const rate = current?.commissionBps ?? 500;
  const commission = Math.round(face * rate / 10000);
  const fixed = face > 0 ? current?.fixedFeeMinor ?? 10000 : 0;
  return <Stack spacing={1.5}>
    <AdminContentCard title="Commission & fees" subtitle="Pricing is snapshotted on each order" action={report.permissions.configure &&
      <Button variant="outlined" onClick={() => action({ title: 'Schedule fee policy', action: 'policy',
        fields: [{ name: 'commissionBps', label: 'Commission (basis points)', type: 'number', value: String(rate) },
          { name: 'fixedFeeMinor', label: 'Fixed fee (JMD)', type: 'money', value: String((current?.fixedFeeMinor ?? 10000) / 100) },
          { name: 'effectiveAt', label: 'Effective time (Jamaica)', type: 'datetime-local' }, reasonField] })}>Schedule policy</Button>}>
      <Typography>Organizer pays platform fees. Organizer also pays card processing fees; these do not reduce BK profit. Free and complimentary tickets have no platform fee.</Typography>
      <TextField size="small" label="Discounted ticket price (JMD)" type="number" value={price} sx={{ my: 1 }} onChange={event => setPrice(event.target.value)} />
      <Typography>Commission {formatJmd(commission)} · Fixed fee {formatJmd(fixed)} · Organizer proceeds before adjustments {formatJmd(face - commission - fixed)}</Typography>
    </AdminContentCard>
    <DataTable rows={report.policies} id={row => row.id} columns={[
      { label: 'Version', cell: row => row.id.slice(0, 12) }, { label: 'Effective', cell: row => timeLabel(row.effectiveAt) },
      { label: 'Commission', cell: row => percent(row.commissionBps / 10000) },
      { label: 'Fixed fee per paid ticket', cell: row => <Money value={row.fixedFeeMinor} tone="fees" /> },
      { label: 'Status', cell: row => row.effectiveAt > now ? 'Scheduled' : row.id === current?.id ? 'Active' : 'Historical' },
    ]} />
  </Stack>;
}

const financeTabs = [
  ['overview', 'Overview'], ['sales', 'Sales Overview'], ['transactions', 'Transactions'],
  ['fees', 'Commission & Fees'], ['balances', 'Organizer Balances'], ['payouts', 'Payouts & Settlements'],
  ['refunds', 'Refunds & Disputes'], ['reports', 'Reports & Exports'], ['ledger', 'Ledger & Reconciliation'],
] as const;
const eventTabs = [
  ['overview', 'Overview'], ['sales', 'Sales'], ['tickets', 'Tickets'], ['orders', 'Orders'],
  ['attendees', 'Attendees'], ['finance', 'Finance'], ['settings', 'Settings'],
] as const;

function useWorkspaceTabs(tabs: readonly (readonly [string, string])[], onSelect: () => void) {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab = tabs.some(item => item[0] === requested) ? requested! : 'overview';
  const select = (value: string) => {
    const next = new URLSearchParams(params);
    next.set('tab', value);
    setParams(next);
    onSelect();
  };
  return { tab, select, control: <Tabs value={tab} onChange={(_, value) => select(value)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile aria-label="Workspace sections">
    {tabs.map(([value, label]) => <Tab key={value} value={value} label={label} />)}
  </Tabs> };
}
function SourceNotice({ report }: { report: FinanceReport }) {
  if (report.source === 'mock') return <Alert severity="info">Development sample data. No payments, fees or settlements are recorded with a provider.</Alert>;
  if (!report.providerConnected) return <Alert severity="info">No live payment provider is configured. Figures use verified ledger postings when available.</Alert>;
  if (!report.hasRecords) return <Alert severity="info">No verified finance postings in the selected period.</Alert>;
  return null;
}

function AuditActivity({ report }: { report: FinanceReport }) {
  return <AdminContentCard title="Recent finance activity" compact>
    <DataTable rows={report.audit || []} id={row => [row.at, row.action, row.sourceId].join(':')} empty="No administrative changes in this period" columns={[
      { label: 'Date', cell: row => timeLabel(row.at) },
      { label: 'Action', cell: row => row.action },
      { label: 'Reason', cell: row => row.reason || '—' },
    ]} />
  </AdminContentCard>;
}

function SalesChannels({ report }: { report: FinanceReport }) {
  return <AdminContentCard title="Sales channels" compact><DataTable rows={report.channels} id={row => row.name} columns={[
    { label: 'Channel', cell: row => row.name }, { label: 'Gross', cell: row => <Money value={row.gross} tone="sales" /> },
    { label: 'Net', cell: row => <Money value={row.net} tone="sales" /> }, { label: 'Tickets', cell: row => count(row.paid) },
  ]} /></AdminContentCard>;
}

function TicketTiers({ tiers, report, event, editPath }: {
  tiers: EventTicketTier[]; report?: FinanceReport; event?: FinanceEvent; editPath: string;
}) {
  const columns: Column<EventTicketTier>[] = [
    { label: 'Tier', cell: row => row.name },
    { label: 'Listed price', cell: row => <Money value={Math.round(row.price * 100)} tone="sales" /> },
    { label: 'Availability on listing', cell: row => row.remaining },
    { label: 'Current capacity', cell: row => count(event?.tierCapacities?.[row.id]) },
    { label: 'Paid tickets', cell: row => report?.hasRecords || report?.providerConnected ? count(report?.tiers.find(tier => tier.id === row.id)?.paid ?? 0) : '—' },
    { label: 'Gross sales', cell: row => <Money value={report?.hasRecords || report?.providerConnected ? report?.tiers.find(tier => tier.id === row.id)?.gross ?? 0 : null} tone="sales" /> },
  ];
  if (report?.inventory) {
    const items = new Map(report.inventory.map(item => [item.id, item]));
    columns.push(
      { label: 'Complimentary', cell: row => event?.tierCapacities?.[row.id] != null ? count(items.get(row.id)?.complimentary ?? 0) : '—' },
      { label: 'Current holds', cell: row => event?.tierCapacities?.[row.id] != null ? count(items.get(row.id)?.reserved ?? 0) : '—' },
      { label: 'Current remaining', cell: row => {
        const item = items.get(row.id);
        const capacity = event?.tierCapacities?.[row.id];
        return capacity == null ? '—' : count(Math.max(0, capacity - (item ? item.paid + item.free + item.complimentary + item.reserved : 0)));
      } },
      { label: 'Paid sell-through', cell: row => {
        const capacity = event?.tierCapacities?.[row.id];
        return percent(row.price > 0 && capacity ? (items.get(row.id)?.paid ?? 0) / capacity : null);
      } },
    );
  }
  return <AdminContentCard title="Ticket-tier performance" subtitle="Listing availability and current finance capacity" compact action={
    <Button component={Link} to={editPath + '&section=tickets'}>Edit tiers</Button>}>
    <DataTable rows={tiers} id={row => row.id} columns={columns} />
  </AdminContentCard>;
}

function OrderDialog({ order, report, close, openAction }: {
  order: FinanceOrder; report: FinanceReport; close: () => void; openAction: (form: RequestForm) => void;
}) {
  return <Dialog open onClose={close} fullWidth maxWidth="md">
    <DialogTitle>Order {order.id.slice(0, 12)}</DialogTitle>
    <DialogContent dividers>
      <Stack spacing={1.5}>
        <Typography>{order.event} · {order.buyer || 'Staff issued'} · {timeLabel(order.createdAt)} · {order.status}</Typography>
        <Typography variant="body2">Fee snapshot {order.policy.id} · {percent(order.policy.commissionBps / 10000)} + {formatJmd(order.policy.fixedFeeMinor)} per paid ticket</Typography>
        <DataTable rows={order.payments} id={row => row.id} columns={[
          { label: 'Processor reference', cell: row => row.id }, { label: 'Channel', cell: row => row.channel },
          { label: 'Captured', cell: row => <Money value={row.amount} tone="sales" /> }, { label: 'Processing fee', cell: row => <Money value={row.fee} tone="cost" /> },
          { label: 'Settled', cell: row => timeLabel(row.settledAt) },
        ]} />
        <DataTable rows={order.tickets} id={row => row.id} columns={[
          { label: 'Tier', cell: row => row.tier }, { label: 'Ticket type', cell: row => row.kind },
          { label: 'Face value', cell: row => <Money value={row.face} tone="sales" /> }, { label: 'Tax', cell: row => <Money value={row.tax} tone="sales" /> },
          { label: 'Refunded', cell: row => <Money value={row.refundedFace + row.refundedTax} tone="cost" /> },
          { label: 'Action', cell: row => {
            const payment = order.payments.find(item => item.key === row.paymentId);
            return report.permissions.refund && payment?.key && (row.refundedFace < row.face || row.refundedTax < row.tax) &&
              <Button size="small" onClick={() => { close(); openAction({
                title: 'Request a refund', action: 'requestRefund', fixed: { paymentId: payment.key, lineId: row.id },
                fields: [{ name: 'face', label: 'Ticket amount (JMD)', type: 'money', value: String((row.face - row.refundedFace) / 100) },
                  { name: 'tax', label: 'Tax amount (JMD)', type: 'money', value: String((row.tax - row.refundedTax) / 100) }, reasonField],
              }); }}>Request refund</Button>;
          } },
        ]} />
      </Stack>
    </DialogContent>
    <DialogActions><Button onClick={close}>Close</Button></DialogActions>
  </Dialog>;
}

const organizerForm: RequestForm = {
  title: 'Record organizer verification', action: 'organizer',
  fields: [{ name: 'organizerId', label: 'Organizer account ID' }, { name: 'name', label: 'Organizer name' },
    { name: 'agreement', label: 'Payout agreement reference' },
    { name: 'verified', label: 'Verification status', type: 'verified', value: 'no' },
    { name: 'delayDays', label: 'Settlement delay (days)', type: 'number', value: '0' },
    { name: 'reserve', label: 'Reserve (JMD)', type: 'money', value: '0' }, reasonField],
};

export function FinancialStatistics() {
  const { claims } = useUserClaims();
  const allowed = mayViewFinance(claims);
  const { range, control: period } = usePeriod('30');
  const [extra, setExtra] = useState<FinanceFilters>({});
  const [page, setPage] = useState(0);
  const { tab, select, control } = useWorkspaceTabs(financeTabs, () => setPage(0));
  const [form, setForm] = useState<RequestForm | null>(null);
  const [order, setOrder] = useState<FinanceOrder | null>(null);
  const [error, setError] = useState('');
  const [threshold, setThreshold] = useState('40');
  const filters: FinanceFilters = { ...range, ...extra, page, currency: 'JMD', lowSellThrough: threshold === '' ? undefined : Number(threshold) / 100 };
  const query = useEventFinance(filters, allowed && !!range);
  const report = query.data;
  const totals = report?.totals;
  const source = report?.hasRecords || report?.providerConnected;
  const set = (field: keyof FinanceFilters, value: string) => {
    setPage(0);
    setExtra(previous => ({ ...previous, [field]: value || undefined }));
  };
  const exportReport = (kind: 'sales' | 'ledger' | 'payouts' = 'sales') =>
    <ExportButton filters={filters} kind={kind} enabled={!!report?.permissions.export} onError={setError} />;
  const pager = (total: number) => <Pager page={page} total={total} update={setPage} />;
  return <Box className="em-page ef-page" sx={theme => ({
    '--em-top-band': `${adminTokens.layout.topBandHeight}px`, '--ef-paper': theme.palette.background.paper,
    '--ef-divider': theme.palette.divider, '--ef-link': theme.palette.primary.dark,
  })}>
    <Hero title="Financial Statistics" description="Monitor ticket sales, platform revenue, processing costs and event profitability." actions={<>
      {back}<ExportButton filters={filters} enabled={!!report?.permissions.export} onError={setError} inHeader />
    </>} />
    <Box className="ef-body">
      {!allowed ? <Alert severity="warning">You need financial reporting access to view this workspace.</Alert> : <>
        {control}
        <div onChangeCapture={() => setPage(0)}><AdminFilterBar>{period}
          <TextField size="small" label="Event search" value={extra.eventSearch || ''} onChange={e => set('eventSearch', e.target.value)} />
          <TextField size="small" label="Parish" value={extra.parish || ''} onChange={e => set('parish', e.target.value)} />
          <TextField size="small" label="Organizer account" value={extra.organizer || ''} onChange={e => set('organizer', e.target.value)} />
          <TextField size="small" label="Category" value={extra.category || ''} onChange={e => set('category', e.target.value)} />
          <TextField size="small" label="Payment channel" value={extra.channel || ''} onChange={e => set('channel', e.target.value)} />
        </AdminFilterBar></div>
        {!range && <Alert severity="info">Enter a valid start and end date.</Alert>}
        {query.isFetching && <LinearProgress aria-label="Loading finance records" />}
        {query.isError && <Alert severity="error" action={<Button onClick={() => void query.refetch()}>Retry</Button>}>{query.error.message}</Alert>}
        {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
        {report && totals && <>
          <SourceNotice report={report} />
          {(tab === 'overview' || tab === 'sales') && <Metrics items={[
            ['Gross ticket sales', shortMoney(source ? totals.gross : null, "sales"), 'Before refunds'],
            ['Commission revenue', shortMoney(source ? totals.commission : null, "fees"), 'Versioned per-ticket rate'],
            ['Fixed service fees', shortMoney(source ? totals.fixed : null, "fees"), 'Per paid ticket'],
            ['Organizer processing fees', shortMoney(source && !totals.pendingFees ? totals.processing : null, "cost"), 'Provider-reconciled'],
            ['BK profit', shortMoney(source ? totals.profit : null, "profit"), 'Commission + fixed platform fees'],
          ]} />}
          {tab === 'overview' && <>
            <div className="ef-columns">
              <Trend report={report} interval={extra.interval} setInterval={value => set('interval', value || '')} />
              <AdminContentCard title="Sales by event" compact action={<TextField select size="small" label="Rank by"
                value={['profit', 'sold'].includes(extra.sort || '') ? extra.sort : 'gross'} onChange={e => set('sort', e.target.value)}>
                <MenuItem value="gross">Gross sales</MenuItem><MenuItem value="sold">Paid tickets</MenuItem><MenuItem value="profit">BK profit</MenuItem>
              </TextField>}>
                <DataTable rows={report.rankings} id={row => row.eventId} columns={[
                  { label: 'Event', cell: eventLink }, { label: 'Gross sales', cell: row => <Money value={row.totals.gross} tone="sales" /> },
                  { label: 'BK profit', cell: row => profit(row.totals.profit) },
                ]} />
              </AdminContentCard>
            </div>
            <div className="ef-shortcuts">
              <AdminContentCard title="Transactions" subtitle={count(totals.orders) + ' orders with postings'} compact><Button onClick={() => select('transactions')}>View transactions</Button></AdminContentCard>
              <AdminContentCard title="Payouts & balances" subtitle={count(report.totalOrganizers) + ' event balances'} compact>
                <Button onClick={() => select('payouts')}>View payouts</Button><Button onClick={() => select('balances')}>View balances</Button>
              </AdminContentCard>
              <AdminContentCard title="Financial reports" subtitle="Download scoped JMD reports" compact><Button onClick={() => select('reports')}>View reports</Button></AdminContentCard>
            </div>
            {(totals.pendingFees > 0 || (report.reconciliation?.unmatched || 0) > 0 || report.payouts.some(row => row.status === 'failed') ||
              report.cases.some(row => row.status === 'open') || (totals.margin ?? 0) < 0) && <Alert severity="warning">
              Review pending fees, unsettled captures, open disputes, failed payouts, and platform fee reversals visible in the selected period.
            </Alert>}
            {!!report.payouts.length && <AdminContentCard title="Recent payouts" compact>
              <PayoutRows report={{...report, payouts: report.payouts.slice(0, 4)}} action={setForm} />
            </AdminContentCard>}
          </>}
          {tab === 'sales' && <>
            <Metrics items={[
              ['Paid tickets', count(source ? totals.paid : null), 'Net ticket movements'],
              ['Sell-through', percent(totals.sellThrough), 'Across events with capacity'],
            ['Average order value', shortMoney(totals.averageOrderValue, "sales"), 'Period bookings'],
              ['Refund rate', percent(totals.refundRate), 'Refunds / gross sales'],
              ['Chargeback rate', percent(totals.chargebackRate), 'Disputed captures'],
            ]} />
            <div className="ef-columns">
              <Trend report={report} interval={extra.interval} setInterval={value => set('interval', value || '')} />
              <Waterfall data={totals} />
            </div>
            <div className="ef-columns">
              <SalesChannels report={report} />
              <AdminContentCard title="Upcoming low sell-through" subtitle="Events with configured paid capacity" compact action={
                <TextField type="number" size="small" label="Alert threshold (%)" value={threshold}
                  slotProps={{ htmlInput: { min: 0, max: 100 } }} onChange={e => setThreshold(e.target.value)} />}>
                <DataTable rows={report.lowSellThrough} id={row => row.eventId} columns={[
                  { label: 'Event', cell: eventLink }, { label: 'Starts in (days)', cell: row => row.days },
                  { label: 'Capacity', cell: row => count(row.capacity) }, { label: 'Sell-through', cell: row => percent(row.sellThrough) },
                ]} />
              </AdminContentCard>
            </div>
            <AdminContentCard title="Event sales" action={exportReport()} compact>
              <Stack direction="row" gap={1} useFlexGap flexWrap="wrap" sx={{ mb: 1 }}>
                <TextField select size="small" label="Sort" value={extra.sort || 'gross'} onChange={e => set('sort', e.target.value)}>
                  <MenuItem value="gross">Gross sales</MenuItem><MenuItem value="profit">BK profit</MenuItem>
                  <MenuItem value="sellThrough">Sell-through</MenuItem><MenuItem value="date">Event date</MenuItem><MenuItem value="sold">Tickets sold</MenuItem>
                </TextField>
                <TextField select size="small" label="Direction" value={extra.direction || 'desc'} onChange={e => set('direction', e.target.value)}>
                  <MenuItem value="desc">Descending</MenuItem><MenuItem value="asc">Ascending</MenuItem>
                </TextField>
                <TextField size="small" label="Event status" value={extra.status || ''} onChange={e => set('status', e.target.value)} />
                <TextField size="small" type="date" label="Event from" value={extra.eventFrom || ''} slotProps={{ inputLabel: { shrink: true } }} onChange={e => set('eventFrom', e.target.value)} />
                <TextField size="small" type="date" label="Event through" value={extra.eventTo || ''} slotProps={{ inputLabel: { shrink: true } }} onChange={e => set('eventTo', e.target.value)} />
              </Stack>
              <FinanceEventTable report={report} />{pager(report.totalEvents)}
            </AdminContentCard>
          </>}
          {tab === 'transactions' && <AdminContentCard title="Ticket orders and payment activity"><Orders report={report} open={setOrder} />{pager(report.totalOrders)}</AdminContentCard>}
          {tab === 'fees' && <Policies report={report} action={setForm} />}
          {tab === 'balances' && <AdminContentCard title="Organizer balances" action={report.permissions.configure && <Button variant="outlined" onClick={() => setForm(organizerForm)}>Organizer verification</Button>}>
            <Balances report={report} action={setForm} />{pager(report.totalOrganizers)}
          </AdminContentCard>}
          {tab === 'payouts' && <AdminContentCard title="Payouts & Settlements" subtitle="Payout approvals require a second authorized reviewer. Payment status comes from provider confirmation." action={exportReport('payouts')}>
            <PayoutRows report={report} action={setForm} />{pager(report.totalPayouts)}
          </AdminContentCard>}
          {tab === 'refunds' && <AdminContentCard title="Refunds & Disputes" subtitle="Open a transaction to request a refund. Provider confirmations post the actual reversals.">
            <Cases report={report} action={setForm} />{pager(report.totalCases)}
            <AuditActivity report={report} />
          </AdminContentCard>}
          {tab === 'reports' && <AdminContentCard title="Financial reports and exports" subtitle="CSV files use the selected dates and permissions. Amounts are in JMD.">
            <Stack direction="row" flexWrap="wrap" gap={1}>{exportReport()}{exportReport('ledger')}{exportReport('payouts')}</Stack>
            {!report.permissions.export && <Alert severity="info">You need report export permission to download files.</Alert>}
          </AdminContentCard>}
          {tab === 'ledger' && <AdminContentCard title="Ledger & Reconciliation" subtitle="Invoices, reversals and settlements are recorded as balanced journal postings." action={exportReport('ledger')}>
            <Stack spacing={1}><Alert severity={totals.pendingFees ? 'warning' : 'info'}>{totals.pendingFees ? `${totals.pendingFees} captures await actual organizer processing fees.` : 'No unresolved processing-fee postings in the selected records.'}</Alert>
              {report.reconciliation && <Metrics items={[
                ['Captured payments', report.reconciliation.captures, 'In transaction period'],
                ['Unmatched settlements', report.reconciliation.unmatched, 'Missing actual fee or settlement'],
                ['Journal postings', report.reconciliation.referenceCount, 'In transaction period'],
              ]} />}
              <Ledger report={report} />{pager(report.totalLedger)}</Stack>
          </AdminContentCard>}
          {form && <ActionDialog form={form} close={() => setForm(null)} />}
          {order && <OrderDialog order={order} report={report} close={() => setOrder(null)} openAction={setForm} />}
        </>}
      </>}
    </Box>
  </Box>;
}

export function EventDetails() {
  const { eventId } = useParams();
  const { claims } = useUserClaims();
  const allowed = mayViewFinance(claims);
  const eventQuery = useEventById(eventId, true);
  const event = eventQuery.data;
  const [page, setPage] = useState(0);
  const { tab, control } = useWorkspaceTabs(eventTabs, () => setPage(0));
  const { range, control: period } = usePeriod('all');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [interval, setInterval] = useState<FinanceFilters['interval']>('day');
  const [form, setForm] = useState<RequestForm | null>(null);
  const [order, setOrder] = useState<FinanceOrder | null>(null);
  const filters: FinanceFilters = { eventId, ...range, interval, page, orderSearch: tab === 'orders' ? search : undefined };
  const finance = useEventFinance(filters, !!eventId && allowed && !!range);
  const report = finance.data;
  const stats = report?.eventRows.find(item => item.eventId === eventId);
  const totals = report?.totals;
  const activeSource = report?.hasRecords || report?.providerConnected;
  const editPath = '/events?edit=' + encodeURIComponent(eventId || '');
  const pager = (total: number) => <Pager page={page} total={total} update={setPage} />;
  const visibleTiers = event?.ticketTiers || [];
  return <Box className="em-page ef-page" sx={theme => ({
    '--em-top-band': `${adminTokens.layout.topBandHeight}px`, '--ef-paper': theme.palette.background.paper,
    '--ef-divider': theme.palette.divider, '--ef-link': theme.palette.primary.dark,
  })}>
    <Hero title={event?.title || 'Event Details'} description="Performance, tickets, attendees, and event settings." actions={<>{back}
      {event && <Button component={Link} to={editPath + '&section=tickets'} variant="outlined" className="em-hero-secondary">Manage tickets</Button>}
      {event && <Button component={Link} to={editPath} variant="contained" className="em-hero-primary">Edit event</Button>}</>} />
    <Box className="ef-body">
      {eventQuery.isPending && <LinearProgress aria-label="Loading event details" />}
      {eventQuery.isError && <Alert severity="error">Event details could not be loaded.</Alert>}
      {event === null && <AdminEmptyState title="Event not found" />}
      {event && <>
        <Card><CardContent className="ef-event-identity">
          {getEventPrimaryImage(event) && <img src={getEventPrimaryImage(event)} alt="" />}
          <div><Typography component="h2" variant="h6">{event.title}</Typography>
            <Typography variant="body2" color="text.secondary">{[timeLabel(event.startDate), getEventLocationLabel(event), event.organizer, event.category].filter(Boolean).join(' · ')}</Typography>
            <Stack direction="row" gap={0.75} flexWrap="wrap" sx={{ mt: 0.75 }}>
              <AdminStatusChip label={event.status.replaceAll('_', ' ')} />
              <Chip size="small" label={isEventPublic(event) ? 'Public' : 'Hidden from guests'} />
              {event.featured && <Chip size="small" label="Featured" />}
            </Stack>
          </div>
          {report && <ExportButton filters={filters} enabled={report.permissions.export} onError={setError} />}
          {isEventPublic(event) && <Button href={getPortalUrl(null, '/Events/' + encodeURIComponent(event.id))} target="_blank" rel="noopener">Preview listing</Button>}
        </CardContent></Card>
        {control}
        {allowed && ['overview', 'sales', 'orders', 'finance'].includes(tab) && <div onChangeCapture={() => setPage(0)}>{period}</div>}
        {allowed && !range && <Alert severity="info">Enter a valid start and end date.</Alert>}
        {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
        {allowed && finance.isFetching && <LinearProgress aria-label="Loading event finance" />}
        {allowed && finance.isError && <Alert severity="error" action={<Button onClick={() => void finance.refetch()}>Retry</Button>}>{finance.error.message}</Alert>}
        {report && <SourceNotice report={report} />}
        {tab === 'overview' && <>
          {totals && <Metrics items={[
            ['Gross sales', shortMoney(activeSource ? totals.gross : null, "sales"), 'Selected period'],
            ['Net sales', shortMoney(activeSource && !totals.pendingFees ? totals.net - totals.platform - totals.processing : null, "organizer"),
              totals.pendingFees ? 'Awaiting card processing fees' : 'After refunds, platform & card processing fees',
              report && report.permissions.payout ? <NetPayout key={eventId} report={report} event={stats} /> : undefined],
            ['Paid tickets', count(activeSource ? totals.paid : null), 'Valid paid tickets in period'],
            ['Sell-through', percent(stats?.sellThrough), 'Current paid capacity'],
            ['Platform fees', shortMoney(activeSource ? totals.platform : null, "fees"), 'Commission and fixed fees'],
            ['Card processing fees', shortMoney(activeSource && !totals.pendingFees ? totals.processing : null, "cost"),
              totals.pendingFees ? 'Awaiting reconciliation · Paid by organizer' : 'Paid by organizer'],
            ['BK profit', shortMoney(activeSource ? totals.profit : null, "profit"), 'Selected period'],
          ]} />}
          <div className="ef-event-columns">
            {report ? <Trend report={report} interval={interval} setInterval={setInterval} /> :
              <AdminContentCard title="Event overview"><Typography>{event.summary || event.description || 'No description has been added.'}</Typography></AdminContentCard>}
            <AdminContentCard title="Event operations" compact>
              <Typography variant="body2">Ends {timeLabel(event.endDate)}</Typography>
              <Typography variant="body2">{visibleTiers.length} configured ticket tiers</Typography>
              <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1 }}>
                <Button component={Link} to={editPath}>Edit listing</Button>
                {allowed && <Button component={Link} to="/events/financial-statistics">Financial Statistics</Button>}
              </Stack>
            </AdminContentCard>
          </div>
          {report && totals && <>
            <TicketTiers tiers={visibleTiers} report={report} event={stats} editPath={editPath} />
            <div className="ef-event-columns"><SalesChannels report={report} /><Waterfall data={totals} /></div>
            <AuditActivity report={report} />
          </>}
        </>}
        {tab === 'tickets' && <TicketTiers tiers={visibleTiers} report={report} event={stats} editPath={editPath} />}
        {['sales', 'orders', 'attendees', 'finance'].includes(tab) && !allowed &&
          <Alert severity="info">Finance and issued ticket records require event finance access.</Alert>}
        {report && totals && <>
          {tab === 'sales' && <>
            <div className="ef-event-columns"><Trend report={report} interval={interval} setInterval={setInterval} /><Waterfall data={totals} /></div>
            <SalesChannels report={report} />
          </>}
          {tab === 'orders' && <AdminContentCard title="Event orders" action={<TextField size="small" label="Search orders"
            value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} />}>
            <Orders report={report} open={setOrder} />{pager(report.totalOrders)}
          </AdminContentCard>}
          {tab === 'finance' && <div className="ef-event-columns"><Waterfall data={totals} />
            <Stack spacing={1}><AdminContentCard title="Organizer account" compact>
              <Typography>{stats?.organizer} · {stats?.verification}</Typography>
              <Typography>Current payable {formatJmd(stats?.balance)}</Typography>
              <Typography>Latest payout {stats?.payoutStatus || '—'}</Typography>
            </AdminContentCard><Button component={Link} to="/events/financial-statistics?tab=ledger">Open ledger and reconciliation</Button></Stack>
          </div>}
          {tab === 'finance' && <>
            <AdminContentCard title="Event payouts"><PayoutRows report={report} action={setForm} />{pager(report.totalPayouts)}</AdminContentCard>
            <AdminContentCard title="Event refunds and disputes"><Cases report={report} action={setForm} />{pager(report.totalCases)}</AdminContentCard>
            <AdminContentCard title="Event ledger"><Ledger report={report} />{pager(report.totalLedger)}</AdminContentCard>
          </>}
          {tab === 'attendees' && <AdminContentCard title="Issued tickets and attendees" subtitle="Guest identities are masked.">
            {report.attendance && <Metrics items={[
              ['Valid issued tickets', report.attendance.issued, 'Current'],
              ['Checked in', report.attendance.checkedIn, 'Current'],
              ['Attendance rate', percent(report.attendance.issued ? report.attendance.checkedIn / report.attendance.issued : null), 'Of valid issued tickets'],
            ]} />}
            <DataTable rows={report.orders.flatMap(item => item.tickets.filter(ticket => ticket.ticketId).map(ticket => ({ ...ticket, buyer: item.buyer })))}
              id={row => row.id} empty="No issued tickets in these orders" columns={[
                { label: 'Guest', cell: row => row.buyer }, { label: 'Tier', cell: row => row.tier },
                { label: 'Status', cell: row => !row.valid ? 'Invalid' : row.checkedInAt ? 'Checked in' : 'Valid' },
                { label: 'Checked in', cell: row => timeLabel(row.checkedInAt) },
                { label: 'Action', cell: row => row.valid && !row.checkedInAt && <Button onClick={() => setForm({
                  title: 'Check in attendee', action: 'checkIn', fixed: { eventId, ticketId: row.ticketId }, fields: [reasonField],
                })}>Check in</Button> },
              ]} />{pager(report.totalOrders)}
          </AdminContentCard>}
        </>}
        {tab === 'settings' && <AdminContentCard title="Event settings" subtitle="Publishing, listing availability and ticket operations" action={<Button component={Link} to={editPath}>Edit listing</Button>}>
          <Typography variant="body2" sx={{ mb: 1 }}>Current fee policy {percent((report?.policies.find(row => row.effectiveAt <= report.asOf)?.commissionBps ?? 500) / 10000)} + {formatJmd(report?.policies.find(row => row.effectiveAt <= report.asOf)?.fixedFeeMinor ?? 10000)} per paid ticket.</Typography>
          <Stack gap={1} direction="row" flexWrap="wrap">
            {report?.permissions.configure && (visibleTiers.length > 0) && <Button variant="outlined" onClick={() => setForm({
              title: 'Configure finance capacity', action: 'configure', fixed: { eventId }, fields: [
                { name: 'organizerId', label: 'Registered organizer account ID', value: stats?.organizerId },
                ...visibleTiers.map(tier => ({ name: 'tier:' + tier.id, label: tier.name + ' capacity', type: 'number',
                  value: String(stats?.tierCapacities?.[tier.id] ?? tier.remaining) })), reasonField,
              ],
            })}>Configure finance capacity</Button>}
            {allowed && visibleTiers.map(tier => <Button key={tier.id} variant="outlined" onClick={() => setForm({
              title: tier.price ? 'Issue complimentary tickets' : 'Issue free tickets', action: 'issue',
              fixed: { eventId, complimentary: tier.price > 0 }, fields: [
                { name: 'quantity:' + tier.id, label: 'Quantity for ' + tier.name, type: 'number', value: '1' }, reasonField,
              ],
            })}>Issue {tier.price ? 'complimentary' : 'free'} · {tier.name}</Button>)}
          </Stack>
        </AdminContentCard>}
        {form && <ActionDialog form={form} close={() => setForm(null)} />}
        {report && order && <OrderDialog order={order} report={report} close={() => setOrder(null)} openAction={setForm} />}
      </>}
    </Box>
  </Box>;
}
