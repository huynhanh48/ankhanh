import { describe, expect, it, vi } from "vitest";
import { PublicInquiryRepository } from "../../../src/modules/public-inquiries/repositories/public-inquiry.repository.js";

describe("PublicInquiryRepository", () => {
  it("persists weight as an exact decimal", async () => {
    const create = vi.fn().mockResolvedValue({ id: "inquiry-id" });
    const repository = new PublicInquiryRepository({
      publicInquiry: { create },
    } as never);

    await repository.create({
      type: "QUOTE",
      contactName: "An Nguyen",
      phone: "0912345678",
      serviceType: "STANDARD_ROAD",
      origin: "Ha Noi",
      destination: "Da Nang",
      weightKg: "0.001",
    });

    const persistedWeight = create.mock.calls[0]?.[0].data.weightKg;
    expect(persistedWeight?.toString()).toBe("0.001");
  });
});
