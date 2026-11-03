import type { MenuDataItem, Settings as LayoutSettings } from '@ant-design/pro-components';
import type { RequestOptions } from '@@/plugin-request/request';
import type { RequestConfig, RunTimeLayoutConfig } from '@umijs/max';
import { history, Link } from '@umijs/max';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { setWorkerUrl } from 'maplibre-gl';
import React from 'react';

setWorkerUrl('/maplibre-gl-worker.mjs');

dayjs.extend(relativeTime);

import {
  AvatarDropdown,
  ErrorBoundary,
  Footer,
  OfflineBanner,
} from '@/components';
import {
  getAccessToken,
  getCurrentUser,
  type CurrentUser,
} from '@/services/ankhanh/api';
import defaultSettings from '../config/defaultSettings';
import { errorConfig } from './requestErrorConfig';

const loginPath = '/user/login';
const isPublicTrackingPath = (pathname: string) =>
  pathname === '/track' || pathname.startsWith('/track/');

const transformSidebarMenu = (menuData: MenuDataItem[]): MenuDataItem[] => {
  const itemMap = new Map<string, MenuDataItem>();
  menuData.forEach((item) => {
    if (item.path) {
      itemMap.set(item.path, item);
    }
  });

  const logisticsPaths = ['/don-van-chuyen', '/kien-hang', '/kho'];
  const fleetPaths = ['/giam-sat-gps', '/tai-xe', '/dieu-phoi'];

  const logisticsChildren: MenuDataItem[] = logisticsPaths
    .map((path) => {
      const item = itemMap.get(path);
      if (!item) return null;
      if (path === '/don-van-chuyen') return { ...item, name: 'Shipments' };
      if (path === '/kien-hang') return { ...item, name: 'Packages' };
      if (path === '/kho') return { ...item, name: 'Hubs' };
      return item;
    })
    .filter((item): item is MenuDataItem => Boolean(item));

  const fleetChildren: MenuDataItem[] = fleetPaths
    .map((path) => {
      const item = itemMap.get(path);
      if (!item) return null;
      if (path === '/giam-sat-gps') return { ...item, name: 'GPS Monitoring' };
      if (path === '/tai-xe') return { ...item, name: 'My Trips' };
      if (path === '/dieu-phoi') return { ...item, name: 'Transport' };
      return item;
    })
    .filter((item): item is MenuDataItem => Boolean(item));

  const grouped: MenuDataItem[] = [];
  for (const item of menuData) {
    if (item.path === '/van-hanh') {
      grouped.push(item);
      if (logisticsChildren.length > 0) {
        grouped.push({
          path: '/logistics',
          name: 'Logistics',
          icon: 'appstore',
          children: logisticsChildren,
        });
      }
      if (fleetChildren.length > 0) {
        grouped.push({
          path: '/fleet',
          name: 'Fleet & Transport',
          icon: 'compass',
          children: fleetChildren,
        });
      }
    } else if (
      logisticsPaths.includes(item.path || '') ||
      fleetPaths.includes(item.path || '')
    ) {
      continue;
    } else {
      grouped.push(item);
    }
  }

  return grouped;
};

/**
 * @see https://umijs.org/docs/api/runtime-config#getinitialstate
 * */
export async function getInitialState(): Promise<{
  settings?: Partial<LayoutSettings>;
  currentUser?: CurrentUser;
  loading?: boolean;
  fetchUserInfo?: () => Promise<CurrentUser | undefined>;
}> {
  const fetchUserInfo = async () => {
    try {
      return await getCurrentUser();
    } catch (_error) {
      const { pathname, search, hash } = history.location;
      history.replace(
        `${loginPath}?redirect=${encodeURIComponent(pathname + search + hash)}`,
      );
    }
    return undefined;
  };
  const { location } = history;
  if (
    !isPublicTrackingPath(location.pathname) &&
    ![loginPath, '/user/register', '/user/register-result'].includes(
      location.pathname,
    ) &&
    getAccessToken()
  ) {
    const currentUser = await fetchUserInfo();
    return {
      fetchUserInfo,
      currentUser,
      settings: defaultSettings as Partial<LayoutSettings>,
    };
  }
  return {
    fetchUserInfo,
    settings: defaultSettings as Partial<LayoutSettings>,
  };
}

export const layout: RunTimeLayoutConfig = ({
  initialState,
}) => {
  return {
    menuDataRender: transformSidebarMenu,
    menuItemRender: (item, dom) => {
      if (item.path) {
        return (
          <Link to={item.path} prefetch>
            {dom}
          </Link>
        );
      }
      return dom;
    },
    actionsRender: () => [],
    avatarProps: {
      title: initialState?.currentUser?.email,
      render: (_, avatarChildren) => (
        <AvatarDropdown>{avatarChildren}</AvatarDropdown>
      ),
    },
    footerRender: () => <Footer />,
    onPageChange: () => {
      const { location } = history;
      if (
        !initialState?.currentUser &&
        location.pathname !== loginPath &&
        !isPublicTrackingPath(location.pathname)
      ) {
        history.replace(
          `${loginPath}?redirect=${encodeURIComponent(location.pathname + location.search + location.hash)}`,
        );
      }
    },
    ErrorBoundary,
    menuHeaderRender: undefined,
    ...initialState?.settings,
  };
};

export const request: RequestConfig = {
  baseURL: '',
  ...errorConfig,
  requestInterceptors: [
    (config: RequestOptions) => {
      const accessToken = getAccessToken();
      if (accessToken) {
        config.headers = {
          ...config.headers,
          Authorization: `Bearer ${accessToken}`,
        };
      }
      return config;
    },
  ],
};

export function rootContainer(container: React.ReactNode) {
  return (
    <>
      <OfflineBanner />
      <ErrorBoundary>{container}</ErrorBoundary>
    </>
  );
}
