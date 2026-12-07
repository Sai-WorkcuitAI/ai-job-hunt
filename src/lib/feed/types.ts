// Shared shapes for the contract job feed. Every site adapter turns its own
// pages or JSON into these, and nothing downstream knows which site it was.
// Plain scripts only: no LLM calls anywhere in the feed.

export type FeedSiteId = "dice" | "insightglobal" | "teksystems" | "randstad" | "motion";

// One search result, before the job page is fetched. `title` (when the list
// gives it) lets the runner skip non-software roles without a second request.
export type FeedListing = {
  externalId: string;
  url: string;
  title?: string;
  postedAt?: Date | null;
  // Anything the list already knows, passed through to detail().
  extra?: Record<string, unknown>;
};

// A fully fetched posting, ready to store.
export type FeedJobDraft = {
  externalId: string;
  url: string;
  title: string;
  company: string | null;
  location: string | null;
  remote: boolean;
  jdText: string;
  employmentType: string | null;
  payText: string | null;
  postedAt: Date | null;
};

export type FeedContext = {
  // Polite HTTP helpers bound to this site (rate limited, browser-like headers).
  getText: (url: string, init?: RequestInit) => Promise<string>;
  getJson: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
  keywords: string[];
  log: (msg: string) => void;
};

export type FeedSite = {
  id: FeedSiteId;
  name: string;
  // Newest-first-ish search results across all keywords. Duplicates are fine;
  // the runner dedupes on externalId.
  list: (ctx: FeedContext) => Promise<FeedListing[]>;
  // Fetch the posting page/JSON and return the full job, or null to skip it
  // (for example when it turns out not to be a contract role).
  detail: (listing: FeedListing, ctx: FeedContext) => Promise<FeedJobDraft | null>;
};
