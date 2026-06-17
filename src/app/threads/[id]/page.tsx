import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { ThreadView } from "@/components/threads/ThreadView";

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
        tailoring: true,
        messages: { orderBy: { createdAt: "asc" } },
      },
    }),
    searchParams,
  ]);
  if (!job) notFound();

  return (
    <ThreadView
      jobId={job.id}
      company={job.company.name}
      role={job.title}
      url={job.url}
      jdText={job.jdText}
      status={job.application?.status || "Saved"}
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
    />
  );
}
