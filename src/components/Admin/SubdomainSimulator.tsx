import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  FormControlLabel,
  InputLabel,
  Chip,
  Select,
  MenuItem,
  Switch,
  IconButton,
  Divider,
  SelectChangeEvent,
} from '@mui/material';
import SettingsIcon from '@mui/icons-material/Settings';
import {
  simulateSubdomain,
  getSubdomain,
  LOCAL_DEV_SUBDOMAIN_PORTS,
  LOCAL_DEV_MAIN_PORT,
} from '../../utils/subdomainRouter';
import { isMockApiEnabled, setMockApiEnabled } from '../../mockApi/config';
import { ClaimsViewer } from '../Debug/ClaimsViewer';

/**
 * A development tool to simulate subdomains for local testing
 */
export default function SubdomainSimulator() {
  const [open, setOpen] = useState(false);
  const [currentSubdomain, setCurrentSubdomain] = useState<string | null>(null);
  const mockEnabled = isMockApiEnabled();
  const [datasets, setDatasets] = useState<{ label: string; count: number }[]>([]);

  useEffect(() => {
    // Get the current simulated subdomain on component mount
    setCurrentSubdomain(getSubdomain());
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    import('../../mockApi')
      .then(({ mockApi }) => {
        if (active) setDatasets(mockApi.summary());
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [open]);

  const handleOpen = () => {
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
  };

  const handleChange = (event: SelectChangeEvent<string>) => {
    setCurrentSubdomain(event.target.value || null);
  };

  const handleApply = () => {
    simulateSubdomain(currentSubdomain);
    handleClose();
  };

  // Only show in development environment
  if (process.env.NODE_ENV !== 'development') {
    return null;
  }

  return (
    <>
      <IconButton
        className="bk-dev-floating"
        aria-label="Open mock API and development settings"
        title="Mock API and development settings"
        onClick={handleOpen}
        sx={{
          position: 'fixed',
          zIndex: theme => theme.zIndex.drawer + 1,
          bottom: 20,
          left: 20,
          backgroundColor: 'rgba(0,0,0,0.6)',
          color: 'white',
          '&:hover': {
            backgroundColor: 'rgba(0,0,0,0.8)',
          },
        }}
      >
        <SettingsIcon />
      </IconButton>

      {mockEnabled && (
        <Chip
          className="bk-dev-floating"
          size="small"
          color="warning"
          label="MOCK API"
          sx={{ position: 'fixed', zIndex: theme => theme.zIndex.drawer + 1, bottom: 66, left: 16, fontWeight: 700, letterSpacing: 0.5 }}
        />
      )}

      <Dialog open={open} onClose={handleClose} maxWidth="lg" fullWidth>
        <DialogTitle>Subdomain Simulator & Debug Tools</DialogTitle>
        <DialogContent>
          <Box
            sx={{
              mb: 3,
              p: 2,
              border: 1,
              borderColor: mockEnabled ? 'warning.main' : 'divider',
              borderRadius: 2,
              backgroundColor: mockEnabled ? 'rgba(255, 193, 7, 0.1)' : 'action.hover',
            }}
          >
            <FormControlLabel
              control={
                <Switch
                  checked={mockEnabled}
                  onChange={event => setMockApiEnabled(event.target.checked)}
                  inputProps={{ 'aria-label': 'Use mock API data' }}
                />
              }
              label={<Typography fontWeight={600}>Use mock API data</Typography>}
            />
            <Typography variant="body2" color="text.secondary">
              Serves a generated dataset (properties, events, bookings, guests, employees,
              reviews and inquiries) and signs you in as a mock super admin, so no Firebase
              account is needed. Changing this reloads the app. Production builds always use
              the real API.
            </Typography>
            {datasets.length > 0 && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
                {datasets.map(dataset => (
                  <Chip
                    key={dataset.label}
                    size="small"
                    variant="outlined"
                    label={`${dataset.label}: ${dataset.count.toLocaleString()}`}
                  />
                ))}
              </Box>
            )}
          </Box>

          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            This tool allows you to simulate different subdomains during local
            development. On localhost, each portal now opens on its own dev
            port so you can keep them active side by side.
          </Typography>

          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Main site: {LOCAL_DEV_MAIN_PORT} | Admin:{' '}
            {LOCAL_DEV_SUBDOMAIN_PORTS.admin} | Staff:{' '}
            {LOCAL_DEV_SUBDOMAIN_PORTS.staff} | Host:{' '}
            {LOCAL_DEV_SUBDOMAIN_PORTS.host}
          </Typography>

          <FormControl fullWidth sx={{ mb: 3 }}>
            <InputLabel id="subdomain-select-label">Subdomain</InputLabel>
            <Select
              labelId="subdomain-select-label"
              value={currentSubdomain || ''}
              label="Subdomain"
              onChange={handleChange}
            >
              <MenuItem value="">
                <em>None (main site)</em>
              </MenuItem>
              <MenuItem value="admin">
                admin (Admin Portal, port {LOCAL_DEV_SUBDOMAIN_PORTS.admin})
              </MenuItem>
              <MenuItem value="staff">
                staff (Staff Portal, port {LOCAL_DEV_SUBDOMAIN_PORTS.staff})
              </MenuItem>
              <MenuItem value="host">
                host (Host Portal, port {LOCAL_DEV_SUBDOMAIN_PORTS.host})
              </MenuItem>
            </Select>
          </FormControl>

          <Divider sx={{ my: 2 }} />

          {/* Integrated Claims Viewer */}
          <Box sx={{ mt: 2 }}>
            <ClaimsViewer />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Cancel</Button>
          <Button onClick={handleApply} variant="contained">
            Open Portal
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
