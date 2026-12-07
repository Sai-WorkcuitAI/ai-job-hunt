// Title and contract-type filters used before and after fetching a posting.

const EXCLUDE = [
  "sales",
  "recruiter",
  "account manager",
  "account executive",
  "engineering manager",
  "project manager",
  "program manager",
  "product manager",
  "scrum master",
  "director",
  "vice president",
  "head of",
  "intern",
  "technician",
  "help desk",
  "helpdesk",
  "desktop support",
  "field service",
  "electrical engineer",
  "mechanical engineer",
  "civil engineer",
  "structural engineer",
  "manufacturing engineer",
  "process engineer",
  "construction",
  "superintendent",
  "nurse",
  "clinical",
  "network engineer",
  "network administrator",
  "system administrator",
  "systems administrator",
];

const INCLUDE = [
  "software",
  "developer",
  "full stack",
  "fullstack",
  "full-stack",
  "frontend",
  "front-end",
  "front end",
  "backend",
  "back-end",
  "back end",
  "web engineer",
  "ui engineer",
  "react",
  "angular",
  "typescript",
  "javascript",
  "node",
  ".net",
  "java ",
  "python",
  "ai engineer",
  "ml engineer",
  "machine learning engineer",
  "llm",
  "genai",
  "gen ai",
  "applied ai",
  "mobile engineer",
  "ios",
  "android",
  "application engineer",
  "applications engineer",
  "swe",
  "programmer",
];

// True when a title looks like a hands-on software development role.
export function looksLikeSoftwareRole(title: string): boolean {
  const t = ` ${title.toLowerCase().replace(/[^a-z0-9.+#/ -]+/g, " ")} `;
  if (EXCLUDE.some((e) => t.includes(e))) return false;
  return INCLUDE.some((i) => t.includes(i));
}

// "CONTRACTOR", "Contract", "Contract to Hire", "Temporary" all count.
export function isContractType(s: string | null | undefined): boolean {
  if (!s) return false;
  return /contract|temporary|temp[- ]to[- ]perm|\btemp\b|c2h/i.test(s);
}

// Turn a URL slug like "senior-backend-software-engineer-java" into words.
export function slugToTitle(slug: string): string {
  return slug.replace(/[-_]+/g, " ").trim();
}
