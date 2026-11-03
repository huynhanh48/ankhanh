import PDFDocument from "pdfkit";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { AppError } from "../../../shared/errors/app-error.js";

export type PackageLabelInput = {
  trackingNumber: string;
  shipmentTrackingNumber: string;
  description?: string | null;
  weightKg?: string | null;
  originHub?: { code: string; name: string } | null;
  destinationHub?: { code: string; name: string } | null;
  routeCode?: string | null;
  damaged?: boolean;
};

export type PackageLabelOptions = {
  widthMm: number;
  heightMm: number;
};

export type ShipmentDocumentInput = {
  trackingNumber: string;
  status: string;
  createdAt: Date;
  declaredValue: string;
  notes?: string | null;
  originAddress: string;
  destinationAddress: string;
  sender: { name: string; phone: string; address?: string | null };
  recipient: { name: string; phone: string; address?: string | null };
  packages: Array<{ trackingNumber: string; status: string; weightKg?: string | null; description?: string | null; destinationHub?: { name: string } | null }>;
  freight?: { chargedTotal: string; paidTotal: string; outstandingTotal: string; currency: string } | null;
};

const FONT_DIR = join(process.cwd(), "data", "fonts");
const MM_TO_PT = 72 / 25.4;
const MAX_LABELS_PER_REQUEST = 200;
const ELLIPSIS = "…";

/** pdfkit wraps overflowing cells onto a new line, so cell text is clipped before it is drawn. */
const truncate = (value: string, maxChars: number): string =>
  value.length > maxChars ? `${value.slice(0, Math.max(1, Math.floor(maxChars) - 1))}${ELLIPSIS}` : value;

/** Noto Sans is bundled so Vietnamese diacritics render in the PDF instead of CMYK fallback glyphs. */
const fontPath = (file: string) => {
  const path = join(FONT_DIR, file);
  if (!existsSync(path)) throw new AppError("PDF font asset is missing", 500, "PDF_FONT_MISSING");
  return path;
};

const registerFonts = (doc: PDFKit.PDFDocument) => {
  doc.registerFont("body", fontPath("NotoSans-Regular.ttf"));
  doc.registerFont("bold", fontPath("NotoSans-Bold.ttf"));
  doc.font("body");
};

const money = (value: string | number, currency: string) => `${Number(value).toLocaleString("vi-VN")} ${currency}`;

export class OmsDocumentsService {
  /** One page per package label, sized from the configurable sticker dimensions. */
  async packageLabels(labels: PackageLabelInput[], qrByPackage: Map<string, Buffer>, options: PackageLabelOptions): Promise<Buffer> {
    if (!labels.length) throw new AppError("At least one package is required", 400, "LABEL_PACKAGES_REQUIRED");
    if (labels.length > MAX_LABELS_PER_REQUEST) throw new AppError(`At most ${MAX_LABELS_PER_REQUEST} labels per request`, 400, "LABEL_LIMIT_EXCEEDED");
    const width = options.widthMm * MM_TO_PT;
    const height = options.heightMm * MM_TO_PT;
    return this.render({ size: [width, height], margin: 0 }, (doc) => {
      registerFonts(doc);
      labels.forEach((label, index) => {
        if (index > 0) doc.addPage({ size: [width, height], margin: 0 });
        const padding = 8;
        const headerSize = Math.max(8, Math.min(11, width * 0.055));
        const qrSize = Math.min(width - padding * 2, height * 0.34);
        doc.font("bold").fontSize(headerSize).text(truncate(label.trackingNumber, (width - padding * 2) / (headerSize * 0.55)), padding, padding, {
          width: width - padding * 2, align: "center",
        });
        const qr = qrByPackage.get(label.trackingNumber);
        if (qr) doc.image(qr, (width - qrSize) / 2, padding + headerSize + 3, { width: qrSize, height: qrSize });

        const lines: Array<{ text: string; alert?: boolean }> = [
          { text: `Đơn: ${label.shipmentTrackingNumber}` },
          { text: `Đi: ${label.originHub?.name ?? "—"}` },
          { text: `Đến: ${label.destinationHub?.name ?? "—"}` },
          { text: `KL: ${label.weightKg ?? "—"} kg` },
        ];
        if (label.routeCode) lines.push({ text: `Tuyến: ${label.routeCode}` });
        if (label.description) lines.push({ text: `Hàng: ${label.description}` });
        if (label.damaged) lines.push({ text: "HƯ HỎNG — KIỂM TRA", alert: true });

        // Absolute, fitted line boxes keep every label on its own page instead of flowing to a new one.
        const startY = padding + headerSize + 3 + qrSize + 3;
        const lineHeight = Math.max(6, Math.min(11, (height - padding - startY) / lines.length));
        lines.forEach((line, lineIndex) => {
          const y = startY + lineIndex * lineHeight;
          const fontSize = Math.max(5.5, lineHeight - 2.5);
          doc.font(line.alert ? "bold" : "body").fontSize(fontSize);
          if (line.alert) doc.fillColor("#b91c1c");
          doc.text(truncate(line.text, (width - padding * 2) / (fontSize * 0.55)), padding, y, {
            width: width - padding * 2,
            align: line.alert ? "center" : "left",
          });
          if (line.alert) doc.fillColor("#111827");
        });
      });
    });
  }

  /** A4 shipment slip with package list and freight summary. */
  async shipmentDocument(input: ShipmentDocumentInput, qr: Buffer): Promise<Buffer> {
    return this.render({ size: "A4", margin: 40 }, (doc) => {
      registerFonts(doc);
      doc.font("bold").fontSize(18).text("PHIẾU VẬN CHUYỂN", { align: "center" });
      doc.moveDown(0.2);
      doc.font("body").fontSize(9).fillColor("#4b5563").text("An Khánh Logistics", { align: "center" });
      doc.fillColor("#111827");
      doc.moveDown(0.8);

      const qrSize = 96;
      const top = doc.y;
      doc.image(qr, 455, top, { width: qrSize, height: qrSize });
      doc.font("bold").fontSize(13).text(input.trackingNumber);
      doc.font("body").fontSize(10).text(`Mã đơn: ${input.trackingNumber}`);
      doc.text(`Ngày tạo: ${input.createdAt.toLocaleDateString("vi-VN")}`);
      doc.text(`Trạng thái: ${input.status}`);
      doc.y = Math.max(doc.y, top + qrSize) + 10;

      doc.font("bold").fontSize(11).text("Người gửi");
      doc.font("body").fontSize(10);
      doc.text(`${input.sender.name} · ${input.sender.phone}`);
      doc.text(input.sender.address || input.originAddress, { width: 400 });
      doc.moveDown(0.5);
      doc.font("bold").fontSize(11).text("Người nhận");
      doc.font("body").fontSize(10);
      doc.text(`${input.recipient.name} · ${input.recipient.phone}`);
      doc.text(input.recipient.address || input.destinationAddress, { width: 400 });
      doc.moveDown(0.8);

      doc.font("bold").fontSize(11).text(`Danh sách kiện (${input.packages.length})`);
      doc.font("body").fontSize(9);
      const rows = input.packages.map((parcel, index) => [
        String(index + 1),
        parcel.trackingNumber,
        parcel.weightKg ? `${parcel.weightKg} kg` : "—",
        parcel.destinationHub?.name ?? "—",
        parcel.description ?? "—",
      ]);
      doc.moveDown(0.2);
      this.table(doc, ["#", "Mã kiện", "KL", "Kho đến", "Mô tả"], rows);

      if (input.freight) {
        doc.moveDown(0.8);
        doc.font("bold").fontSize(11).text("Cước phí");
        doc.font("body").fontSize(10);
        doc.text(`Tổng cước: ${money(input.freight.chargedTotal, input.freight.currency)}`);
        doc.text(`Đã thu: ${money(input.freight.paidTotal, input.freight.currency)}`);
        doc.text(`Còn lại: ${money(input.freight.outstandingTotal, input.freight.currency)}`);
      } else {
        doc.moveDown(0.8);
        doc.font("body").fontSize(9).fillColor("#6b7280").text("Thông tin cước phí không hiển thị cho tài khoản này.").fillColor("#111827");
      }

      if (input.notes) {
        doc.moveDown(0.6);
        doc.font("body").fontSize(9).text(`Ghi chú: ${input.notes}`, { width: 480 });
      }

      doc.moveDown(1);
      doc.font("body").fontSize(8).fillColor("#6b7280")
        .text("QR trên phiếu mở trang tra cứu công khai, không chứa thông tin đăng nhập.", { width: 480 })
        .text(`Giá trị hàng hóa khai báo: ${money(input.declaredValue, "VND")}`, { width: 480 });
    });
  }

  private table(doc: PDFKit.PDFDocument, header: string[], rows: string[][]): void {
    const columns = [24, 120, 60, 130, 181];
    const startX = doc.page.margins.left;
    let y = doc.y + 4;
    const printRow = (cells: string[], bold: boolean) => {
      let x = startX;
      doc.font(bold ? "bold" : "body").fontSize(9);
      cells.forEach((cell, index) => {
        const columnWidth = (columns[index] ?? 60) - 4;
        doc.text(truncate(cell, columnWidth / (9 * 0.55)), x + 2, y + 4, { width: columnWidth });
        x += columns[index] ?? 60;
      });
      y += 20;
      doc.lineWidth(0.5).moveTo(startX, y - 3).lineTo(startX + 515, y - 3).strokeColor(bold ? "#9ca3af" : "#e5e7eb").stroke();
    };
    printRow(header, true);
    rows.forEach((row) => printRow(row, false));
    doc.y = y;
  }

  private async render(options: PDFKit.PDFDocumentOptions, draw: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
    const doc = new PDFDocument({ ...options, autoFirstPage: false, compress: true });
    const chunks: Buffer[] = [];
    const done = new Promise<Buffer>((resolve, reject) => {
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
    });
    doc.addPage(options);
    draw(doc);
    doc.end();
    return done;
  }
}
