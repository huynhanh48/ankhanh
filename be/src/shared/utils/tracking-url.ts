import { env } from "../../config/env.js";

export const publicTrackingUrl = (trackingNumber: string): string =>
  `${env.PUBLIC_TRACKING_BASE_URL.replace(/\/+$/, "")}/${encodeURIComponent(trackingNumber)}`;

export const publicQrPath = (trackingNumber: string): string =>
  `/api/v1/public/qr/${encodeURIComponent(trackingNumber)}`;
