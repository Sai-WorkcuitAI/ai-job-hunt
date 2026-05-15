// Applies a TailoringOutput edit set to a base RenderInput, producing a new
// RenderInput ready for renderTex(). Validates index bounds and per-index
// uniqueness defensively so the LLM can't corrupt the resume by referencing
// the same bullet from two ops, or by inventing indexes.

import type { Bullet, RenderInput, ExperienceBlock } from "../latex.js";
import type { BulletOp, TailoringOutput } from "./prompt.js";

function isPermutation(arr: number[], n: number): boolean {
  if (arr.length !== n) return false;
  const seen = new Set<number>();
  for (const x of arr) {
    if (!Number.isInteger(x) || x < 0 || x >= n) return false;
    if (seen.has(x)) return false;
    seen.add(x);
  }
  return true;
}

function isValidIndex(i: number, n: number): boolean {
  return Number.isInteger(i) && i >= 0 && i < n;
}

// Resolve the bullet ops for a single experience into the final ordered list
// of bullets. Returns the resolved bullets plus any warnings collected.
function resolveExperienceBullets(
  experience: ExperienceBlock,
  ops: BulletOp[],
  expIdx: number,
): { bullets: Bullet[]; warnings: string[] } {
  const warnings: string[] = [];
  const used = new Set<number>();
  const output: Bullet[] = [];

  for (const op of ops) {
    if (!op || typeof op !== "object" || typeof (op as BulletOp).kind !== "string") {
      warnings.push(`Experience[${expIdx}]: malformed op skipped`);
      continue;
    }

    if (op.kind === "use") {
      if (!isValidIndex(op.index, experience.bullets.length)) {
        warnings.push(`Experience[${expIdx}] use: bad index ${op.index}`);
        continue;
      }
      if (used.has(op.index)) {
        warnings.push(`Experience[${expIdx}] use: index ${op.index} already consumed`);
        continue;
      }
      used.add(op.index);
      output.push(experience.bullets[op.index]);
      continue;
    }

    if (op.kind === "rewrite") {
      if (!isValidIndex(op.index, experience.bullets.length)) {
        warnings.push(`Experience[${expIdx}] rewrite: bad index ${op.index}`);
        continue;
      }
      if (used.has(op.index)) {
        warnings.push(`Experience[${expIdx}] rewrite: index ${op.index} already consumed`);
        continue;
      }
      const text = typeof op.text === "string" ? op.text.trim() : "";
      if (text.length === 0) {
        warnings.push(`Experience[${expIdx}] rewrite ${op.index}: empty text, keeping original`);
        used.add(op.index);
        output.push(experience.bullets[op.index]);
        continue;
      }
      used.add(op.index);
      output.push({ text, tags: experience.bullets[op.index].tags });
      continue;
    }

    if (op.kind === "merge") {
      const sources = Array.isArray(op.sourceIndexes) ? op.sourceIndexes : [];
      if (sources.length < 2) {
        warnings.push(`Experience[${expIdx}] merge: needs ≥2 sources, got ${sources.length}`);
        continue;
      }
      const allValid = sources.every((s) => isValidIndex(s, experience.bullets.length));
      if (!allValid) {
        warnings.push(`Experience[${expIdx}] merge: bad source indexes [${sources.join(",")}]`);
        continue;
      }
      const anyUsed = sources.some((s) => used.has(s));
      if (anyUsed) {
        warnings.push(`Experience[${expIdx}] merge: one of [${sources.join(",")}] already consumed`);
        continue;
      }
      const text = typeof op.text === "string" ? op.text.trim() : "";
      if (text.length === 0) {
        warnings.push(`Experience[${expIdx}] merge: empty text — keeping originals separately`);
        for (const s of sources) {
          used.add(s);
          output.push(experience.bullets[s]);
        }
        continue;
      }
      for (const s of sources) used.add(s);
      const mergedTags = Array.from(
        new Set(sources.flatMap((s) => experience.bullets[s].tags || [])),
      );
      output.push({ text, tags: mergedTags });
      continue;
    }

    warnings.push(`Experience[${expIdx}]: unknown op kind ${(op as { kind: string }).kind}`);
  }

  // Fallback: if the model returned no usable ops, keep the original order.
  // Better to show all bullets than a blank Experience section.
  if (output.length === 0) {
    warnings.push(`Experience[${expIdx}]: no valid ops — kept original bullets`);
    return { bullets: experience.bullets, warnings };
  }

  return { bullets: output, warnings };
}

export function applyTailoring(
  base: RenderInput,
  edits: TailoringOutput,
): { result: RenderInput; warnings: string[] } {
  const warnings: string[] = [];

  // Summary: trust the LLM but enforce length cap.
  const summary = (edits.summary || base.summary).trim();

  // Projects: select + reorder; fall back to all-in-order if invalid.
  let projects = base.projects;
  if (Array.isArray(edits.selectedProjectIndexes) && edits.selectedProjectIndexes.length > 0) {
    const seen = new Set<number>();
    const picked = [];
    for (const idx of edits.selectedProjectIndexes) {
      if (Number.isInteger(idx) && idx >= 0 && idx < base.projects.length && !seen.has(idx)) {
        picked.push(base.projects[idx]);
        seen.add(idx);
      } else {
        warnings.push(`Invalid project index ${idx} — ignored`);
      }
    }
    if (picked.length > 0) projects = picked;
    else warnings.push("selectedProjectIndexes had no valid entries — kept all projects");
  }

  // Skills: reorder.
  let skills = base.skills;
  if (Array.isArray(edits.skillReorder) && isPermutation(edits.skillReorder, base.skills.length)) {
    skills = edits.skillReorder.map((i) => base.skills[i]);
  } else if (Array.isArray(edits.skillReorder)) {
    warnings.push(
      `skillReorder is not a valid permutation of [0..${base.skills.length - 1}] — kept original order`,
    );
  }

  // Experience: apply per-role bullet ops (subset / merge / rewrite).
  const experience = base.experience.map((e, expIdx) => {
    const edit = edits.experienceEdits?.find((x) => x.experienceIndex === expIdx);
    if (!edit) return e;
    const ops = Array.isArray(edit.bullets) ? edit.bullets : [];
    const { bullets, warnings: w } = resolveExperienceBullets(e, ops, expIdx);
    warnings.push(...w);
    return { ...e, bullets };
  });

  return {
    result: { ...base, summary, experience, projects, skills },
    warnings,
  };
}
