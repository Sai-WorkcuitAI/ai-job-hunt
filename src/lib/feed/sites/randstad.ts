// Randstad USA. Search result pages are server-rendered with filter segments
// in the path (t-contract, t-temp-to-perm, page-2); job pages carry a
// schema.org JobPosting. The slug gives us the title before the job page is
// fetched, so non-software results cost no extra request.

import { draftFromJobPosting, findJobPosting } from "../jsonld";
import { slugToTitle } from "../filter";
import { HttpError } from "../http";
import type { FeedListing, FeedSite } from "../types";

const BASE = "https://www.randstadusa.com";
const TYPES = ["t-contract", "t-temp-to-perm"];
const PAGES = 2;
const LINK_RE = /\/jobs\/(\d+)\/(\d+)\/([a-z0-9-]+)_([a-z0-9-]+)\//g;

export function parseRandstadSearch(html: string): FeedListing[] {
  const seen = new Set<string>();
  const out: FeedListing[] = [];
  for (const m of html.matchAll(LINK_RE)) {
    if (seen.has(m[2])) continue;
    seen.add(m[2]);
    out.push({ externalId: m[2], url: `${BASE}${m[0]}`, title: slugToTitle(m[3]) });
  }
  return out;
}

export const randstad: FeedSite = {
  id: "randstad",
  name: "Randstad",
  async list(ctx) {
    const out: FeedListing[] = [];
    for (const kw of ctx.keywords) {
      const slug = kw.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
      for (const t of TYPES) {
        for (let p = 1; p <= PAGES; p++) {
          const url = `${BASE}/jobs/q-${slug}/${t}/${p > 1 ? `page-${p}/` : ""}`;
          let html: string;
          try {
            html = await ctx.getText(url);
          } catch (e) {
            // Randstad answers 404/410 for a search with no results.
            if (e instanceof HttpError && (e.status === 404 || e.status === 410)) break;
            throw e;
          }
          const found = parseRandstadSearch(html);
          out.push(...found);
          if (found.length < 20) break;
        }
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
