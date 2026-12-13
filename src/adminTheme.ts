import { alpha, createTheme } from '@mui/material/styles';
import siteTheme from './theme';

const primary = siteTheme.palette.primary;

export const adminTokens = {
  sidebar: {
    background: '#0C2339',
    selected: '#00617B',
    text: '#c4d3de',
    activeText: '#ffffff',
    divider: '#2f4557',
  },
  layout: {
    sidebarWidth: 272,
    topBandHeight: 106,
    topBarHeight: 72,
    compactTopBarHeight: 64,
    workspacePadding: { xs: 2, md: 3 },
    drawerWidth: 488,
  },
  surface: '#f1f5f8',
  accent: '#d5a56b',
};

declare module '@mui/material/styles' {
  interface Theme { admin: typeof adminTokens }
  interface ThemeOptions { admin?: typeof adminTokens }
}

export const adminTheme = createTheme({
  admin: adminTokens,
  spacing: 8,
  shape: { borderRadius: 8 },
  palette: {
    mode: 'light',
    primary: { main: primary.main, dark: primary.dark, light: primary.light, contrastText: primary.contrastText },
    background: { default: '#f6f8fa', paper: '#ffffff' },
    text: { primary: '#192c3b', secondary: '#526474' },
    divider: '#dce4ea',
    success: { main: '#167451', dark: '#11543b', contrastText: '#fff' },
    warning: { main: '#9a600d', dark: '#744703', contrastText: '#fff' },
    error: { main: '#b42318', dark: '#842018', contrastText: '#fff' },
    info: { main: '#2563a6', dark: '#1b4779', contrastText: '#fff' },
    action: { hover: '#f1f5f8', selected: alpha(primary.main, 0.1) },
  },
  typography: {
    fontFamily: 'Inter, "Segoe UI", system-ui, sans-serif',
    fontSize: 14,
    h1: { fontSize: '2rem', fontWeight: 600, lineHeight: 1.2 },
    h2: { fontSize: '1.25rem', fontWeight: 600, lineHeight: 1.3 },
    h3: { fontSize: '1.125rem', fontWeight: 600, lineHeight: 1.3 },
    h4: { fontSize: '1.75rem', fontWeight: 600 },
    h5: { fontSize: '1.25rem', fontWeight: 600 },
    h6: { fontSize: '1rem', fontWeight: 600 },
    body1: { fontSize: '0.875rem', lineHeight: 1.5 },
    body2: { fontSize: '0.875rem', lineHeight: 1.5 },
    subtitle2: { fontSize: '0.8125rem', fontWeight: 600 },
    caption: { fontSize: '0.75rem', lineHeight: 1.4 },
    button: { fontSize: '0.875rem', fontWeight: 600, textTransform: 'none' },
  },
  components: {
    MuiScopedCssBaseline: {
      styleOverrides: {
        root: {
          minHeight: '100dvh',
          '& button, & input, & textarea, & select': { fontFamily: 'inherit' },
          '@media (prefers-reduced-motion: reduce)': {
            '& *, & *::before, & *::after': { scrollBehavior: 'auto !important' },
          },
        },
      },
    },
    MuiButtonBase: {
      styleOverrides: {
        root: ({ theme }) => ({
          '&.Mui-focusVisible': { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
        }),
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { minHeight: 40, borderRadius: 8, whiteSpace: 'normal' },
        sizeSmall: { minHeight: 32 },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme }) => ({
          '&:not(.MuiInputBase-multiline)': { minHeight: 44 },
          '&.Mui-focused': { boxShadow: `0 0 0 2px ${alpha(theme.palette.primary.main, 0.17)}` },
        }),
        input: { paddingTop: 12, paddingBottom: 12 },
        inputSizeSmall: { paddingTop: 10, paddingBottom: 10 },
      },
    },
    MuiInputLabel: { styleOverrides: { root: { fontSize: '0.8125rem', fontWeight: 500 } } },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: ({ theme }) => ({ borderRadius: 12, borderColor: theme.palette.divider, boxShadow: 'none' }) },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 }, sizeSmall: { fontSize: '0.75rem' } } },
    MuiTableContainer: { styleOverrides: { root: { overflowX: 'auto' } } },
    MuiTableCell: {
      styleOverrides: {
        root: ({ theme }) => ({ borderColor: theme.palette.divider, padding: '12px 16px' }),
        head: ({ theme }) => ({ backgroundColor: theme.admin.surface, fontWeight: 600, fontSize: '0.8125rem' }),
      },
    },
    MuiTableRow: { defaultProps: { hover: true }, styleOverrides: { root: { height: 54, '&.MuiTableRow-head': { height: 44 } } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 16, maxHeight: 'calc(100dvh - 32px)' } } },
    MuiDialogActions: { styleOverrides: { root: { padding: '12px 24px' } } },
    MuiTabs: { styleOverrides: { root: { minHeight: 44 }, indicator: { height: 2 } } },
    MuiTab: { styleOverrides: { root: { minHeight: 44 } } },
    MuiTooltip: { styleOverrides: { tooltip: { fontSize: '0.75rem' } } },
    MuiAlert: { styleOverrides: { root: { alignItems: 'center' } } },
  },
});
