import "dotenv/config";
import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Demo orders for manual testing: 4 shipments with 10 packages in total, on top of the system data
 * (permissions + administrator) that `npm run prisma:reset` recreates.
 *
 *   npm run prisma:seed:demo          # creates them, skipping anything that already exists
 *   npm run prisma:seed:demo -- --force   # deletes the previous demo rows and creates them again
 *
 * Nothing else is created: hubs, routes, vehicles, drivers and trips stay empty so they are created
 * from the screens under test.
 */
const prisma = new PrismaClient();
const force = process.argv.includes("--force");

const customers = [
  { code: "KH-DEMO-01", name: "Công ty TNHH An Phát", phone: "0901234501", address: "12 Lê Lợi, Quận 1, TP.HCM", provinceCode: "79", provinceName: "TP Hồ Chí Minh" },
  { code: "KH-DEMO-02", name: "Cửa hàng Minh Anh", phone: "0901234502", address: "45 Nguyễn Huệ, Hải Châu, Đà Nẵng", provinceCode: "48", provinceName: "Đà Nẵng" },
  { code: "KH-DEMO-03", name: "Công ty CP Đông Dương", phone: "0901234503", address: "88 Trần Phú, Lộc Thọ, Nha Trang", provinceCode: "56", provinceName: "Khánh Hòa" },
  { code: "KH-DEMO-04", name: "Nhà phân phối Hoàng Gia", phone: "0901234504", address: "27 Nguyễn Trãi, Thanh Xuân, Hà Nội", provinceCode: "01", provinceName: "Hà Nội" },
];

/** 10 packages spread over 4 shipments; the weights give the loading screen something to add up. */
const shipments = [
  { trackingNumber: "SHP-DEMO-0001", senderIndex: 0, recipientIndex: 1, originAddress: "12 Lê Lợi, Quận 1, TP.HCM", destinationAddress: "45 Nguyễn Huệ, Hải Châu, Đà Nẵng", status: "CONFIRMED" as const, packages: [30, 12.5, 8] },
  { trackingNumber: "SHP-DEMO-0002", senderIndex: 1, recipientIndex: 2, originAddress: "45 Nguyễn Huệ, Hải Châu, Đà Nẵng", destinationAddress: "88 Trần Phú, Lộc Thọ, Nha Trang", status: "CONFIRMED" as const, packages: [21.4, 5.25, 15] },
  { trackingNumber: "SHP-DEMO-0003", senderIndex: 2, recipientIndex: 3, originAddress: "88 Trần Phú, Lộc Thọ, Nha Trang", destinationAddress: "27 Nguyễn Trãi, Thanh Xuân, Hà Nội", status: "DRAFT" as const, packages: [7.8, 9.6] },
  { trackingNumber: "SHP-DEMO-0004", senderIndex: 3, recipientIndex: 0, originAddress: "27 Nguyễn Trãi, Thanh Xuân, Hà Nội", destinationAddress: "12 Lê Lợi, Quận 1, TP.HCM", status: "DRAFT" as const, packages: [40, 3.2] },
];

async function main() {
  if (force) {
    const removed = await prisma.package.deleteMany({ where: { trackingNumber: { startsWith: "PKG-DEMO-" } } });
    const removedShipments = await prisma.shipment.deleteMany({ where: { trackingNumber: { startsWith: "SHP-DEMO-" } } });
    console.log(`Removed previous demo data: ${removedShipments.count} shipments, ${removed.count} packages.`);
  }

  const customerIds: string[] = [];
  for (const customer of customers) {
    const row = await prisma.customer.upsert({
      where: { code: customer.code },
      update: { name: customer.name, phone: customer.phone, address: customer.address, provinceCode: customer.provinceCode, provinceName: customer.provinceName },
      create: customer,
      select: { id: true },
    });
    customerIds.push(row.id);
  }

  let packageNo = 1;
  let createdShipments = 0;
  let createdPackages = 0;
  for (const shipment of shipments) {
    const existing = await prisma.shipment.findUnique({ where: { trackingNumber: shipment.trackingNumber }, select: { id: true } });
    if (existing) {
      console.log(`Skip ${shipment.trackingNumber} (already there).`);
      packageNo += shipment.packages.length;
      continue;
    }
    const senderId = customerIds[shipment.senderIndex]!;
    const recipientId = customerIds[shipment.recipientIndex]!;
    await prisma.shipment.create({
      data: {
        trackingNumber: shipment.trackingNumber,
        senderId,
        recipientId,
        originAddress: shipment.originAddress,
        destinationAddress: shipment.destinationAddress,
        status: shipment.status,
        declaredValue: new Prisma.Decimal(0),
        packages: {
          create: shipment.packages.map((weightKg) => ({
            trackingNumber: `PKG-DEMO-${String(packageNo++).padStart(4, "0")}`,
            status: "CREATED" as const,
            weightKg: new Prisma.Decimal(weightKg),
            description: "Kiện hàng dữ liệu test",
          })),
        },
      },
    });
    createdShipments += 1;
    createdPackages += shipment.packages.length;
  }

  const totals = {
    customers: await prisma.customer.count(),
    shipments: await prisma.shipment.count(),
    packages: await prisma.package.count(),
    users: await prisma.user.count(),
  };
  console.log(`Created ${createdShipments} shipments and ${createdPackages} packages.`);
  console.log(`Database now holds: ${totals.users} user(s), ${totals.customers} customers, ${totals.shipments} shipments, ${totals.packages} packages.`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
