// Auto-fill adapter for Greenhouse-hosted application pages.
// URL shape (newer): https://job-boards.greenhouse.io/{slug}/jobs/{id}
// URL shape (older): https://boards.greenhouse.io/{slug}/jobs/{id}
//
// Greenhouse application forms use a stable React structure with explicit
// `<label for>` associations, so getByLabel works cleanly. Required fields
// are marked with a star inside the label text.

import type { AdapterContext, AdapterResult, AutofillAdapter } from "./types.js";
import { buildIdentity } from "./types.js";

const STANDARD_LABEL_PATTERNS: Array<{
  name: string;
  patterns: RegExp[];
  getValue: (id: ReturnType<typeof buildIdentity>) => string;
}> = [
  { name: "First Name", patterns: [/first name/i], getValue: (id) => id.firstName },
  { name: "Last Name", patterns: [/last name/i], getValue: (id) => id.lastName },
  { name: "Full Name", patterns: [/^full name/i, /^name$/i], getValue: (id) => id.fullName },
  { name: "Email", patterns: [/^email/i], getValue: (id) => id.email },
  { name: "Phone", patterns: [/^phone/i, /mobile/i], getValue: (id) => id.phone },
  { name: "Location", patterns: [/^location/i, /^city/i], getValue: (id) => id.location },
  { name: "LinkedIn", patterns: [/linkedin/i], getValue: (id) => id.linkedinUrl },
  { name: "GitHub", patterns: [/github/i], getValue: (id) => id.githubUrl },
  {
    name: "Portfolio",
    patterns: [/portfolio/i, /personal website/i, /^website/i],
    getValue: (id) => id.portfolioUrl,
  },
];

const NON_FREEFORM_LABEL_PATTERNS: RegExp[] = [
  /salary/i,
  /compensation/i,
  /work\s*auth/i,
  /sponsor/i,
  /visa/i,
  /citizenship/i,
  /eligible to work/i,
  /how did you hear/i,
  /referred/i,
  /gender/i,
  /race/i,
  /veteran/i,
  /disabili/i,
  /pronouns/i,
  /first name/i,
  /last name/i,
  /^email/i,
  /^phone/i,
  /location/i,
  /linkedin/i,
  /github/i,
  /portfolio/i,
  /^website/i,
];

export const greenhouseAdapter: AutofillAdapter = {
  name: "greenhouse",
  matchesUrl(url: string): boolean {
    return /(job-boards|boards)\.greenhouse\.io/.test(url);
  },
  async fill(ctx: AdapterContext): Promise<AdapterResult> {
    const { page, profile, tailoring, generateAnswers } = ctx;
    const id = buildIdentity(profile);
    const warnings: string[] = [];
    const standardFieldsFilled: string[] = [];

    await page.waitForLoadState("domcontentloaded");
    await page.waitForSelector("input, textarea", { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(800);

    for (const field of STANDARD_LABEL_PATTERNS) {
      const value = field.getValue(id);
      if (!value) continue;
      for (const pattern of field.patterns) {
        try {
          const locator = page.getByLabel(pattern).first();
          if ((await locator.count()) === 0) continue;
          await locator.fill(value, { timeout: 3_000 });
          standardFieldsFilled.push(field.name);
          break;
        } catch {
          /* try next pattern */
        }
      }
    }

    let resumeUploaded = false;
    if (tailoring?.pdfPath) {
      try {
        const fileInputs = await page.locator('input[type="file"]').all();
        for (const fi of fileInputs) {
          try {
            await fi.setInputFiles(tailoring.pdfPath);
            resumeUploaded = true;
            break;
          } catch (e) {
            warnings.push(
              `file input upload failed: ${e instanceof Error ? e.message : String(e)}`,
            );
          }
        }
      } catch {
        warnings.push("no file inputs detected");
      }
    } else {
      warnings.push("no tailored PDF available to upload");
    }

    const textareas = await page.locator("textarea").all();
    const questionTargets: { question: string; element: typeof textareas[number] }[] = [];
    for (const ta of textareas) {
      const labelText = await ta.evaluate((el) => {
        const ancestor = el.closest("[class*='question'], .field, label, fieldset");
        const lbl = ancestor?.querySelector("label, [class*='label']");
        return (lbl?.textContent || "").replace(/[*✱]/g, "").trim();
      }).catch(() => "");
      if (!labelText || labelText.length < 5) continue;
      if (NON_FREEFORM_LABEL_PATTERNS.some((p) => p.test(labelText))) continue;
      questionTargets.push({ question: labelText, element: ta });
    }

    let customQuestionsAnswered = 0;
    if (questionTargets.length > 0) {
      try {
        const answers = await generateAnswers(questionTargets.map((q) => q.question));
        const answerByQ = new Map<string, string>();
        for (const a of answers) answerByQ.set(a.question.trim(), a.answer);
        for (let i = 0; i < questionTargets.length; i++) {
          const { question, element } = questionTargets[i];
          const answer = answerByQ.get(question) || answers[i]?.answer || "";
          if (!answer) {
            warnings.push(`no answer for: ${question.slice(0, 60)}`);
            continue;
          }
          try {
            await element.fill(answer, { timeout: 3_000 });
            customQuestionsAnswered++;
          } catch (e) {
            warnings.push(
              `failed to fill textarea for "${question.slice(0, 40)}": ${e instanceof Error ? e.message : String(e)}`,
            );
          }
        }
      } catch (e) {
        warnings.push(
          `answer generation failed: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }

    return {
      ok: true,
      standardFieldsFilled,
      customQuestionsAnswered,
      resumeUploaded,
      warnings,
    };
  },
};
