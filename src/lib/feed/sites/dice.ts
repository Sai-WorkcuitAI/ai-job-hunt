// Dice. The search page is server-rendered and its links carry each job's
// UUID; the job page has a schema.org JobPosting with the full description.
// Filters: contract roles posted in the last day. Dice sorts by relevance and
// has no "newest" sort, so we read the first few pages per keyword and let
// the dedup skip what we already have.

import { draftFromJobPosting, findJobPosting } from "../jsonld";
import type { FeedListing, FeedSite } from "../types";

const PAGES_PER_KEYWORD = 3;
const ID_RE = /\/job-detail\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/g;

export function parseDiceSearch(html: string): string[] {
  return [...new Set([...html.matchAll(ID_RE)].map((m) => m[1]))];
}

export const dice: FeedSite = {
  id: "dice",
  name: "Dice",
  async list(ctx) {
    const out: FeedListing[] = [];
    for (const kw of ctx.keywords) {
      for (let page = 1; page <= PAGES_PER_KEYWORD; page++) {
        const url =
          `https://www.dice.com/jobs?q=${encodeURIComponent(kw)}` +
          `&filters.employmentType=CONTRACTS&filters.postedDate=ONE&page=${page}`;
        const ids = parseDiceSearch(await ctx.getText(url));
        for (const id of ids) out.push({ externalId: id, url: `https://www.dice.com/job-detail/${id}` });
        if (ids.length < 15) break; // last page
      }
    }
    return out;
  },
  async detail(l, ctx) {
    const jp = findJobPosting(await ctx.getText(l.url));
    if (!jp) throw new Error(`no JobPosting data on ${l.url}`);
    return draftFromJobPosting(jp, { externalId: l.externalId, url: l.url });
  },
};
