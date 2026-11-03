import { describe, expect, it } from "vitest";
import { TrackingQrService } from "../../../src/modules/tracking/qr.service.js";

describe("TrackingQrService", () => {
  it("renders a PNG QR code for a tracking number", async () => {
    const image = await new TrackingQrService().render("PKG-123");
    expect(image.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(image.length).toBeGreaterThan(500);
  });
});
