import type { FleetPosition, FleetVehicleState, Hub } from '@/services/ankhanh/api';

export const FLEET_STATE_LABEL: Record<FleetVehicleState, string> = {
  MOVING: 'Đang di chuyển',
  STOPPED: 'Đang dừng',
  SIGNAL_LOST: 'Mất tín hiệu',
  NO_POSITION: 'Chưa có vị trí',
};

export const GPS_MARKER_COLORS = {
  MOVING: '#1677ff',
  STOPPED: '#52c41a',
  SIGNAL_LOST: '#faad14',
  NO_POSITION: '#8c8c8c',
  HUB: '#722ed1',
} as const;

const escapeHtml = (text?: string | null): string => {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

const formatTime = (value?: string | null): string =>
  value ? new Date(value).toLocaleString('vi-VN') : '—';

export const normalizeHeading = (heading?: number | null): number | null => {
  if (typeof heading !== 'number' || !Number.isFinite(heading)) return null;
  return ((heading % 360) + 360) % 360;
};

export const headingToCardinal = (headingDeg: number): string => {
  const norm = normalizeHeading(headingDeg);
  if (norm === null) return '—';
  const directions = [
    'Bắc (N)',
    'Đông Bắc (NE)',
    'Đông (E)',
    'Đông Nam (SE)',
    'Nam (S)',
    'Tây Nam (SW)',
    'Tây (W)',
    'Tây Bắc (NW)',
  ];
  const index = Math.round(norm / 45) % 8;
  return directions[index] ?? '—';
};

/**
 * Global CSS styles for GPS markers, handling compact mode at low map zoom
 * and hover states without tearing down DOM elements.
 */
let stylesInjected = false;
export const injectGpsMarkerStyles = (): void => {
  if (stylesInjected || typeof document === 'undefined') return;
  stylesInjected = true;

  const styleId = 'gps-map-markers-style';
  if (document.getElementById(styleId)) return;

  const styleEl = document.createElement('style');
  styleEl.id = styleId;
  styleEl.textContent = `
    .map-marker-root {
      display: flex;
      flex-direction: column;
      align-items: center;
      cursor: pointer;
      user-select: none;
      -webkit-user-select: none;
      pointer-events: auto;
    }
    .map-marker-label {
      max-width: 130px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      transition: opacity 0.2s ease, transform 0.2s ease;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    }
    /* When map zoom is small (< 9.5), hide labels to prevent visual clutter */
    .map-compact-labels .map-marker-label {
      display: none !important;
    }
    /* Hover on low zoom reveals the label cleanly */
    .map-compact-labels .map-marker-root:hover .map-marker-label {
      display: block !important;
      position: absolute;
      top: 100%;
      left: 50%;
      transform: translateX(-50%);
      margin-top: 4px;
      z-index: 999;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25) !important;
    }
    .map-marker-root:hover {
      z-index: 500 !important;
    }
    .map-marker-root:hover .vehicle-truck-icon {
      transform: scale(1.15);
    }
    .map-marker-root:hover .hub-pin-icon {
      transform: scale(1.12);
    }
  `;
  document.head.appendChild(styleEl);
};

/**
 * Crisp SVG Warehouse MapPin for Hubs.
 * Direct vector rendering ensures sharpness across all zoom levels and retina displays.
 * Compact size (24x28) keeps the map clean while maintaining clear visibility.
 * Supports customizable primary pin color (default purple #722ed1).
 */
export const createHubPinSvg = (color = '#722ed1'): string => `
<svg width="24" height="28" viewBox="0 0 24 28" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="hub-shadow" x="-20%" y="-10%" width="140%" height="130%" filterUnits="userSpaceOnUse">
      <feDropShadow dx="0" dy="1.5" stdDeviation="1.8" flood-color="#000000" flood-opacity="0.25"/>
    </filter>
  </defs>
  <!-- MapPin teardrop pointing to bottom center (12, 27) -->
  <path d="M12 27C12 27 22 17.5 22 11C22 5.48 17.52 1 12 1C6.48 1 2 5.48 2 11C2 17.5 12 27 12 27Z"
        fill="${color}" stroke="#ffffff" stroke-width="1.6" filter="url(#hub-shadow)"/>
  <!-- Warehouse Symbol inside Pin -->
  <path d="M6 10.5L12 6.5L18 10.5V16C18 16.55 17.55 17 17 17H7C6.45 17 6 16.55 6 16V10.5Z"
        fill="#ffffff" fill-opacity="0.2" stroke="#ffffff" stroke-width="1.3" stroke-linejoin="round"/>
  <!-- Warehouse Garage Door -->
  <path d="M9 17V12H15V17" stroke="#ffffff" stroke-width="1.2" stroke-linejoin="round"/>
  <line x1="9" y1="14.5" x2="15" y2="14.5" stroke="#ffffff" stroke-width="1" stroke-linecap="round"/>
</svg>
`;

export const HUB_PIN_SVG = createHubPinSvg('#722ed1');

/**
 * Crisp SVG Delivery / Cargo Truck (Xe vận tải) viewed profile / 3/4 perspective.
 * Highly recognizable transport truck with distinct cab, windshield, headlights,
 * large cargo container box with ribbed lines, and wheels.
 * Rendered directly without circular badge background.
 * Primary color is controlled via the `color` prop (#1677ff, #52c41a, #faad14, etc.).
 */
export const createTruckSvg = (color = '#1677ff'): string => `
<svg width="34" height="26" viewBox="0 0 34 26" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="truck-shadow-${color.replace('#', '')}" x="-15%" y="-15%" width="130%" height="135%" filterUnits="userSpaceOnUse">
      <feDropShadow dx="0" dy="1.5" stdDeviation="1.8" flood-color="#000000" flood-opacity="0.32"/>
    </filter>
  </defs>
  <g filter="url(#truck-shadow-${color.replace('#', '')})">
    <!-- Cargo Box (Thùng xe vận tải) -->
    <rect x="1" y="2" width="20" height="15" rx="1.5" fill="${color}" stroke="#ffffff" stroke-width="1.4"/>
    <!-- Cargo ribs / panels -->
    <line x1="6" y1="3" x2="6" y2="16" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1"/>
    <line x1="11" y1="3" x2="11" y2="16" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1"/>
    <line x1="16" y1="3" x2="16" y2="16" stroke="#ffffff" stroke-opacity="0.45" stroke-width="1"/>
    
    <!-- Truck Cabin (Đầu xe vận tải) -->
    <path d="M21 7H27.5L31.5 12V17H21V7Z" fill="${color}" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/>
    
    <!-- Cabin Windshield / Window (Kính chắn gió) -->
    <path d="M23 8.5H27L30 12H23V8.5Z" fill="#ffffff" fill-opacity="0.88"/>
    
    <!-- Headlight (Đèn pha trước) -->
    <rect x="30.5" y="13.5" width="1.5" height="2" rx="0.5" fill="#fffb8f"/>
    
    <!-- Chassis / Undercarriage -->
    <rect x="2" y="17" width="28" height="2" fill="#262626"/>

    <!-- Wheels (Bánh xe trước & sau) -->
    <!-- Rear Wheel 1 -->
    <circle cx="6.5" cy="19.5" r="3.2" fill="#1f1f1f" stroke="#ffffff" stroke-width="1.2"/>
    <circle cx="6.5" cy="19.5" r="1.3" fill="#d9d9d9"/>
    <!-- Rear Wheel 2 -->
    <circle cx="13.5" cy="19.5" r="3.2" fill="#1f1f1f" stroke="#ffffff" stroke-width="1.2"/>
    <circle cx="13.5" cy="19.5" r="1.3" fill="#d9d9d9"/>
    <!-- Front Wheel -->
    <circle cx="26.5" cy="19.5" r="3.2" fill="#1f1f1f" stroke="#ffffff" stroke-width="1.2"/>
    <circle cx="26.5" cy="19.5" r="1.3" fill="#d9d9d9"/>
  </g>
</svg>
`;

export type HubMarkerHandle = {
  element: HTMLElement;
  labelEl: HTMLElement;
  update: (hub: Hub) => void;
};

/**
 * Creates DOM element for Hub Warehouse marker.
 */
export const createHubMarkerElement = (
  hub: Hub,
  customColor?: string,
): HubMarkerHandle => {
  injectGpsMarkerStyles();

  const pinColor = customColor || '#722ed1';
  const element = document.createElement('div');
  element.className = 'map-marker-root hub-marker-root';

  const iconEl = document.createElement('div');
  iconEl.className = 'hub-pin-icon';
  iconEl.style.transition = 'transform 0.2s ease';
  iconEl.style.lineHeight = '0';
  iconEl.innerHTML = createHubPinSvg(pinColor);

  const labelEl = document.createElement('span');
  labelEl.className = 'map-marker-label hub-marker-label';
  labelEl.textContent = hub.name;
  Object.assign(labelEl.style, {
    marginTop: '2px',
    padding: '1px 6px',
    borderRadius: '4px',
    background: 'rgba(255, 255, 255, 0.95)',
    color: pinColor === '#722ed1' ? '#391085' : '#262626',
    fontSize: '11px',
    fontWeight: '600',
    border: `1px solid ${pinColor}4d`,
    boxShadow: '0 1px 4px rgba(0, 0, 0, 0.2)',
  });

  element.appendChild(iconEl);
  element.appendChild(labelEl);
  element.title = `Kho / Hub: ${hub.name} (${hub.code})`;

  return {
    element,
    labelEl,
    update: (updatedHub: Hub) => {
      labelEl.textContent = updatedHub.name;
      element.title = `Kho / Hub: ${updatedHub.name} (${updatedHub.code})`;
    },
  };
};

/**
 * Creates styled Popup HTML for a Hub.
 * Requirement 6: Click Hub hiển thị Popup: tên kho, mã kho, địa chỉ.
 */
export const createHubPopupHtml = (hub: Hub): string => `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px; line-height: 1.5; min-width: 220px; padding: 2px;">
    <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; padding-bottom: 4px; border-bottom: 1px solid #f0f0f0;">
      <div style="display: flex; align-items: center; gap: 6px;">
        <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #722ed1;"></span>
        <strong style="color: #722ed1; font-size: 13px;">${escapeHtml(hub.name)}</strong>
      </div>
      <span style="background: #f9f0ff; color: #722ed1; border: 1px solid #d3adf7; font-size: 10px; padding: 0 5px; border-radius: 3px; font-weight: 600;">
        ${escapeHtml(hub.code)}
      </span>
    </div>
    <div style="color: #8c8c8c; font-size: 11px; margin-bottom: 2px;">Địa chỉ kho:</div>
    <div style="color: #262626; word-break: break-word; font-weight: 500;">
      ${escapeHtml(hub.address || 'Chưa cấu hình địa chỉ chi tiết')}
    </div>
  </div>
`;

export type VehicleMarkerHandle = {
  element: HTMLElement;
  truckIconWrapper: HTMLElement;
  labelEl: HTMLElement;
  update: (item: FleetPosition) => void;
};

/**
 * Creates DOM element for Fleet Vehicle marker with Truck icon (no background wrapper)
 * and license plate label below.
 */
export const createVehicleMarkerElement = (item: FleetPosition): VehicleMarkerHandle => {
  injectGpsMarkerStyles();

  const element = document.createElement('div');
  element.className = 'map-marker-root vehicle-marker-root';

  const stateColor = GPS_MARKER_COLORS[item.state] || GPS_MARKER_COLORS.MOVING;

  // Truck SVG wrapper - clean transport truck icon with no circular background wrapper
  const truckIconWrapper = document.createElement('div');
  truckIconWrapper.className = 'vehicle-truck-icon';
  Object.assign(truckIconWrapper.style, {
    width: '34px',
    height: '26px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    lineHeight: '0',
    transition: 'transform 0.2s ease, filter 0.3s ease',
    cursor: 'pointer',
  });
  truckIconWrapper.innerHTML = createTruckSvg(stateColor);

  // Signal lost styling
  if (item.state === 'SIGNAL_LOST') {
    truckIconWrapper.style.filter = 'grayscale(0.65) opacity(0.85)';
  }

  // License plate tag below the truck
  const plateText = item.vehicle?.plateNumber ?? item.tripNumber;
  const labelEl = document.createElement('span');
  labelEl.className = 'map-marker-label vehicle-marker-label';
  labelEl.textContent = plateText;
  Object.assign(labelEl.style, {
    marginTop: '2px',
    padding: '1px 5px',
    borderRadius: '4px',
    background: '#ffffff',
    color: '#1f1f1f',
    fontSize: '11px',
    fontWeight: '700',
    border: `1.5px solid ${stateColor}`,
    boxShadow: '0 1px 4px rgba(0, 0, 0, 0.25)',
  });

  element.appendChild(truckIconWrapper);
  element.appendChild(labelEl);
  element.title = `${plateText} (${FLEET_STATE_LABEL[item.state]})`;

  return {
    element,
    truckIconWrapper,
    labelEl,
    update: (updatedItem: FleetPosition) => {
      const updatedColor = GPS_MARKER_COLORS[updatedItem.state] || GPS_MARKER_COLORS.MOVING;

      // Update truck SVG with matching state color
      truckIconWrapper.innerHTML = createTruckSvg(updatedColor);
      if (updatedItem.state === 'SIGNAL_LOST') {
        truckIconWrapper.style.filter = 'grayscale(0.65) opacity(0.85)';
      } else {
        truckIconWrapper.style.filter = 'none';
      }

      // Update label and border
      const newPlateText = updatedItem.vehicle?.plateNumber ?? updatedItem.tripNumber;
      labelEl.textContent = newPlateText;
      labelEl.style.borderColor = updatedColor;
      element.title = `${newPlateText} (${FLEET_STATE_LABEL[updatedItem.state]})`;
    },
  };
};

/**
 * Creates styled Popup HTML for a Fleet Vehicle.
 * Requirement 7: Click xe hiển thị Popup: biển số, mã chuyến, tài xế, tốc độ, trạng thái GPS và thời gian cập nhật cuối.
 */
export const createVehiclePopupHtml = (item: FleetPosition): string => {
  const plate = item.vehicle?.plateNumber ?? 'Chưa gán xe';
  const speed =
    item.position?.speedKph !== null && item.position?.speedKph !== undefined
      ? `${item.position.speedKph} km/h`
      : '—';

  const heading = normalizeHeading(item.position?.headingDeg);
  const headingText =
    heading !== null ? `${Math.round(heading)}° (${headingToCardinal(heading)})` : null;

  const stateColor = GPS_MARKER_COLORS[item.state] || '#1677ff';
  const stateLabel = FLEET_STATE_LABEL[item.state] || item.state;

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px; line-height: 1.5; min-width: 230px; padding: 2px;">
      <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; padding-bottom: 4px; border-bottom: 1px solid #f0f0f0;">
        <strong style="font-size: 13px; color: #1f1f1f;">${escapeHtml(plate)}</strong>
        <span style="font-size: 10px; font-weight: 600; padding: 1px 6px; border-radius: 3px; background: ${stateColor}15; color: ${stateColor}; border: 1px solid ${stateColor}40;">
          ${escapeHtml(stateLabel)}
        </span>
      </div>
      <div style="display: grid; grid-template-columns: 85px 1fr; gap: 4px; font-size: 11px;">
        <span style="color: #8c8c8c;">Mã chuyến:</span>
        <span style="color: #262626; font-weight: 600;">${escapeHtml(item.tripNumber)}</span>

        <span style="color: #8c8c8c;">Tài xế:</span>
        <span style="color: #262626;">${escapeHtml(item.driver?.fullName ?? 'Chưa gán')}${item.driver?.accountEmail ? ` (${escapeHtml(item.driver.accountEmail)})` : ''}</span>

        <span style="color: #8c8c8c;">Tuyến đường:</span>
        <span style="color: #262626;">${item.route ? `${escapeHtml(item.route.code)} — ${escapeHtml(item.route.name)}` : item.originHub && item.destinationHub ? `${escapeHtml(item.originHub.name)} → ${escapeHtml(item.destinationHub.name)}` : item.currentHub ? `Đang ở kho ${escapeHtml(item.currentHub.name)}` : 'Chưa có chuyến đang hoạt động'}</span>

        <span style="color: #8c8c8c;">Tốc độ:</span>
        <span style="color: #262626; font-weight: 600;">${escapeHtml(speed)}</span>

        ${headingText ? `<span style="color: #8c8c8c;">Hướng di chuyển:</span><span style="color: #262626;">${escapeHtml(headingText)}</span>` : ''}

        <span style="color: #8c8c8c;">Vị trí cuối:</span>
        <span style="color: #262626;">${formatTime(item.position?.recordedAt)}</span>

        <span style="color: #8c8c8c;">Tín hiệu cuối:</span>
        <span style="color: #262626;">${formatTime(item.position?.lastContactAt ?? item.lastContactAt)}</span>
      </div>
    </div>
  `;
};
