import { Stack } from '@fluentui/react';
import React from 'react';
import Sidebar from './Sidebar';
import { Outlet, useLocation } from 'react-router-dom';

export default function MyAccount() {
  const { pathname } = useLocation();
  const isWallet = /\/tickets(andcoupons|andperks)?$/i.test(pathname);
  const gap = { childrenGap: 5 };
  return (
    <>
      <Stack
        style={{
          height: '100%',
          minHeight: isWallet ? 'calc(100dvh - 70px)' : undefined,
          padding: isWallet ? '0 0 0 285px' : '0px 15px 0px 285px',
        }}
        horizontal
        horizontalAlign="start"
        tokens={gap}
      >
        <Sidebar />
        <div
          style={{
            paddingBottom: isWallet ? 0 : '20px',
            width: '100%',
            minWidth: 0,
          }}
        >
          <Outlet />
        </div>
      </Stack>
    </>
  );
}
