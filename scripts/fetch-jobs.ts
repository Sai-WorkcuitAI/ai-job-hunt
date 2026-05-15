// Fetches jobs from every enabled Company's ATS board and upserts them as Job
// rows keyed on (companyId, externalId). Idempotent — re-running keeps the
// most recent JD + title and never duplicates.
//
// Pre-filters titles via looksLikeDeveloperRole() so we don't pollute the DB
// with sales engineers, EMs, etc.
//
// Flags:
//   --companies 1,3,7      Only fetch from these company IDs (default: all enabled)
//   --role-keyword "ios"   Additional case-insensitive substring filter on job titles
//
// Run: npm run jobs:fetch [-- --companies 1,3 --role-keyword "ios"]

import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { fetchFromProvider, looksLikeDeveloperRole } from "../src/lib/ats/index.js";

const prisma = new PrismaClient();

type CliArgs = {
  companyIds: number[] | null;
  roleKeyword: string | null;
};

function parseArgs(): CliArgs {
  const a = process.argv.slice(2);
  const get = (flag: string) => {
    const i = a.indexOf(flag);
    return i >= 0 ? a[i + 1] : null;
  };
  const raw = get("--companies");
  const companyIds = raw
    ? raw.split(",").map((s) => Number(s.trim())).filter((n) => Number.isInteger(n))
    : null;
  const roleKeyword = get("--role-keyword");
  return {
    companyIds: companyIds && companyIds.length > 0 ? companyIds : null,
    roleKeyword: roleKeyword && roleKeyword.trim().length > 0 ? roleKeyword.trim() : null,
  };
}

type CompanyResult = {
  company: string;
  fetched: number;
  devRoles: number;
  inserted: number;
  updated: number;
  error?: string;
};

function matchesAnyKeyword(title: string, keywords: string[]): boolean {
  if (keywords.length === 0) return true;
  const lower = title.toLowerCase();
  return keywords.some((kw) => lower.includes(kw));
}

async function processCompany(
  company: { id: number; name: string; atsProvider: string; atsSlug: string },
  roleKeywords: string[],
): Promise<CompanyResult> {
  const result: CompanyResult = {
    company: company.name,
    fetched: 0,
    devRoles: 0,
    inserted: 0,
    updated: 0,
  };
  try {
    const jobs = await fetchFromProvider(company.atsProvider, company.atsSlug);
    result.fetched = jobs.length;
    for (const j of jobs) {
      if (!looksLikeDeveloperRole(j.title)) continue;
      if (!matchesAnyKeyword(j.title, roleKeywords)) continue;
      result.devRoles++;

      const existing = await prisma.job.findUnique({
        where: {
          companyId_externalId: {
            companyId: company.id,
            externalId: j.externalId,
          },
        },
      });
      if (existing) {
        await prisma.job.update({
          where: { id: existing.id },
          data: {
            title: j.title,
            location: j.location,
            remote: j.remote,
            url: j.url,
            jdText: j.jdText,
          },
        });
        result.updated++;
      } else {
        await prisma.job.create({
          data: {
            companyId: company.id,
            externalId: j.externalId,
            title: j.title,
            location: j.location,
            remote: j.remote,
            url: j.url,
            jdText: j.jdText,
            status: "new",
          },
        });
        result.inserted++;
      }
    }
    await prisma.company.update({
      where: { id: company.id },
      data: { lastFetchedAt: new Date() },
    });
  } catch (e) {
    result.error = e instanceof Error ? e.message : String(e);
  }
  return result;
}

async function main() {
  const args = parseArgs();
  // `--role-keyword` is parsed as comma- or pipe-separated alternatives. A
  // job title only needs to contain ONE of them (case-insensitive substring).
  const roleKeywords: string[] = args.roleKeyword
    ? args.roleKeyword
        .split(/[,|]/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length > 0)
    : [];

  const companies = await prisma.company.findMany({
    where: {
      enabled: true,
      ...(args.companyIds ? { id: { in: args.companyIds } } : {}),
    },
    orderBy: { name: "asc" },
  });
  if (companies.length === 0) {
    console.error(
      args.companyIds
        ? `No enabled companies match the filter [${args.companyIds.join(",")}].`
        : "No enabled companies. Run `tsx scripts/import-companies.ts`.",
    );
    process.exit(1);
  }

  console.log(
    `Fetching from ${companies.length} compan${companies.length === 1 ? "y" : "ies"}${
      roleKeywords.length > 0 ? ` (title contains any of: ${roleKeywords.join(" | ")})` : ""
    }`,
  );

  const results: CompanyResult[] = [];
  // Cap concurrency so we don't hammer any single host or trip rate limits.
  const concurrency = 5;
  for (let i = 0; i < companies.length; i += concurrency) {
    const batch = companies.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map((c) => processCompany(c, roleKeywords)));
    for (const r of batchResults) {
      results.push(r);
      const status = r.error ? `ERROR ${r.error}` : `${r.inserted} new, ${r.updated} updated (${r.devRoles}/${r.fetched} dev)`;
      console.log(`${r.company}: ${status}`);
    }
  }

  const totals = results.reduce(
    (acc, r) => ({
      fetched: acc.fetched + r.fetched,
      devRoles: acc.devRoles + r.devRoles,
      inserted: acc.inserted + r.inserted,
      updated: acc.updated + r.updated,
      errors: acc.errors + (r.error ? 1 : 0),
    }),
    { fetched: 0, devRoles: 0, inserted: 0, updated: 0, errors: 0 },
  );
  console.log("\n--- totals ---");
  console.log(JSON.stringify(totals, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
