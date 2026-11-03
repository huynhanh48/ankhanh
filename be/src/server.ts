import { createServer, type Server } from "node:http";
import { attachTripPositionGateway, createApp } from "./app.js";
import { env } from "./config/env.js";
import { bootstrapSystemData } from "./modules/iam/system-bootstrap.js";
import { prisma } from "./shared/database/prisma.js";
import { logger } from "./shared/logger/logger.js";

let server: Server | undefined;

const start = async (): Promise<void> => {
  const bootstrap = await bootstrapSystemData(prisma, {
    adminEmail: process.env.ADMIN_EMAIL ?? process.env.ADMIN,
    adminPassword: process.env.ADMIN_PASSWORD ?? process.env.PASSWORD,
    updateExistingPassword: false,
  });
  logger.info(
    { adminEmail: bootstrap.adminEmail, adminCreated: bootstrap.adminCreated },
    bootstrap.adminEmail ? "System administrator bootstrap verified" : "Administrator bootstrap skipped: ADMIN/PASSWORD not configured",
  );

  const app = createApp();
  server = createServer(app);
  attachTripPositionGateway(server);
  server.listen(env.PORT, env.HOST, () => logger.info({ port: env.PORT, host: env.HOST }, "HTTP server listening"));
};

const shutdown = async (signal: string) => {
  logger.info({ signal }, "Shutting down");
  server?.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  if (!server) {
    await prisma.$disconnect();
    process.exit(0);
  }
};

process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));

void start().catch(async (error: unknown) => {
  logger.fatal({ err: error }, "Application startup failed");
  await prisma.$disconnect();
  process.exit(1);
});
