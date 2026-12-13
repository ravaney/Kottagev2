import { Chip, SvgIcon } from '@mui/material';

export function CollectionStar() {
  return <SvgIcon viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1c1.6 7 4 9.4 11 11-7 1.6-9.4 4-11 11C10.4 16 8 13.6 1 12c7-1.6 9.4-4 11-11Z" /></SvgIcon>;
}

export default function CollectionBadge() {
  return <Chip label="Collection" icon={<CollectionStar />} size="small"
    title="Owned and operated by Blu Kottage" sx={{ bgcolor: '#fff', color: '#015783', fontWeight: 700,
      boxShadow: '0 2px 8px #07142120', '& .MuiChip-icon': { color: '#c91e78', fontSize: 18 } }} />;
}
