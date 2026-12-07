"use client";

import { useState } from "react";
import type { MatchScore } from "@/lib/match-score";
import { ScorePill, SkillChips } from "@/components/MatchScore";
import { FeedActions } from "./FeedActions";

type Row = { id: number; name: string; isDefault: boolean; match: MatchScore | null };

// On a feed posting: every resume profile's keyword match with this JD, which
// one Tailor would pick, and a choice of which to tailor from.
export function FeedTailorPanel(props: {
  id: number;
  status: string;
  jobId: number | null;
  scores: Row[];
  autoPickId: number | null;
}) {
  const best = [...props.scores].sort((a, b) => (b.match?.score ?? -1) - (a.match?.score ?? -1))[0];
  const [selected, setSelected] = useState<number | null>(props.autoPickId ?? best?.id ?? null);
  const sel = props.scores.find((s) => s.id === selected) ?? null;
  const scored = props.scores.some((s) => s.match);
  const autoScore = props.scores.find((s) => s.id === props.autoPickId)?.match?.score ?? -1;
  // Only call out a different profile when it actually scores higher.
  const showHighest = (best?.match?.score ?? -1) > autoScore;

  return (
    <div className="space-y-3">
      {props.scores.length > 0 && !props.jobId && (
        <div className="rounded-lg border border-zinc-200">
          <div className="px-3 py-2 text-xs font-semibold text-zinc-500 uppercase tracking-wide border-b border-zinc-100">
            Match by resume profile
          </div>
          {!scored ? (
            <p className="px-3 py-2 text-sm text-zinc-500">
              Not enough named skills in this description to score.
            </p>
          ) : (
            <ul>
              {props.scores.map((s) => (
                <li key={s.id} className="border-t border-zinc-100 first:border-t-0">
                  <label className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-zinc-50 min-h-[44px]">
                    <input
                      type="radio"
                      name="profile"
                      checked={selected === s.id}
                      onChange={() => setSelected(s.id)}
                      className="accent-[var(--color-accent)]"
                    />
                    <span className="flex-1 text-sm text-zinc-800">
                      {s.name}
                      {s.id === props.autoPickId && (
                        <span className="ml-2 text-xs text-accent">Auto-pick</span>
                      )}
                      {showHighest && s.id === best?.id && s.id !== props.autoPickId && (
                        <span className="ml-2 text-xs text-emerald-700">Highest score</span>
                      )}
                    </span>
                    {s.match ? (
                      <span className="flex items-center gap-2 text-xs text-zinc-500">
                        {s.match.matched.length}/{s.match.total}
                        <ScorePill score={s.match.score} />
                      </span>
                    ) : (
                      <span className="text-xs text-zinc-400">—</span>
                    )}
                  </label>
                </li>
              ))}
            </ul>
          )}
          {sel?.match && (
            <div className="px-3 py-2 border-t border-zinc-100">
              <SkillChips match={sel.match} />
            </div>
          )}
        </div>
      )}
      <FeedActions id={props.id} status={props.status} jobId={props.jobId} resumeProfileId={selected} />
      {!props.jobId && scored && (
        <p className="text-xs text-zinc-500">
          Scores compare this JD&apos;s skills with everything in each profile. The generated resume gets
          its own score after tailoring.
        </p>
      )}
    </div>
  );
}
