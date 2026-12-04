import Link from "next/link";
import { prisma } from "@/lib/db";
import { ThreadsControls } from "@/components/threads/ThreadsControls";
import { ThreadsSummary } from "@/components/threads/ThreadsSummary";
import { statusPillClasses } from "@/lib/thread-status";

type SP = Promise<{ [k: string]: string | string[] | undefined }>;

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
  const allApps = await prisma.job.findMany({
    where: { source: "manual" },
    select: { application: { select: { status: true, appliedAt: true } } },
  });
  const byStatus: Record<string, number> = {};
  let appliedTotal = 0;
  let todayTotal = 0;
  for (const j of allApps) {
    const st = j.application?.status || "Saved";
    byStatus[st] = (byStatus[st] ?? 0) + 1;
    if (st !== "Saved") {
      appliedTotal++;
      if (j.application?.appliedAt && j.application.appliedAt >= startOfToday) todayTotal++;
    }
  }
  const counts = {
    total: allApps.length,
    today: todayTotal,
    applied: appliedTotal,
    interviewing: byStatus["Interviewing"] ?? 0,
    saved: byStatus["Saved"] ?? 0,
    byStatus,
  };

  const jobs = await prisma.job.findMany({
    where,
    include: {
      company: { select: { name: true } },
      application: { select: { status: true } },
      tailoring: { select: { pdfPath: true } },
      messages: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
    },
    // Newest first BEFORE the limit. Without an orderBy, SQLite returns the
    // oldest rows by id, so once there were more than 500 threads the newest
    // ones (e.g. today's applications) were silently cut off the list.
    orderBy: [{ fetchedAt: "desc" }, { id: "desc" }],
    take: 500,
  });

  // Sort by latest activity (last message, else creation), most recent first.
  const threads = jobs
    .map((j) => ({
      id: j.id,
      company: j.company.name,
      role: j.title,
      status: j.application?.status || "Saved",
      hasPdf: !!j.tailoring?.pdfPath,
      createdAt: j.fetchedAt,
      lastActivity: j.messages[0]?.createdAt ?? j.fetchedAt,
    }))
    .sort((a, b) => b.lastActivity.getTime() - a.lastActivity.getTime());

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
        </>
      )}
    </div>
  );
}
