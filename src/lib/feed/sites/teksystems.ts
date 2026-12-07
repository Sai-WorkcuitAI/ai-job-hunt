// TEKsystems runs on Phenom. Its search page posts to /widgets with
// ddoKey "refineSearch" and gets JSON back; each job page carries a
// schema.org JobPosting (and Phenom's own phApp.ddo blob as a fallback).

import { htmlToText } from "../../ats/types";
import { isContractType } from "../filter";
import { draftFromJobPosting, findJobPosting, parseDate } from "../jsonld";
import type { FeedListing, FeedSite } from "../types";

const BASE = "https://careers.teksystems.com";
const PAGE_SIZE = 50;
const PAGES_PER_KEYWORD = 2;

type PhJob = {
  jobId: string;
  title: string;
  type?: string;
  postedDate?: string;
  cityState?: string;
  location?: string;
};

// Pull the JSON object assigned to `phApp.ddo = {...}` out of a Phenom page.
export function extractPhenomDdo(html: string): Record<string, unknown> | null {
  const i = html.indexOf("phApp.ddo");
  if (i < 0) return null;
  const start = html.indexOf("{", i);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let k = start; k < html.length; k++) {
    const c = html[k];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      try {
        return JSON.parse(html.slice(start, k + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export const teksystems: FeedSite = {
  id: "teksystems",
  name: "TEKsystems",
  async list(ctx) {
    const out: FeedListing[] = [];
    for (const kw of ctx.keywords) {
      for (let p = 0; p < PAGES_PER_KEYWORD; p++) {
        const body = {
          lang: "en_us",
          deviceType: "desktop",
          country: "us",
          pageName: "search-results",
          ddoKey: "refineSearch",
          sortBy: "Most recent",
          subsearch: "",
          from: p * PAGE_SIZE,
          jobs: true,
          counts: false,
          all_fields: [],
          size: PAGE_SIZE,
          clearAll: false,
          jdsource: "facets",
          isSliderEnable: false,
          pageId: "page20",
          siteType: "external",
          keywords: kw,
          global: true,
          selected_fields: {},
          locationData: {},
        };
        const data = await ctx.getJson<{ refineSearch?: { totalHits?: number; data?: { jobs?: PhJob[] } } }>(
          `${BASE}/widgets`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
        );
        const jobs = data.refineSearch?.data?.jobs ?? [];
        for (const j of jobs) {
          if (!isContractType(j.type)) continue;
          out.push({
            externalId: j.jobId,
            url: `${BASE}/us/en/job/${encodeURIComponent(j.jobId)}`,
            title: j.title,
            postedAt: parseDate(j.postedDate),
            extra: { job: j },
          });
        }
        if ((p + 1) * PAGE_SIZE >= (data.refineSearch?.totalHits ?? 0)) break;
      }
    }
    return out;
  },
  async detail(l, ctx) {
    const j = l.extra?.job as PhJob;
    const html = await ctx.getText(l.url);
    const jp = findJobPosting(html);
    if (jp) {
      const d = draftFromJobPosting(jp, { externalId: l.externalId, url: l.url });
      return {
        ...d,
        company: d.company || "TEKsystems",
        employmentType: j.type ?? d.employmentType,
        postedAt: d.postedAt ?? l.postedAt ?? null,
        location: d.location ?? j.cityState ?? j.location ?? null,
      };
    }
    const job = (extractPhenomDdo(html) as { jobDetail?: { data?: { job?: Record<string, unknown> } } } | null)
      ?.jobDetail?.data?.job;
    if (!job?.description) throw new Error(`no job description on ${l.url}`);
    return {
      externalId: l.externalId,
      url: l.url,
      title: j.title,
      company: "TEKsystems",
      location: j.cityState ?? j.location ?? null,
      remote: /remote/i.test(String(job.remoteOnsite ?? "")),
      jdText: htmlToText(String(job.description)),
      employmentType: j.type ?? null,
      payText: null,
      postedAt: l.postedAt ?? null,
    };
  },
};
