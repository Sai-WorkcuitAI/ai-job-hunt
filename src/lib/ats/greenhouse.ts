// Greenhouse public boards API.
// Endpoint shape (no auth):
//   GET https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true
//
// `content=true` returns the full JD HTML inline, which saves a round-trip.

import { htmlToText, isRemoteFromText, type NormalizedJob } from "./types.js";

type GreenhouseJob = {
  id: number;
  title: string;
  absolute_url: string;
  location?: { name?: string };
  content?: string; // HTML; only present when ?content=true
  updated_at?: string;
  internal_job_id?: number;
};

type GreenhouseResponse = {
  jobs: GreenhouseJob[];
  meta?: { total?: number };
};

export async function fetchGreenhouse(slug: string): Promise<NormalizedJob[]> {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "ai-job-hunt/0.1" },
  });
  if (!res.ok) {
    throw new Error(`Greenhouse ${slug}: HTTP ${res.status}`);
  }
  const data = (await res.json()) as GreenhouseResponse;
  const jobs = data.jobs || [];
  return jobs.map((j): NormalizedJob => {
    const locationName = j.location?.name || null;
    const jd = j.content ? htmlToText(j.content) : "";
    const remote =
      (locationName ? /remote/i.test(locationName) : false) || isRemoteFromText(jd);
    return {
      externalId: String(j.id),
      title: j.title,
      location: locationName,
      remote,
      url: j.absolute_url,
      jdText: jd,
      publishedAt: j.updated_at || null,
    };
  });
}
