import { describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { Prisma } from "@prisma/client";
import { ExportService } from "../../../src/modules/reports/services/export.service.js";
import { excelNumberFormat, excelWorkbook } from "../../../src/shared/utils/excel.js";

const D = (v: string) => new Prisma.Decimal(v);
const parcel = { trackingNumber: "PKG-1", shipmentId: "s1", status: "AT_HUB", description: "=1+1", weightKg: D("100.125"),
  volumeCbm: null, lengthCm: D("100"), widthCm: D("80"), heightCm: D("60"), currentHub: { name: "Kho A" }, assignedRoute: null,
  shipment: { trackingNumber: "SHP-1", originAddress: "Sài Gòn", destinationAddress: "Bangkok, Thái Lan", sender: { name: "Sender", phone: "0123" }, recipient: { name: "Receiver", phone: "+66123" } } };
async function read(buffer: Buffer) { const book = new ExcelJS.Workbook(); await book.xlsx.load(buffer as never); return book; }

describe("Excel exports", () => {
  it("formats integer weights without a trailing decimal separator", () => {
    expect(excelNumberFormat(106)).toBe("#,##0");
    expect(excelNumberFormat(0.48)).toBe("#,##0.00");
    expect(excelNumberFormat(106.125)).toBe("#,##0.000");
  });

  it("exports matching packages with exact totals and literal user text", async () => {
    const packages = vi.fn().mockResolvedValue([parcel, { ...parcel, trackingNumber: "PKG-2", volumeCbm: D("0.5") }]);
    const file = await new ExportService({ packages } as never).packages({ page: 1, pageSize: 25 }, "actor");
    const book = await read(file.buffer);
    expect(packages).toHaveBeenCalledWith({ page: 1, pageSize: 25 }, "actor");
    expect(book.getWorksheet("Kiện hàng")?.getCell("D2").value).toBe("=1+1");
    expect(book.getWorksheet("Kiện hàng")?.getCell("F2").value).toBe(0.48);
    expect(book.getWorksheet("Kiện hàng")?.getCell("C2").value).toBe("Đang ở kho");
    expect(book.getWorksheet("Kiện hàng")?.getCell("F2").numFmt).toBe("#,##0.00");
    expect(book.getWorksheet("Tổng hợp")?.getCell("B3").value).toBe(200.25);
    expect(book.getWorksheet("Tổng hợp")?.getCell("B4").value).toBe(0.98);
    expect(book.getWorksheet("Kiện hàng")?.views[0]?.state).toBe("frozen");
  });
  it("does not query or export financial data without billing permission", async () => {
    const charges = vi.fn();
    const trip = { tripNumber: "T1", status: "PLANNED", vehicle: { plateNumber: "51A", maxPayloadKg: D("8000") }, driver: { fullName: "Driver" }, originHub: { name: "A" }, destinationHub: { name: "B" }, route: { stops: [] }, departedAt: null, arrivedAt: null,
      packages: [{ package: parcel, status: "PLANNED", loadedAt: null, unloadedAt: null }] };
    const file = await new ExportService({ trip: vi.fn().mockResolvedValue(trip), charges } as never).trip("trip", "actor", false);
    const book = await read(file.buffer);
    expect(charges).not.toHaveBeenCalled();
    expect(book.worksheets.map((s) => s.name)).toEqual(["Tổng hợp", "Kiện trên chuyến", "Điểm trả hàng"]);
    expect(book.getWorksheet("Kiện trên chuyến")?.getCell("P2").value).toBe("Trong kế hoạch");
  });
  it("deduplicates shipment ids and separates currencies and payment collectors", async () => {
    const trip = { tripNumber: "T2", status: "DEPARTED", vehicle: null, driver: null, originHub: { name: "A" }, destinationHub: { name: "B" }, route: { stops: [] }, departedAt: null, arrivedAt: null,
      packages: [1, 2].map(() => ({ package: parcel, status: "LOADED", loadedAt: new Date(), unloadedAt: null })) };
    const charges = vi.fn().mockResolvedValue([{ shipment: { trackingNumber: "SHP-1" }, code: "F", currency: "VND", amount: D("100.25"), status: "PARTIALLY_PAID",
      payments: [{ amount: D("50.1"), method: "CASH", reference: "PAY1", paidAt: new Date(), metadata: { actorId: "u1" } }] }]);
    const file = await new ExportService({ trip: vi.fn().mockResolvedValue(trip), charges, collectors: vi.fn().mockResolvedValue([{ id: "u1", fullName: "Thu ngân A" }]) } as never).trip("trip", "actor", true);
    const book = await read(file.buffer);
    expect(charges).toHaveBeenCalledWith(["s1"]);
    expect(book.getWorksheet("Cước các đơn liên quan")?.getCell("F2").value).toBe(50.15);
    expect(book.getWorksheet("Thu cước")?.getCell("H2").value).toBe("Thu ngân A");
    expect(book.getWorksheet("Cước các đơn liên quan")?.rowCount).toBe(2);
  });
  it("leaves freight amounts blank for orders without charges", async () => {
    const trip = { tripNumber: "T3", status: "PLANNED", vehicle: null, driver: null, originHub: { name: "A" }, destinationHub: { name: "B" }, route: { stops: [] }, departedAt: null, arrivedAt: null,
      packages: [{ package: parcel, status: "PLANNED", loadedAt: null, unloadedAt: null }] };
    const file = await new ExportService({ trip: vi.fn().mockResolvedValue(trip), charges: vi.fn().mockResolvedValue([]), collectors: vi.fn().mockResolvedValue([]) } as never).trip("trip", "actor", true);
    const book = await read(file.buffer);
    const sheet = book.getWorksheet("Cước các đơn liên quan");
    const summary = book.getWorksheet("Tổng hợp");
    const labels = summary?.getColumn(1).values ?? [];
    expect(labels).not.toContain("Lưu ý");
    expect(labels).not.toContain("Cước phí chưa có dữ liệu");
    expect(labels).not.toContain("Phạm vi cước");
    expect(sheet?.getCell("A2").value).toBe("SHP-1");
    expect(sheet?.getCell("D2").value).toBeNull();
    expect(sheet?.getCell("E2").value).toBeNull();
    expect(sheet?.getCell("F2").formula).toContain("IF(COUNT");
    expect(book.getWorksheet("Thu cước")?.getCell("H2").value).toBeNull();
  });
  it("leaves missing goods descriptions empty without generating content", async () => {
    const file = await new ExportService({ packages: vi.fn().mockResolvedValue([{ ...parcel, description: null }]) } as never).packages({ page: 1, pageSize: 25 }, "actor");
    const book = await read(file.buffer);
    expect(book.getWorksheet("Kiện hàng")?.getCell("D1").value).toBe("Nội dung hàng hóa");
    expect(book.getWorksheet("Kiện hàng")?.getCell("D2").value).toBeNull();
  });
  it("handles empty exports as valid workbooks", async () => {
    const book = await read(await excelWorkbook([{ name: "Empty", headers: ["Mã"], rows: [] }]));
    expect(book.getWorksheet("Empty")?.rowCount).toBe(1);
  });
});
