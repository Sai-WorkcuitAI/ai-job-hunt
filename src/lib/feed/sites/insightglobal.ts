// Insight Global. Their job search app calls a public JSON API that can sort
// by posted date, and a second endpoint returns the full description.

import { htmlToText } from "../../ats/types";
import { isContractType } from "../filter";
import { parseDate } from "../jsonld";
import type { FeedListing, FeedSite } from "../types";

const BASE = "https://insightglobal.com";
const PAGE_SIZE = 50;

type IgJob = {
  requisitionId: string;
  jobTitle: string;
  workAddress?: { locality?: string; administrativeArea?: string };
  postedDate?: string;
  workRemote?: boolean;
  jobType?: string;
  payRate?: { min?: number; max?: number; currency?: string; type?: string };
};

export function igPay(p: IgJob["payRate"]): string | null {
  if (!p || (p.min == null && p.max == null)) return null;
  const unit = /hour/i.test(p.type || "") ? "/hr" : /year|annual|salary/i.test(p.type || "") ? "/yr" : "";
  const f = (n: number) => (n >= 1000 ? `$${Math.round(n).toLocaleString("en-US")}` : `$${n}`);
  if (p.min != null && p.max != null && p.max !== p.min) return `${f(p.min)}-${f(p.max)}${unit}`;
  return `${f((p.min ?? p.max) as number)}+${unit}`;
}

export const insightglobal: FeedSite = {
  id: "insightglobal",
  name: "Insight Global",
  async list(ctx) {
    const out: FeedListing[] = [];
    for (const kw of ctx.keywords) {
      const slug = kw.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
      // The API's pages start at 1 (page=1 returns the newest postings).
      const url =
        `${BASE}/all/jobs?keyword=${encodeURIComponent(slug)}&page=1&size=${PAGE_SIZE}` +
        `&sort=postedDate,desc&filter.status=active`;
      const data = await ctx.getJson<{ jobs?: IgJob[] }>(url);
      for (const j of data.jobs ?? []) {
        if (!isContractType(j.jobType)) continue;
        out.push({
          externalId: j.requisitionId,
          url: `${BASE}/jobs/${j.requisitionId}`,
          title: j.jobTitle,
          postedAt: parseDate(j.postedDate),
          extra: { job: j },
        });
      }
    }
    return out;
  },
  async detail(l, ctx) {
    const j = l.extra?.job as IgJob;
    const d = await ctx.getJson<{ description?: string }>(
      `${BASE}/all/jobs/${encodeURIComponent(l.externalId)}/details`,
    );
    const loc = [j.workAddress?.locality, j.workAddress?.administrativeArea].filter(Boolean).join(", ");
    return {
      externalId: l.externalId,
      url: l.url,
      title: j.jobTitle,
      company: "Insight Global",
      location: loc || (j.workRemote ? "Remote" : null),
      remote: !!j.workRemote,
      jdText: htmlToText(d.description ?? ""),
      employmentType: j.jobType ?? null,
      payText: igPay(j.payRate),
      postedAt: l.postedAt ?? null,
    };
  },
};
