// Motion Recruitment. The contract listing is server-rendered 20 at a time
// (?start=20, 40, ...); its search box filters in the browser only, so we walk
// the newest contract pages and filter titles from the URL slug. Job pages
// carry a schema.org JobPosting.

import { draftFromJobPosting, findJobPosting } from "../jsonld";
import { slugToTitle } from "../filter";
import type { FeedListing, FeedSite } from "../types";

const BASE = "https://motionrecruitment.com";
const PAGES = 8;
const LINK_RE = /\/tech-jobs\/([a-z0-9-]+)\/(contract|contract-to-hire)\/([a-z0-9-]+)\/(\d+)/g;

export function parseMotionSearch(html: string): FeedListing[] {
  const seen = new Set<string>();
  const out: FeedListing[] = [];
  for (const m of html.matchAll(LINK_RE)) {
    if (seen.has(m[4])) continue;
    seen.add(m[4]);
    out.push({ externalId: m[4], url: `${BASE}${m[0]}`, title: slugToTitle(m[3]) });
  }
  return out;
}

export const motion: FeedSite = {
  id: "motion",
  name: "Motion Recruitment",
  async list(ctx) {
    const out: FeedListing[] = [];
    for (let p = 0; p < PAGES; p++) {
      const found = parseMotionSearch(
        await ctx.getText(`${BASE}/tech-jobs/contract${p ? `?start=${p * 20}` : ""}`),
      );
      out.push(...found);
      if (found.length === 0) break;
    }
    return out;
  },
  async detail(l, ctx) {
    const jp = findJobPosting(await ctx.getText(l.url));
    if (!jp) throw new Error(`no JobPosting data on ${l.url}`);
    const d = draftFromJobPosting(jp, { externalId: l.externalId, url: l.url });
    return { ...d, company: d.company || "Motion Recruitment" };
  },
};
