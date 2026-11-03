import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../../../shared/errors/app-error.js";
import type { CreateFreightChargeDto, RecordPaymentDto } from "../billing.types.js";

const chargeInclude = { payments: { orderBy: { paidAt: "asc" as const } } };

export class BillingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  shipmentExists(id: string) { return this.prisma.shipment.count({ where: { id } }).then((count) => count > 0); }

  createCharge(shipmentId: string, input: CreateFreightChargeDto) {
    return this.prisma.freightCharge.create({
      data: {
        shipmentId,
        code: input.code,
        description: input.description,
        amount: new Prisma.Decimal(input.amount),
        currency: input.currency,
        dueAt: input.dueAt ? new Date(input.dueAt) : undefined,
      },
      include: chargeInclude,
    });
  }

  getCharge(id: string) { return this.prisma.freightCharge.findUnique({ where: { id }, include: chargeInclude }); }
  listByShipment(shipmentId: string) {
    return this.prisma.freightCharge.findMany({ where: { shipmentId }, orderBy: { createdAt: "asc" }, include: chargeInclude });
  }

  async recordPayment(chargeId: string, input: RecordPaymentDto, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "freight_charges" WHERE "id" = ${chargeId}::uuid FOR UPDATE`;
      const charge = await tx.freightCharge.findUnique({ where: { id: chargeId }, include: { payments: true } });
      if (!charge) throw new AppError("Freight charge not found", 404, "NOT_FOUND");
      if (charge.status === "PAID") throw new AppError("Freight charge is already fully paid", 409, "PAYMENT_ALREADY_COMPLETE");
      if (charge.status === "VOID" || charge.status === "REFUNDED") throw new AppError("Freight charge is not payable", 409, "CHARGE_NOT_PAYABLE");

      const paid = charge.payments.reduce((sum, payment) => sum.add(payment.amount), new Prisma.Decimal(0));
      const balance = charge.amount.sub(paid);
      const amount = new Prisma.Decimal(input.amount);
      if (amount.greaterThan(balance)) throw new AppError("Payment exceeds the outstanding balance", 409, "PAYMENT_EXCEEDS_BALANCE");
      const totalPaid = paid.add(amount);
      const status = totalPaid.equals(charge.amount) ? "PAID" : "PARTIALLY_PAID";

      await tx.freightPayment.create({
        data: {
          freightChargeId: chargeId,
          amount,
          method: input.method,
          reference: input.reference,
          paidAt: input.paidAt ? new Date(input.paidAt) : undefined,
          metadata: { actorId },
        },
      });
      await tx.freightCharge.update({ where: { id: chargeId }, data: { status } });
      return tx.freightCharge.findUniqueOrThrow({ where: { id: chargeId }, include: chargeInclude });
    });
  }
}
