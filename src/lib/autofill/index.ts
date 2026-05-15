// Adapter registry. Picks an adapter by URL match; falls back to provider-name
// match if URL doesn't match any known pattern.

import { ashbyAdapter } from "./ashby.js";
import { greenhouseAdapter } from "./greenhouse.js";
import type { AutofillAdapter } from "./types.js";

export const adapters: AutofillAdapter[] = [ashbyAdapter, greenhouseAdapter];

export function pickAdapter(
  applyUrl: string,
  atsProvider: string,
): AutofillAdapter | null {
  for (const a of adapters) {
    if (a.matchesUrl(applyUrl)) return a;
  }
  const byProvider = adapters.find((a) => a.name === atsProvider.toLowerCase());
  return byProvider || null;
}

export type { AutofillAdapter, AdapterResult, AdapterContext } from "./types.js";
