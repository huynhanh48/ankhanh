import type { Prisma, PrismaClient } from "@prisma/client";
import { listScopedHubIds, hasHubAccess } from "../../../shared/authorization/hub-scope.js";
import { AppError } from "../../../shared/errors/app-error.js";
import { dateRangeFilter } from "../../../shared/utils/table-query.js";
import type { PackageExportQuery } from "../dtos/reports.dto.js";

const exportPackageInclude = {
  currentHub: true,
  assignedRoute: { include: { stops: { orderBy: { sequence: "asc" }, include: { hub: true } } } },
  shipment: { include: { sender: true, recipient: true } },
} satisfies Prisma.PackageInclude;

export class ExportRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async packages(query: PackageExportQuery, actorId: string) {
    const hubs = await listScopedHubIds(this.prisma, actorId);
    const rows = await this.prisma.package.findMany({
      where: {
        ...(query.ids ? { id: { in: query.ids } } : {}),
        deletedAt: query.archived === "true" ? { not: null } : null,
        shipment: { deletedAt: null },
        OR: [{ currentHubId: null }, { currentHubId: { in: hubs } }],
        ...(query.status ? { status: query.status } : {}),
        ...(query.currentHubId ? { currentHubId: query.currentHubId } : {}),
        ...(query.shipmentId ? { shipmentId: query.shipmentId } : {}),
        ...(query.trackingNumber ? { trackingNumber: { contains: query.trackingNumber, mode: "insensitive" } } : {}),
        createdAt: dateRangeFilter(query.createdFrom, query.createdTo),
        ...(query.search ? { AND: [{ OR: [
          { trackingNumber: { contains: query.search, mode: "insensitive" } },
          { description: { contains: query.search, mode: "insensitive" } },
          { shipment: { trackingNumber: { contains: query.search, mode: "insensitive" } } },
        ] }] } : {}),
      },
      include: exportPackageInclude,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 10001,
    });
    if (rows.length > 10000) throw new AppError("Tối đa 10.000 kiện mỗi lần xuất; hãy thu hẹp bộ lọc.", 400, "EXPORT_TOO_LARGE");
    if (query.ids && rows.length !== query.ids.length) throw new AppError("Một số kiện đã chọn không còn tồn tại hoặc nằm ngoài phạm vi truy cập/bộ lọc. Hãy tải lại danh sách.", 403, "EXPORT_SELECTION_UNAVAILABLE");
    return rows;
  }

  async trip(id: string, actorId: string) {
    const trip = await this.prisma.trip.findUnique({ where: { id }, include: {
      vehicle: true, driver: true, originHub: true, destinationHub: true,
      route: { include: { stops: { orderBy: { sequence: "asc" }, include: { hub: true } } } },
      packages: { include: { package: { include: exportPackageInclude } }, orderBy: { plannedAt: "asc" }, take: 10001 },
    } });
    if (!trip) throw new AppError("Không tìm thấy chuyến", 404, "NOT_FOUND");
    if (!await hasHubAccess(this.prisma, actorId, trip.originHubId) || !await hasHubAccess(this.prisma, actorId, trip.destinationHubId)) {
      throw new AppError("Không đủ phạm vi kho để xuất bảng kê chuyến", 403, "FORBIDDEN");
    }
    if (trip.packages.length > 10000) throw new AppError("Chuyến vượt giới hạn xuất 10.000 kiện", 400, "EXPORT_TOO_LARGE");
    return trip;
  }

  charges(shipmentIds: string[]) {
    return this.prisma.freightCharge.findMany({ where: { shipmentId: { in: shipmentIds }, status: { notIn: ["VOID", "REFUNDED"] } },
      include: { shipment: { select: { trackingNumber: true } }, payments: { orderBy: { paidAt: "asc" } } }, orderBy: { createdAt: "asc" } });
  }
  collectors(ids: string[]) {
    return this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true, email: true } });
  }
}
export type ExportPackage = Awaited<ReturnType<ExportRepository["packages"]>>[number];
