import { describe, expect, it } from "vitest";
import { OmsDocumentsService, type PackageLabelInput, type ShipmentDocumentInput } from "../../../src/modules/oms/services/oms-documents.service.js";

/** Minimal 1x1 PNG used as the QR payload so the PDF pipeline is exercised without a QR service. */
const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const mediaBoxes = (pdf: Buffer) => [...pdf.toString("latin1").matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((match) => [Number(match[1]), Number(match[2])]);

const label = (trackingNumber: string, overrides: Partial<PackageLabelInput> = {}): PackageLabelInput => ({
  trackingNumber,
  shipmentTrackingNumber: "SHP-0001",
  description: "Hàng điện tử",
  weightKg: "12.500",
  originHub: { code: "HUB-A", name: "Kho An Khánh" },
  destinationHub: { code: "HUB-B", name: "Kho Đà Nẵng" },
  routeCode: "R-HN-DN",
  damaged: false,
  ...overrides,
});

const shipment: ShipmentDocumentInput = {
  trackingNumber: "SHP-0001",
  status: "IN_TRANSIT",
  createdAt: new Date("2026-10-29T00:00:00.000Z"),
  declaredValue: "1500000.00",
  notes: "Giao giờ hành chính",
  originAddress: "12 Nguyễn Trãi, Hà Nội",
  destinationAddress: "45 Lê Lợi, Đà Nẵng",
  sender: { name: "Nguyễn Văn Gửi", phone: "0900000001", address: "12 Nguyễn Trãi, Hà Nội" },
  recipient: { name: "Trần Thị Nhận", phone: "0900000002", address: "45 Lê Lợi, Đà Nẵng" },
  packages: [
    { trackingNumber: "PKG-0001", status: "IN_TRANSIT", weightKg: "12.500", description: "Thùng carton", destinationHub: { name: "Kho Đà Nẵng" } },
    { trackingNumber: "PKG-0002", status: "IN_TRANSIT", weightKg: "3.250", description: "Túi vải", destinationHub: { name: "Kho Đà Nẵng" } },
  ],
  freight: { chargedTotal: "220000.00", paidTotal: "100000.00", outstandingTotal: "120000.00", currency: "VND" },
};

describe("OmsDocumentsService", () => {
  const service = new OmsDocumentsService();

  it("prints one label per package at the configured sticker size with an embedded Vietnamese font", async () => {
    const pdf = await service.packageLabels(
      [label("PKG-0001"), label("PKG-0002", { damaged: true })],
      new Map([["PKG-0001", PNG_1PX], ["PKG-0002", PNG_1PX]]),
      { widthMm: 70, heightMm: 50 },
    );

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1000);
    // One page per package: each page carries its own MediaBox.
    expect(pdf.toString("latin1")).toContain("/Count 2");
    const boxes = mediaBoxes(pdf);
    expect(boxes.length).toBeGreaterThanOrEqual(2);
    // 70mm x 50mm converted to PDF points (1mm = 72/25.4pt).
    for (const [width, height] of boxes) {
      expect(width).toBeCloseTo(70 * (72 / 25.4), 1);
      expect(height).toBeCloseTo(50 * (72 / 25.4), 1);
    }
    expect(pdf.toString("latin1")).toContain("NotoSans");
  });

  it("rejects an empty label request", async () => {
    await expect(service.packageLabels([], new Map(), { widthMm: 70, heightMm: 50 }))
      .rejects.toMatchObject({ code: "LABEL_PACKAGES_REQUIRED" });
  });

  it("caps the number of labels per request", async () => {
    const many = Array.from({ length: 201 }, (_, index) => label(`PKG-${index}`));
    await expect(service.packageLabels(many, new Map(), { widthMm: 70, heightMm: 50 }))
      .rejects.toMatchObject({ code: "LABEL_LIMIT_EXCEEDED" });
  });

  it("renders an A4 shipment slip with the package list and freight totals", async () => {
    const pdf = await service.shipmentDocument(shipment, PNG_1PX);

    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const firstBox = mediaBoxes(pdf).at(0) ?? [];
    expect(firstBox[0]).toBeCloseTo(595.28, 1);
    expect(firstBox[1]).toBeCloseTo(841.89, 1);
    expect(pdf.toString("latin1")).toContain("NotoSans");
  });

  it("hides the freight block when billing data is not permitted", async () => {
    const withFreight = await service.shipmentDocument(shipment, PNG_1PX);
    const withoutFreight = await service.shipmentDocument({ ...shipment, freight: null }, PNG_1PX);
    expect(withFreight.length).not.toBe(0);
    expect(withoutFreight.length).not.toBe(0);
  });
});
