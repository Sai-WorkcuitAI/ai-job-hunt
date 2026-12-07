// Hourly contract job feed. Pulls new contract software postings from Dice,
// Insight Global, TEKsystems, Randstad and Motion Recruitment into FeedJob
// rows, which the /feed page lists for review. Plain HTTP + parsing only.
//
// Run by the ai-job-hunt-feed.timer systemd unit (see docs/contract-feed.md),
// by the "Fetch now" button on /feed, or by hand:
//
//   npm run feed:fetch
//   npm run feed:fetch -- --sites dice,randstad --max-new 20
//   npm run feed:fetch -- --dry-run            # fetch 2 per site, print, save nothing
//
// Flags:
//   --sites a,b        Only these sites (dice, insightglobal, teksystems, randstad, motion)
//   --keywords "a|b"   Search terms (default: FEED_KEYWORDS env, else the built-in list)
//   --max-new N        New postings to fetch per site per run (default 60)
//   --max-age-days N   Ignore postings older than this (default 3)
//   --dry-run          Don't touch the database; fetch a couple per site and print them

import "dotenv/config";
import { promises as fs } from "node:fs";
import path from "node:path";
import { DEFAULT_KEYWORDS, runFeed, type FeedStore } from "../src/lib/feed/run";
import { FEED_SITE_IDS } from "../src/lib/feed/sites";
import type { FeedSiteId } from "../src/lib/feed/types";

function arg(flag: string): string | null {
  const a = process.argv.slice(2);
  const i = a.indexOf(flag);
  return i >= 0 ? (a[i + 1] ?? null) : null;
}
const has = (flag: string) => process.argv.slice(2).includes(flag);

const dryRun = has("--dry-run");
const sitesArg = arg("--sites");
const sites = sitesArg
  ? (sitesArg.split(",").map((s) => s.trim()) as FeedSiteId[]).filter((s) => FEED_SITE_IDS.includes(s))
  : undefined;
const kwRaw = arg("--keywords") ?? process.env.FEED_KEYWORDS ?? "";
const keywords = kwRaw
  .split(/[|,]/)
  .map((s) => s.trim())
  .filter(Boolean);
const maxNew = Number(arg("--max-new") ?? (dryRun ? 2 : 60));
const maxAgeDays = Number(arg("--max-age-days") ?? 3);

// One run at a time (the timer, the button and a manual run can overlap).
const lockPath = path.join(process.cwd(), ".scratch", "feed.lock");
async function takeLock(): Promise<boolean> {
  await fs.mkdir(path.dirname(lockPath), { recursive: true });
  try {
    const old = Number(await fs.readFile(lockPath, "utf8"));
    if (old && old !== process.pid) {
      try {
        process.kill(old, 0); // still running?
        return false;
      } catch {
        /* stale lock */
      }
    }
  } catch {
    /* no lock */
  }
  await fs.writeFile(lockPath, String(process.pid));
  return true;
}

function memoryStore(): FeedStore {
  return {
    knownIds: async () => new Set(),
    touch: async () => {},
    insert: async (site, j, flags, status) => {
      console.log(
        `\n[${site}] ${status.toUpperCase()} ${j.title} | ${j.company ?? "?"} | ${j.location ?? "?"} | ` +
          `${j.payText ?? "no pay"} | ${j.employmentType ?? "?"} | posted ${j.postedAt?.toISOString() ?? "?"}` +
          `\n  ${j.url}\n  flags: ${flags.join(", ") || "none"} | JD ${j.jdText.length} chars: ` +
          j.jdText.slice(0, 160).replace(/\s+/g, " "),
      );
    },
    startRun: async () => null,
    finishRun: async () => {},
  };
}

async function main() {
  if (!dryRun && !(await takeLock())) {
    console.log("Another feed run is in progress; exiting.");
    return;
  }
  const started = Date.now();
  let store: FeedStore;
  let disconnect = async () => {};
  if (dryRun) {
    store = memoryStore();
  } else {
    const { PrismaClient } = await import("../src/generated/prisma/client.js");
    const prisma = new PrismaClient();
    disconnect = () => prisma.$disconnect();
    store = {
      async knownIds(site, ids) {
        const rows = await prisma.feedJob.findMany({
          where: { site, externalId: { in: ids } },
          select: { externalId: true },
        });
        return new Set(rows.map((r) => r.externalId));
      },
      async touch(site, ids) {
        if (ids.length === 0) return;
        await prisma.feedJob.updateMany({
          where: { site, externalId: { in: ids } },
          data: { lastSeenAt: new Date() },
        });
      },
      async insert(site, j, flags, status) {
        await prisma.feedJob.upsert({
          where: { site_externalId: { site, externalId: j.externalId } },
          update: { lastSeenAt: new Date() },
          create: {
            site,
            externalId: j.externalId,
            title: j.title.slice(0, 300),
            company: j.company,
            location: j.location,
            remote: j.remote,
            url: j.url,
            jdText: j.jdText,
            employmentType: j.employmentType,
            payText: j.payText,
            postedAt: j.postedAt,
            flags: JSON.stringify(flags),
            status,
          },
        });
      },
      async startRun(site) {
        return (await prisma.feedRun.create({ data: { site } })).id;
      },
      async finishRun(id, r) {
        if (id == null) return;
        await prisma.feedRun.update({
          where: { id },
          data: { finishedAt: new Date(), listed: r.listed, inserted: r.inserted, error: r.error },
        });
      },
    };
  }

  try {
    const results = await runFeed({
      sites,
      keywords: keywords.length ? keywords : DEFAULT_KEYWORDS,
      maxNewPerSite: maxNew,
      maxAgeDays,
      store,
    });
    const total = results.reduce((n, r) => n + r.inserted, 0);
    const failed = results.filter((r) => r.error).map((r) => r.site);
    console.log(
      `\nDone in ${Math.round((Date.now() - started) / 1000)}s: ${total} new posting${total === 1 ? "" : "s"}` +
        (failed.length ? `; problems with ${failed.join(", ")}` : ""),
    );
  } finally {
    await disconnect();
    if (!dryRun) await fs.rm(lockPath, { force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
