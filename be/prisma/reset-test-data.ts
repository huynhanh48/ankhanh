import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { bootstrapSystemData } from "../src/modules/iam/system-bootstrap.js";

/**
 * Wipes every row of the development database and brings back only the system data
 * (permissions, the ORG_ADMIN role and the administrator account from ADMIN/PASSWORD).
 *
 * Run it only when a clean database is wanted for testing:
 *   npm run prisma:reset
 *
 * TRUNCATE ... CASCADE is used so the wipe is not affected by foreign-key order; every business
 * table (shipments, packages, hubs, routes, trips, GPS history, audit, tokens) is emptied.
 */
const prisma = new PrismaClient();

async function main() {
  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (!tables.length) {
    console.log("No tables to truncate.");
  } else {
    const list = tables.map((row) => `"public"."${row.tablename}"`).join(", ");
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
    console.log(`Truncated ${tables.length} tables.`);
  }

  const result = await bootstrapSystemData(prisma, {
    adminEmail: process.env.ADMIN_EMAIL ?? process.env.ADMIN,
    adminPassword: process.env.ADMIN_PASSWORD ?? process.env.PASSWORD,
    updateExistingPassword: true,
  });
  console.log(`Recreated system data: administrator ${result.adminEmail ?? "(not configured)"} (created: ${result.adminCreated}).`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
