// The hourly feed run: list each site, skip postings we already have, fetch
// the new ones, flag them, and hand them to a store. The store is injected so
// the same code runs against Prisma (scripts/fetch-feed.ts) or in memory
// (dry runs and tests).

import { computeFlags, type FeedFlag } from "./flags";
import { isContractType, looksLikeSoftwareRole } from "./filter";
import { HttpError, makeHttp } from "./http";
import { dice } from "./sites/dice";
import { insightglobal } from "./sites/insightglobal";
import { motion } from "./sites/motion";
import { randstad } from "./sites/randstad";
import { teksystems } from "./sites/teksystems";
import type { FeedJobDraft, FeedListing, FeedSite, FeedSiteId } from "./types";

export const FEED_SITES: FeedSite[] = [dice, insightglobal, teksystems, randstad, motion];

export const DEFAULT_KEYWORDS = [
  "software engineer",
  "full stack developer",
  "frontend developer",
  "angular developer",
  "react developer",
  "node developer",
  "ai engineer",
];

// "new" postings show in the Feed. "skipped" ones are kept only so the next
// run doesn't fetch them again (not software, not contract, or too old).
export type FeedStatus = "new" | "skipped";

export type FeedStore = {
  knownIds(site: FeedSiteId, ids: string[]): Promise<Set<string>>;
  touch(site: FeedSiteId, ids: string[]): Promise<void>;
  insert(site: FeedSiteId, job: FeedJobDraft, flags: FeedFlag[], status: FeedStatus): Promise<void>;
  startRun(site: FeedSiteId): Promise<number | null>;
  finishRun(runId: number | null, r: { listed: number; inserted: number; error: string | null }): Promise<void>;
};

export type SiteResult = {
  site: FeedSiteId;
  listed: number;
  known: number;
  fetched: number;
  inserted: number;
  skipped: number;
  errors: number;
  error: string | null;
};

export type RunOptions = {
  sites?: FeedSiteId[];
  keywords?: string[];
  maxNewPerSite?: number;
  maxAgeDays?: number;
  minGapMs?: number;
  store: FeedStore;
  log?: (msg: string) => void;
};

// Node's fetch says only "fetch failed"; the cause has the useful part.
function errText(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const c = (e as Error & { cause?: { code?: string; message?: string } }).cause;
  return c ? `${e.message} (${c.code ?? c.message})` : e.message;
}

function skipReason(job: FeedJobDraft, site: FeedSite, maxAgeMs: number): string | null {
  if (!looksLikeSoftwareRole(job.title)) return "not a software role";
  // Dice, Randstad and Motion are filtered to contract roles by URL; the others
  // are checked at list time. Only reject when the posting says otherwise.
  if (job.employmentType && !isContractType(job.employmentType) && site.id !== "dice") return "not contract";
  if (job.postedAt && Date.now() - job.postedAt.getTime() > maxAgeMs) return "too old";
  if (job.jdText.length < 80) return "no description";
  return null;
}

export async function runSite(site: FeedSite, opts: RunOptions): Promise<SiteResult> {
  const log = (m: string) => (opts.log ?? console.log)(`[${site.id}] ${m}`);
  const maxNew = opts.maxNewPerSite ?? 60;
  const maxAgeMs = (opts.maxAgeDays ?? 3) * 86_400_000;
  const http = makeHttp({ minGapMs: opts.minGapMs });
  const ctx = { ...http, keywords: opts.keywords ?? DEFAULT_KEYWORDS, log };
  const r: SiteResult = {
    site: site.id,
    listed: 0,
    known: 0,
    fetched: 0,
    inserted: 0,
    skipped: 0,
    errors: 0,
    error: null,
  };
  const runId = await opts.store.startRun(site.id);
  try {
    const raw = await site.list(ctx);
    const byId = new Map<string, FeedListing>();
    for (const l of raw) if (!byId.has(l.externalId)) byId.set(l.externalId, l);
    const listings = [...byId.values()];
    r.listed = listings.length;

    const known = await opts.store.knownIds(
      site.id,
      listings.map((l) => l.externalId),
    );
    r.known = known.size;
    await opts.store.touch(site.id, [...known]);

    // Cheap filters first, using what the search page already told us.
    const fresh = listings.filter((l) => {
      if (known.has(l.externalId)) return false;
      if (l.title && !looksLikeSoftwareRole(l.title)) return false;
      if (l.postedAt && Date.now() - l.postedAt.getTime() > maxAgeMs) return false;
      return true;
    });
    // Newest first when the site tells us dates.
    fresh.sort((a, b) => (b.postedAt?.getTime() ?? 0) - (a.postedAt?.getTime() ?? 0));
    if (fresh.length > maxNew) log(`${fresh.length} new, fetching the first ${maxNew} this run`);

    let blocked = 0;
    for (const l of fresh.slice(0, maxNew)) {
      try {
        const job = await site.detail(l, ctx);
        r.fetched++;
        blocked = 0;
        if (!job) continue;
        const why = skipReason(job, site, maxAgeMs);
        const flags = computeFlags(`${job.title}\n${job.jdText}`);
        await opts.store.insert(site.id, job, flags, why ? "skipped" : "new");
        if (why) r.skipped++;
        else r.inserted++;
      } catch (e) {
        r.errors++;
        log(`detail failed for ${l.url}: ${errText(e)}`);
        // Back off from a site that has started refusing us.
        if (e instanceof HttpError && (e.status === 403 || e.status === 429)) {
          if (++blocked >= 3) {
            r.error = `stopped after repeated HTTP ${e.status}`;
            break;
          }
        }
      }
    }
  } catch (e) {
    r.error = errText(e);
  }
  await opts.store.finishRun(runId, { listed: r.listed, inserted: r.inserted, error: r.error });
  log(
    r.error && r.listed === 0
      ? `ERROR ${r.error}`
      : `${r.listed} listed, ${r.known} already had, ${r.inserted} new, ${r.skipped} skipped, ${r.errors} errors` +
          (r.error ? ` (${r.error})` : ""),
  );
  return r;
}

export async function runFeed(opts: RunOptions): Promise<SiteResult[]> {
  const sites = FEED_SITES.filter((s) => !opts.sites || opts.sites.includes(s.id));
  // Sites run side by side; requests within a site are spaced out.
  return Promise.all(sites.map((s) => runSite(s, opts)));
}
