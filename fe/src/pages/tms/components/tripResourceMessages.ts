import {
  type AvailableDriver,
  type AvailableVehicle,
  getApiErrorCode,
  getApiErrorMessage,
  type ResourceCheckResult,
} from '@/services/ankhanh/api';
import { describeConflict, REASON_LABEL } from '../utils/tripResources';

/** Refusal codes of the resource guard: they are what the create/assign screens must explain. */
const RESOURCE_ERROR_CODES = [
  'VEHICLE_BUSY',
  'DRIVER_BUSY',
  'SCHEDULE_CONFLICT',
  'RESOURCE_NOT_READY',
  'VEHICLE_WRONG_HUB',
  'VEHICLE_INACTIVE',
  'DRIVER_INACTIVE',
];

const reasonLabel = (code: string): string => REASON_LABEL[code] ?? code;

/** Trip named by the refusal, read from `error.details.conflictTrip` of the API payload. */
const conflictTripNumber = (error: unknown): string | undefined => {
  if (typeof error !== 'object' || error === null || !('response' in error))
    return undefined;
  const response = (error as { response?: unknown }).response;
  if (
    typeof response !== 'object' ||
    response === null ||
    !('data' in response)
  )
    return undefined;
  const data = (response as { data?: unknown }).data;
  if (typeof data !== 'object' || data === null || !('error' in data))
    return undefined;
  const details = (data as { error?: unknown }).error;
  if (
    typeof details !== 'object' ||
    details === null ||
    !('details' in details)
  )
    return undefined;
  const payload = (details as { details?: unknown }).details;
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('conflictTrip' in payload)
  )
    return undefined;
  const blocking = (payload as { conflictTrip?: unknown }).conflictTrip;
  if (
    typeof blocking !== 'object' ||
    blocking === null ||
    !('tripNumber' in blocking)
  )
    return undefined;
  const { tripNumber } = blocking as { tripNumber?: unknown };
  return typeof tripNumber === 'string' ? tripNumber : undefined;
};

/**
 * Vietnamese sentence for a refused resource check: which resource refuses the trip and why,
 * including the trip that blocks it. The Frontend only renders what the Backend returned.
 */
export const describeResourceCheckFailure = (
  check: ResourceCheckResult,
): string => {
  const failing = [check.vehicle, check.driver].filter(
    (item): item is AvailableVehicle | AvailableDriver =>
      item !== null && item.state !== 'AVAILABLE' && item.state !== 'WAITING',
  );
  const details = failing.map((item) => describeConflict(item)).filter(Boolean);
  if (details.length) return details.join(' · ');
  if (check.reasonCode) return reasonLabel(check.reasonCode);
  return 'Tài nguyên đã chọn chưa sẵn sàng cho chuyến này.';
};

/** Refusal of createTrip/assignTripResources, translated from the API code instead of the raw message. */
export const describeResourceError = (
  error: unknown,
  fallback: string,
): string => {
  const code = getApiErrorCode(error);
  if (!code || !RESOURCE_ERROR_CODES.includes(code))
    return getApiErrorMessage(error, fallback);
  const tripNumber = conflictTripNumber(error);
  const conflict = tripNumber ? ` Chuyến đang vướng: ${tripNumber}.` : '';
  return `${reasonLabel(code)}.${conflict}`;
};
