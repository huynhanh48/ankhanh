import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { bootstrapSystemData, SYSTEM_PERMISSIONS } from "../src/modules/iam/system-bootstrap.js";

const prisma = new PrismaClient();

async function main() {
  const result = await bootstrapSystemData(prisma, {
    adminEmail: process.env.ADMIN_EMAIL ?? process.env.ADMIN,
    adminPassword: process.env.ADMIN_PASSWORD ?? process.env.PASSWORD,
    updateExistingPassword: true,
  });
  console.log(`Seeded ${SYSTEM_PERMISSIONS.length} permissions and administrator ${result.adminEmail ?? "(not configured)"}.`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
