import Link from "next/link";
import { prisma } from "@/lib/db";
import { ThreadsControls } from "@/components/threads/ThreadsControls";
import { ThreadsSummary } from "@/components/threads/ThreadsSummary";
import { statusPillClasses } from "@/lib/thread-status";

type SP = Promise<{ [k: string]: string | string[] | undefined }>;

const PAGE_SIZE = 25;

function fmtDate(d: Date): string {
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function relativeTime(d: Date): string {
  const diff = Date.now() - d.getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return fmtDate(d);
}

export default async function ThreadsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = ((sp.q as string) || "").trim();
  const status = ((sp.status as string) || "").trim();
  const applied = ((sp.applied as string) || "").trim() === "1";
  const range = ((sp.range as string) || "").trim();
  const pageParam = Number(sp.page);
  const requestedPage = Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  // Application-relation filter, combining the status chip, the "total
  // applications" card (applied = not Saved), and the "today" range.
  const appFilter: Record<string, unknown> = {};
  if (status) appFilter.status = status;
  else if (applied) appFilter.status = { not: "Saved" };
  if (range === "today") {
    appFilter.appliedAt = { gte: startOfToday };
    if (!status && !applied) appFilter.status = { not: "Saved" };
  }

  const where: Record<string, unknown> = { source: "manual" };
  if (Object.keys(appFilter).length > 0) where.application = appFilter;
  if (q) {
    where.OR = [
      { title: { contains: q } },
      { company: { name: { contains: q } } },
    ];
  }

  // Unfiltered counts for the summary cards + chips (always show totals).
  // Counted in the database instead of loading every thread into memory.
  const manual = { job: { source: "manual" } };
  const [total, withApp, statusGroups, todayTotal] = await Promise.all([
    prisma.job.count({ where: { source: "manual" } }),
    prisma.application.count({ where: manual }),
    prisma.application.groupBy({ by: ["status"], where: manual, _count: { _all: true } }),
    prisma.application.count({
      where: { ...manual, status: { not: "Saved" }, appliedAt: { gte: startOfToday } },
    }),
  ]);
  const byStatus: Record<string, number> = {};
  for (const g of statusGroups) byStatus[g.status] = g._count._all;
  // Threads with no Application row count as Saved.
  if (total > withApp) byStatus["Saved"] = (byStatus["Saved"] ?? 0) + (total - withApp);
  const appliedTotal = total - (byStatus["Saved"] ?? 0);
  const counts = {
    total,
    today: todayTotal,
    applied: appliedTotal,
    interviewing: byStatus["Interviewing"] ?? 0,
    saved: byStatus["Saved"] ?? 0,
    byStatus,
  };

  // One page of threads, newest first (by created date) in the database.
  const matching = await prisma.job.count({ where });
  const pageCount = Math.max(1, Math.ceil(matching / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const jobs = await prisma.job.findMany({
    where,
    include: {
      company: { select: { name: true } },
      application: { select: { status: true } },
      tailoring: { select: { pdfPath: true } },
      messages: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
    },
    orderBy: [{ fetchedAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  const threads = jobs.map((j) => ({
    id: j.id,
    company: j.company.name,
    role: j.title,
    status: j.application?.status || "Saved",
    hasPdf: !!j.tailoring?.pdfPath,
    createdAt: j.fetchedAt,
    lastActivity: j.messages[0]?.createdAt ?? j.fetchedAt,
  }));

  // Links for the pager keep every current filter and only change ?page.
  const pageHref = (n: number) => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (k !== "page" && typeof v === "string" && v) next.set(k, v);
    }
    if (n > 1) next.set("page", String(n));
    const qs = next.toString();
    return qs ? `/threads?${qs}` : "/threads";
  };
  const firstShown = matching === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(page * PAGE_SIZE, matching);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-5 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">Threads</h1>
        <Link
          href="/threads/new"
          className="flex items-center min-h-[44px] px-4 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover"
        >
          + New thread
        </Link>
      </div>

      <ThreadsSummary counts={counts} />

      <ThreadsControls />

      {threads.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-16 text-center">
          <p className="text-zinc-600">
            {q || status || applied || range
              ? "No threads match your filters."
              : "No threads yet."}
          </p>
          {!q && !status && !applied && !range && (
            <Link
              href="/threads/new"
              className="inline-flex items-center min-h-[44px] mt-4 px-4 rounded-lg bg-accent text-white text-sm font-medium hover:bg-accent-hover"
            >
              Create your first thread
            </Link>
          )}
        </div>
      ) : (
        <>
          {/* Mobile: card list */}
          <ul className="sm:hidden space-y-3">
            {threads.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/threads/${t.id}`}
                  className="block rounded-xl border border-zinc-200 bg-white p-4 active:bg-zinc-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${statusPillClasses(t.status)}`}
                    >
                      {t.status}
                    </span>
                    <span className="text-xs text-zinc-400">{relativeTime(t.lastActivity)}</span>
                  </div>
                  <div className="mt-2 font-medium text-zinc-900">{t.role}</div>
                  <div className="text-sm text-zinc-600">{t.company}</div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400">
                    <span>Created {fmtDate(t.createdAt)}</span>
                    {t.hasPdf && <span className="text-accent">· PDF ready</span>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop: table */}
          <div className="hidden sm:block rounded-xl border border-zinc-200 bg-white overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 text-zinc-500 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-medium w-32">Status</th>
                  <th className="px-4 py-2.5 font-medium w-44">Company</th>
                  <th className="px-4 py-2.5 font-medium">Role</th>
                  <th className="px-4 py-2.5 font-medium w-32">Created</th>
                  <th className="px-4 py-2.5 font-medium w-32">Activity</th>
                </tr>
              </thead>
              <tbody>
                {threads.map((t) => (
                  <tr key={t.id} className="border-t border-zinc-100 hover:bg-zinc-50">
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${statusPillClasses(t.status)}`}
                      >
                        {t.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-zinc-700">{t.company}</td>
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/threads/${t.id}`}
                        className="text-zinc-900 hover:text-accent hover:underline font-medium"
                      >
                        {t.role}
                      </Link>
                      {t.hasPdf && (
                        <span className="ml-2 text-xs text-accent align-middle">PDF</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-500">{fmtDate(t.createdAt)}</td>
                    <td className="px-4 py-2.5 text-zinc-500">{relativeTime(t.lastActivity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pager
            page={page}
            pageCount={pageCount}
            firstShown={firstShown}
            lastShown={lastShown}
            matching={matching}
            prevHref={page > 1 ? pageHref(page - 1) : null}
            nextHref={page < pageCount ? pageHref(page + 1) : null}
          />
        </>
      )}
    </div>
  );
}

function Pager(props: {
  page: number;
  pageCount: number;
  firstShown: number;
  lastShown: number;
  matching: number;
  prevHref: string | null;
  nextHref: string | null;
}) {
  const btn =
    "flex items-center min-h-[44px] px-4 rounded-lg border text-sm font-medium";
  const on = `${btn} border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50`;
  const off = `${btn} border-zinc-200 bg-zinc-50 text-zinc-300 cursor-not-allowed`;
  return (
    <nav className="flex items-center justify-between gap-3" aria-label="Pagination">
      <span className="text-sm text-zinc-500">
        {props.firstShown}–{props.lastShown} of {props.matching}
      </span>
      <div className="flex items-center gap-2">
        {props.prevHref ? (
          <Link href={props.prevHref} className={on}>
            ← Newer
          </Link>
        ) : (
          <span className={off}>← Newer</span>
        )}
        <span className="text-sm text-zinc-500 px-1">
          Page {props.page} of {props.pageCount}
        </span>
        {props.nextHref ? (
          <Link href={props.nextHref} className={on}>
            Older →
          </Link>
        ) : (
          <span className={off}>Older →</span>
        )}
      </div>
    </nav>
  );
}
