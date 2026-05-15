// Dispatcher: pick the right fetcher based on the Company.atsProvider string.

import { fetchAshby } from "./ashby.js";
import { fetchGreenhouse } from "./greenhouse.js";
import { fetchLever } from "./lever.js";
import type { AtsProvider, NormalizedJob } from "./types.js";

export type { NormalizedJob, AtsProvider } from "./types.js";
export { looksLikeDeveloperRole } from "./types.js";

export async function fetchFromProvider(
  provider: string,
  slug: string,
): Promise<NormalizedJob[]> {
  const normalized = provider.toLowerCase() as AtsProvider;
  switch (normalized) {
    case "greenhouse":
      return fetchGreenhouse(slug);
    case "ashby":
      return fetchAshby(slug);
    case "lever":
      return fetchLever(slug);
    default:
      throw new Error(`Unknown ATS provider: ${provider}`);
  }
}
