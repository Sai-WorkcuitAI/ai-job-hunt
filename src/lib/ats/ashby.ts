// Ashby public posting API.
//   GET https://api.ashbyhq.com/posting-api/job-board/{org}?includeCompensation=true
// Returns descriptionPlain (preferred) and descriptionHtml.

import { isRemoteFromText, type NormalizedJob } from "./types.js";

type AshbyJob = {
  id: string;
  title: string;
  jobUrl: string;
  applyUrl?: string;
  descriptionPlain?: string;
  descriptionHtml?: string;
  location?: string;
  secondaryLocations?: { location: string }[];
  isRemote?: boolean;
  publishedAt?: string;
  shouldDisplayCompensationOnJobBoard?: boolean;
};

type AshbyResponse = {
  apiVersion: string;
  jobs: AshbyJob[];
};

export async function fetchAshby(slug: string): Promise<NormalizedJob[]> {
  const url = `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "ai-job-hunt/0.1" },
  });
  if (!res.ok) {
    throw new Error(`Ashby ${slug}: HTTP ${res.status}`);
  }
  const data = (await res.json()) as AshbyResponse;
  const jobs = data.jobs || [];
  return jobs.map((j): NormalizedJob => {
    const jd = j.descriptionPlain || j.descriptionHtml || "";
    const location = j.location || null;
    const remote =
      j.isRemote === true ||
      (location ? /remote/i.test(location) : false) ||
      isRemoteFromText(jd);
    return {
      externalId: String(j.id),
      title: j.title,
      location,
      remote,
      url: j.jobUrl || j.applyUrl || "",
      jdText: jd,
      publishedAt: j.publishedAt || null,
    };
  });
}
