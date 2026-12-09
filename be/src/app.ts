import type { Server as HttpServer } from "node:http";
import cors from "cors";
import express, { type RequestHandler } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { buildIamRouter, IamController, IamRepository, IamService, PasswordService, TokenService } from "./modules/iam/index.js";
import { configureAuthorization } from "./modules/iam/policies/authorization.middleware.js";
import { AuthorizationService } from "./modules/iam/services/authorization.service.js";
import { AuditController, AuditRepository, AuditService, buildAuditRouter } from "./modules/audit/index.js";
import { buildOmsRouter, OmsController, OmsDocumentsService, OmsRepository, OmsService } from "./modules/oms/index.js";
import { buildWmsRouter, WmsController, WmsRepository, WmsService } from "./modules/wms/index.js";
import { buildFleetRouter, FleetController, FleetRepository, FleetService } from "./modules/fleet/index.js";
import { buildTmsRouter, TmsController, TmsRepository, TmsService } from "./modules/tms/index.js";
import { buildTripPositionRouter, TripPositionController, TripPositionRepository, TripPositionService } from "./modules/tms/trip-position.js";
import { AddressDataService, buildLocationsRouter, LocationsController } from "./modules/locations/index.js";
import { buildTrackingRouter, TrackingController, TrackingQrService, TrackingRepository, TrackingService } from "./modules/tracking/index.js";
import { createLazyTripPositionCache } from "./shared/cache/trip-position.cache.js";
import { createLazyRoutePlanCache } from "./shared/cache/route-plan.cache.js";
import { buildTripRouteRouter, createOsrmRoutingProvider, TripRouteController, TripRouteRepository, TripRouteService } from "./modules/tms/trip-route.js";
import { buildTripResourceRouter, TripResourceController, TripResourceRepository, TripResourceService } from "./modules/tms/trip-resource.js";
import { TripPositionGateway } from "./shared/realtime/trip-position.gateway.js";
import { IdempotencyService } from "./shared/idempotency/idempotency.service.js";
import { apiLimiter, authLimiter, publicLimiter } from "./shared/middlewares/rate-limit.js";
import { buildManifestsRouter, ManifestController, ManifestRepository, ManifestService } from "./modules/manifests/index.js";
import { BillingController, BillingRepository, BillingService, buildBillingRouter } from "./modules/billing/index.js";
import { buildReportsRouter, ReportController, ReportRepository, ReportService, ExportController, ExportService, ExportRepository } from "./modules/reports/index.js";
import { ApprovalController, ApprovalRepository, ApprovalService, buildApprovalsRouter, DepartureRepository, DepartureService } from "./modules/approvals/index.js";
import { prisma } from "./shared/database/prisma.js";
import { errorHandler } from "./shared/middlewares/error-handler.js";
import { notFound } from "./shared/middlewares/not-found.js";
import { requestId } from "./shared/middlewares/request-id.js";
import { logger } from "./shared/logger/logger.js";
import { buildPublicInquiryRouter, PublicInquiryController, PublicInquiryRepository, PublicInquiryService } from "./modules/public-inquiries/index.js";

const refreshTtlMs = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1_000;
const audit = new AuditService(new AuditRepository(prisma));
const tokens = new TokenService({
  accessSecret: env.JWT_ACCESS_SECRET,
  refreshSecret: env.JWT_REFRESH_SECRET,
  accessTtl: env.ACCESS_TOKEN_TTL,
  refreshTtl: `${env.REFRESH_TOKEN_TTL_DAYS}d`,
});
const iam = new IamService(new IamRepository(prisma), new PasswordService(), tokens, audit, refreshTtlMs);
const iamRouter = buildIamRouter(new IamController(iam), tokens, iam);
const auditRouter = buildAuditRouter(new AuditController(audit), tokens, iam);
configureAuthorization(new AuthorizationService(prisma as unknown as import("./modules/iam/services/authorization.service.js").AuthorizationPrisma));
const addresses = new AddressDataService();
const oms = new OmsService(new OmsRepository(prisma), audit, addresses, new OmsDocumentsService(), new TrackingQrService(), new IdempotencyService(prisma));
const omsRouter = buildOmsRouter(new OmsController(oms), tokens, iam);
const wmsRouter = buildWmsRouter(new WmsController(new WmsService(new WmsRepository(prisma), audit)), tokens, iam);
const fleetRouter = buildFleetRouter(new FleetController(new FleetService(new FleetRepository(prisma), audit)), tokens, iam);
const tmsRepository = new TmsRepository(prisma);
const tmsRouter = buildTmsRouter(new TmsController(new TmsService(tmsRepository, audit, new IdempotencyService(prisma))), tokens, iam);
const tripPositionCache = createLazyTripPositionCache(env.REDIS_URL);
/** One process owns the live stream, so Socket.IO runs without a Redis adapter. */
export const tripPositionGateway = new TripPositionGateway();
const tripPositionService = new TripPositionService(new TripPositionRepository(prisma), tmsRepository, tripPositionCache, tripPositionGateway, audit);
const tripPositionRouter = buildTripPositionRouter(new TripPositionController(tripPositionService), tokens, iam);
/** Planned road route: one shared cache and one routing provider for the whole process. */
const tripRouteService = new TripRouteService(
  new TripRouteRepository(prisma),
  tmsRepository,
  createLazyRoutePlanCache(env.REDIS_URL),
  createOsrmRoutingProvider({ baseUrl: env.ROUTING_API_URL, timeoutMs: env.ROUTING_TIMEOUT_MS }),
);
const tripRouteRouter = buildTripRouteRouter(new TripRouteController(tripRouteService), tokens, iam);
/** Vehicle/driver availability: one service shared by the create screen, the assignment command and Loading. */
const tripResourceRouter = buildTripResourceRouter(
  new TripResourceController(new TripResourceService(new TripResourceRepository(prisma), tmsRepository, audit), tripRouteService),
  tokens,
  iam,
);

/** Attaches the live position stream to the HTTP server created by server.ts. */
export const attachTripPositionGateway = (httpServer: HttpServer): void => {
  tripPositionGateway.attach(httpServer, {
    tokens,
    iam,
    cache: tripPositionCache,
    authorizeTrip: (userId, tripId) => tripPositionService.canViewTrip(tripId, userId),
    authorizeFleet: (userId) => tripPositionService.fleetScope(userId),
  });
};
const locationsRouter = buildLocationsRouter(new LocationsController(addresses), tokens, iam);
const trackingService = new TrackingService(new TrackingRepository(prisma));
const trackingRouter = buildTrackingRouter(new TrackingController(trackingService, new TrackingQrService()), tokens, iam);
const manifestsRouter = buildManifestsRouter(new ManifestController(new ManifestService(new ManifestRepository(prisma), audit)), tokens, iam);
const billingRouter = buildBillingRouter(new BillingController(new BillingService(new BillingRepository(prisma), audit)), tokens, iam);
const reportsRouter = buildReportsRouter(new ReportController(new ReportService(new ReportRepository(prisma))), tokens, iam, new ExportController(new ExportService(new ExportRepository(prisma))));
const publicInquiryRouter = buildPublicInquiryRouter(
  new PublicInquiryController(new PublicInquiryService(new PublicInquiryRepository(prisma))),
  tokens,
  iam,
);
const approvalsRouter = buildApprovalsRouter(new ApprovalController(
  new ApprovalService(new ApprovalRepository(prisma), audit),
  new DepartureService(new DepartureRepository(prisma), audit),
), tokens, iam);

export const createApp = () => {
  const app = express();
  app.disable("x-powered-by");
  app.use(requestId);
  app.use(pinoHttp({ logger }) as unknown as RequestHandler);
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN.split(",").map((origin) => origin.trim()), credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.get("/health", (_request, response) => response.status(200).json({ status: "ok" }));
  app.use("/api/v1/auth", authLimiter);
  app.use("/api/v1/public", publicLimiter);
  app.use("/api/v1", apiLimiter);
  app.use("/api/v1", publicInquiryRouter);
  app.use("/api/v1", iamRouter);
  app.use("/api/v1/audit", auditRouter);
  app.use("/api/v1", omsRouter);
  app.use("/api/v1", wmsRouter);
  app.use("/api/v1", fleetRouter);
  // Mounted before the TMS router: `/trips/route-preview` must not be read as `/trips/:id`.
  app.use("/api/v1", tripResourceRouter);
  app.use("/api/v1", tmsRouter);
  app.use("/api/v1", tripPositionRouter);
  app.use("/api/v1", tripRouteRouter);
  app.use("/api/v1", locationsRouter);
  app.use("/api/v1", trackingRouter);
  app.use("/api/v1", manifestsRouter);
  app.use("/api/v1", approvalsRouter);
  app.use("/api/v1", billingRouter);
  app.use("/api/v1", reportsRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
};
