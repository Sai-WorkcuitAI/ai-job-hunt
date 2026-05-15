// Normalized job shape that every ATS fetcher converges on.
// The scoring and tailoring pipeline reads only this — it never sees the raw
// provider-specific payload.

export type NormalizedJob = {
  externalId: string; // ATS-side unique id, stable across refreshes
  title: string;
  location: string | null;
  remote: boolean;
  url: string; // public apply / posting URL
  jdText: string; // plaintext JD (HTML stripped, normalized whitespace)
  publishedAt: string | null; // ISO timestamp if the provider exposes it
};

export type AtsProvider = "greenhouse" | "ashby" | "lever" | "workday" | "other";

// Cheap pre-filter so we don't waste LLM scoring on PMs, sales engineers, etc.
// Returns true if a job title looks like an individual-contributor developer
// role at IC-2 to IC-5 ish seniority.
export function looksLikeDeveloperRole(title: string): boolean {
  const t = title.toLowerCase();

  // Hard excludes — wrong role family or wrong level.
  const excludes = [
    "sales engineer",
    "solutions engineer",
    "solutions architect",
    "customer engineer",
    "support engineer",
    "field engineer",
    "qa engineer",
    "quality engineer",
    "test engineer",
    "test automation",
    "manager,",
    "engineering manager",
    " manager", // trailing space catches "Software Engineering Manager"
    "director",
    " vp ",
    "vice president",
    "head of",
    "intern",
    "internship",
    "principal ",
    "staff ",
    "distinguished",
    "fellow",
  ];
  if (excludes.some((e) => t.includes(e))) return false;

  // Positive matches.
  const includes = [
    "engineer",
    "developer",
    "swe",
    "software",
    " ios ",
    " ios,",
    "ios developer",
    "ios engineer",
    "android",
    "mobile",
    "backend",
    "back-end",
    "frontend",
    "front-end",
    "full stack",
    "fullstack",
    "full-stack",
    "platform",
    "infrastructure",
    "applied ai",
    "applied ml",
    "ml engineer",
    "ai engineer",
  ];
  return includes.some((i) => t.includes(i));
}

// Strip HTML tags + decode common entities into plaintext.
// ATS-generated HTML is well-formed; we don't need a full parser. Greenhouse
// returns *entity-encoded* HTML (`&lt;p&gt;`), so entity decoding happens
// first, then tag stripping.
export function htmlToText(html: string): string {
  if (!html) return "";
  return html
    // 1) decode entities — must happen before tag stripping so that
    //    Greenhouse-style `&lt;p&gt;` becomes `<p>` first. `&amp;` must come
    //    *first* among entities because Greenhouse sometimes double-encodes
    //    (e.g. `&amp;nbsp;` for a literal space), and we need that to become
    //    `&nbsp;` before the named-entity pass sees it.
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&#x27;/g, "'")
    // 2) drop script/style blocks before tag stripping
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    // 3) tag → newline mappings for block elements
    .replace(/<\/(p|div|li|h[1-6]|br)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<[^>]+>/g, "")
    // 4) whitespace cleanup
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function isRemoteFromText(text: string): boolean {
  const t = text.toLowerCase();
  return /\bremote\b/.test(t) && !/\bno\s+remote\b|\bnot\s+remote\b|\bon[- ]site only\b/.test(t);
}
