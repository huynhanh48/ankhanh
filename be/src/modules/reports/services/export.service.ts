import { packageStatusLabel, tripStatusLabel, tripPackageStatusLabel, paymentStatusLabel, paymentMethodLabel } from "../../../shared/utils/status-labels.js";
import { Prisma } from "@prisma/client";
import { excelDecimal, excelWorkbook, type ExcelCell, type ExcelSheet } from "../../../shared/utils/excel.js";
import { packageVolumeCbm } from "../../../shared/utils/package-volume.js";
import type { PackageExportQuery } from "../dtos/reports.dto.js";
import { ExportRepository, type ExportPackage } from "../repositories/export.repository.js";

const headers = ["Mã kiện", "Mã đơn", "Trạng thái kiện", "Nội dung hàng hóa", "Khối lượng (kg)", "Thể tích (m³)", "Người gửi", "Điện thoại gửi", "Người nhận", "Điện thoại nhận", "Điểm lấy hàng", "Điểm trả hàng", "Kho hiện tại", "Tuyến cố định", "Kho trung gian theo tuyến"];
const parcelRow = (p: ExportPackage): ExcelCell[] => [p.trackingNumber, p.shipment.trackingNumber, packageStatusLabel(p.status), p.description,
  excelDecimal(p.weightKg), excelDecimal(packageVolumeCbm(p)), p.shipment.sender.name, p.shipment.sender.phone,
  p.shipment.recipient.name, p.shipment.recipient.phone, p.shipment.originAddress, p.shipment.destinationAddress,
  p.currentHub?.name ?? null, p.assignedRoute?.code ?? null, p.assignedRoute?.stops.map((stop) => stop.hub.name).join(" → ") ?? null];
const totals = (parcels: ExportPackage[]) => ({
  count: parcels.length,
  weight: parcels.every((p) => p.weightKg != null) ? parcels.reduce((sum, p) => sum.add(p.weightKg!), new Prisma.Decimal(0)) : null,
  volume: parcels.every((p) => packageVolumeCbm(p) != null) ? parcels.reduce((sum, p) => sum.add(packageVolumeCbm(p)!), new Prisma.Decimal(0)) : null,
  missingWeight: parcels.filter((p) => p.weightKg == null).length,
  missingVolume: parcels.filter((p) => packageVolumeCbm(p) == null).length,
});
const totalRows = (label: string, parcels: ExportPackage[]): ExcelCell[][] => {
  const t = totals(parcels);
  return [[`${label}: số kiện`, t.count], [`${label}: kg`, excelDecimal(t.weight)], [`${label}: m³`, excelDecimal(t.volume)],
    [`${label}: kiện thiếu kg`, t.missingWeight], [`${label}: kiện thiếu m³`, t.missingVolume]];
};

export class ExportService {
  constructor(private readonly repository: ExportRepository) {}
  async packages(query: PackageExportQuery, actorId: string) {
    const parcels = await this.repository.packages(query, actorId);
    return { filename: "kien-hang.xlsx", buffer: await excelWorkbook([
      { name: "Tổng hợp", headers: ["Chỉ tiêu", "Giá trị"], rows: totalRows("Danh sách lọc", parcels) },
      { name: "Kiện hàng", headers, rows: parcels.map(parcelRow) },
    ]) };
  }

  async trip(id: string, actorId: string, includeFinance: boolean) {
    const trip = await this.repository.trip(id, actorId);
    const planned = trip.packages.map((item) => item.package);
    const carried = trip.packages.filter((item) => item.loadedAt != null).map((item) => item.package);
    const sheets: ExcelSheet[] = [
      { name: "Tổng hợp", headers: ["Chỉ tiêu", "Giá trị"], rows: [
        ["Mã chuyến", trip.tripNumber], ["Trạng thái", tripStatusLabel(trip.status)], ["Xe", trip.vehicle?.plateNumber ?? null],
        ["Tải trọng tối đa (kg)", excelDecimal(trip.vehicle?.maxPayloadKg)], ["Tài xế", trip.driver?.fullName ?? null],
        ["Kho đi", trip.originHub.name], ["Kho đến", trip.destinationHub.name],
        ["Lộ trình kế hoạch", [trip.originHub.name, ...trip.route.stops.map((s) => s.hub.name), trip.destinationHub.name].join(" → ")],
        ["Xuất chuyến", trip.departedAt], ["Đến nơi", trip.arrivedAt],
        ...totalRows("Trong kế hoạch", planned), ...totalRows("Đã quét lên xe (kể cả đã dỡ)", carried),
      ] },
      { name: "Kiện trên chuyến", headers: [...headers, "Trạng thái trên chuyến", "Quét lên xe", "Quét dỡ"],
        rows: trip.packages.map((item) => [...parcelRow(item.package), tripPackageStatusLabel(item.status), item.loadedAt, item.unloadedAt]) },
    ];
    const deliveries = new Map<string, ExportPackage[]>();
    for (const parcel of planned) {
      const address = parcel.shipment.destinationAddress;
      deliveries.set(address, [...(deliveries.get(address) ?? []), parcel]);
    }
    sheets.push({ name: "Điểm trả hàng", headers: ["Địa chỉ giao", "Số kiện kế hoạch", "Tổng kg", "Tổng m³", "Mã đơn"],
      rows: [...deliveries].map(([address, parcels]): ExcelCell[] => {
        const t = totals(parcels);
        return [address, t.count, excelDecimal(t.weight), excelDecimal(t.volume), [...new Set(parcels.map((p) => p.shipment.trackingNumber))].join(", ")];
      }) });
    if (includeFinance) {
      const ids = [...new Set(planned.map((p) => p.shipmentId))];
      const charges = await this.repository.charges(ids);
      const collectorIds = charges.flatMap((c) => c.payments.flatMap((p) => {
        const data = p.metadata;
        return data && typeof data === "object" && !Array.isArray(data) && typeof data.actorId === "string" ? [data.actorId] : [];
      }));
      const collectors = new Map((await this.repository.collectors([...new Set(collectorIds)])).map((u) => [u.id, u.fullName]));
      const currencies = new Map<string, { charged: Prisma.Decimal; paid: Prisma.Decimal }>();
      const chargeRows = charges.map((charge): ExcelCell[] => {
        const paid = charge.payments.reduce((sum, p) => sum.add(p.amount), new Prisma.Decimal(0));
        const sum = currencies.get(charge.currency) ?? { charged: new Prisma.Decimal(0), paid: new Prisma.Decimal(0) };
        sum.charged = sum.charged.add(charge.amount); sum.paid = sum.paid.add(paid); currencies.set(charge.currency, sum);
        return [charge.shipment.trackingNumber, charge.code, charge.currency, excelDecimal(charge.amount), excelDecimal(paid), excelDecimal(charge.amount.sub(paid)), paymentStatusLabel(charge.status)];
      });
      const covered = new Set(charges.map((charge) => charge.shipment.trackingNumber));
      const shipments = new Map(planned.map((p) => [p.shipment.trackingNumber, p.shipment]));
      for (const [trackingNumber] of shipments) {
        if (!covered.has(trackingNumber)) {
          const row = chargeRows.length + 2;
          chargeRows.push([trackingNumber, null, "VND", null, null, { formula: `IF(COUNT(D${row}:E${row})=0,"",N(D${row})-N(E${row}))`, result: "" }, null]);
        }
      }
      sheets.push({ name: "Cước các đơn liên quan", headers: ["Mã đơn", "Mã cước", "Tiền tệ", "Cước", "Đã thu", "Còn nợ", "Trạng thái"], rows: chargeRows });
      sheets.push({ name: "Thu cước", headers: ["Mã đơn", "Mã cước", "Tiền tệ", "Số tiền thu", "Ngày thu", "Phương thức", "Tham chiếu", "Người ghi nhận thu cước"],
        rows: charges.flatMap((c) => c.payments.map((p): ExcelCell[] => {
          const data = p.metadata;
          const actor = data && typeof data === "object" && !Array.isArray(data) && typeof data.actorId === "string" ? data.actorId : null;
          return [c.shipment.trackingNumber, c.code, c.currency, excelDecimal(p.amount), p.paidAt, paymentMethodLabel(p.method), p.reference, actor ? collectors.get(actor) ?? "Không xác định" : "Chưa ghi nhận"];
        })) });
      if (charges.length === 0 && chargeRows.length) {
        const last = chargeRows.length + 1;
        const sheet = "'Cước các đơn liên quan'";
        for (const [label, column] of [["Tổng cước (VND)", "D"], ["Đã thu (VND)", "E"], ["Còn nợ (VND)", "F"]] as const) {
          sheets[0]!.rows.push([label, { formula: `IF(COUNT(${sheet}!${column}2:${column}${last})=0,"",SUMIF(${sheet}!C2:C${last},"VND",${sheet}!${column}2:${column}${last}))`, result: "" }]);
        }
      }
      for (const [currency, sum] of currencies) sheets[0]!.rows.push(
        [`Cước các đơn liên quan (${currency})`, excelDecimal(sum.charged)], [`Đã thu các đơn liên quan (${currency})`, excelDecimal(sum.paid)], [`Còn nợ các đơn liên quan (${currency})`, excelDecimal(sum.charged.sub(sum.paid))]);
      if (charges.length === 0) {
        const payments = sheets.find((sheet) => sheet.name === "Thu cước");
        if (payments) payments.rows = [...shipments.keys()].map((trackingNumber) => [trackingNumber, null, "VND", null, null, null, null, null]);
      }
    }
    return { filename: `bang-ke-${trip.tripNumber.replace(/[^a-zA-Z0-9-]/g, "_")}.xlsx`, buffer: await excelWorkbook(sheets) };
  }
}
