// Shared types for the auto-fill adapters. Each adapter takes a Playwright
// Page already navigated to the application URL, plus the candidate's full
// profile + job + tailoring data, and fills the form without submitting.

import type { Page } from "playwright";
import type { RenderInput } from "../latex.js";

export type AdapterContext = {
  page: Page;
  profile: RenderInput;
  job: { id: number; title: string; company: string; jdText: string; applyUrl: string };
  tailoring: {
    pdfPath: string | null;
    jdSummary: string | null;
    summaryRewritten: string | null;
    rationaleMd: string | null;
  } | null;
  // Callback for free-form questions — called once per batch so we can use
  // a single LLM call for all custom textareas on the form.
  generateAnswers: (questions: string[]) => Promise<{ question: string; answer: string }[]>;
};

export type AdapterResult = {
  ok: boolean;
  standardFieldsFilled: string[]; // names of standard fields filled
  customQuestionsAnswered: number;
  resumeUploaded: boolean;
  warnings: string[];
};

export interface AutofillAdapter {
  name: "ashby" | "greenhouse" | "lever";
  matchesUrl(url: string): boolean;
  fill(ctx: AdapterContext): Promise<AdapterResult>;
}

// Identity bits derived from the profile. Centralized here so each adapter
// pulls from the same shape.
export type IdentityBundle = {
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  location: string; // e.g. "Hammond, IN"
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
};

export function buildIdentity(profile: RenderInput): IdentityBundle {
  const parts = profile.name.trim().split(/\s+/);
  const firstName = parts[0] || "";
  const lastName = parts.slice(1).join(" ");
  const location = [profile.city, profile.state].filter(Boolean).join(", ");
  return {
    firstName,
    lastName,
    fullName: profile.name,
    email: profile.email,
    phone: profile.phone || "",
    city: profile.city || "",
    state: profile.state || "",
    location,
    linkedinUrl: profile.links.find((l) => /linked/i.test(l.display))?.url || "",
    githubUrl: profile.links.find((l) => /github/i.test(l.display))?.url || "",
    portfolioUrl: profile.links.find((l) => /portfolio/i.test(l.display))?.url || "",
  };
}
