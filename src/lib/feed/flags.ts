// Plain-text checks that flag postings Sai can't take or should look at twice.
// Regexes only, no AI. False positives are fine (it's a badge, not a delete);
// the Feed page hides "usc_gc" and "clearance" by default with a toggle to show.

export type FeedFlag = "usc_gc" | "clearance" | "no_sponsor" | "c2c_only" | "w2";

export const FLAG_LABELS: Record<FeedFlag, string> = {
  usc_gc: "USC/GC only",
  clearance: "Clearance",
  no_sponsor: "No sponsorship",
  c2c_only: "C2C only",
  w2: "W2",
};

// Flags that hide a posting unless "show all" is on.
export const HIDDEN_BY_DEFAULT: FeedFlag[] = ["usc_gc", "clearance"];

const CITIZEN = String.raw`(?:u\.?\s?s\.?\s+citizens?(?:hip)?|usc|citizens?)`;
const GC = String.raw`(?:gc|green\s*cards?(?:\s*holders?)?|permanent\s+residents?|lpr)`;

const USC_GC: RegExp[] = [
  new RegExp(String.raw`\b${CITIZEN}\s*(?:/|,|or|and|&|\+)\s*${GC}\b[^.\n]{0,30}\bonly\b`, "i"),
  new RegExp(String.raw`\b${GC}\s*(?:/|,|or|and|&|\+)\s*${CITIZEN}\b[^.\n]{0,30}\bonly\b`, "i"),
  new RegExp(String.raw`\bonly\s+(?:open\s+to\s+)?${CITIZEN}`, "i"),
  new RegExp(String.raw`\b${CITIZEN}\s+only\b`, "i"),
  /\bmust\s+be\s+(?:a\s+)?u\.?\s?s\.?\s+citizen/i,
  /\b(?:requires?|required)\s+u\.?\s?s\.?\s+citizenship/i,
  /\bno\s+(?:h-?1b?|opt|cpt|ead|visa)[^\n]{0,40}\b(?:usc|gc|citizens?)\b/i,
];

// "USC/GC" on its own usually means only those, unless other statuses follow
// ("USC/GC/H1B/OPT all welcome").
const USC_GC_PAIR = new RegExp(String.raw`\b(?:usc|${GC})\s*(?:/|,|or|and|&|\+)\s*(?:usc|${GC})\b(.{0,30})`, "gi");
function uscGcPair(t: string): boolean {
  for (const m of t.matchAll(USC_GC_PAIR)) {
    if (!/h-?1|h-?4|opt|cpt|ead|tn\b|visa|any\s+work|all\s+work/i.test(m[1])) return true;
  }
  return false;
}

const CLEARANCE =
  /\b(?:security\s+clearance|secret\s+clearance|top\s+secret|ts\/sci|ts\s*\/\s*sci|public\s+trust|active\s+clearance|clearance\s+(?:is\s+)?required|dod\s+clearance|(?:must|able\s+to)\s+obtain\s+(?:a\s+)?(?:secret|clearance))\b/i;

const NO_SPONSOR: RegExp[] = [
  /\b(?:no|not|unable\s+to|cannot|can\s?not|will\s+not|won'?t|does\s+not|do\s+not)\s+(?:offer\s+|provide\s+)?(?:visa\s+)?sponsor/i,
  /\bsponsorship\s+(?:is\s+)?(?:not\s+(?:available|provided|offered)|unavailable)/i,
  /\bwithout\s+(?:the\s+need\s+for\s+)?(?:current\s+or\s+future\s+|any\s+)?(?:visa\s+)?sponsorship/i,
  /\bno\s+(?:h-?1b|opt|cpt|ead|visa)s?\b/i,
];

const C2C_ONLY = [/\bc2c\s+only\b/i, /\bonly\s+c2c\b/i, /\bcorp(?:oration)?[- ]to[- ]corp(?:oration)?\s+only\b/i, /\bno\s+w-?2\b/i];

const W2 = /\bw-?2\b/i;

export function computeFlags(text: string): FeedFlag[] {
  const t = text.replace(/\s+/g, " ");
  const out: FeedFlag[] = [];
  if (USC_GC.some((r) => r.test(t)) || uscGcPair(t)) out.push("usc_gc");
  if (CLEARANCE.test(t)) out.push("clearance");
  if (NO_SPONSOR.some((r) => r.test(t))) out.push("no_sponsor");
  const c2cOnly = C2C_ONLY.some((r) => r.test(t));
  if (c2cOnly) out.push("c2c_only");
  if (!c2cOnly && W2.test(t)) out.push("w2");
  return out;
}

export function parseFlags(json: string | null | undefined): FeedFlag[] {
  try {
    const v = JSON.parse(json || "[]");
    return Array.isArray(v) ? (v.filter((x) => typeof x === "string" && x in FLAG_LABELS) as FeedFlag[]) : [];
  } catch {
    return [];
  }
}
