import { Button, InputAdornment, MenuItem, TextField } from '@mui/material';
import { Search } from '@mui/icons-material';
import { datePresets, discoveryDateRange } from './eventBrowse';
import type { DiscoveryFilters } from './eventBrowse';

export type DiscoveryUpdate = (patch: Partial<DiscoveryFilters>) => void;

export function EventDateFields({ filters, update, prefix = '' }: { filters: DiscoveryFilters; update: DiscoveryUpdate; prefix?: string }) {
  if (filters.date !== 'custom') return null;
  const invalid = !!filters.from && !!filters.to && !discoveryDateRange(filters, Date.now());
  return <div className="ed-custom-dates">
    <TextField size="small" fullWidth type="date" label={`${prefix}Start date`} value={filters.from} error={invalid}
      onChange={event => update({ from: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
    <TextField size="small" fullWidth type="date" label={`${prefix}End date`} value={filters.to} error={invalid}
      onChange={event => update({ to: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
  </div>;
}

export function DatePresetField({ filters, update, label = 'Date' }: { filters: DiscoveryFilters; update: DiscoveryUpdate; label?: string }) {
  return <TextField fullWidth size="small" select label={label} value={filters.date} onChange={event => update({ date: event.target.value, from: '', to: '' })}>
    {datePresets.map(item => <MenuItem key={item.key} value={item.key}>{item.label}</MenuItem>)}
  </TextField>;
}

export default function EventDiscoverySearch({ filters, update, locations, onSearch }: {
  filters: DiscoveryFilters; update: DiscoveryUpdate; locations: string[]; onSearch: () => void;
}) {
  return <form className="ed-search-panel" aria-label="Event discovery search" onSubmit={event => { event.preventDefault(); onSearch(); }}>
    <div className="ed-search-fields">
      <TextField size="small" fullWidth label="Search events" placeholder="Event, artist or venue" value={filters.q}
        onChange={event => update({ q: event.target.value })}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }} />
      <TextField size="small" fullWidth select label="Location" value={filters.location} onChange={event => update({ location: event.target.value })}>
        <MenuItem value="">Anywhere in Jamaica</MenuItem>{locations.map(location => <MenuItem key={location} value={location}>{location}</MenuItem>)}
      </TextField>
      <DatePresetField filters={filters} update={update} label="When" />
      <Button type="submit" variant="contained" startIcon={<Search />}>Search events</Button>
    </div>
    <EventDateFields filters={filters} update={update} />
  </form>;
}
