import ExcelJS from "exceljs";
import { Prisma } from "@prisma/client";

export type ExcelCell = string | number | Date | ExcelJS.CellFormulaValue | null;
export type ExcelSheet = { name: string; headers: string[]; rows: ExcelCell[][] };

/** Conversion is only for Excel display. Business arithmetic stays in Decimal. */
export function excelDecimal(value: Prisma.Decimal | null | undefined): ExcelCell {
  if (value == null) return null;
  const text = value.toString();
  return text.replace(/[-.]/g, "").length > 15 ? text : Number(text);
}

export function excelNumberFormat(value: number): string {
  const scale = new Prisma.Decimal(value).decimalPlaces();
  return scale === 0 ? "#,##0" : `#,##0.${"0".repeat(scale)}`;
}

export async function excelWorkbook(sheets: ExcelSheet[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "An Khánh Logistics";
  workbook.created = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;
  for (const input of sheets) {
    const sheet = workbook.addWorksheet(input.name, { views: [{ state: "frozen", ySplit: 1, xSplit: input.headers.length > 2 ? 2 : 0, topLeftCell: input.headers.length > 2 ? "C2" : "A2", activeCell: "A1", showGridLines: false }],
      pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "1:1" } });
    sheet.addRow(input.headers);
    input.rows.forEach((row) => sheet.addRow(row));
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: Math.max(1, sheet.rowCount), column: input.headers.length } };
    sheet.headerFooter.oddFooter = "&LAn Khánh Logistics&CTrang &P / &N";
    sheet.getRow(1).height = 42;
    sheet.getRow(1).eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF075C48" } };
      cell.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    });
    sheet.columns.forEach((column, index) => {
      const lengths = input.rows.slice(0, 100).map((row) => typeof row[index] === "string" ? String(row[index]).length : 0);
      column.width = Math.min(55, Math.max(16, input.headers[index]?.length ?? 16, ...lengths));
      if (input.name === "Tổng hợp") column.width = index === 0 ? 48 : 90;
      else if (input.headers[index]?.startsWith("Mã ")) column.width = Math.max(column.width, 28);
      else if (input.headers[index]?.includes("Trạng thái")) column.width = Math.max(column.width, 26);
      column.eachCell?.({ includeEmpty: false }, (cell, row) => {
        cell.alignment = { vertical: row === 1 ? "middle" : "top", horizontal: row === 1 ? "center" : undefined, wrapText: true };
        if (row > 1) cell.font = { name: "Arial", size: 10 };
        if (typeof cell.value === "number") {
          cell.numFmt = excelNumberFormat(cell.value);
          cell.alignment = { vertical: "top", horizontal: "right", wrapText: false };
        }
        if (row > 1) {
          cell.border = { bottom: { style: "hair", color: { argb: "FFD9E5DF" } } };
          if (row % 2 === 0) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F6F3" } };
          if (input.headers[index]?.includes("Trạng thái")) {
            cell.font = { name: "Arial", size: 10, bold: true, color: { argb: typeof cell.value === "string" && /hủy|Thất lạc|Hư hỏng/.test(cell.value) ? "FFB42318" : "FF075C48" } };
          }
        }
        if (cell.value instanceof Date) cell.numFmt = "dd/mm/yyyy hh:mm";
      });
    });
    sheet.eachRow((row, index) => {
      if (index === 1) return;
      let lines = 1;
      row.eachCell((cell, column) => {
        if (typeof cell.value === "string") lines = Math.max(lines, Math.ceil(cell.value.length / Math.max(10, (sheet.getColumn(column).width ?? 16) - 2)));
      });
      row.height = Math.max(30, Math.min(240, lines * 16 + 10));
      if (input.name === "Tổng hợp") {
        const label = String(row.getCell(1).value ?? "");
        if (/^Lưu ý|^Phạm vi|chưa có dữ liệu/.test(label)) {
          row.eachCell((cell) => { cell.font = { name: "Arial", size: 10, italic: true, color: { argb: "FF667085" } }; });
        } else if (/số kiện|Tổng|Đã thu|Còn nợ|: kg|: m³/.test(label)) {
          row.eachCell((cell) => { cell.font = { name: "Arial", size: 11, bold: true, color: { argb: "FF075C48" } }; });
        }
      }
    });
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
