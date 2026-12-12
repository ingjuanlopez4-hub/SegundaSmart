import { rm } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

// Remove the photos the E2E run stored under public/uploads/<businessId>.
export default async function teardown() {
  const prisma = new PrismaClient({ datasources: { db: { url: "file:./e2e.db" } } });
  try {
    const businesses = await prisma.business.findMany({ select: { id: true } });
    await Promise.all(
      businesses.map(({ id }) =>
        rm(path.join(process.cwd(), "public", "uploads", id), { recursive: true, force: true }),
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}
