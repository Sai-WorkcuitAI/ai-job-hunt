// Auto-fill adapter for Ashby-hosted application pages.
// URL shape: https://jobs.ashbyhq.com/{org}/{guid}/application
//
// Strategy:
//   1. Wait for the form to hydrate.
//   2. Fill standard fields by label-text matching (Playwright's getByLabel).
//   3. Upload the tailored PDF to the first file input (always Resume).
//   4. Collect all free-form textareas with their question labels, hand them
//      to the LLM in one batch call, then write each answer back.
//   5. Stop before submit — user reviews and clicks Submit themselves.

import type { AdapterContext, AdapterResult, AutofillAdapter } from "./types.js";
import { buildIdentity } from "./types.js";

const STANDARD_LABEL_PATTERNS: Array<{
  name: string;
  patterns: RegExp[];
  getValue: (id: ReturnType<typeof buildIdentity>) => string;
  optional?: boolean;
}> = [
  {
    name: "Full Name",
    patterns: [/^full name$/i, /^name$/i],
    getValue: (id) => id.fullName,
  },
  {
    name: "First Name",
    patterns: [/^first name$/i, /^given name$/i, /^preferred first name$/i],
    getValue: (id) => id.firstName,
  },
  {
    name: "Last Name",
    patterns: [/^last name$/i, /^family name$/i, /^surname$/i],
    getValue: (id) => id.lastName,
  },
  {
    name: "Email",
    patterns: [/^email$/i, /^email address$/i, /^work email$/i, /^personal email$/i],
    getValue: (id) => id.email,
  },
  {
    name: "Phone",
    patterns: [/^phone$/i, /^phone number$/i, /^mobile$/i, /^mobile number$/i, /^contact number$/i],
    getValue: (id) => id.phone,
  },
  {
    name: "Location",
    patterns: [/^location$/i, /^current location$/i, /^city$/i, /^location \(city\)$/i],
    getValue: (id) => id.location,
  },
  {
    name: "LinkedIn",
    patterns: [/linkedin/i, /linked\s*in url/i],
    getValue: (id) => id.linkedinUrl,
  },
  {
    name: "GitHub",
    patterns: [/github/i, /git\s*hub url/i],
    getValue: (id) => id.githubUrl,
  },
  {
    name: "Portfolio",
    patterns: [/portfolio/i, /personal\s*website/i, /^website$/i, /personal\s*site/i],
    getValue: (id) => id.portfolioUrl,
  },
];

// Labels we should NOT treat as free-form questions when scanning textareas —
// either they're standard (handled above) or they need human input.
const NON_FREEFORM_LABEL_PATTERNS: RegExp[] = [
  /salary/i,
  /compensation/i,
  /expected\s*comp/i,
  /current\s*comp/i,
  /work\s*auth/i,
  /sponsor/i,
  /visa/i,
  /citizenship/i,
  /eligible\s*to\s*work/i,
  /how did you hear/i,
  /referred/i,
  /^gender$/i,
  /^race$/i,
  /^veteran/i,
  /^disabili/i,
  /^pronouns$/i,
  /full name/i,
  /first name/i,
  /last name/i,
  /^email/i,
  /^phone/i,
  /^location/i,
  /linkedin/i,
  /github/i,
  /portfolio/i,
  /^website/i,
];

export const ashbyAdapter: AutofillAdapter = {
  name: "ashby",
  matchesUrl(url: string): boolean {
    return /jobs\.ashbyhq\.com/.test(url);
  },
  async fill(ctx: AdapterContext): Promise<AdapterResult> {
    const { page, profile, tailoring, generateAnswers } = ctx;
    const id = buildIdentity(profile);
    const warnings: string[] = [];
    const standardFieldsFilled: string[] = [];

    await page.waitForLoadState("domcontentloaded");
    // Ashby forms hydrate client-side; wait for any input to appear.
    await page.waitForSelector("input, textarea", { timeout: 15_000 }).catch(() => {});
    // Small extra settle for client-side label rendering.
    await page.waitForTimeout(800);

    // 1. Standard text fields.
    for (const field of STANDARD_LABEL_PATTERNS) {
      const value = field.getValue(id);
      if (!value) continue;
      let filled = false;
      for (const pattern of field.patterns) {
        try {
          const locator = page.getByLabel(pattern).first();
          if ((await locator.count()) === 0) continue;
          await locator.fill(value, { timeout: 3_000 });
          standardFieldsFilled.push(field.name);
          filled = true;
          break;
        } catch {
          // Try next pattern.
        }
      }
      if (!filled && !field.optional) {
        // It's OK — most apps don't have every standard field. Only warn if
        // it was a hard-required field we expected (none right now).
      }
    }

    // 2. Resume upload — find file inputs and upload the tailored PDF.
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

    // 3. Free-form textareas — collect questions, batch-generate answers.
    const textareas = await page.locator("textarea").all();
    const questionTargets: { question: string; element: typeof textareas[number] }[] = [];

    for (const ta of textareas) {
      const labelText = await readLabelText(ta).catch(() => "");
      if (!labelText) continue;
      const cleaned = labelText.replace(/\s+/g, " ").trim();
      if (cleaned.length < 5) continue;
      if (NON_FREEFORM_LABEL_PATTERNS.some((p) => p.test(cleaned))) continue;
      questionTargets.push({ question: cleaned, element: ta });
    }

    let customQuestionsAnswered = 0;
    if (questionTargets.length > 0) {
      try {
        const answers = await generateAnswers(questionTargets.map((q) => q.question));
        // Map answers back by question text (LLM is asked to echo the
        // question verbatim, so this should be 1:1).
        const answerByQ = new Map<string, string>();
        for (const a of answers) answerByQ.set(a.question.trim(), a.answer);

        for (let i = 0; i < questionTargets.length; i++) {
          const { question, element } = questionTargets[i];
          // Try exact, then fuzzy fallback by index.
          let answer = answerByQ.get(question) || answers[i]?.answer || "";
          if (!answer) {
            warnings.push(`no answer generated for: ${question.slice(0, 60)}`);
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

// Read the visible label text for an input/textarea. Ashby wraps fields in a
// container that puts the label as a `<label>` sibling or ancestor.
async function readLabelText(element: import("playwright").Locator): Promise<string> {
  // Method 1: aria-labelledby chain.
  const ariaLabel = await element.getAttribute("aria-label").catch(() => null);
  if (ariaLabel) return ariaLabel;

  // Method 2: walk up to find a <label> sibling text.
  return await element.evaluate((el) => {
    const find = (node: Element): string | null => {
      const ancestor = node.closest("[data-question], .ashby-application-form-field-entry, label, fieldset");
      if (!ancestor) return null;
      const lbl = ancestor.querySelector("label, [class*='label']");
      return lbl?.textContent || null;
    };
    return find(el as Element) || "";
  });
}
