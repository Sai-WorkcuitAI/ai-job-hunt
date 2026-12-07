// One feed posting: full description, flags, and the Tailor / Dismiss buttons.

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { parseFlags } from "@/lib/feed/flags";
import { FEED_SITE_NAMES } from "@/lib/feed/sites";
import { relativeTime } from "@/lib/feed/time";
import type { FeedSiteId } from "@/lib/feed/types";
import { FeedTailorPanel } from "@/components/feed/FeedTailorPanel";
import { profileScoresForJob } from "@/lib/match-score-server";
import { FlagBadges } from "@/components/feed/FlagBadges";

export const dynamic = "force-dynamic";

export default async function FeedJobPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const j = await prisma.feedJob.findUnique({ where: { id } });
  if (!j) notFound();
  const { scores, autoPickId } = await profileScoresForJob(j.title, j.jdText);

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-5 space-y-4">
      <Link href="/feed" className="text-sm text-zinc-500 hover:text-accent">
        ← Contract feed
      </Link>
      <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-3">
        <h1 className="text-xl font-semibold tracking-tight">{j.title}</h1>
        <div className="text-sm text-zinc-600">
          {[j.company, j.location, j.payText, j.employmentType].filter(Boolean).join(" · ")}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
          <span>{FEED_SITE_NAMES[j.site as FeedSiteId] ?? j.site}</span>
          <span>· posted {relativeTime(j.postedAt ?? j.firstSeenAt)}</span>
          <a href={j.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">
            · open original ↗
          </a>
          <FlagBadges flags={parseFlags(j.flags)} />
        </div>
        <FeedTailorPanel id={j.id} status={j.status} jobId={j.jobId} scores={scores} autoPickId={autoPickId} />
      </div>
      <div className="rounded-xl border border-zinc-200 bg-white p-5">
        <div className="whitespace-pre-wrap text-sm leading-6 text-zinc-800">{j.jdText}</div>
      </div>
    </div>
  );
}
