import type { PrismaClient } from "@prisma/client";
import argon2 from "argon2";
import { z } from "zod";

/** System permission codes and Vietnamese labels shared by CLI seed and app startup. */
export const SYSTEM_PERMISSION_DEFINITIONS = [
  { code: "iam.permission.read", name: "Xem danh sách quyền", description: "Xem các quyền có thể gán cho vai trò." },
  { code: "iam.role.read", name: "Xem vai trò", description: "Xem danh sách và chi tiết vai trò." },
  { code: "iam.role.create", name: "Tạo vai trò", description: "Tạo vai trò mới." },
  { code: "iam.role.update", name: "Cập nhật vai trò", description: "Sửa tên và mô tả vai trò." },
  { code: "iam.role.delete", name: "Xóa vai trò", description: "Xóa vai trò không còn sử dụng." },
  { code: "iam.user.read", name: "Xem tài khoản", description: "Xem danh sách và thông tin tài khoản." },
  { code: "iam.user.create", name: "Tạo tài khoản", description: "Tạo tài khoản và gán vai trò ban đầu." },
  { code: "iam.role.assign-permissions", name: "Gán quyền cho vai trò", description: "Thay đổi danh sách quyền của vai trò." },
  { code: "iam.user.assign-role", name: "Gán vai trò cho tài khoản", description: "Thêm hoặc gỡ vai trò của tài khoản." },
  { code: "iam.user.assign-hub", name: "Quản lý phạm vi kho", description: "Cấp hoặc thu hồi quyền truy cập kho của tài khoản." },
  { code: "iam.audit.read", name: "Xem nhật ký hệ thống", description: "Tra cứu lịch sử thao tác và kiểm toán." },
  { code: "shipment.create", name: "Tạo đơn vận chuyển", description: "Tạo đơn vận chuyển mới." },
  { code: "shipment.read", name: "Xem đơn vận chuyển", description: "Tra cứu danh sách và chi tiết đơn vận chuyển." },
  { code: "shipment.update", name: "Cập nhật trạng thái đơn vận chuyển", description: "Xác nhận, lấy hàng, vận chuyển, giao hàng hoặc hủy đơn vận chuyển." },
  { code: "shipment.archive", name: "Lưu trữ đơn vận chuyển", description: "Xóa mềm và khôi phục đơn vận chuyển." },
  { code: "package.create", name: "Tạo kiện hàng", description: "Tạo kiện thuộc đơn vận chuyển." },
  { code: "package.read", name: "Xem kiện hàng", description: "Tra cứu danh sách và chi tiết kiện hàng." },
  { code: "package.update", name: "Cập nhật kiện hàng", description: "Sửa thông tin mô tả và cân đo kiện hàng." },
  { code: "package.archive", name: "Lưu trữ kiện hàng", description: "Xóa mềm và khôi phục kiện hàng." },
  { code: "package.measurements.update", name: "Cập nhật cân đo kiện", description: "Cập nhật khối lượng và kích thước kiện." },
  { code: "package.receive", name: "Nhập kiện vào kho", description: "Xác nhận kiện thực tế được tiếp nhận tại kho trong phạm vi được cấp." },
  { code: "wms.hub.read", name: "Xem kho", description: "Xem danh sách và thông tin kho." },
  { code: "wms.hub.create", name: "Tạo kho", description: "Tạo kho mới." },
  { code: "wms.hub.update", name: "Cập nhật kho", description: "Chỉnh sửa thông tin kho." },
  { code: "wms.hub.delete", name: "Ngừng hoạt động kho", description: "Ngừng sử dụng kho." },
  { code: "wms.location.read", name: "Xem vị trí kho", description: "Xem vị trí lưu trữ trong kho." },
  { code: "wms.location.create", name: "Tạo vị trí kho", description: "Tạo vị trí lưu trữ trong kho." },
  { code: "location.read", name: "Tra cứu dữ liệu địa chỉ", description: "Tra cứu tỉnh thành và phường xã." },
  { code: "location.refresh", name: "Đồng bộ dữ liệu địa chỉ", description: "Làm mới dữ liệu địa chỉ." },
  { code: "inquiry.create", name: "Tạo yêu cầu tư vấn", description: "Nhập yêu cầu khách hàng trong Admin." },
  { code: "inquiry.update", name: "Sửa yêu cầu tư vấn", description: "Cập nhật thông tin yêu cầu từ website." },
  { code: "inquiry.delete", name: "Xóa yêu cầu tư vấn", description: "Xóa yêu cầu và bảo toàn nhật ký thao tác." },
  { code: "inquiry.read", name: "Xem yêu cầu liên hệ & báo giá", description: "Tra cứu danh sách và chi tiết yêu cầu liên hệ, báo giá từ website." },
  { code: "fleet.vehicle.read", name: "Xem phương tiện", description: "Xem danh sách và thông tin phương tiện." },
  { code: "fleet.vehicle.create", name: "Tạo phương tiện", description: "Thêm phương tiện mới." },
  { code: "fleet.vehicle.update", name: "Cập nhật phương tiện", description: "Sửa thông tin phương tiện." },
  { code: "fleet.driver.read", name: "Xem tài xế", description: "Xem danh sách và thông tin tài xế." },
  { code: "fleet.driver.create", name: "Tạo tài xế", description: "Thêm tài xế mới." },
  { code: "fleet.driver.update", name: "Cập nhật tài xế", description: "Cập nhật thông tin và tài khoản liên kết của tài xế." },
  { code: "route.read", name: "Xem tuyến đường", description: "Xem danh sách và chi tiết tuyến đường." },
  { code: "route.create", name: "Tạo tuyến đường", description: "Tạo tuyến vận chuyển mới." },
  { code: "route.update", name: "Cập nhật tuyến đường", description: "Chỉnh sửa thông tin tuyến đường." },
  { code: "trip.read", name: "Xem chuyến xe", description: "Xem danh sách và chi tiết chuyến xe." },
  { code: "trip.create", name: "Tạo chuyến xe", description: "Lập chuyến xe mới." },
  { code: "trip.update", name: "Cập nhật chuyến xe", description: "Chỉnh sửa chuyến chưa bắt đầu xếp hàng." },
  { code: "trip.plan", name: "Lập kế hoạch kiện cho chuyến", description: "Thêm hoặc gỡ kiện khỏi kế hoạch chuyến." },
  { code: "trip.start-loading", name: "Bắt đầu xếp hàng", description: "Mở phiên xếp kiện lên xe." },
  { code: "trip.load", name: "Quét kiện lên xe", description: "Xác nhận kiện được chất lên chuyến." },
  { code: "trip.arrive", name: "Ghi nhận chuyến đến", description: "Ghi nhận chuyến đã đến kho đích." },
  { code: "trip.unload", name: "Quét dỡ kiện", description: "Xác nhận kiện được dỡ tại kho đích." },
  { code: "manifest.read", name: "Xem biên bản chuyến", description: "Xem manifest và danh sách kiện." },
  { code: "manifest.create", name: "Tạo biên bản chuyến", description: "Tạo manifest cho chuyến." },
  { code: "manifest.confirm", name: "Chốt biên bản chuyến", description: "Xác nhận manifest trước khi xuất bến." },
  { code: "trip.departure.request", name: "Xin duyệt xuất chuyến", description: "Gửi yêu cầu duyệt xuất chuyến thiếu kiện." },
  { code: "trip.departure.approve", name: "Duyệt xuất chuyến", description: "Phê duyệt hoặc từ chối yêu cầu xuất chuyến." },
  { code: "trip.depart", name: "Xác nhận xuất bến", description: "Cho phép chuyến rời kho xuất phát." },
  { code: "trip.position.share", name: "Chia sẻ GPS chuyến xe", description: "Tài xế bật/tắt chia sẻ vị trí GPS và gửi tọa độ trong lúc chạy chuyến." },
  { code: "trip.position.read", name: "Xem vị trí chuyến xe", description: "Xem vị trí trực tiếp và lịch sử GPS của chuyến trên màn hình điều phối." },
  { code: "billing.charge.read", name: "Xem khoản cước", description: "Tra cứu cước phí vận chuyển." },
  { code: "billing.charge.create", name: "Tạo khoản cước", description: "Thêm khoản cước cho đơn vận chuyển." },
  { code: "billing.payment.create", name: "Ghi nhận thanh toán", description: "Ghi nhận thanh toán cước phí." },
  { code: "report.read", name: "Xem báo cáo", description: "Xem các báo cáo vận hành." },
  { code: "oms:read", name: "Truy cập OMS", description: "Quyền truy cập đọc hệ thống quản lý đơn hàng." },
  { code: "oms:manage", name: "Quản lý OMS", description: "Quyền quản lý hệ thống đơn hàng." },
  { code: "wms:read", name: "Truy cập WMS", description: "Quyền truy cập đọc hệ thống quản lý kho." },
  { code: "wms:manage", name: "Quản lý WMS", description: "Quyền quản lý hệ thống kho." },
  { code: "tms:read", name: "Truy cập TMS", description: "Quyền truy cập đọc hệ thống quản lý vận tải." },
  { code: "tms:manage", name: "Quản lý TMS", description: "Quyền quản lý hệ thống vận tải." },
  { code: "trip.cancel", name: "Hủy chuyến", description: "Hủy chuyến chưa xuất bến và giải phóng xe/tài xế." },
  { code: "trip.archive", name: "Lưu trữ chuyến", description: "Đưa chuyến đã kết thúc vào lưu trữ hoặc khôi phục lại." },
  { code: "trip.purge", name: "Xoá hoàn toàn chuyến", description: "Xoá vĩnh viễn chuyến đã lưu trữ không còn chứng từ hoặc lịch sử di chuyển." },
  { code: "billing:read", name: "Truy cập thanh toán", description: "Quyền truy cập đọc hệ thống thanh toán." },
  { code: "billing:manage", name: "Quản lý thanh toán", description: "Quyền quản lý thanh toán và cước phí." },
] as const;

export const SYSTEM_PERMISSIONS = SYSTEM_PERMISSION_DEFINITIONS.map(({ code }) => code);

export interface SystemBootstrapOptions {
  adminEmail?: string;
  adminPassword?: string;
  /** CLI seed resets credentials; application startup never overwrites an existing admin password. */
  updateExistingPassword?: boolean;
}

export interface SystemBootstrapResult {
  adminEmail: string | null;
  adminCreated: boolean;
}

/**
 * Idempotent bootstrap of system permissions, the ORG_ADMIN role, and its initial administrator.
 * Startup syncs role permissions but leaves an existing administrator password and status intact.
 */
export async function bootstrapSystemData(
  prisma: PrismaClient,
  options: SystemBootstrapOptions = {},
): Promise<SystemBootstrapResult> {
  const adminEmail = (options.adminEmail ?? "").trim().toLowerCase();
  const adminPassword = options.adminPassword ?? "";
  if ((adminEmail && !adminPassword) || (!adminEmail && adminPassword)) {
    throw new Error("ADMIN and PASSWORD must be configured together to seed the initial administrator.");
  }
  if (adminPassword && adminPassword.length < 12) {
    throw new Error("The initial administrator password must contain at least 12 characters.");
  }
  if (adminEmail) z.string().email().parse(adminEmail);

  for (const code of SYSTEM_PERMISSIONS) {
    const definition = SYSTEM_PERMISSION_DEFINITIONS.find((item) => item.code === code);
    if (!definition) throw new Error(`Missing system permission label for ${code}`);
    await prisma.permission.upsert({
      where: { code },
      update: { name: definition.name, description: definition.description },
      create: definition,
    });
  }

  const adminRole = await prisma.role.upsert({
    where: { code: "ORG_ADMIN" },
    update: { isActive: true },
    create: { code: "ORG_ADMIN", name: "Organization administrator", isSystem: true },
  });

  const permissionRows = await prisma.permission.findMany({ where: { code: { in: SYSTEM_PERMISSIONS } } });
  for (const permission of permissionRows) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: adminRole.id, permissionId: permission.id } },
      update: {},
      create: { roleId: adminRole.id, permissionId: permission.id },
    });
  }
  await prisma.rolePermission.deleteMany({
    where: { roleId: adminRole.id, permission: { code: { notIn: SYSTEM_PERMISSIONS } } },
  });

  if (!adminEmail) {
    return { adminEmail: null, adminCreated: false };
  }

  const existing = await prisma.user.findUnique({ where: { email: adminEmail }, select: { id: true } });
  const passwordHash = existing && !options.updateExistingPassword ? undefined : await argon2.hash(adminPassword);
  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: passwordHash ? { passwordHash, status: "ACTIVE", fullName: "System Administrator" } : {},
    create: { email: adminEmail, fullName: "System Administrator", passwordHash: passwordHash ?? await argon2.hash(adminPassword), status: "ACTIVE" },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: adminUser.id, roleId: adminRole.id } },
    update: {},
    create: { userId: adminUser.id, roleId: adminRole.id },
  });

  return { adminEmail, adminCreated: existing === null };
}
