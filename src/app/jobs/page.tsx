import Link from "next/link";
import { prisma } from "@/lib/db";
import { JobsFilters } from "@/components/JobsFilters";
import { FetchJobsDialog } from "@/components/FetchJobsDialog";

type SP = Promise<{ [k: string]: string | string[] | undefined }>;

function badge(text: string, classes: string) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${classes}`}>{text}</span>
  );
}

function scoreColor(score: number | null) {
  if (score === null) return "bg-zinc-100 text-zinc-500";
  if (score >= 4) return "bg-emerald-100 text-emerald-800";
  if (score >= 3.5) return "bg-green-100 text-green-800";
  if (score >= 3) return "bg-amber-100 text-amber-800";
  if (score >= 2) return "bg-orange-100 text-orange-800";
  return "bg-rose-100 text-rose-800";
}

function sponsorColor(s: string | null | undefined) {
  if (s === "yes") return "bg-emerald-100 text-emerald-800";
  if (s === "no") return "bg-rose-100 text-rose-800";
  return "bg-zinc-100 text-zinc-600";
}

function statusColor(s: string) {
  if (s === "new") return "bg-zinc-100 text-zinc-600";
  if (s === "scored") return "bg-blue-100 text-blue-800";
  if (s === "tailored") return "bg-violet-100 text-violet-800";
  if (s === "applied") return "bg-cyan-100 text-cyan-800";
  if (s === "interview") return "bg-emerald-100 text-emerald-800";
  if (s === "declined") return "bg-zinc-200 text-zinc-500 line-through";
  return "bg-zinc-100 text-zinc-700";
}

export default async function JobsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const scoreMin = Number(sp.scoreMin) || null;
  const sponsorRaw = (sp.sponsor as string) || "";
  const archetype = (sp.archetype as string) || "";
  const company = Number(sp.company) || null;
  const statusParam = (sp.status as string) || "active";
  const search = ((sp.search as string) || "").trim();

  const where: Record<string, unknown> = {};
  if (scoreMin) where.score = { gte: scoreMin };
  if (sponsorRaw) {
    const list = sponsorRaw.split(",").map((s) => s.trim());
    where.sponsorsH1b = { in: list };
  }
  if (archetype) where.archetype = archetype;
  if (company) where.companyId = company;

  if (statusParam === "active") {
    where.status = { notIn: ["declined", "applied"] };
  } else if (statusParam !== "all") {
    where.status = statusParam;
  }

  if (search) {
    where.OR = [
      { title: { contains: search } },
      { company: { name: { contains: search } } },
    ];
  }

  const [jobs, totalAll, totalMatched, companies, statusCounts] = await Promise.all([
    prisma.job.findMany({
      where,
      include: { company: true, tailoring: { select: { id: true, pdfPath: true } } },
      orderBy: [{ score: { sort: "desc", nulls: "last" } }, { fetchedAt: "desc" }],
      take: 500,
    }),
    prisma.job.count(),
    prisma.job.count({ where }),
    prisma.company.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.job.groupBy({ by: ["status"], _count: true }),
  ]);

  const statusMap = Object.fromEntries(statusCounts.map((s) => [s.status, s._count])) as Record<
    string,
    number
  >;

  return (
    <>
      <JobsFilters companies={companies} />
      <div className="mx-auto max-w-7xl px-6 py-6">
        <div className="flex items-baseline justify-between mb-4 gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <h1 className="text-2xl font-semibold tracking-tight">Jobs</h1>
            <FetchJobsDialog companies={companies} />
          </div>
          <div className="text-sm text-zinc-600 flex gap-4">
            <span>
              Showing <strong>{jobs.length.toLocaleString()}</strong> of{" "}
              <strong>{totalMatched.toLocaleString()}</strong> matching
            </span>
            <span className="text-zinc-400">|</span>
            <span>{totalAll.toLocaleString()} total</span>
          </div>
        </div>

        <div className="flex gap-2 mb-4 text-xs">
          {(["new", "scored", "tailored", "applied", "interview", "declined"] as const).map((s) => (
            <span key={s} className={`px-2 py-1 rounded ${statusColor(s)}`}>
              {s} {(statusMap[s] || 0).toLocaleString()}
            </span>
          ))}
        </div>

        <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-zinc-600 text-left">
              <tr>
                <th className="px-3 py-2 font-medium w-14">Score</th>
                <th className="px-3 py-2 font-medium w-28">Company</th>
                <th className="px-3 py-2 font-medium">Title</th>
                <th className="px-3 py-2 font-medium w-32">Location</th>
                <th className="px-3 py-2 font-medium w-24">Sponsor</th>
                <th className="px-3 py-2 font-medium w-24">Status</th>
                <th className="px-3 py-2 font-medium w-16">PDF</th>
              </tr>
            </thead>
            <tbody>
              {jobs.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-12 text-center text-zinc-500">
                    No jobs match these filters.
                  </td>
                </tr>
              )}
              {jobs.map((j) => (
                <tr
                  key={j.id}
                  className="border-t border-zinc-100 hover:bg-zinc-50"
                >
                  <td className="px-3 py-2">
                    {badge(
                      j.score === null ? "—" : j.score.toFixed(1),
                      scoreColor(j.score),
                    )}
                  </td>
                  <td className="px-3 py-2 text-zinc-700">{j.company.name}</td>
                  <td className="px-3 py-2">
                    <Link
                      href={`/jobs/${j.id}`}
                      className="text-zinc-900 hover:text-blue-600 hover:underline"
                    >
                      {j.title}
                    </Link>
                    {j.scoreReason && (
                      <div className="text-xs text-zinc-500 mt-0.5 line-clamp-1">
                        {j.scoreReason}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs text-zinc-600">
                    {j.location || "—"}
                    {j.remote && (
                      <span className="ml-1 text-emerald-600 font-medium">·R</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {j.sponsorsH1b
                      ? badge(j.sponsorsH1b, sponsorColor(j.sponsorsH1b))
                      : badge("—", "bg-zinc-100 text-zinc-400")}
                  </td>
                  <td className="px-3 py-2">{badge(j.status, statusColor(j.status))}</td>
                  <td className="px-3 py-2 text-xs">
                    {j.tailoring?.pdfPath ? (
                      <Link
                        href={`/api/pdf/${j.id}`}
                        target="_blank"
                        className="text-blue-600 hover:underline"
                      >
                        PDF
                      </Link>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
