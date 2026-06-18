import { prisma } from "@/lib/db";
import { CompanyRow } from "@/components/CompanyRow";

// Live DB-backed page — render on demand, never statically prerender at build
// time (build-time prerender would query the DB and serve stale data, and
// contends with the running service for the SQLite file).
export const dynamic = "force-dynamic";

export default async function CompaniesPage() {
  const companies = await prisma.company.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { jobs: true } } },
  });

  return (
    <div className="mx-auto max-w-7xl px-6 py-6">
      <div className="flex items-baseline justify-between mb-4">
        <h1 className="text-2xl font-semibold tracking-tight">Companies</h1>
        <div className="text-sm text-zinc-600">
          {companies.length} total ·{" "}
          {companies.filter((c) => c.enabled).length} enabled
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-zinc-600 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium w-28">ATS</th>
              <th className="px-3 py-2 font-medium w-44">Slug</th>
              <th className="px-3 py-2 font-medium w-24">Sponsors</th>
              <th className="px-3 py-2 font-medium w-16">Jobs</th>
              <th className="px-3 py-2 w-32"></th>
            </tr>
          </thead>
          <tbody>
            {companies.map((c) => (
              <CompanyRow
                key={c.id}
                company={{
                  id: c.id,
                  name: c.name,
                  atsProvider: c.atsProvider,
                  atsSlug: c.atsSlug,
                  sponsorsH1b: c.sponsorsH1b,
                  enabled: c.enabled,
                  url: c.url,
                  notes: c.notes,
                  lastFetchedAt: c.lastFetchedAt,
                  _jobCount: c._count.jobs,
                }}
              />
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-zinc-500 mt-4">
        Tip: after editing slugs or toggling enabled, run{" "}
        <code className="bg-zinc-100 px-1.5 py-0.5 rounded">npm run jobs:fetch</code>{" "}
        to pull from the new sources.
      </p>
    </div>
  );
}
