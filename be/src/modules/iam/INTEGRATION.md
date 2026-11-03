# IAM integration contract

Composition belongs in the application layer. Use `AuditService(new AuditRepository(prisma))`, `IamRepository(prisma)`, `PasswordService`, and `TokenService`; inject these into `IamService` and build the router with `buildIamRouter`.

Canonical delegates used: `user.roles`, `role.permissions`, `userRole`, `rolePermission`, `permission`, `refreshToken`, `auditLog`; authorization uses `userHubAccess`, active `User`, active `UserRole`, and active `Role`.

`AuthorizationService.getEffectivePermissions(userId, hubId)` is database-backed and returns `Set<string>`. Configure it once via `configureAuthorization`; mount `requireHubAccess`, `requirePermission`, `requireAnyPermission`, or `requireAllPermissions`. Authorization uses permission codes only, never a role name.

Mount IAM under `/api/v1`. JWT access and refresh secrets must be distinct high-entropy values; `refreshTtlMs` must match the refresh JWT expiry.
