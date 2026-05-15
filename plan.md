# AI Job Hunt — Plan

## Goal

A personal job-hunt system that:
- Pulls dev job postings daily from ATS JSON APIs (Greenhouse, Ashby, Lever).
- Scores each posting against the user's profile (cheap LLM pass, 1–5 + 1-line reason).
- For high-fit jobs: tailors a LaTeX resume (Jake's-Resume template), compiles to PDF, and generates an "AI rationale" explaining what was changed and why.
- Surfaces everything in a custom Next.js dashboard for human review and manual apply.

Built so the user (busy founder at Workcuit AI) spends time only on review + apply, not on filtering or rewriting.

## User context

- Sai Kumar Bella, Hammond IN, iOS + full-stack dev (3+ years), MS Purdue Northwest.
- STEM OPT until Feb 2028 → H1B sponsorship is a hard filter on companies.
- Open to any developer role (iOS, full-stack, backend, AI integration).
- Resume already in Jake Gutierrez's LaTeX template with custom `\section{Summary}`.

## Tech stack

- **Web app:** Next.js (App Router, TypeScript) + Tailwind.
- **DB:** SQLite via Prisma — file-based, no infra.
- **LaTeX:** tectonic (preferred) / pdflatex fallback. Compile script lifted from `santifer/career-ops/generate-latex.mjs` (~235 lines, validates + compiles, zero npm deps).
- **LLM:** Anthropic SDK (`@anthropic-ai/sdk`), Claude Sonnet for scoring, Claude Opus for tailoring.
- **Scheduling:** plain Node cron script (no extra infra).
- **No browser deps in v1.** Playwright deferred to v2.

## Architecture

```
[ATS JSON fetchers] → [jobs table]
                          ↓
                  [scoring pass: Sonnet]
                          ↓
                  jobs with score ≥ 3.5
                          ↓
              [tailoring pipeline: Opus]
                          ↓
              .tex render → tectonic → .pdf + rationale
                          ↓
                  [review dashboard]
                          ↓
            user clicks Apply → manual submit
```

Profile flow:
```
[CRUD UI] → SQLite tables (Profile, Experience, Project, Skill, Education)
                         ↓
            render markdown snapshot per JD
                         ↓
                  fed to LLM tailoring
```

## Data model (Prisma)

- `Profile` — singleton: name, contact line, summary base, current visa status, target archetypes.
- `Experience` — company, title, dates, location, bullets[] (each bullet has text + tags[]).
- `Project` — name, context, dates, bullets[], tags[], `is_personal`.
- `Skill` — category, items[], priority.
- `Education` — institution, degree, dates, location, coursework[].
- `Company` — name, ats_provider (greenhouse|ashby|lever|workday|other), ats_slug, sponsors_h1b (true|false|unknown), notes.
- `Job` — company_id, title, location, url, jd_text, fetched_at, source, archetype (iOS|backend|fullstack|ai|other), score, score_reason, status (new|scored|tailored|applied|declined|interview).
- `Tailoring` — job_id, tex_path, pdf_path, summary_rewritten, skills_reordered, projects_selected[], rationale_md, created_at.
- `Application` — job_id, applied_at, channel (manual|auto-fill), notes.

## Repository layout

```
/Users/saikumar/AI Job Hunt
├── plan.md
├── package.json
├── prisma/
│   ├── schema.prisma
│   └── seed.ts                 # seed from current resume
├── src/
│   ├── app/                    # Next.js routes
│   │   ├── page.tsx            # dashboard
│   │   ├── profile/page.tsx    # profile CRUD
│   │   ├── companies/page.tsx
│   │   ├── jobs/[id]/page.tsx
│   │   └── api/                # API routes
│   ├── lib/
│   │   ├── db.ts
│   │   ├── ats/                # fetchers: greenhouse.ts, ashby.ts, lever.ts
│   │   ├── tailoring/          # prompts, latex escape, template render
│   │   ├── latex.ts            # invokes generate-latex.mjs
│   │   └── llm.ts              # Anthropic SDK wrapper
│   └── components/
├── scripts/
│   ├── generate-latex.mjs      # lifted from career-ops, unchanged
│   ├── fetch-jobs.mjs          # cron entrypoint
│   └── score-jobs.mjs
├── templates/
│   └── cv-template.tex         # Jake's-Resume + {{SUMMARY}} placeholder
├── output/                     # generated .tex + .pdf per job
└── data/
    └── companies.seed.json     # starter H1B-friendly company list
```

## V1 scope (ship first)

1. Project scaffold: Next.js + Tailwind + Prisma + SQLite.
2. Schema + initial migration.
3. Profile seed from the user's existing resume.
4. LaTeX templating: deterministic JS escape + placeholder substitution.
5. Lift `generate-latex.mjs` into `scripts/`.
6. Compile pipeline: profile → .tex → .pdf, verified end-to-end with stock profile.
7. Companies seed list (~30 H1B-friendly).
8. ATS fetchers: Greenhouse + Ashby + Lever.
9. Cheap scoring pass (Sonnet).
10. Tailoring pipeline (Opus): summary rewrite, project selection, bullet reorder, keyword injection, rationale generation.
11. Dashboard:
    - Home: list of scored/tailored jobs with filter/sort/status.
    - Job detail: JD + summary + AI rationale + PDF inline preview + apply link + status buttons.
    - Profile CRUD: experience/projects/skills/education editors.
    - Companies CRUD: add/remove, set ATS provider+slug, mark sponsor status.
12. H1B sponsorship tagging + filter in scoring + UI toggle.
13. Apply flow toggle: **Manual** (default) vs. **Auto-fill with review** (placeholder UI for v2 Playwright integration).

## V2 deferred

- Auto-fill flow (Playwright, visible mode).
- SearXNG container for company discovery.
- Workday + custom career page scrapers.
- Interview story bank (STAR+R).
- Application Q&A generator (career-ops `apply.md` adapted).
- Email digest of new scored jobs.

## Execution order (this session and forward)

**Milestone 1 — Skeleton + data layer + LaTeX (this session):**
1. `npm create next-app` in current dir (TypeScript, Tailwind, App Router, src dir).
2. Install Prisma + Anthropic SDK.
3. Write Prisma schema.
4. Initial migration.
5. Lift `generate-latex.mjs` into `scripts/`.
6. Copy user's `.tex` resume into `templates/cv-template.tex`, replace concrete values with placeholders.
7. JS LaTeX-escape utility + template render function.
8. Profile seed script populated from the resume.
9. Smoke test: `npm run resume:test` renders the seed profile → .tex → .pdf identical to source.

**Milestone 2 — Companies + ATS fetchers:**
10. Companies seed JSON + import script.
11. Greenhouse/Ashby/Lever fetchers, idempotent inserts.
12. Cron-friendly `scripts/fetch-jobs.mjs`.

**Milestone 3 — Scoring + tailoring:**
13. `lib/llm.ts` Anthropic wrapper.
14. Scoring prompt + `scripts/score-jobs.mjs`.
15. Tailoring prompt + render pipeline + rationale.

**Milestone 4 — Dashboard:**
16. Profile editor pages.
17. Companies page.
18. Jobs list + job detail with PDF preview.

## Open decisions to revisit

- Cron schedule: daily 6am local? On-demand button only? Both.
- Anthropic model versions + caching strategy. Default: Sonnet 4.6 scoring, Opus 4.7 tailoring, prompt cache the profile snapshot.
- PDF preview: render inline via `<embed>` or thumbnail via pdf.js. Start with `<embed>`.
- Where to put API key: `.env.local` (gitignored). Never commit.

## Non-goals

- Auto-submitting applications.
- Building a public product. This is personal infra.
- Covering every job site on the internet. Focused, opinionated company list beats wide-and-shallow scraping.
