import { Prisma, type PrismaClient } from "@prisma/client";

export interface ReportRange { from?: Date; to?: Date }

export class ReportRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async summary(range: ReportRange) {
    const createdAt = range.from || range.to ? { ...(range.from ? { gte: range.from } : {}), ...(range.to ? { lte: range.to } : {}) } : undefined;
    const [shipmentGroups, packageGroups, tripGroups, charges, payments] = await Promise.all([
      this.prisma.shipment.groupBy({ by: ["status"], where: createdAt ? { createdAt } : undefined, _count: { _all: true } }),
      this.prisma.package.groupBy({ by: ["status"], where: createdAt ? { createdAt } : undefined, _count: { _all: true } }),
      this.prisma.trip.groupBy({ by: ["status"], _count: { _all: true } }),
      this.prisma.freightCharge.findMany({
        where: { ...(createdAt ? { createdAt } : {}), status: { notIn: ["VOID", "REFUNDED"] } },
        select: { amount: true, currency: true, status: true },
      }),
      this.prisma.freightPayment.findMany({
        where: createdAt ? { freightCharge: { createdAt } } : undefined,
        select: { amount: true, freightCharge: { select: { currency: true } } },
      }),
    ]);

    const counts = (groups: Array<{ status: string; _count: { _all: number } }>) =>
      Object.fromEntries(groups.map((group) => [group.status, group._count._all]));
    const finance = new Map<string, { charged: Prisma.Decimal; paid: Prisma.Decimal; chargeCount: number; paymentCount: number }>();
    for (const charge of charges) {
      const row = finance.get(charge.currency) ?? { charged: new Prisma.Decimal(0), paid: new Prisma.Decimal(0), chargeCount: 0, paymentCount: 0 };
      row.charged = row.charged.add(charge.amount); row.chargeCount += 1; finance.set(charge.currency, row);
    }
    for (const payment of payments) {
      const currency = payment.freightCharge.currency;
      const row = finance.get(currency) ?? { charged: new Prisma.Decimal(0), paid: new Prisma.Decimal(0), chargeCount: 0, paymentCount: 0 };
      row.paid = row.paid.add(payment.amount); row.paymentCount += 1; finance.set(currency, row);
    }

    return {
      range: { from: range.from ?? null, to: range.to ?? null },
      shipments: { total: Object.values(counts(shipmentGroups)).reduce((sum, count) => sum + count, 0), byStatus: counts(shipmentGroups) },
      packages: { total: Object.values(counts(packageGroups)).reduce((sum, count) => sum + count, 0), byStatus: counts(packageGroups) },
      trips: { total: tripGroups.reduce((sum, group) => sum + group._count._all, 0), byStatus: counts(tripGroups) },
      finance: [...finance.entries()].map(([currency, row]) => ({
        currency,
        chargeCount: row.chargeCount,
        paymentCount: row.paymentCount,
        chargedTotal: row.charged.toString(),
        paidTotal: row.paid.toString(),
        outstandingTotal: row.charged.sub(row.paid).toString(),
      })),
    };
  }
}
