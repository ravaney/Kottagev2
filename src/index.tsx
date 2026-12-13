import React, { createContext } from 'react';
import ReactDOM from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import './index.css';
import { CssBaseline, ThemeProvider } from '@mui/material';
import App from './App';
import theme from './theme';
import { isMockApiEnabled } from './mockApi/config';
import { seedDemoEventWallet } from './mockApi/demoEventWallet';

if (isMockApiEnabled()) {
  seedDemoEventWallet();
}

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);

const ThemeContext = createContext(theme);

root.render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
