import { describe, expect, it } from "vitest";
import { ReportService } from "../../../src/modules/reports/services/report.service.js";

describe("ReportService", () => {
  it("rejects an inverted date range", async () => {
    const service = new ReportService({ summary: async () => ({}) } as never);
    await expect(service.summary("2026-02-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z")).rejects.toMatchObject({ code: "INVALID_DATE_RANGE" });
  });
});
