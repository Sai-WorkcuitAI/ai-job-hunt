// Shared thread (Application) status vocabulary + pill styling, used by both
// server pages and client components.

export const THREAD_STATUSES = [
  "Saved",
  "Applied",
  "Interviewing",
  "Offer",
  "Rejected",
  "Withdrawn",
] as const;

export type ThreadStatus = (typeof THREAD_STATUSES)[number];

export function isThreadStatus(s: string): s is ThreadStatus {
  return (THREAD_STATUSES as readonly string[]).includes(s);
}

// Tailwind classes for the status pill, one per status.
export function statusPillClasses(status: string): string {
  switch (status) {
    case "Applied":
      return "bg-blue-100 text-blue-800";
    case "Interviewing":
      return "bg-amber-100 text-amber-800";
    case "Offer":
      return "bg-emerald-100 text-emerald-800";
    case "Rejected":
      return "bg-rose-100 text-rose-700";
    case "Withdrawn":
      return "bg-zinc-200 text-zinc-500";
    case "Saved":
    default:
      return "bg-zinc-100 text-zinc-700";
  }
}
