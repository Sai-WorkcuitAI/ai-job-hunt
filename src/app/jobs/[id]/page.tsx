import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { StatusButtons } from "@/components/StatusButtons";
import { ApplyAssistant } from "@/components/ApplyAssistant";
import { AutofillButton } from "@/components/AutofillButton";
import { TailorButton } from "@/components/TailorButton";

function badge(text: string, classes: string) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${classes}`}>{text}</span>
  );
}

function scoreColor(s: number | null) {
  if (s === null) return "bg-zinc-100 text-zinc-500";
  if (s >= 4) return "bg-emerald-100 text-emerald-800";
  if (s >= 3.5) return "bg-green-100 text-green-800";
  if (s >= 3) return "bg-amber-100 text-amber-800";
  if (s >= 2) return "bg-orange-100 text-orange-800";
  return "bg-rose-100 text-rose-800";
}

function sponsorColor(s: string | null | undefined) {
  if (s === "yes") return "bg-emerald-100 text-emerald-800";
  if (s === "no") return "bg-rose-100 text-rose-800";
  return "bg-zinc-100 text-zinc-600";
}

// Very small markdown → HTML. The rationale field is markdown-ish; we want
// readable output without pulling in a full parser.
function md(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/^## (.+)$/gm, '<h3 class="text-base font-semibold mt-4 mb-1">$1</h3>')
    .replace(/^### (.+)$/gm, '<h4 class="text-sm font-semibold mt-3 mb-1">$1</h4>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/^- (.+)$/gm, '<li class="ml-5 list-disc">$1</li>')
    .replace(/(<li[\s\S]+?<\/li>)(?!\s*<li)/g, '<ul class="my-2 space-y-1">$1</ul>')
    .replace(/\n\n/g, '</p><p class="my-2">')
    .replace(/^([^<].*)$/gm, "<p>$1</p>")
    .replace(/<p>(<h[34])/g, "$1")
    .replace(/(<\/h[34]>)<\/p>/g, "$1")
    .replace(/<p>(<ul)/g, "$1")
    .replace(/(<\/ul>)<\/p>/g, "$1");
}

export default async function JobDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) notFound();

  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { company: true, tailoring: true },
  });
  if (!job) notFound();

  const jdSummaryBullets = job.tailoring?.jdSummary?.split("\n").filter(Boolean) || [];

  return (
    <div className="mx-auto max-w-7xl px-6 py-6">
      <div className="mb-2 text-sm">
        <Link href="/" className="text-zinc-500 hover:text-zinc-900">
          ← Back to jobs
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <div className="text-sm text-zinc-500 mb-1">{job.company.name}</div>
          <h1 className="text-2xl font-semibold tracking-tight">{job.title}</h1>
          <div className="flex items-center gap-3 mt-2 text-sm text-zinc-600">
            {job.location && <span>{job.location}</span>}
            {job.remote && <span className="text-emerald-600">· Remote</span>}
            {job.archetype && <span>· {job.archetype}</span>}
          </div>
          <div className="flex items-center gap-2 mt-3">
            {badge(
              job.score === null ? "—" : `Fit ${job.score.toFixed(1)}`,
              scoreColor(job.score),
            )}
            {job.sponsorsH1b && badge(`H1B: ${job.sponsorsH1b}`, sponsorColor(job.sponsorsH1b))}
            {badge(job.status, "bg-zinc-100 text-zinc-700")}
          </div>
          {job.scoreReason && (
            <p className="text-sm text-zinc-600 mt-3 max-w-2xl">{job.scoreReason}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-3">
          <div className="flex gap-2">
            <AutofillButton jobId={job.id} hasPdf={!!job.tailoring?.pdfPath} />
            <a
              href={job.url}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
            >
              Open application →
            </a>
          </div>
          <StatusButtons jobId={job.id} current={job.status} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-6">
          {jdSummaryBullets.length > 0 && (
            <section className="bg-white border border-zinc-200 rounded-lg p-5">
              <h2 className="font-semibold mb-3">AI summary of the role</h2>
              <ul className="space-y-1.5 text-sm text-zinc-700 list-disc ml-5">
                {jdSummaryBullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            </section>
          )}

          {job.tailoring?.summaryRewritten && (
            <section className="bg-white border border-zinc-200 rounded-lg p-5">
              <h2 className="font-semibold mb-3">Rewritten summary</h2>
              <p className="text-sm text-zinc-700 leading-relaxed whitespace-pre-wrap">
                {job.tailoring.summaryRewritten}
              </p>
            </section>
          )}

          {job.tailoring?.rationaleMd && (
            <section className="bg-white border border-zinc-200 rounded-lg p-5">
              <h2 className="font-semibold mb-3">What AI changed &amp; why</h2>
              <div
                className="text-sm text-zinc-700 leading-relaxed prose-sm"
                dangerouslySetInnerHTML={{ __html: md(job.tailoring.rationaleMd) }}
              />
              {typeof job.tailoring.keywordCoverage === "number" && (
                <div className="text-xs text-zinc-500 mt-4">
                  Keyword coverage estimate: {(job.tailoring.keywordCoverage * 100).toFixed(0)}%
                </div>
              )}
            </section>
          )}

          <ApplyAssistant jobId={job.id} />

          <section className="bg-white border border-zinc-200 rounded-lg p-5">
            <h2 className="font-semibold mb-3">Full job description</h2>
            <pre className="text-xs text-zinc-700 whitespace-pre-wrap font-sans leading-relaxed">
              {job.jdText}
            </pre>
          </section>
        </div>

        <div className="lg:sticky lg:top-4 self-start">
          {job.tailoring?.pdfPath ? (
            <div className="bg-white border border-zinc-200 rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-200 bg-zinc-50">
                <span className="text-sm font-medium">Tailored resume</span>
                <a
                  href={`/api/pdf/${job.id}`}
                  target="_blank"
                  className="text-xs text-blue-600 hover:underline"
                >
                  Open in new tab ↗
                </a>
              </div>
              <iframe
                src={`/api/pdf/${job.id}`}
                className="w-full h-[80vh]"
                title="Tailored resume"
              />
            </div>
          ) : (
            <TailorButton jobId={job.id} />
          )}
        </div>
      </div>
    </div>
  );
}
