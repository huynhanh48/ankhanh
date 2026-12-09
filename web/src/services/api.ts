import { runtimeConfig } from '../config/runtime';
import { statusLabels } from '../data/siteContent';
import type { PublicInquiryInput, PublicInquiryResult, TrackingResult } from '../types';

const API_BASE_URL = runtimeConfig.apiBaseUrl;

interface ApiResponse<T> {
  data?: T;
  message?: string;
  error?: { message?: string };
}

interface BackendTrackingEvent {
  id?: string;
  label?: string;
  description?: string;
  occurredAt?: string;
  eventType?: string;
  status?: string;
  hub?: { code: string; name: string } | null;
}

interface BackendTrackingResult {
  type: 'SHIPMENT' | 'PACKAGE';
  trackingNumber: string;
  status: string;
  statusUpdates?: BackendTrackingEvent[];
  packageCount?: number;
  cargoDetails?: { packageCount: number; volumeCbm: string | null };
  packages?: Array<{ currentHub?: { code: string; name: string } | null }>;
  currentHub?: { code: string; name: string } | null;
  timeline?: BackendTrackingEvent[];
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error('Chưa cấu hình URL Backend. Hãy đặt NEXT_PUBLIC_API_BASE_URL thành URL API đầy đủ.');
  }

  let url: URL;
  try {
    url = new URL(`${API_BASE_URL}${path}`);
  } catch {
    throw new Error('NEXT_PUBLIC_API_BASE_URL phải là URL đầy đủ của Backend, bao gồm /api/v1.');
  }

  const headers = new Headers(options?.headers);
  if (options?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15_000);
  let response: Response;
  let payload: ApiResponse<T> | null;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      signal: controller.signal,
    });
    payload = await response.json().catch(() => null) as ApiResponse<T> | null;
  } catch {
    if (controller.signal.aborted) {
      throw new Error('Backend phản hồi quá lâu. Vui lòng thử lại sau.');
    }
    throw new Error('Không thể kết nối đến máy chủ backend. Vui lòng kiểm tra lại dịch vụ.');
  } finally {
    window.clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new Error(payload?.error?.message || payload?.message || 'Yêu cầu không thành công.');
  }
  if (!payload) {
    throw new Error('Máy chủ trả về dữ liệu không hợp lệ.');
  }
  return payload.data !== undefined ? payload.data : payload as T;
}

function mapTrackingResult(response: BackendTrackingResult): TrackingResult {
  const events = response.type === 'SHIPMENT'
    ? response.statusUpdates ?? []
    : response.timeline ?? [];
  const milestones = events
    .map((event) => ({
      id: event.id,
      title: event.label || event.status || event.eventType || 'Cập nhật vận chuyển',
      description: event.description,
      locationName: event.hub?.name,
      timestamp: event.occurredAt || '',
      status: event.status,
    }))
    .sort((left, right) => Date.parse(left.timestamp) - Date.parse(right.timestamp));

  const currentLocation = response.type === 'PACKAGE'
    ? response.currentHub?.name
    : response.packages?.find((parcel) => parcel.currentHub)?.currentHub?.name;

  return {
    trackingCode: response.trackingNumber,
    status: response.status,
    statusLabel: statusLabels[response.status],
    serviceType: 'LOGISTICS',
    serviceName: 'Dịch vụ vận chuyển',
    currentLocation,
    origin: {},
    destination: {},
    cargoDetails: response.cargoDetails ? { packageCount: response.cargoDetails.packageCount, volumeCbm: response.cargoDetails.volumeCbm } : response.packageCount === undefined
      ? undefined
      : { packageCount: response.packageCount },
    milestones,
  };
}

export const logisticsApi = {
  track: async (code: string) => mapTrackingResult(
    await request<BackendTrackingResult>(`/public/tracking/${encodeURIComponent(code)}`)
  ),
  createInquiry: (input: PublicInquiryInput) =>
    request<PublicInquiryResult>('/inquiries', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  getProvinces: async (): Promise<Array<{ code: string; name: string }>> => {
    const res = await request<{ items?: Array<{ code: string; name: string }> }>('/public/locations/provinces');
    if (!Array.isArray(res.items) || res.items.length === 0) {
      throw new Error('Backend chưa cung cấp danh sách tỉnh/thành phố.');
    }
    return res.items;
  },
};
