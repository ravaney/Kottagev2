import React from 'react';
import { Box, Stack, Typography, Divider } from '@mui/material';

export type AdminSectionIcon = 'dashboard' | 'employee-management' | 'regional-assignment' | 'analytics' | 'events' | 'settings' | 'properties' | 'bookings' | 'reservation-support' | 'guests-hosts' | 'review-moderation' | 'platform-integrity' | 'payout-disputes';
export interface AdminHeaderMetric { label: React.ReactNode; icon?: React.ReactNode; }
export interface AdminSectionHeaderProps {
  title: string;
  description?: React.ReactNode;
  eyebrow?: string;
  icon?: AdminSectionIcon;
  leading?: React.ReactNode;
  actions?: React.ReactNode;
  metrics?: AdminHeaderMetric[];
  contextLabel?: React.ReactNode;
}

/** Shared admin section heading; page behavior stays in the caller. */
export default function AdminSectionHeader({ title, description, eyebrow = 'ADMINISTRATION', icon, leading, actions, metrics = [], contextLabel = 'Jamaica' }: AdminSectionHeaderProps) {
  return (
    <Box component="header" sx={{ mb: 2, flexShrink: 0 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'stretch', sm: 'center' }} spacing={2}>
        <Stack direction="row" spacing={2} alignItems="center" sx={{ minWidth: 0 }}>
          {leading}
          {icon && (
            <Box sx={{ width: 44, height: 44, display: 'grid', placeItems: 'center', bgcolor: 'action.selected', borderRadius: 1.5, flexShrink: 0 }}>
              <Box component="img" src={`${process.env.PUBLIC_URL}/bk_icons_admin/${icon}-512.png`} alt="" aria-hidden="true" sx={{ width: 32, height: 32, objectFit: 'contain' }} />
            </Box>
          )}
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary">{eyebrow}</Typography>
            <Typography component="h1" variant="h1" sx={{ fontSize: { xs: '1.75rem', sm: '2rem' }, fontWeight: 600, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{title}</Typography>
            {description && <Typography variant="body2" color="text.secondary">{description}</Typography>}
          </Box>
        </Stack>
        {actions && <Box sx={{ minWidth: 0, '& > *': { flexWrap: 'wrap', gap: 1 } }}>{actions}</Box>}
      </Stack>
      {(metrics.length > 0 || contextLabel) && <>
        <Divider sx={{ my: 1.5 }} />
        <Stack direction="row" spacing={2.5} alignItems="center" flexWrap="wrap" useFlexGap>
          {metrics.map((metric, index) => <Stack key={index} direction="row" spacing={0.75} alignItems="center">
            {metric.icon}<Typography variant="body2" fontWeight={600}>{metric.label}</Typography>
          </Stack>)}
          {contextLabel && <Typography variant="caption" color="text.secondary" sx={{ ml: { sm: 'auto' } }}>{contextLabel}</Typography>}
        </Stack>
      </>}
    </Box>
  );
}
