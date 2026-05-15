// Upserts companies from data/companies.seed.json into the DB.
// Safe to run repeatedly — existing rows are updated by name.
//
// Run: npm run companies:import   (alias not registered; invoke via tsx)

import "dotenv/config";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "../src/generated/prisma/client.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedPath = path.resolve(__dirname, "..", "data", "companies.seed.json");

type SeedRow = {
  name: string;
  atsProvider: string;
  atsSlug: string;
  sponsorsH1b?: string;
  url?: string | null;
  notes?: string | null;
};

const prisma = new PrismaClient();

async function main() {
  const raw = await fs.readFile(seedPath, "utf-8");
  const rows = JSON.parse(raw) as SeedRow[];
  let created = 0;
  let updated = 0;
  for (const r of rows) {
    const existing = await prisma.company.findUnique({ where: { name: r.name } });
    if (existing) {
      await prisma.company.update({
        where: { id: existing.id },
        data: {
          atsProvider: r.atsProvider,
          atsSlug: r.atsSlug,
          sponsorsH1b: r.sponsorsH1b || "unknown",
          url: r.url ?? null,
          notes: r.notes ?? null,
        },
      });
      updated++;
    } else {
      await prisma.company.create({
        data: {
          name: r.name,
          atsProvider: r.atsProvider,
          atsSlug: r.atsSlug,
          sponsorsH1b: r.sponsorsH1b || "unknown",
          url: r.url ?? null,
          notes: r.notes ?? null,
        },
      });
      created++;
    }
  }
  const total = await prisma.company.count();
  console.log(JSON.stringify({ seedRows: rows.length, created, updated, total }, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
