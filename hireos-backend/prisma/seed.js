// prisma/seed.js — demo admin + a couple of teammates for the demo company.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Seeding database...");

  const hashedPw = await bcrypt.hash("demo1234", 10);
  const COMPANY = "HireOS Demo";

  const maya = await prisma.user.upsert({
    where: { email: "maya@hireos.io" },
    update: {},
    create: {
      name: "Maya Chen",
      email: "maya@hireos.io",
      password: hashedPw,
      role: "ADMIN",
      company: COMPANY,
    },
  });

  const teammates = await Promise.all([
    prisma.user.upsert({
      where: { email: "arjun@hireos.io" },
      update: {},
      create: {
        name: "Arjun Mehta",
        email: "arjun@hireos.io",
        password: hashedPw,
        role: "RECRUITER",
        company: COMPANY,
      },
    }),
    prisma.user.upsert({
      where: { email: "priya@hireos.io" },
      update: {},
      create: {
        name: "Priya Nair",
        email: "priya@hireos.io",
        password: hashedPw,
        role: "HR",
        company: COMPANY,
      },
    }),
  ]);

  console.log("✅ Seed complete!");
  console.log("👤 Demo login: maya@hireos.io / demo1234");
  console.log("👤 Teammates: arjun@hireos.io / priya@hireos.io (same password)");
  console.log("💡 Apna account banana ho toh /signup pe jaao");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });