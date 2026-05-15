// Lever public postings API.
//   GET https://api.lever.co/v0/postings/{company}?mode=json

import { isRemoteFromText, type NormalizedJob } from "./types.js";

type LeverPosting = {
  id: string;
  text: string;
  hostedUrl: string;
  applyUrl?: string;
  descriptionPlain?: string;
  descriptionHtml?: string;
  additionalPlain?: string;
  categories?: {
    team?: string;
    location?: string;
    commitment?: string;
    department?: string;
  };
  workplaceType?: string; // "remote" | "on-site" | "hybrid"
  createdAt?: number; // epoch ms
};

export async function fetchLever(slug: string): Promise<NormalizedJob[]> {
  const url = `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "ai-job-hunt/0.1" },
  });
  if (!res.ok) {
    throw new Error(`Lever ${slug}: HTTP ${res.status}`);
  }
  const data = (await res.json()) as LeverPosting[];
  return data.map((j): NormalizedJob => {
    const location = j.categories?.location || null;
    const jd =
      [j.descriptionPlain, j.additionalPlain].filter(Boolean).join("\n\n") ||
      j.descriptionHtml ||
      "";
    const remote =
      (j.workplaceType ? j.workplaceType.toLowerCase() === "remote" : false) ||
      (location ? /remote/i.test(location) : false) ||
      isRemoteFromText(jd);
    return {
      externalId: String(j.id),
      title: j.text,
      location,
      remote,
      url: j.hostedUrl,
      jdText: jd,
      publishedAt: j.createdAt ? new Date(j.createdAt).toISOString() : null,
    };
  });
}
