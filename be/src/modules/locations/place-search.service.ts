import { logger } from "../../shared/logger/logger.js";
import { AppError } from "../../shared/errors/app-error.js";

export interface PlacePrediction {
  placeId: string;
  description: string;
  mainText: string;
  secondaryText: string;
}

export interface PlaceDetail {
  placeId: string;
  name: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  province?: string;
}

export interface ReverseGeocodeResult {
  formattedAddress: string;
  latitude: number;
  longitude: number;
  name?: string;
  province?: string;
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

/**
 * Service for place autocomplete, place details, and reverse geocoding.
 * Uses Goong API when GOONG_API_KEY is configured; otherwise uses OSM Photon geocoding
 * with caching and fallback.
 */
export class PlaceSearchService {
  private readonly apiKey: string | undefined;
  private readonly autocompleteCache = new Map<string, CacheEntry<PlacePrediction[]>>();
  private readonly detailCache = new Map<string, CacheEntry<PlaceDetail>>();
  private readonly reverseCache = new Map<string, CacheEntry<ReverseGeocodeResult>>();

  constructor() {
    this.apiKey = process.env.GOONG_API_KEY?.trim() || undefined;
    if (this.apiKey) {
      logger.info({ provider: "goong" }, "PlaceSearchService initialized with Goong API");
    } else {
      logger.info({ provider: "photon_osm" }, "PlaceSearchService initialized with OSM Photon geocoder");
    }
  }

  /**
   * Search places by user input with debounce/cache.
   */
  async autocomplete(input: string): Promise<PlacePrediction[]> {
    const query = input.trim();
    if (query.length < 2) return [];

    const cacheKey = query.toLowerCase();
    const cached = this.autocompleteCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    try {
      let results: PlacePrediction[];
      if (this.apiKey) {
        try {
          results = await this.goongAutocomplete(query);
        } catch (err) {
          logger.warn({ err }, "Goong autocomplete failed, falling back to Photon");
          results = await this.photonSearch(query);
        }
      } else {
        results = await this.photonSearch(query);
      }

      this.autocompleteCache.set(cacheKey, {
        data: results,
        expiresAt: Date.now() + 5 * 60 * 1000, // 5 minutes TTL
      });
      return results;
    } catch (error) {
      logger.warn({ error, query }, "Autocomplete search failed");
      return [];
    }
  }

  /**
   * Get place details including exact coordinates and address.
   */
  async getPlaceDetail(placeId: string): Promise<PlaceDetail> {
    const id = placeId.trim();
    const cached = this.detailCache.get(id);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    let detail: PlaceDetail;
    try {
      if (this.apiKey && !id.startsWith("osm_")) {
        detail = await this.goongDetail(id);
      } else {
        detail = await this.photonDetail(id);
      }

      this.detailCache.set(id, {
        data: detail,
        expiresAt: Date.now() + 60 * 60 * 1000, // 1 hour TTL
      });
      return detail;
    } catch (error) {
      logger.error({ error, placeId: id }, "Get place detail failed");
      throw new AppError("Không thể lấy chi tiết địa điểm", 502, "PLACE_DETAIL_FAILED");
    }
  }

  /**
   * Reverse geocode coordinates to a human-readable address.
   */
  async reverseGeocode(latitude: number, longitude: number): Promise<ReverseGeocodeResult> {
    const cacheKey = `${latitude.toFixed(6)},${longitude.toFixed(6)}`;
    const cached = this.reverseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    let result: ReverseGeocodeResult;
    try {
      if (this.apiKey) {
        try {
          result = await this.goongReverse(latitude, longitude);
        } catch {
          result = await this.photonReverse(latitude, longitude);
        }
      } else {
        result = await this.photonReverse(latitude, longitude);
      }

      this.reverseCache.set(cacheKey, {
        data: result,
        expiresAt: Date.now() + 60 * 60 * 1000, // 1 hour TTL
      });
      return result;
    } catch (error) {
      logger.warn({ error, latitude, longitude }, "Reverse geocoding failed");
      return {
        formattedAddress: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
        latitude,
        longitude,
      };
    }
  }

  // ================= Goong Implementations =================

  private async goongAutocomplete(input: string): Promise<PlacePrediction[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const url = `https://rsapi.goong.io/Place/AutoComplete?api_key=${encodeURIComponent(this.apiKey!)}&input=${encodeURIComponent(input)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`Goong status ${res.status}`);
      const body = (await res.json()) as {
        predictions?: Array<{
          place_id: string;
          description: string;
          structured_formatting?: { main_text?: string; secondary_text?: string };
        }>;
      };

      return (body.predictions ?? []).map((p) => {
        const parts = p.description.split(",");
        const main = p.structured_formatting?.main_text || parts[0]?.trim() || p.description;
        const secondary = p.structured_formatting?.secondary_text || parts.slice(1).join(",").trim();
        return {
          placeId: p.place_id,
          description: p.description,
          mainText: main,
          secondaryText: secondary,
        };
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  private async goongDetail(placeId: string): Promise<PlaceDetail> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const url = `https://rsapi.goong.io/Place/Detail?api_key=${encodeURIComponent(this.apiKey!)}&place_id=${encodeURIComponent(placeId)}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`Goong detail status ${res.status}`);
      const body = (await res.json()) as {
        result?: {
          place_id: string;
          name: string;
          formatted_address: string;
          geometry?: { location?: { lat: number; lng: number } };
        };
      };

      const result = body.result;
      if (!result || !result.geometry?.location) {
        throw new Error("Invalid Goong detail payload");
      }

      return {
        placeId: result.place_id,
        name: result.name,
        formattedAddress: result.formatted_address,
        latitude: result.geometry.location.lat,
        longitude: result.geometry.location.lng,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  private async goongReverse(latitude: number, longitude: number): Promise<ReverseGeocodeResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const url = `https://rsapi.goong.io/Geocode?api_key=${encodeURIComponent(this.apiKey!)}&latlng=${latitude},${longitude}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`Goong reverse status ${res.status}`);
      const body = (await res.json()) as {
        results?: Array<{
          formatted_address: string;
          geometry?: { location?: { lat: number; lng: number } };
          name?: string;
          compound?: { province?: string };
        }>;
      };

      const top = body.results?.[0];
      if (!top) throw new Error("No Goong reverse results");
      return {
        formattedAddress: top.formatted_address,
        latitude: top.geometry?.location?.lat ?? latitude,
        longitude: top.geometry?.location?.lng ?? longitude,
        name: top.name,
        province: top.compound?.province,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  // ================= OSM Photon Implementations =================

  private async photonSearch(input: string): Promise<PlacePrediction[]> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(input)}&limit=8`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`Photon status ${res.status}`);
      const body = (await res.json()) as {
        features?: Array<{
          properties: {
            osm_id?: number;
            osm_type?: string;
            name?: string;
            street?: string;
            housenumber?: string;
            district?: string;
            city?: string;
            state?: string;
            country?: string;
          };
          geometry?: { coordinates: [number, number] };
        }>;
      };

      return (body.features ?? []).map((feature, idx) => {
        const props = feature.properties;
        const coords = feature.geometry?.coordinates ?? [106.7009, 10.7769];
        const osmId = props.osm_id ? String(props.osm_id) : `p_${Date.now()}_${idx}`;
        const placeId = `osm_${osmId}`;

        const name = props.name || [props.housenumber, props.street].filter(Boolean).join(" ") || "Địa điểm";
        const parts = [
          props.street,
          props.district,
          props.city,
          props.state,
          props.country,
        ].filter(Boolean);
        const secondary = parts.length ? parts.join(", ") : "Việt Nam";
        const description = `${name}, ${secondary}`;

        // Cache detail immediately so getPlaceDetail resolves with no extra network hop
        this.detailCache.set(placeId, {
          data: {
            placeId,
            name,
            formattedAddress: description,
            latitude: coords[1],
            longitude: coords[0],
            province: props.state || props.city,
          },
          expiresAt: Date.now() + 60 * 60 * 1000,
        });

        return {
          placeId,
          description,
          mainText: name,
          secondaryText: secondary,
        };
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  private async photonDetail(placeId: string): Promise<PlaceDetail> {
    const cached = this.detailCache.get(placeId);
    if (cached) return cached.data;

    return {
      placeId,
      name: "Địa điểm đã chọn",
      formattedAddress: "Việt Nam",
      latitude: 10.7769,
      longitude: 106.7009,
    };
  }

  private async photonReverse(latitude: number, longitude: number): Promise<ReverseGeocodeResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const url = `https://photon.komoot.io/reverse?lat=${latitude}&lon=${longitude}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`Photon reverse status ${res.status}`);
      const body = (await res.json()) as {
        features?: Array<{
          properties: {
            name?: string;
            housenumber?: string;
            street?: string;
            district?: string;
            city?: string;
            state?: string;
            country?: string;
          };
        }>;
      };

      const top = body.features?.[0]?.properties;
      if (!top) {
        return {
          formattedAddress: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
          latitude,
          longitude,
        };
      }

      const parts = [
        top.housenumber ? `${top.housenumber} ${top.street || ""}`.trim() : top.street,
        top.district,
        top.city,
        top.state,
        top.country,
      ].filter(Boolean);

      const address = parts.length ? parts.join(", ") : `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
      return {
        formattedAddress: address,
        latitude,
        longitude,
        name: top.name,
        province: top.state || top.city,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}
