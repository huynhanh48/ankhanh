import { Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "../../../shared/errors/app-error.js";

const manifestInclude = {
  hub: { select: { id: true, code: true, name: true } },
  trip: { select: { id: true, tripNumber: true, status: true, planVersion: true, originHubId: true, destinationHubId: true, vehicleId: true, driverId: true } },
  items: { orderBy: { sequence: "asc" as const }, include: { package: { select: { id: true, trackingNumber: true, status: true, weightKg: true, currentTripId: true } } } },
} satisfies Prisma.ManifestInclude;

export class ManifestRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findTripContext(tripId: string) {
    return this.prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true, status: true, planVersion: true, originHubId: true,
        packages: { select: { status: true, package: { select: { id: true, trackingNumber: true, weightKg: true, status: true, currentTripId: true } } } },
      },
    });
  }

  create(tripId: string, hubId: string, manifestNumber: string, packageIds: string[]) {
    return this.prisma.manifest.create({
      data: {
        tripId, hubId, manifestNumber, status: "DRAFT",
        items: { create: packageIds.map((packageId, index) => ({ packageId, sequence: index + 1 })) },
      },
      include: manifestInclude,
    });
  }

  get(id: string) { return this.prisma.manifest.findUnique({ where: { id }, include: manifestInclude }); }

  async confirm(id: string) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "manifests" WHERE "id" = ${id}::uuid FOR UPDATE`;
      const manifest = await tx.manifest.findUnique({ where: { id }, select: { id: true, tripId: true, status: true } });
      if (!manifest) throw new AppError("Manifest not found", 404, "NOT_FOUND");
      if (manifest.status === "SEALED") return tx.manifest.findUniqueOrThrow({ where: { id }, include: manifestInclude });
      if (manifest.status !== "DRAFT") throw new AppError("Only a DRAFT manifest can be confirmed", 409, "MANIFEST_NOT_DRAFT");

      await tx.$queryRaw`SELECT "id" FROM "trips" WHERE "id" = ${manifest.tripId}::uuid FOR UPDATE`;
      const [items, loaded] = await Promise.all([
        tx.manifestItem.findMany({ where: { manifestId: id }, select: { packageId: true } }),
        tx.tripPackage.findMany({ where: { tripId: manifest.tripId, status: "LOADED" }, select: { packageId: true } }),
      ]);
      if (!items.length) throw new AppError("Manifest has no packages", 409, "MANIFEST_EMPTY");
      const itemIds = [...items.map((item) => item.packageId)].sort();
      const loadedIds = [...loaded.map((row) => row.packageId)].sort();
      if (itemIds.length !== loadedIds.length || itemIds.some((packageId, index) => packageId !== loadedIds[index])) {
        throw new AppError("Manifest items do not match the currently loaded packages; create a new manifest", 409, "MANIFEST_OUTDATED");
      }
      await tx.manifest.update({ where: { id }, data: { status: "SEALED", sealedAt: new Date() } });
      return tx.manifest.findUniqueOrThrow({ where: { id }, include: manifestInclude });
    });
  }
}
