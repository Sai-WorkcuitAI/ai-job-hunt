// schema.org JobPosting extraction. Dice, TEKsystems, Randstad and Motion
// Recruitment all put one in the job page's <script type="application/ld+json">
// block, which is the same data Google for Jobs reads, so it is the most
// stable thing on those pages to depend on.

import { htmlToText } from "../ats/types";
import type { FeedJobDraft } from "./types";

type Json = Record<string, unknown>;

const NAMED: Record<string, string> = {
  bull: "•", middot: "·", mdash: "—", ndash: "–", hellip: "…", rsquo: "'", lsquo: "'",
  rdquo: '"', ldquo: '"', trade: "™", reg: "®", copy: "©", amp: "&", nbsp: " ", quot: '"',
  apos: "'", lt: "<", gt: ">",
};

// htmlToText, plus the entities it leaves behind. Some sites double-encode
// (Insight Global sends "&amp;bull;"), so a second decode pass is needed.
export function cleanHtml(html: string): string {
  return htmlToText(html)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m);
}

function asArray<T>(v: T | T[] | undefined | null): T[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

function isJobPosting(o: unknown): o is Json {
  if (!o || typeof o !== "object") return false;
  const t = (o as Json)["@type"];
  return asArray(t as string | string[]).some((x) => x === "JobPosting");
}

// Find the first JobPosting object in a page, looking inside arrays and @graph.
export function findJobPosting(html: string): Json | null {
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    const queue: unknown[] = [parsed];
    while (queue.length) {
      const o = queue.shift();
      if (Array.isArray(o)) {
        queue.push(...o);
      } else if (isJobPosting(o)) {
        return o;
      } else if (o && typeof o === "object" && Array.isArray((o as Json)["@graph"])) {
        queue.push(...((o as Json)["@graph"] as unknown[]));
      }
    }
  }
  return null;
}

function str(v: unknown): string | null {
  if (typeof v === "string") return v.trim() || null;
  if (typeof v === "number") return String(v);
  return null;
}

function fmtMoney(n: unknown): string | null {
  const x = typeof n === "string" ? Number(n) : n;
  if (typeof x !== "number" || !Number.isFinite(x)) return null;
  return x >= 1000 ? `$${Math.round(x).toLocaleString("en-US")}` : `$${Number(x.toFixed(2))}`;
}

const UNIT: Record<string, string> = { HOUR: "/hr", DAY: "/day", WEEK: "/wk", MONTH: "/mo", YEAR: "/yr" };

export function payFromBaseSalary(bs: unknown): string | null {
  if (!bs || typeof bs !== "object") return null;
  const v = (bs as Json).value;
  // Free text like "Depends on Experience" or "Compensation information
  // provided in the description" isn't a pay figure.
  if (typeof v === "string") return /\d/.test(v) && v.trim().length <= 40 ? v.trim() : null;
  if (typeof v === "number") return fmtMoney(v);
  if (!v || typeof v !== "object") return null;
  const q = v as Json;
  const unit = UNIT[String(q.unitText || "").toUpperCase()] ?? "";
  const lo = fmtMoney(q.minValue ?? q.value);
  const hi = fmtMoney(q.maxValue);
  if (lo && hi && lo !== hi) return `${lo}-${hi}${unit}`;
  if (lo || hi) return `${lo || hi}${unit}`;
  return null;
}

export function locationFromJobPosting(jp: Json): string | null {
  const parts: string[] = [];
  for (const place of asArray(jp.jobLocation as Json | Json[])) {
    const a = (place?.address ?? {}) as Json;
    const s = [str(a.addressLocality), str(a.addressRegion)].filter(Boolean).join(", ");
    if (s && !parts.includes(s)) parts.push(s);
  }
  return parts.length ? parts.slice(0, 3).join(" / ") : null;
}

export function parseDate(v: unknown): Date | null {
  const s = str(v);
  if (!s) return null;
  // Phenom uses "+0000" which Date can't parse; make it "+00:00".
  const d = new Date(s.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function draftFromJobPosting(
  jp: Json,
  fallback: { externalId: string; url: string },
): FeedJobDraft {
  const description = cleanHtml(String(jp.description ?? ""));
  const location = locationFromJobPosting(jp);
  const remote =
    String(jp.jobLocationType ?? "").toUpperCase() === "TELECOMMUTE" ||
    /\bremote\b/i.test(location ?? "");
  const org = (jp.hiringOrganization ?? {}) as Json;
  return {
    externalId: fallback.externalId,
    url: fallback.url,
    title: cleanHtml(String(jp.title ?? "")).replace(/\s+/g, " ").trim() || "Untitled role",
    company: str(org.name),
    location: location ?? (remote ? "Remote" : null),
    remote,
    jdText: description,
    employmentType: asArray(jp.employmentType as string | string[]).join(", ") || null,
    payText: payFromBaseSalary(jp.baseSalary),
    postedAt: parseDate(jp.datePosted),
  };
}
