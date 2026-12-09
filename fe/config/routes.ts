/**
 * @name umi 的路由配置
 * @description 只支持 path,component,routes,redirect,wrappers,name,icon 的配置
 * @doc https://umijs.org/docs/guides/routes
 */
export default [
  {
    path: '/track/:trackingNumber',
    layout: false,
    component: './tracking',
  },
  {
    path: '/user',
    layout: false,
    routes: [
      {
        path: '/user/login',
        name: 'login',
        component: './user/login',
      },
    ],
  },
  {
    path: '/van-hanh',
    name: 'operations',
    icon: 'dashboard',
    component: './operations',
  },
  {
    path: '/don-van-chuyen',
    name: 'shipments',
    icon: 'car',
    access: 'canReadShipments',
    component: './oms/shipments',
  },
  {
    path: '/kien-hang',
    name: 'packages',
    icon: 'inbox',
    access: 'canReadPackages',
    component: './oms/packages',
  },
  {
    path: '/kho',
    name: 'hubs',
    icon: 'home',
    access: 'canReadHubs',
    component: './wms/hubs',
  },
  {
    path: '/dieu-phoi/loading',
    layout: false,
    access: 'canLoadTrips',
    component: './tms/loading',
  },
  {
    path: '/dieu-phoi/loading/:tripId',
    layout: false,
    access: 'canLoadTrips',
    component: './tms/loading',
  },
  {
    path: '/giam-sat-gps',
    name: 'gps',
    icon: 'environment',
    access: 'canMonitorGps',
    component: './gps/monitor',
  },
  {
    path: '/tai-xe',
    name: 'driverTrips',
    icon: 'car',
    access: 'canShareTripPosition',
    component: './driver/trips',
  },
  {
    path: '/dieu-phoi',
    name: 'transport',
    icon: 'deploymentUnit',
    access: 'canReadTms',
    component: './tms',
  },
  {
    path: '/quan-tri',
    name: 'administration',
    icon: 'team',
    routes: [
      {
        path: '/quan-tri',
        redirect: '/quan-tri/nguoi-dung',
      },
      {
        path: '/quan-tri/nguoi-dung',
        name: 'users',
        icon: 'user',
        access: 'canReadUsers',
        component: './iam/users',
      },
      {
        path: '/quan-tri/vai-tro',
        name: 'roles',
        icon: 'safety',
        access: 'canReadRoles',
        component: './iam/roles',
      },
      {
        path: '/quan-tri/nhat-ky',
        name: 'audit',
        icon: 'fileSearch',
        access: 'canReadAudit',
        component: './iam/audit',
      },
      {
        path: '/quan-tri/lien-he',
        name: 'Yêu cầu tư vấn & Báo giá',
        icon: 'customerService',
        access: 'canReadInquiries',
        component: './contact',
      },
    ],
  },
  {
    path: '/exception/403',
    name: '403',
    hideInMenu: true,
    component: './exception/403',
  },
  {
    path: '/',
    redirect: '/van-hanh',
  },
  {
    path: '/*',
    component: './exception/404',
  },
];
