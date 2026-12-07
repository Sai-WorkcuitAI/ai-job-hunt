import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { ThreadView } from "@/components/threads/ThreadView";
import { THREAD_STATUSES } from "@/lib/thread-status";
import { tailoredScore } from "@/lib/match-score-server";

type SP = Promise<{ [k: string]: string | string[] | undefined }>;

export default async function ThreadPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SP;
}) {
  const { id } = await params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId)) notFound();

  const [job, sp] = await Promise.all([
    prisma.job.findUnique({
      where: { id: jobId },
      include: {
        company: { select: { name: true } },
        application: { select: { status: true } },
        tailoring: { include: { resumeProfile: { select: { name: true } } } },
        messages: { orderBy: { createdAt: "asc" } },
      },
    }),
    searchParams,
  ]);
  if (!job) notFound();

  const resumeProfiles = await prisma.resumeProfile.findMany({
    orderBy: [{ orderIndex: "asc" }, { id: "asc" }],
    select: { id: true, name: true, isDefault: true },
  });
  const defaultProfileId =
    resumeProfiles.find((p) => p.isDefault)?.id ?? resumeProfiles[0]?.id ?? null;

  // Statuses offered in the selector: built-ins + any custom ones already in
  // use across threads + this thread's current status.
  const used = await prisma.application.findMany({
    where: { job: { source: "manual" } },
    select: { status: true },
    distinct: ["status"],
  });
  const currentStatus = job.application?.status || "Saved";
  const allStatuses = Array.from(
    new Set<string>([...THREAD_STATUSES, ...used.map((u) => u.status), currentStatus]),
  );

  const matchScore = job.tailoring?.pdfPath
    ? await tailoredScore({
        title: job.title,
        jdText: job.jdText,
        texPath: job.tailoring.texPath,
        resumeProfileId: job.tailoring.resumeProfileId,
      }).catch(() => null)
    : null;

  return (
    <ThreadView
      jobId={job.id}
      company={job.company.name}
      role={job.title}
      url={job.url}
      jdText={job.jdText}
      status={currentStatus}
      allStatuses={allStatuses}
      hasPdf={!!job.tailoring?.pdfPath}
      jdSummary={job.tailoring?.jdSummary || ""}
      summaryRewritten={job.tailoring?.summaryRewritten || ""}
      rationaleMd={job.tailoring?.rationaleMd || ""}
      keywordCoverage={job.tailoring?.keywordCoverage ?? null}
      messages={job.messages.map((m) => ({
        id: m.id,
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.content,
        createdAt: m.createdAt.toISOString(),
      }))}
      initialTailoringLog={(sp.tailoring as string) || null}
      resumeProfiles={resumeProfiles}
      selectedProfileId={job.resumeProfileId ?? defaultProfileId}
      builtFromProfileName={job.tailoring?.resumeProfile?.name ?? null}
      matchScore={matchScore}
    />
  );
}
