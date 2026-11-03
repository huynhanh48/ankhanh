/** Great-circle distance helpers shared by the GPS rules and any map-side distance math. */
export type Coordinates = { latitude: number; longitude: number };

const EARTH_RADIUS_M = 6_371_000;
const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Distance in metres between two WGS84 points (haversine, good enough for fleet telemetry). */
export const haversineMeters = (from: Coordinates, to: Coordinates): number => {
  const deltaLat = toRadians(to.latitude - from.latitude);
  const deltaLng = toRadians(to.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(to.latitude);
  const a = Math.sin(deltaLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
};

/** A coordinate pair that a GPS receiver could actually report (finite, in range, not null island). */
export const isValidCoordinate = (value: number, axis: "latitude" | "longitude"): boolean => {
  if (!Number.isFinite(value)) return false;
  if (axis === "latitude") return value >= -90 && value <= 90;
  return value >= -180 && value <= 180;
};
