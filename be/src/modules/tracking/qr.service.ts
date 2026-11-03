import QRCode from "qrcode";
import { publicTrackingUrl } from "../../shared/utils/tracking-url.js";

export class TrackingQrService {
  async render(trackingNumber: string): Promise<Buffer> {
    return QRCode.toBuffer(publicTrackingUrl(trackingNumber), {
      type: "png",
      width: 512,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#111827", light: "#ffffff" },
    });
  }
}
