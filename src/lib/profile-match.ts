export type JobSkillRequirements = {
  required: string[];
  preferred: string[];
};

export type ProfileMatchCandidate = {
  id: number;
  name: string;
  description: string | null;
  isDefault: boolean;
  skills: string[];
  draftText: string;
};

export type ProfileMatch = {
  id: number;
  name: string;
  reason: "best-match" | "default";
  matchedSkills: string[];
  draftKeywords: string[];
};

const aliases = [
  ["AWS", "Amazon Web Services"],
  ["Google Cloud", "Google Cloud Platform", "GCP"],
  ["Node.js", "NodeJS"],
  ["Express.js", "ExpressJS", "Express"],
  ["TypeScript", "TS"],
  ["JavaScript", "JS"],
  ["PostgreSQL", "Postgres", "Postgre SQL"],
  ["Aurora PostgreSQL", "Amazon Aurora", "Aurora"],
  ["Redshift", "Redshift Serverless", "Amazon Redshift"],
  ["BigQuery", "Google BigQuery", "Big Query"],
  ["Firestore", "Cloud Firestore"],
  ["Bedrock", "Amazon Bedrock", "AWS Bedrock"],
  ["Pub/Sub", "PubSub", "Google Cloud Pub/Sub"],
  ["Airflow", "Apache Airflow", "Amazon MWAA", "MWAA"],
  ["FastAPI", "Fast API"],
  ["SQLAlchemy", "SQL Alchemy"],
  ["RAG", "Retrieval Augmented Generation"],
  ["LLM", "LLMs", "Large Language Model", "Large Language Models"],
  ["Kubernetes", "K8s"],
  ["Full Stack", "Fullstack"],
  ["CI/CD", "Continuous Integration and Continuous Delivery"],
  ["REST", "REST API", "REST APIs", "RESTful API", "RESTful APIs"],
  ["BigQuery Vector Search"], ["Vertex AI"], ["Cloud Run"], ["Cloud Scheduler"],
  ["Document AI"], ["dbt"], ["LangGraph"], ["Langfuse"], ["pgvector"],
  ["Prisma"], ["EventBridge"], ["SQS"], ["Step Functions"], ["ECS Fargate"],
  ["S3"], ["Textract"], ["pytest"],
];

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim();
}

const aliasesByName = new Map(
  aliases.flatMap((group) => group.map((alias) => [normalize(alias), group] as const)),
);

function skillName(term: string): string {
  return aliasesByName.get(normalize(term))?.[0] ?? term.trim();
}

function mentions(text: string, term: string): boolean {
  const forms = aliasesByName.get(normalize(term)) ?? [term];
  return forms.some((form) => text.includes(` ${normalize(form)} `));
}

function profileSkillNames(items: string[]): string[] {
  return items.flatMap((item) => {
    const parenthetical = /^([^()]+)\(([^()]+)\)$/.exec(item);
    const parts = parenthetical
      ? [parenthetical[1], ...parenthetical[2].split(",")]
      : [item];
    return parts.map((part) => skillName(part)).filter(Boolean);
  });
}

function words(text: string): Set<string> {
  const generic = /^(a|an|and|for|of|the|sr|jr|senior|junior|lead|staff|principal|software|engineer|engineering|developer|architect|manager|specialist|applied|draft|architecture)$/;
  const title = text
    .replace(/\bgoogle cloud(?: platform)?\b/gi, "gcp")
    .replace(/\bamazon web services\b/gi, "aws")
    .replace(/\bfull[ -]?stack\b/gi, "fullstack");
  return new Set(
    normalize(title)
      .split(" ")
      .filter((word) => word.length > 1 && !generic.test(word)),
  );
}

export function parseJobSkillRequirements(value: unknown): JobSkillRequirements {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const parseList = (items: unknown) => Array.isArray(items)
    ? items.flatMap((item) =>
        typeof item === "string" && item.length <= 80 && normalize(item) ? [item.trim()] : [],
      ).slice(0, 40)
    : [];
  return { required: parseList(record.required), preferred: parseList(record.preferred) };
}

export function matchResumeProfile(
  profiles: ProfileMatchCandidate[],
  job: { title: string; jdText: string; requirements?: JobSkillRequirements },
): ProfileMatch | null {
  const fallback = profiles.find((profile) => profile.isDefault) ?? profiles[0];
  if (!fallback) return null;

  const jobText = ` ${normalize(`${job.title} ${job.jdText}`)} `;
  const requirements = new Map<string, { name: string; weight: number }>();
  const add = (term: string, weight: number) => {
    const name = skillName(term);
    const key = normalize(name);
    if (!key || !mentions(jobText, name)) return;
    if ((requirements.get(key)?.weight ?? 0) < weight) requirements.set(key, { name, weight });
  };

  for (const term of job.requirements?.required ?? []) add(term, 3);
  for (const term of job.requirements?.preferred ?? []) add(term, 1);
  // Recognize listed skills and stack aliases even without the extraction call.
  const skills = profiles.map((profile) => profileSkillNames(profile.skills));
  for (const term of [...skills.flat(), ...aliases.map(([name]) => name)]) {
    if (normalize(term).length > 1 && !/^(go|ts|js)$/i.test(term)) add(term, 1);
  }

  const jobWords = [...words(job.title)];
  const ranked = profiles.map((profile, index) => {
    const listedSkills = new Set(skills[index].map(normalize));
    const draft = ` ${normalize(profile.draftText)} `;
    const target = words(`${profile.name} ${profile.description ?? ""}`);
    const titleMatches = jobWords.filter((word) => target.has(word)).length;
    const matched = [...requirements.entries()].filter(([key]) => listedSkills.has(key));
    const draftMatches = [...requirements.entries()].filter(
      ([key, { name }]) => !listedSkills.has(key) && mentions(draft, name),
    );
    return {
      profile,
      skillScore: matched.reduce((score, [, term]) => score + term.weight, 0),
      targetScore: titleMatches * 3 + draftMatches.reduce((score, [, term]) => score + term.weight, 0),
      matchedSkills: matched.map(([, term]) => term.name),
      draftKeywords: draftMatches.map(([, term]) => term.name),
    };
  }).sort((left, right) => right.skillScore - left.skillScore || right.targetScore - left.targetScore);

  const [best, second] = ranked;
  const clearWinner = !!second && (best.skillScore > second.skillScore || best.targetScore > second.targetScore);
  const selected = clearWinner ? best : ranked.find(({ profile }) => profile === fallback) ?? best;
  return {
    id: selected.profile.id,
    name: selected.profile.name,
    reason: clearWinner ? "best-match" : "default",
    matchedSkills: selected.matchedSkills,
    draftKeywords: selected.draftKeywords,
  };
}
