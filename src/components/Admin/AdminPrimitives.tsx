import type { ReactNode } from 'react';
import { useId } from 'react';
import {
  Box, Card, CardContent, Chip, Drawer, IconButton, Stack, Typography, useMediaQuery,
} from '@mui/material';
import type { DrawerProps } from '@mui/material';
import { alpha } from '@mui/material/styles';
import Close from '@mui/icons-material/Close';
import { adminTokens } from '../../adminTheme';

export const adminWorkspaceSx = {
  px: adminTokens.layout.workspacePadding,
  py: adminTokens.layout.workspacePadding,
  minWidth: 0,
  bgcolor: 'background.default',
} as const;

export function AdminStatCard({ label, value, icon, onClick, selected, loading, supporting, compact = false }: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  loading?: boolean;
  supporting?: ReactNode;
  compact?: boolean;
}) {
  const supportId = useId();
  const content = (
    <Stack component="span" direction="row" alignItems="center" spacing={compact ? 1 : { xs: 1, sm: 1.5 }}>
      {icon && (
        <Box component="span" aria-hidden sx={{ p: compact ? 0.5 : { xs: 0.75, sm: 1 }, display: 'grid', placeItems: 'center', bgcolor: 'action.selected', color: 'primary.dark', borderRadius: 1 }}>
          {icon}
        </Box>
      )}
      <Box component="span" sx={{ minWidth: 0 }}>
        <Typography component="span" variant="body2" color="text.secondary" sx={{ display: 'block', ...(compact && { fontSize: '0.75rem', lineHeight: 1.15 }) }}>{label}</Typography>
        <Typography component="span" sx={{ display: 'block', fontSize: compact ? '1.375rem' : '1.875rem', lineHeight: 1.15, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
          {value}
        </Typography>
        {supporting && <Typography component="span" id={supportId} variant="caption" color="text.secondary"
          sx={{ display: 'block', mt: compact ? 0.25 : 0.5, ...(compact && { fontSize: '0.6875rem', lineHeight: 1.15 }) }}>{supporting}</Typography>}
      </Box>
    </Stack>
  );
  return onClick ? (
    <Card component="button" type="button" onClick={onClick} disabled={loading} aria-pressed={selected}
      aria-label={typeof value === 'string' || typeof value === 'number' ? `${label} ${value}` : undefined}
      aria-describedby={supporting ? supportId : undefined}
      sx={{ p: compact ? 1 : { xs: 1.5, sm: 2 }, minWidth: 0, font: 'inherit', color: 'text.primary', textAlign: 'left', cursor: loading ? 'default' : 'pointer',
        borderColor: selected ? 'primary.main' : 'divider', '&:hover:not(:disabled)': { bgcolor: 'action.hover' },
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
      }}>
      {content}
    </Card>
  ) : <Card sx={{ p: compact ? 1 : { xs: 1.5, sm: 2 }, minWidth: 0 }}>{content}</Card>;
}

export function AdminContentCard({ title, subtitle, action, children, id, compact = false }: {
  title: string; subtitle?: string; action?: ReactNode; children: ReactNode; id?: string; compact?: boolean;
}) {
  return (
    <Card component="section" aria-labelledby={id}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap"
        sx={{ px: compact ? 1 : 2, pt: compact ? 0.75 : 2, flexShrink: 0 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" variant={compact ? 'body2' : 'h6'} fontWeight={600} id={id}>{title}</Typography>
          {subtitle && <Typography variant="caption" color="text.secondary">{subtitle}</Typography>}
        </Box>
        {action}
      </Stack>
      <CardContent sx={{ px: compact ? 1 : 2, pt: compact ? 0.5 : 2, '&:last-child': { pb: compact ? 0.75 : 2 } }}>{children}</CardContent>
    </Card>
  );
}

export function AdminFilterBar({ children }: { children: ReactNode }) {
  return (
    <Stack role="group" aria-label="Filters" direction="row" useFlexGap flexWrap="wrap" gap={1}
      sx={{ py: 1.5, '& > *': { minWidth: { xs: 'min(100%, 135px)', sm: 100 }, flex: '1 1 100px' }, '& > :first-child': { flexGrow: 2 } }}>
      {children}
    </Stack>
  );
}

type Tone = 'neutral' | 'success' | 'warning' | 'error' | 'info';
export function AdminStatusChip({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  return <Chip size="small" label={label} sx={theme => ({
    color: tone === 'neutral' ? 'text.secondary' : theme.palette[tone].dark,
    bgcolor: tone === 'neutral' ? 'action.hover' : alpha(theme.palette[tone].main, 0.11),
  })} />;
}

export function AdminEmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <Stack alignItems="center" spacing={0.75} sx={{ p: 3, textAlign: 'center' }}>
      {icon && <Box aria-hidden sx={{ color: 'text.secondary' }}>{icon}</Box>}
      <Typography variant="h6" component="h3">{title}</Typography>
      {children && <Typography variant="body2" color="text.secondary">{children}</Typography>}
    </Stack>
  );
}

export function AdminDetailHeader({ title, subtitle, description, close, closeLabel, closeDisabled, id }: {
  title: string; subtitle?: string; description?: string; close: () => void; closeLabel: string; closeDisabled?: boolean; id?: string;
}) {
  return (
    <Stack component="header" direction="row" alignItems="flex-start" gap={1} justifyContent="space-between"
      sx={{ flexShrink: 0, px: 2, py: 1.5, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        {subtitle && <Typography variant="caption" color="text.secondary">{subtitle}</Typography>}
        <Typography component="h2" variant="h3" id={id}>{title}</Typography>
        {description && <Typography color="text.secondary" sx={{ mt: 0.5 }}>{description}</Typography>}
      </Box>
      <IconButton size="small" onClick={close} aria-label={closeLabel} disabled={closeDisabled}><Close /></IconButton>
    </Stack>
  );
}

export function AdminDetailDrawer({ children, labelId, ...props }: DrawerProps & { labelId: string }) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  return (
    <Drawer {...props} anchor="right" transitionDuration={reducedMotion ? 0 : props.transitionDuration}
      slotProps={{
        ...props.slotProps,
        paper: { role: 'dialog', 'aria-modal': true, 'aria-labelledby': labelId, sx: { width: { xs: '100%', sm: adminTokens.layout.drawerWidth }, maxWidth: '100%' } },
      }}>
      {children}
    </Drawer>
  );
}

export const adminDetailPanelSx = {
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  minHeight: 0,
  overflow: 'hidden',
  borderColor: 'divider',
  borderLeft: { xs: 0, lg: 1 },
  borderTop: { xs: 1, lg: 0 },
  bgcolor: 'background.paper',
} as const;
