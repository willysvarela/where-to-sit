import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminPassword = await bcrypt.hash("admin123", 10);
  const operatorPassword = await bcrypt.hash("operator123", 10);

  await prisma.user.upsert({
    where: { email: "admin@wheretosit.local" },
    update: {},
    create: {
      email: "admin@wheretosit.local",
      name: "Admin",
      password: adminPassword,
      role: Role.ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: "operator@wheretosit.local" },
    update: {},
    create: {
      email: "operator@wheretosit.local",
      name: "Operator",
      password: operatorPassword,
      role: Role.OPERATOR,
    },
  });

  const defaultSettings = [
    { key: "FRAME_INTERVAL_SECONDS", value: process.env.FRAME_INTERVAL_SECONDS ?? "3" },
    { key: "CONFIDENCE_THRESHOLD", value: process.env.CONFIDENCE_THRESHOLD ?? "0.6" },
    { key: "CONSECUTIVE_FRAMES", value: process.env.CONSECUTIVE_FRAMES ?? "2" },
  ];

  for (const setting of defaultSettings) {
    await prisma.setting.upsert({
      where: { key: setting.key },
      update: {},
      create: setting,
    });
  }

  console.log("Seed complete.");
  console.log("  admin@wheretosit.local / admin123");
  console.log("  operator@wheretosit.local / operator123");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
