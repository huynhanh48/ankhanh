export type ToolTab = 'tracking' | 'quote' | 'consulting';

export type PublicInquiryType = 'QUOTE' | 'CONSULTATION' | 'CONTACT';

export interface PublicInquiryInput {
  type: PublicInquiryType;
  contactName: string;
  phone: string;
  email?: string;
  companyName?: string;
  serviceType?: string;
  origin?: string;
  destination?: string;
  weightKg?: string;
  volumeCbm?: string;
  packageCount?: number;
  notes?: string;
}

export interface PublicInquiryResult {
  requestId: string;
  message: string;
}

export interface ProvinceItem {
  code: string;
  name: string;
  divisionType?: string;
  wardCount?: number;
}

export interface TrackingResult {
  trackingCode: string;
  status: string;
  statusLabel?: string;
  serviceType: string;
  serviceName?: string;
  currentLocation?: string;
  activeLeg?: {
    from: string;
    to: string;
    status: string;
  } | null;
  livePosition?: {
    latitude: number;
    longitude: number;
    updatedAt: string;
    isStale: boolean;
    accuracyMeters?: number;
  } | null;
  billOfLading?: string;
  containerNo?: string;
  sealNo?: string;
  vesselName?: string;
  origin: {
    hubName?: string;
    portCode?: string;
    portName?: string;
    country?: string;
    province?: string;
    departureActual?: string;
  };
  destination: {
    hubName?: string;
    portCode?: string;
    portName?: string;
    country?: string;
    province?: string;
    arrivalEstimated?: string;
  };
  cargoDetails?: {
    commodity?: string;
    grossWeightKg?: number;
    volumeCbm?: string | number | null;
    packageCount?: number;
  };
  milestones: Array<{
    id?: string;
    title: string;
    location?: string;
    locationName?: string;
    timestamp: string;
    status?: string;
    description?: string;
  }>;
  totalAmount?: number;
  totalWeightKg?: number;
  totalVolumeCbm?: number;
  senderName?: string;
  receiverName?: string;
}
