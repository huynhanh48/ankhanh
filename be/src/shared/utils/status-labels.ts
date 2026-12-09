/** Workbook labels are Vietnamese; stored/API status codes remain unchanged. */
const packageLabels: Record<string, string> = {
  CREATED: "Mới tạo", RECEIVED: "Đã nhận tại kho", AT_HUB: "Đang ở kho", IN_TRANSIT: "Đang vận chuyển",
  OUT_FOR_DELIVERY: "Đang giao hàng", DELIVERED: "Đã giao hàng", RETURNED: "Đã hoàn trả", LOST: "Thất lạc",
  DAMAGED: "Hư hỏng", CANCELLED: "Đã hủy",
};
const tripLabels: Record<string, string> = {
  DRAFT: "Bản nháp", PLANNED: "Đã lập kế hoạch", LOADING: "Đang xếp hàng", DEPARTED: "Đã xuất chuyến",
  ARRIVED: "Đã đến kho đích", CLOSED: "Đã hoàn tất", CANCELLED: "Đã hủy",
};
const tripPackageLabels: Record<string, string> = { PLANNED: "Trong kế hoạch", LOADED: "Đã xếp lên xe", UNLOADED: "Đã dỡ khỏi xe" };
const paymentLabels: Record<string, string> = { PENDING: "Chưa thanh toán", PARTIALLY_PAID: "Thanh toán một phần", PAID: "Đã thanh toán", VOID: "Đã hủy", REFUNDED: "Đã hoàn tiền" };
const paymentMethods: Record<string, string> = { CASH: "Tiền mặt", BANK_TRANSFER: "Chuyển khoản", CARD: "Thẻ" };
export const packageStatusLabel = (code: string) => packageLabels[code] ?? code;
export const tripStatusLabel = (code: string) => tripLabels[code] ?? code;
export const tripPackageStatusLabel = (code: string) => tripPackageLabels[code] ?? code;
export const paymentStatusLabel = (code: string) => paymentLabels[code] ?? code;
export const paymentMethodLabel = (code: string) => paymentMethods[code] ?? code;
