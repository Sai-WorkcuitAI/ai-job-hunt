import { FLAG_LABELS, type FeedFlag } from "@/lib/feed/flags";

const STYLE: Record<FeedFlag, string> = {
  usc_gc: "bg-red-50 text-red-700 border-red-200",
  clearance: "bg-red-50 text-red-700 border-red-200",
  no_sponsor: "bg-amber-50 text-amber-800 border-amber-200",
  c2c_only: "bg-amber-50 text-amber-800 border-amber-200",
  w2: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

export function FlagBadges({ flags }: { flags: FeedFlag[] }) {
  if (flags.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {flags.map((f) => (
        <span key={f} className={`px-1.5 py-0.5 rounded border text-[11px] font-medium ${STYLE[f]}`}>
          {FLAG_LABELS[f]}
        </span>
      ))}
    </span>
  );
}
