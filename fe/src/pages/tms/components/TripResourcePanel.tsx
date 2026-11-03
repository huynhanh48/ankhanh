import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Flex,
  Select,
  Skeleton,
  Space,
  Tag,
  Typography,
} from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  assignTripResources,
  type AvailableDriver,
  type AvailableVehicle,
  checkTripResources,
  getApiErrorMessage,
  getAvailableDrivers,
  getAvailableVehicles,
  getTripResourceAvailability,
  type Trip,
  type TripResourceState,
} from '@/services/ankhanh/api';
import {
  conflictActionHint,
  describeConflict,
  driverLabel,
  formatDateTime,
  resourceOptionLabel,
  STATE_COLOR,
  STATE_LABEL,
  tripStatusLabel,
  vehicleLabel,
} from '../utils/tripResources';
import {
  describeResourceCheckFailure,
  describeResourceError,
} from './tripResourceMessages';

type Props = {
  trip: Trip;
  /** trip.plan: only a planner may change the assignment, and only while the trip is PLANNED. */
  canPlan: boolean;
  /** Called after a successful change so the page reloads the trip itself. */
  onChanged: () => void;
};

const STATE_ALERT: Record<
  TripResourceState['state'],
  { type: 'success' | 'warning' | 'error'; message: string }
> = {
  READY: {
    type: 'success',
    message: 'Xe và tài xế đã sẵn sàng cho chuyến này.',
  },
  WAITING: {
    type: 'warning',
    message:
      'Chuyến đang chờ tài nguyên: xe hoặc tài xế còn vướng chuyến khác.',
  },
  BLOCKED: {
    type: 'error',
    message: 'Tài nguyên của chuyến đang bị chặn, cần đổi xe hoặc tài xế.',
  },
};

/**
 * "Tài nguyên chuyến" block of a loaded trip: what the Backend says about its truck and driver,
 * the trip that blocks them, and the assignment change of a PLANNED trip.
 */
export const TripResourcePanel = ({ trip, canPlan, onChanged }: Props) => {
  const { message } = App.useApp();
  const [availability, setAvailability] = useState<TripResourceState>();
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [vehicles, setVehicles] = useState<AvailableVehicle[]>([]);
  const [drivers, setDrivers] = useState<AvailableDriver[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [vehicleId, setVehicleId] = useState(trip.vehicleId);
  const [driverId, setDriverId] = useState(trip.driverId);
  const [checkError, setCheckError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const tripId = trip.id;
  const originHubId = trip.originHub.id;
  const plannedDepartureAt = trip.plannedDepartureAt ?? undefined;
  const estimatedMinutes = trip.route?.estimatedMinutes ?? undefined;
  const currentVehicleId = trip.vehicleId;
  const currentDriverId = trip.driverId;
  const plateNumber = trip.vehicle.plateNumber;
  const maxPayloadKg = trip.vehicle.maxPayloadKg;
  const driverName = trip.driver.fullName;
  const driverCode = trip.driver.code;
  const canSwap = canPlan && trip.status === 'PLANNED';

  const loadAvailability = useCallback(async () => {
    setAvailabilityLoading(true);
    try {
      setAvailability(await getTripResourceAvailability(tripId));
    } catch (error) {
      setAvailability(undefined);
      message.error(
        getApiErrorMessage(
          error,
          'Không thể tải tình trạng tài nguyên của chuyến.',
        ),
      );
    } finally {
      setAvailabilityLoading(false);
    }
  }, [message, tripId]);

  useEffect(() => {
    void loadAvailability();
  }, [loadAvailability]);

  // Availability belongs to a hub and a time window, so the picker follows both.
  useEffect(() => {
    if (!canSwap) return;
    let active = true;
    setOptionsLoading(true);
    void Promise.all([
      getAvailableVehicles({
        hubId: originHubId,
        from: plannedDepartureAt,
        estimatedMinutes,
        mode: 'READY',
      }),
      getAvailableDrivers({
        hubId: originHubId,
        from: plannedDepartureAt,
        estimatedMinutes,
        mode: 'READY',
      }),
    ])
      .then(([vehicleResult, driverResult]) => {
        if (!active) return;
        setVehicles(vehicleResult.items);
        setDrivers(driverResult.items);
      })
      .catch((error) => {
        if (active) {
          message.error(
            getApiErrorMessage(
              error,
              'Không thể tải danh sách xe và tài xế khả dụng.',
            ),
          );
        }
      })
      .finally(() => {
        if (active) setOptionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canSwap, estimatedMinutes, message, originHubId, plannedDepartureAt]);

  // The picker always starts from the assignment the trip really has.
  useEffect(() => {
    setVehicleId(currentVehicleId);
    setDriverId(currentDriverId);
  }, [currentDriverId, currentVehicleId]);

  useEffect(() => {
    setCheckError(undefined);
  }, [driverId, vehicleId]);

  const vehicleOptions = useMemo(
    () => [
      {
        value: currentVehicleId,
        label: `${plateNumber} · tải trọng ${maxPayloadKg} kg · đang gán cho chuyến này`,
      },
      ...vehicles
        .filter((vehicle) => vehicle.id !== currentVehicleId)
        .map((vehicle) => ({
          value: vehicle.id,
          label: resourceOptionLabel({ label: vehicleLabel(vehicle) }, vehicle),
          disabled: vehicle.state !== 'AVAILABLE',
        })),
    ],
    [currentVehicleId, maxPayloadKg, plateNumber, vehicles],
  );

  const driverOptions = useMemo(
    () => [
      {
        value: currentDriverId,
        label: `${driverName} (${driverCode}) · đang gán cho chuyến này`,
      },
      ...drivers
        .filter((driver) => driver.id !== currentDriverId)
        .map((driver) => ({
          value: driver.id,
          label: resourceOptionLabel({ label: driverLabel(driver) }, driver),
          disabled: driver.state !== 'AVAILABLE',
        })),
    ],
    [currentDriverId, driverCode, driverName, drivers],
  );

  const changeResources = async () => {
    setSaving(true);
    setCheckError(undefined);
    try {
      // Same dry run the Backend applies to the write, with this trip ignored as a conflict.
      const check = await checkTripResources({
        vehicleId,
        driverId,
        originHubId,
        plannedDepartureAt,
        estimatedMinutes,
        mode: 'READY',
        excludeTripId: tripId,
      });
      if (!check.ok) {
        setCheckError(describeResourceCheckFailure(check));
        return;
      }
      await assignTripResources(tripId, { vehicleId, driverId, mode: 'READY' });
      message.success('Đã cập nhật xe và tài xế của chuyến.');
      await loadAvailability();
      onChanged();
    } catch (error) {
      message.error(
        describeResourceError(error, 'Không thể đổi tài nguyên của chuyến.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const vehicleAvailability = availability?.vehicle ?? null;
  const driverAvailability = availability?.driver ?? null;
  const blockingTrip = availability?.blockingTrip;
  // Overdue trips say so: "dự kiến xong <giờ đã qua>" hides the action that actually unblocks.
  const blockingText = blockingTrip
    ? `Chuyến đang chặn: ${blockingTrip.tripNumber} (${tripStatusLabel(blockingTrip.status)}) · ${
        blockingTrip.overdue
          ? `đã quá hạn hoàn thành từ ${formatDateTime(blockingTrip.window.to)}`
          : `dự kiến xong ${formatDateTime(blockingTrip.window.to)}`
      }`
    : undefined;
  const actionHint = conflictActionHint(blockingTrip);
  // Several trips may hold the same truck (legacy data): tell the operator how many are left.
  const otherConflictCount = Math.max(
    (vehicleAvailability?.conflicts.length ?? 0) - 1,
    (driverAvailability?.conflicts.length ?? 0) - 1,
    0,
  );
  const alertDescription = [
    blockingText,
    otherConflictCount > 0
      ? `và ${otherConflictCount} chuyến khác của cùng xe/tài xế`
      : null,
    availability?.state === 'BLOCKED' ? actionHint : null,
  ]
    .filter(Boolean)
    .join(' — ');

  return (
    <Card size="small" title="Tài nguyên chuyến" style={{ margin: '12px 0' }}>
      {availabilityLoading && !availability ? (
        <Skeleton active paragraph={{ rows: 2 }} />
      ) : (
        <Flex vertical gap={12}>
          {availability ? (
            <Alert
              showIcon
              type={STATE_ALERT[availability.state].type}
              title={STATE_ALERT[availability.state].message}
              description={alertDescription || undefined}
            />
          ) : null}
          <Descriptions size="small" column={{ xs: 1, md: 2 }}>
            <Descriptions.Item label="Xe">
              <Space size={6} wrap>
                {vehicleAvailability ? (
                  <Tag color={STATE_COLOR[vehicleAvailability.state]}>
                    {STATE_LABEL[vehicleAvailability.state]}
                  </Tag>
                ) : null}
                <span>{plateNumber}</span>
                {vehicleAvailability &&
                vehicleAvailability.state !== 'AVAILABLE' ? (
                  <Typography.Text type="secondary">
                    {describeConflict(vehicleAvailability) ?? ''}
                  </Typography.Text>
                ) : null}
              </Space>
            </Descriptions.Item>
            <Descriptions.Item label="Tài xế">
              <Space size={6} wrap>
                {driverAvailability ? (
                  <Tag color={STATE_COLOR[driverAvailability.state]}>
                    {STATE_LABEL[driverAvailability.state]}
                  </Tag>
                ) : null}
                <span>{driverName}</span>
                {driverAvailability &&
                driverAvailability.state !== 'AVAILABLE' ? (
                  <Typography.Text type="secondary">
                    {describeConflict(driverAvailability) ?? ''}
                  </Typography.Text>
                ) : null}
              </Space>
            </Descriptions.Item>
          </Descriptions>
          {canSwap ? (
            <Flex vertical gap={8}>
              {checkError ? (
                <Alert
                  type="error"
                  showIcon
                  title="Không thể đổi tài nguyên theo lựa chọn này"
                  description={checkError}
                />
              ) : null}
              <Space wrap size={8}>
                <Select
                  showSearch={{ optionFilterProp: 'label' }}
                  loading={optionsLoading}
                  value={vehicleId}
                  onChange={(value: string) => setVehicleId(value)}
                  style={{ width: 320 }}
                  placeholder="Chọn xe"
                  options={vehicleOptions}
                  notFoundContent={
                    optionsLoading ? 'Đang tải xe...' : 'Không có xe khả dụng.'
                  }
                />
                <Select
                  showSearch={{ optionFilterProp: 'label' }}
                  loading={optionsLoading}
                  value={driverId}
                  onChange={(value: string) => setDriverId(value)}
                  style={{ width: 320 }}
                  placeholder="Chọn tài xế"
                  options={driverOptions}
                  notFoundContent={
                    optionsLoading
                      ? 'Đang tải tài xế...'
                      : 'Không có tài xế khả dụng.'
                  }
                />
                <Button
                  type="primary"
                  loading={saving}
                  onClick={() => void changeResources()}
                >
                  Lưu
                </Button>
              </Space>
              {/* <Typography.Text type="secondary">
                Chỉ chọn được xe và tài xế đang rảnh. Danh sách do Backend tính
                theo Hub đi và giờ khởi hành của chuyến.
              </Typography.Text> */}
            </Flex>
          ) : null}
        </Flex>
      )}
    </Card>
  );
};

export default TripResourcePanel;
