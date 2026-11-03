import type { AuditService } from "../../audit/services/audit.service.js";
import { AppError } from "../../../shared/errors/app-error.js";
import type { CreateFreightChargeDto, RecordPaymentDto } from "../billing.types.js";
import { BillingRepository } from "../repositories/billing.repository.js";

type Context = { actorId: string; ipAddress?: string | null; userAgent?: string | null };
const unique = (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "P2002";

export class BillingService {
  constructor(private readonly repository: BillingRepository, private readonly audit: AuditService) {}

  async createCharge(shipmentId: string, input: CreateFreightChargeDto, context: Context) {
    if (!await this.repository.shipmentExists(shipmentId)) throw new AppError("Shipment not found", 404, "NOT_FOUND");
    try {
      const charge = await this.repository.createCharge(shipmentId, input);
      await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "FREIGHT_CHARGE_CREATED", entityType: "freightCharge", entityId: charge.id, metadata: { shipmentId, amount: charge.amount.toString(), currency: charge.currency } });
      return charge;
    } catch (error) {
      if (unique(error)) throw new AppError("A charge with this code already exists for the shipment", 409, "CHARGE_EXISTS");
      throw error;
    }
  }

  async getCharge(id: string) {
    const charge = await this.repository.getCharge(id);
    if (!charge) throw new AppError("Freight charge not found", 404, "NOT_FOUND");
    return charge;
  }
  async listByShipment(shipmentId: string) {
    if (!await this.repository.shipmentExists(shipmentId)) throw new AppError("Shipment not found", 404, "NOT_FOUND");
    return this.repository.listByShipment(shipmentId);
  }

  async recordPayment(chargeId: string, input: RecordPaymentDto, context: Context) {
    const charge = await this.repository.recordPayment(chargeId, input, context.actorId);
    await this.audit.record({ actorId: context.actorId, ipAddress: context.ipAddress, userAgent: context.userAgent, action: "FREIGHT_PAYMENT_RECORDED", entityType: "freightCharge", entityId: chargeId, metadata: { amount: input.amount, method: input.method, status: charge.status } });
    return charge;
  }
}
