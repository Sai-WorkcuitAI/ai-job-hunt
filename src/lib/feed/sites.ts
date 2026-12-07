// Display names only; safe to import from pages and client components.
import type { FeedSiteId } from "./types";

export const FEED_SITE_NAMES: Record<FeedSiteId, string> = {
  dice: "Dice",
  insightglobal: "Insight Global",
  teksystems: "TEKsystems",
  randstad: "Randstad",
  motion: "Motion Recruitment",
};

export const FEED_SITE_IDS = Object.keys(FEED_SITE_NAMES) as FeedSiteId[];
