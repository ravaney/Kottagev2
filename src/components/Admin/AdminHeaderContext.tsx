import React, { createContext, useContext } from 'react';
import { Box } from '@mui/material';
import type { BoxProps } from '@mui/material';
import AdminSectionHeader, { AdminSectionHeaderProps } from './AdminSectionHeader';
import { adminWorkspaceSx } from './AdminPrimitives';

const AdminPanelContext = createContext(false);
export function AdminPanelProvider({ children }: { children: React.ReactNode }) {
  return <AdminPanelContext.Provider value>{children}</AdminPanelContext.Provider>;
}
/** Shared staff pages keep their original headers outside the admin panel. */
export function AdminPageHeader({ fallback, children, ...props }: AdminSectionHeaderProps & { fallback: React.ReactNode; children?: React.ReactNode }) {
  const isAdminPanel = useContext(AdminPanelContext);
  return isAdminPanel ? <><AdminSectionHeader {...props} />{children}</> : <>{fallback}</>;
}
export function StaffPortalOnly({ children }: { children: React.ReactNode }) {
  return useContext(AdminPanelContext) ? null : <>{children}</>;
}

export function AdminPageWorkspace({ sx, ...props }: BoxProps) {
  const isAdminPanel = useContext(AdminPanelContext);
  return (
    <Box {...props} sx={isAdminPanel
      ? [...(Array.isArray(sx) ? sx : sx ? [sx] : []), adminWorkspaceSx, {
        '& .MuiTableContainer-root': { maxHeight: { xs: 'none', md: 'max(320px, calc(100dvh - 360px))' } },
      }]
      : sx} />
  );
}
