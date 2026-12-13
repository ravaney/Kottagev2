import React from 'react';
import { Box } from '@mui/material';
import AdminSectionHeader from './AdminSectionHeader';
import { AdminEmptyState, adminWorkspaceSx } from './AdminPrimitives';

export default function AdminSettings() {
  return <Box sx={adminWorkspaceSx}>
    <AdminSectionHeader title="Settings" description="Manage platform configuration and preferences." eyebrow="ADMINISTRATION / SETTINGS" icon="settings" />
    <AdminEmptyState title="Settings are coming soon" />
  </Box>;
}
