import type {
  PublicInquiryInput,
  PublicInquiryItem,
} from '@/services/ankhanh/api';
// Decode the structured prefix persisted by the public inquiry API; preserve free-form notes.
export function inquiryFormValues(item: PublicInquiryItem): PublicInquiryInput {
  const lines = (item.notes || '').split('\n');
  const volume = lines[0]?.match(/^Số khối: (\d+(?:\.\d+)?) m³$/);
  if (volume) lines.shift();
  const count = lines[0]?.match(/^Số kiện: (\d+)$/);
  if (count) lines.shift();
  return {
    type: item.type,
    contactName: item.contactName,
    phone: item.phone,
    email: item.email || undefined,
    companyName: item.companyName || undefined,
    serviceType: item.serviceType || undefined,
    origin: item.origin || undefined,
    destination: item.destination || undefined,
    weightKg: item.weightKg || undefined,
    volumeCbm: volume?.[1],
    packageCount: count ? Number(count[1]) : undefined,
    notes: lines.join('\n'),
  };
}
