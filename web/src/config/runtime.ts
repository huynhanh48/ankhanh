function normalizeBaseUrl(value: string): string {
  return value.replace(/\/+$/, '');
}

const text = (value: unknown): string => String(value || '').trim();

const brand = {
  displayName: text(process.env.NEXT_PUBLIC_BRAND_NAME) || 'AN KHÁNH LOGISTICS',
  legalName: text(process.env.NEXT_PUBLIC_LEGAL_NAME) || 'Công ty Cổ phần Vận tải An Khánh',
  taxCode: text(process.env.NEXT_PUBLIC_TAX_CODE) || '0109876543',
  hotline: text(process.env.NEXT_PUBLIC_HOTLINE) || '1900 6868',
  contactEmail: text(process.env.NEXT_PUBLIC_CONTACT_EMAIL) || 'contact@ankhanhlogistics.vn',
  dispatchEmail: text(process.env.NEXT_PUBLIC_DISPATCH_EMAIL) || 'dispatch@ankhanhlogistics.vn',
  headquarters: text(process.env.NEXT_PUBLIC_HEADQUARTERS) || 'Số 1 Đại lộ Thăng Long, Mễ Trì, Nam Từ Liêm, Hà Nội',
  businessHours: text(process.env.NEXT_PUBLIC_BUSINESS_HOURS) || 'Thứ 2 - Thứ 7, 07:30 - 18:30',
  logoUrl: text(process.env.NEXT_PUBLIC_LOGO_URL),
};

export const runtimeConfig = {
  apiBaseUrl: normalizeBaseUrl(text(process.env.NEXT_PUBLIC_API_BASE_URL)),
  adminPortalUrl: text(process.env.NEXT_PUBLIC_ADMIN_PORTAL_URL),
  brand,
};
