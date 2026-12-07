// Contract job feed: postings fetched every hour by scripts/fetch-feed.ts.
// Review here, press Tailor to turn one into a thread, or Dismiss it.

import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { HIDDEN_BY_DEFAULT, parseFlags } from "@/lib/feed/flags";
import { FEED_SITE_IDS, FEED_SITE_NAMES } from "@/lib/feed/sites";
import { relativeTime } from "@/lib/feed/time";
import type { FeedSiteId } from "@/lib/feed/types";
import { FeedActions } from "@/components/feed/FeedActions";
import { FeedFetchButton } from "@/components/feed/FeedFetchButton";
import { FeedSearch } from "@/components/feed/FeedSearch";
import { FlagBadges } from "@/components/feed/FlagBadges";
import { ScorePill } from "@/components/MatchScore";
import { loadProfileTexts, scoreProfiles } from "@/lib/match-score-server";

export const dynamic = "force-dynamic";

type SP = Promise<{ [k: string]: string | string[] | undefined }>;

const PAGE_SIZE = 25;
const SHOWS = ["new", "dismissed", "tailored"] as const;

export default async function FeedPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const str = (k: string) => ((sp[k] as string) || "").trim();
  const q = str("q");
  const site = (FEED_SITE_IDS as string[]).includes(str("site")) ? (str("site") as FeedSiteId) : null;
  const show = (SHOWS as readonly string[]).includes(str("show")) ? str("show") : "new";
  const showAll = str("all") === "1";
  const pageParam = Number(sp.page);
  const requestedPage = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;

  const statusWhere: Prisma.FeedJobWhereInput =
    show === "tailored" ? { status: { in: ["tailored", "tailoring"] } } : { status: show };
  const hideWhere: Prisma.FeedJobWhereInput = showAll
    ? {}
    : { NOT: HIDDEN_BY_DEFAULT.map((f) => ({ flags: { contains: `"${f}"` } })) };
  const where: Prisma.FeedJobWhereInput = {
    ...statusWhere,
    ...(site ? { site } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q } },
            { company: { contains: q } },
            { location: { contains: q } },
            { jdText: { contains: q } },
          ],
        }
      : {}),
    AND: [hideWhere],
  };

  const [matching, hiddenCount, perSite, runs] = await Promise.all([
    prisma.feedJob.count({ where }),
    showAll
      ? Promise.resolve(0)
      : prisma.feedJob.count({
          where: { ...where, AND: [{ OR: HIDDEN_BY_DEFAULT.map((f) => ({ flags: { contains: `"${f}"` } })) }] },
        }),
    prisma.feedJob.groupBy({ by: ["site"], where: { status: "new" }, _count: { _all: true } }),
    prisma.feedRun.findMany({ orderBy: { startedAt: "desc" }, take: 60 }),
  ]);
  const pageCount = Math.max(1, Math.ceil(matching / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const rows = await prisma.feedJob.findMany({
    where,
    orderBy: [{ postedAt: { sort: "desc", nulls: "last" } }, { firstSeenAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      site: true,
      title: true,
      company: true,
      location: true,
      payText: true,
      employmentType: true,
      postedAt: true,
      firstSeenAt: true,
      flags: true,
      status: true,
      jobId: true,
      url: true,
      jdText: true,
    },
  });

  // Best-matching resume profile per posting (keyword match, no AI).
  const profileTexts = rows.length ? await loadProfileTexts() : [];
  const bestMatch = new Map(
    rows.map((r) => {
      const best = scoreProfiles(profileTexts, r.title, r.jdText)
        .filter((s) => s.match)
        .sort((a, b) => b.match!.score - a.match!.score)[0];
      return [r.id, best ? { name: best.name, score: best.match!.score } : null] as const;
    }),
  );

  const newBySite = Object.fromEntries(perSite.map((p) => [p.site, p._count._all])) as Record<string, number>;
  const lastRun: Record<string, (typeof runs)[number]> = {};
  const lastGood: Record<string, Date> = {};
  for (const r of runs) {
    if (!lastRun[r.site]) lastRun[r.site] = r;
    if (!lastGood[r.site] && r.finishedAt && !r.error) lastGood[r.site] = r.finishedAt;
  }

  const href = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v) next.set(k, v);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in patch)) next.delete("page");
    const qs = next.toString();
    return qs ? `/feed?${qs}` : "/feed";
  };
  const chip = (active: boolean) =>
    `inline-flex items-center min-h-[36px] px-3 rounded-full border text-sm ${
      active ? "border-accent bg-accent-soft text-accent font-medium" : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50"
    }`;
  const totalNew = Object.values(newBySite).reduce((a, b) => a + b, 0);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Contract feed</h1>
          <p className="text-sm text-zinc-500">W2 contract postings, fetched every hour.</p>
        </div>
        <FeedFetchButton />
      </div>

      {/* Per-site status: new count and when it last worked. */}
      <div className="flex flex-wrap gap-2">
        <Link href={href({ site: null })} className={chip(!site)}>
          All sites · {totalNew}
        </Link>
        {FEED_SITE_IDS.map((s) => {
          const r = lastRun[s];
          const broken = r?.error && r.listed === 0;
          return (
            <Link
              key={s}
              href={href({ site: s })}
              className={chip(site === s)}
              title={
                r
                  ? `Last run ${relativeTime(r.startedAt)}${r.error ? `: ${r.error}` : ""}. Last good fetch ${relativeTime(lastGood[s] ?? null)}.`
                  : "Not fetched yet"
              }
            >
              {broken && <span className="mr-1.5 h-2 w-2 rounded-full bg-red-500" aria-label="failing" />}
              {FEED_SITE_NAMES[s]} · {newBySite[s] ?? 0}
            </Link>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
        <div className="flex-1">
          <Suspense>
            <FeedSearch />
          </Suspense>
        </div>
        <div className="flex gap-2">
          {SHOWS.map((s) => (
            <Link key={s} href={href({ show: s === "new" ? null : s })} className={chip(show === s)}>
              {s === "new" ? "To review" : s === "dismissed" ? "Dismissed" : "Tailored"}
            </Link>
          ))}
        </div>
      </div>

      {!showAll && hiddenCount > 0 && (
        <p className="text-sm text-zinc-500">
          Hiding {hiddenCount} USC/GC-only or clearance posting{hiddenCount === 1 ? "" : "s"}.{" "}
          <Link href={href({ all: "1" })} className="text-accent hover:underline">
            Show them
          </Link>
        </p>
      )}
      {showAll && (
        <p className="text-sm text-zinc-500">
          Showing everything, including USC/GC-only and clearance.{" "}
          <Link href={href({ all: null })} className="text-accent hover:underline">
            Hide those
          </Link>
        </p>
      )}

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-16 text-center text-zinc-600">
          {runs.length === 0
            ? "Nothing fetched yet. Press Fetch now, or wait for the hourly run."
            : "No postings match."}
        </div>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-xl border border-zinc-200 bg-white p-4">
              <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      href={`/feed/${r.id}`}
                      className="font-medium text-zinc-900 hover:text-accent hover:underline"
                    >
                      {r.title}
                    </Link>
                    {bestMatch.get(r.id) && (
                      <span className="inline-flex items-center gap-1 text-xs text-zinc-500" title="Best keyword match among your resume profiles">
                        <ScorePill score={bestMatch.get(r.id)!.score} />
                        {bestMatch.get(r.id)!.name}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-sm text-zinc-600">
                    {[r.company, r.location, r.payText].filter(Boolean).join(" · ")}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400">
                    <span>{FEED_SITE_NAMES[r.site as FeedSiteId] ?? r.site}</span>
                    <span>· posted {relativeTime(r.postedAt ?? r.firstSeenAt)}</span>
                    {r.employmentType && <span>· {r.employmentType}</span>}
                    <a href={r.url} target="_blank" rel="noreferrer" className="hover:text-accent hover:underline">
                      · original ↗
                    </a>
                    <FlagBadges flags={parseFlags(r.flags)} />
                  </div>
                </div>
                <FeedActions id={r.id} status={r.status} jobId={r.jobId} compact />
              </div>
            </li>
          ))}
        </ul>
      )}

      {matching > PAGE_SIZE && (
        <nav className="flex items-center justify-between gap-3" aria-label="Pagination">
          <span className="text-sm text-zinc-500">
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, matching)} of {matching}
          </span>
          <div className="flex items-center gap-2 text-sm">
            {page > 1 ? (
              <Link
                href={href({ page: page - 1 > 1 ? String(page - 1) : null })}
                className="flex items-center min-h-[44px] px-4 rounded-lg border border-zinc-300 bg-white font-medium text-zinc-700 hover:bg-zinc-50"
              >
                ← Newer
              </Link>
            ) : null}
            <span className="text-zinc-500 px-1">
              Page {page} of {pageCount}
            </span>
            {page < pageCount ? (
              <Link
                href={href({ page: String(page + 1) })}
                className="flex items-center min-h-[44px] px-4 rounded-lg border border-zinc-300 bg-white font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Older →
              </Link>
            ) : null}
          </div>
        </nav>
      )}
    </div>
  );
}
