import "dotenv/config";
import { Prisma, PrismaClient } from "@prisma/client";

/** Isolated, repeatable development fixtures: 20 orders / 40 packages / 4 trips. Never delete or rewrite existing data. */
const prisma = new PrismaClient();
const D = (value: string) => new Prisma.Decimal(value);
const prefix = "DEMO20";

async function main() {
  if (process.env.NODE_ENV !== "development") throw new Error("Demo seed requires NODE_ENV=development.");
  if (process.argv.includes("--force")) throw new Error("--force is disabled; this seed never deletes existing data.");
  const admin = await prisma.user.findFirst({ where: { email: process.env.ADMIN_EMAIL, status: "ACTIVE" } });
  if (!process.env.ADMIN_EMAIL || !admin) throw new Error("Configure ADMIN_EMAIL for an existing development administrator first.");
  await prisma.$transaction(async (tx) => {
    const hubs = [];
    for (const [index, name, province, address] of [
      [1, "Kho Sài Gòn (demo)", "Hồ Chí Minh", "12 Nguyễn Văn Linh, Hồ Chí Minh"],
      [2, "Chành Đà Nẵng (demo)", "Đà Nẵng", "45 Điện Biên Phủ, Đà Nẵng"],
      [3, "Kho Hà Nội (demo)", "Hà Nội", "27 Nguyễn Trãi, Hà Nội"],
    ] as const) {
      const hub = await tx.hub.upsert({ where: { code: `${prefix}-H${index}` }, update: {}, create: { code: `${prefix}-H${index}`, name, province, address } });
      hubs.push(hub);
      await tx.userHubAccess.upsert({ where: { userId_hubId: { userId: admin.id, hubId: hub.id } }, update: {}, create: { userId: admin.id, hubId: hub.id } });
    }
    const origin = hubs[0]!; const via = hubs[1]!; const destination = hubs[2]!;
    const route = await tx.route.upsert({ where: { code: `${prefix}-R1` }, update: {}, create: {
      code: `${prefix}-R1`, name: "Sài Gòn → Đà Nẵng → Hà Nội (demo)", originHubId: origin.id, destinationHubId: destination.id,
      distanceKm: D("1720"), stops: { create: { hubId: via.id, sequence: 1 } },
    } });
    const tripIds: string[] = [];
    for (let t = 1; t <= 4; t++) {
      const vehicle = await tx.vehicle.upsert({ where: { plateNumber: `51D-DEMO${t}` }, update: {}, create: {
        plateNumber: `51D-DEMO${t}`, type: "Xe tải 8 tấn (dữ liệu demo)", maxPayloadKg: D("8000"), currentHubId: t === 4 ? destination.id : origin.id,
      } });
      const driver = await tx.driver.upsert({ where: { code: `${prefix}-D${t}` }, update: {}, create: {
        code: `${prefix}-D${t}`, fullName: `Tài xế mẫu ${t}`, phone: `090000000${t}`, licenseNumber: `${prefix}-GPLX${t}`,
      } });
      const trip = await tx.trip.upsert({ where: { tripNumber: `${prefix}-TRIP-${t}` }, update: {}, create: {
        tripNumber: `${prefix}-TRIP-${t}`, routeId: route.id, originHubId: origin.id, destinationHubId: destination.id,
        vehicleId: vehicle.id, driverId: driver.id, status: t === 4 ? "CLOSED" : t === 3 ? "DEPARTED" : "PLANNED",
        plannedDepartureAt: new Date(), ...(t >= 3 ? { departedAt: new Date() } : {}),
        ...(t === 4 ? { arrivedAt: new Date(), unloadingStartedAt: new Date(), unloadingCompletedAt: new Date(), closedAt: new Date() } : {}),
      } });
      tripIds.push(trip.id);
    }
    for (let i = 1; i <= 20; i++) {
      const number = String(i).padStart(3, "0");
      if (await tx.shipment.findUnique({ where: { trackingNumber: `${prefix}-SHP-${number}` } })) continue;
      const foreign = i % 5 === 0;
      const address = foreign ? `${i} Sukhumvit Road, Khlong Toei Nuea, Watthana, Bangkok 10110, Thái Lan` : `${i} Nguyễn Trãi, Thanh Xuân, Hà Nội`;
      const sender = await tx.customer.create({ data: { code: `${prefix}-S-${number}`, name: `Công ty mẫu gửi ${i}`, phone: `0901${String(i).padStart(6, "0")}`, address: `${i} Nguyễn Văn Linh, Hồ Chí Minh` } });
      const recipient = await tx.customer.create({ data: { code: `${prefix}-N-${number}`, name: `Khách nhận mẫu ${i}`, phone: foreign ? `+6681000${number}` : `0902${String(i).padStart(6, "0")}`, address } });
      const tripIndex = Math.floor((i - 1) / 5);
      const loaded = tripIndex >= 2; const delivered = tripIndex === 3;
      const shipment = await tx.shipment.create({ data: { trackingNumber: `${prefix}-SHP-${number}`, senderId: sender.id, recipientId: recipient.id,
        originAddress: sender.address!, destinationAddress: address, declaredValue: D("1000000"), notes: foreign ? "Dữ liệu test địa chỉ quốc tế; chỉ mô phỏng chặng nội địa tới kho Hà Nội." : "Dữ liệu demo kiểm thử bảng kê Excel.",
        status: delivered ? "DELIVERED" : loaded ? "IN_TRANSIT" : "CONFIRMED",
      } });
      for (let n = 1; n <= 2; n++) {
        const parcel = await tx.package.create({ data: {
          trackingNumber: `${prefix}-PKG-${number}-${n}`, shipmentId: shipment.id, assignedRouteId: route.id,
          weightKg: D(String(50 + i * 5 + n)), lengthCm: D("100"), widthCm: D("80"), heightCm: D("60"),
          ...(i % 2 === 0 ? { volumeCbm: D("0.5") } : {}),
          status: delivered ? "DELIVERED" : loaded ? "IN_TRANSIT" : "AT_HUB",
          currentHubId: delivered ? destination.id : loaded ? null : origin.id,
          currentTripId: loaded && !delivered ? tripIds[tripIndex]! : null,
        } });
        await tx.tripPackage.create({ data: { tripId: tripIds[tripIndex]!, packageId: parcel.id, status: delivered ? "UNLOADED" : loaded ? "LOADED" : "PLANNED",
          ...(loaded ? { loadedAt: new Date(), loadedById: admin.id } : {}), ...(delivered ? { unloadedAt: new Date() } : {}),
        } });
        await tx.packageEvent.create({ data: { packageId: parcel.id, hubId: origin.id, eventType: "CREATED", status: "CREATED", metadata: { demo: prefix, actorId: admin.id } } });
        if (loaded) await tx.packageEvent.create({ data: { packageId: parcel.id, tripId: tripIds[tripIndex]!, eventType: "LOADED", status: "IN_TRANSIT", metadata: { demo: prefix, actorId: admin.id } } });
        if (delivered) await tx.packageEvent.create({ data: { packageId: parcel.id, hubId: destination.id, eventType: "DELIVERED", status: "DELIVERED", metadata: { demo: prefix, recipientName: recipient.name, actorId: admin.id } } });
      }
      await tx.shipmentStatusUpdate.create({ data: { shipmentId: shipment.id, label: delivered ? "Đã giao (demo)" : loaded ? "Đang vận chuyển (demo)" : "Đã xác nhận (demo)" } });
    }
    for (let t = 2; t < 4; t++) {
      const number = `${prefix}-MANIFEST-${t + 1}`;
      if (!await tx.manifest.findUnique({ where: { manifestNumber: number } })) {
        const items = await tx.tripPackage.findMany({ where: { tripId: tripIds[t]! }, orderBy: { plannedAt: "asc" } });
        await tx.manifest.create({ data: { manifestNumber: number, tripId: tripIds[t]!, hubId: origin.id,
          status: t === 3 ? "RECEIVED" : "DISPATCHED", sealedAt: new Date(), ...(t === 3 ? { receivedAt: new Date() } : {}),
          items: { create: items.map((item, index) => ({ packageId: item.packageId, sequence: index + 1 })) },
        } });
      }
    }
    await tx.auditLog.create({ data: { actorId: admin.id, action: "DEMO20_SEED_VERIFIED", entityType: "seed", metadata: { prefix, expectedShipments: 20, expectedPackages: 40 } } });
  }, { timeout: 60000 });
  console.log(JSON.stringify({ prefix, shipments: await prisma.shipment.count({ where: { trackingNumber: { startsWith: `${prefix}-SHP-` } } }), packages: await prisma.package.count({ where: { trackingNumber: { startsWith: `${prefix}-PKG-` } } }), trips: await prisma.trip.count({ where: { tripNumber: { startsWith: `${prefix}-TRIP-` } } }) }));
}
main().finally(() => prisma.$disconnect()).catch((error: unknown) => { console.error(error); process.exitCode = 1; });
