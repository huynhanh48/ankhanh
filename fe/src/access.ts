/**
 * @see https://umijs.org/docs/max/access#access
 * */
export default function access(
  initialState:
    | {
        currentUser?: {
          permissions: Array<{ code: string }>;
        };
      }
    | undefined,
) {
  const { currentUser } = initialState ?? {};
  const hasPermission = (code: string) =>
    currentUser?.permissions.some((permission) => permission.code === code) ??
    false;
  return {
    canReadRoles: hasPermission('iam.role.read'),
    canReadShipments:
      hasPermission('shipment.read') || hasPermission('shipment.create'),
    canReadPackages:
      hasPermission('package.read') ||
      hasPermission('package.create') ||
      hasPermission('package.measurements.update'),
    canReadHubs:
      hasPermission('wms.hub.read') || hasPermission('wms.hub.create'),
    canReadUsers: hasPermission('iam.user.read'),
    canReadAudit: hasPermission('iam.audit.read'),
    canCreateInquiries: hasPermission('inquiry.create'),
    canUpdateInquiries: hasPermission('inquiry.update'),
    canDeleteInquiries: hasPermission('inquiry.delete'),
    canReadInquiries: hasPermission('inquiry.read'),
    canLoadTrips: hasPermission('trip.load') || hasPermission('trip.unload'),
    canMonitorGps: hasPermission('trip.position.read'),
    canShareTripPosition:
      hasPermission('trip.position.share') ||
      hasPermission('trip.read') ||
      hasPermission('tms:manage'),
    canReadTms: [
      'fleet.vehicle.read',
      'fleet.vehicle.create',
      'fleet.vehicle.update',
      'fleet.driver.read',
      'fleet.driver.create',
      'fleet.driver.update',
      'route.read',
      'route.create',
      'trip.read',
      'trip.create',
    ].some(hasPermission),
  };
}
