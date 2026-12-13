import { GlobalStyles, ScopedCssBaseline, ThemeProvider } from '@mui/material';
import { adminTheme } from '../../adminTheme';
import type { ReactNode } from 'react';

export default function AdminThemeBoundary({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={adminTheme}>
      <GlobalStyles styles={{ body: { minWidth: 0 } }} />
      <ScopedCssBaseline>
        {children}
      </ScopedCssBaseline>
    </ThemeProvider>
  );
}
