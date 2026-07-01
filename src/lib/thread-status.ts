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

export const MAX_STATUS_LEN = 40;

export function isBuiltInStatus(s: string): s is ThreadStatus {
  return (THREAD_STATUSES as readonly string[]).includes(s);
}

// Back-compat alias.
export const isThreadStatus = isBuiltInStatus;

// Validate + normalize a status the user wants to set. Built-ins always pass;
// custom statuses are allowed as long as they're short and free of control
// characters (letters, numbers, spaces, and punctuation are all fine).
// Returns the trimmed value, or null if invalid.
export function sanitizeStatus(raw: string): string | null {
  const s = (raw || "").replace(/\s+/g, " ").trim();
  if (s.length === 0 || s.length > MAX_STATUS_LEN) return null;
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (code < 32 || code === 127) return null; // reject control characters
  }
  return s;
}

// Tailwind classes for the status pill. Built-ins get their semantic color;
// any custom status gets a distinct indigo so it reads as user-defined.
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
      return "bg-zinc-100 text-zinc-700";
    default:
      return "bg-indigo-100 text-indigo-700"; // custom status
  }
}
