// Shared bits for showing keyword match scores (Feed + Threads).

import type { MatchScore } from "@/lib/match-score";

export function scoreColor(score: number): string {
  if (score >= 75) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (score >= 50) return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-red-50 text-red-700 border-red-200";
}

export function ScorePill({ score, className = "" }: { score: number; className?: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-semibold ${scoreColor(score)} ${className}`}>
      {score}%
    </span>
  );
}

export function SkillChips({ match }: { match: MatchScore }) {
  return (
    <div className="space-y-2 text-xs">
      {match.matched.length > 0 && (
        <div className="flex flex-wrap gap-1 items-center">
          <span className="text-zinc-500 mr-1">Has:</span>
          {match.matched.map((s) => (
            <span key={s} className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              {s}
            </span>
          ))}
        </div>
      )}
      {match.missing.length > 0 && (
        <div className="flex flex-wrap gap-1 items-center">
          <span className="text-zinc-500 mr-1">Missing:</span>
          {match.missing.map((s) => (
            <span key={s} className="px-1.5 py-0.5 rounded bg-zinc-50 text-zinc-600 border border-zinc-200">
              {s}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// After tailoring: the generated resume's score, compared with the profile
// it was built from.
export function TailoredScore(props: {
  resume: MatchScore | null;
  profile: MatchScore | null;
  profileName: string | null;
}) {
  if (!props.resume) return null;
  const diff = props.profile ? props.resume.score - props.profile.score : null;
  return (
    <details className="px-4 py-3 border-b border-zinc-200 bg-white">
      <summary className="cursor-pointer text-sm text-zinc-700 flex flex-wrap items-center gap-2">
        <span className="font-medium">Match score</span>
        <ScorePill score={props.resume.score} />
        <span className="text-xs text-zinc-500">
          {props.resume.matched.length} of {props.resume.total} JD skills
          {props.profile && props.profileName && (
            <>
              {" "}· {props.profileName} profile was {props.profile.score}%
              {diff !== null && diff !== 0 && (
                <span className={diff > 0 ? "text-emerald-700" : "text-red-600"}>
                  {" "}({diff > 0 ? "+" : ""}
                  {diff})
                </span>
              )}
            </>
          )}
        </span>
      </summary>
      <div className="mt-2">
        <SkillChips match={props.resume} />
      </div>
    </details>
  );
}
