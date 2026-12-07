// Keyword match score: what share of the job description's skills appear in a
// resume. No AI; the same kind of check an ATS does. Used on the Feed (each
// resume profile vs the JD, before tailoring) and on a thread (the generated
// resume vs the JD, after tailoring).
//
// A skill is "in the JD" if any of its spellings appears as whole words. Skills
// named in the job title or mentioned twice or more count double.

import type { RenderInput } from "./latex.js";

// Display name first, then other spellings. Kept to tools/skills that are
// unambiguous as whole words; single letters (C, R) and "Go" are left out.
const VOCAB: string[][] = [
  ["JavaScript", "JS", "ES6"], ["TypeScript", "TS"], ["Java"], ["Python"], ["C#", "C Sharp"],
  ["C++", "CPP"], ["Kotlin"], ["Swift"], ["Rust"], ["Scala"], ["Ruby"], ["PHP"], ["Golang"],
  ["SQL"], ["NoSQL"], ["Bash", "Shell scripting"], ["PowerShell"],
  ["React", "React.js", "ReactJS"], ["Angular", "AngularJS", "Angular.js"], ["Vue", "Vue.js", "VueJS"],
  ["Next.js", "NextJS"], ["Nuxt"], ["Svelte"], ["Redux"], ["RxJS"], ["NgRx"], ["jQuery"],
  ["HTML", "HTML5"], ["CSS", "CSS3"], ["SCSS", "Sass"], ["Tailwind", "Tailwind CSS"],
  ["Bootstrap"], ["Material UI", "MUI", "Angular Material"], ["Webpack"], ["Vite"],
  ["Node.js", "NodeJS", "Node"], ["Express", "Express.js", "ExpressJS"], ["NestJS", "Nest.js"],
  ["Spring Boot", "Spring", "Spring Framework"], ["Hibernate"], [".NET", "dotnet", "ASP.NET", ".NET Core"],
  ["Django"], ["Flask"], ["FastAPI"], ["Rails", "Ruby on Rails"], ["Laravel"],
  ["GraphQL"], ["REST", "REST API", "REST APIs", "RESTful"], ["gRPC"], ["WebSockets", "WebSocket"],
  ["Microservices", "Microservice"], ["Serverless"], ["Event-driven", "Event driven"],
  ["Kafka", "Apache Kafka"], ["RabbitMQ"], ["Redis"], ["Elasticsearch", "OpenSearch"],
  ["PostgreSQL", "Postgres"], ["MySQL"], ["SQL Server", "MSSQL"], ["Oracle"], ["MongoDB", "Mongo"],
  ["DynamoDB"], ["Cassandra"], ["Snowflake"], ["BigQuery"], ["Firebase"], ["Firestore"], ["Supabase"],
  ["Prisma"], ["AWS", "Amazon Web Services"], ["Azure", "Microsoft Azure"],
  ["GCP", "Google Cloud", "Google Cloud Platform"], ["Lambda", "AWS Lambda"], ["S3"], ["EC2"],
  ["ECS"], ["EKS"], ["CloudFormation"], ["Terraform"], ["Docker"], ["Kubernetes", "K8s"],
  ["Helm"], ["OpenShift"], ["Linux"], ["CI/CD", "CICD"], ["Jenkins"], ["GitHub Actions"],
  ["GitLab"], ["Azure DevOps"], ["Git"], ["Jira"], ["Agile"], ["Scrum"], ["TDD"],
  ["Jest"], ["Jasmine"], ["Karma"], ["Cypress"], ["Playwright"], ["Selenium"], ["JUnit"],
  ["pytest"], ["Mocha"], ["Storybook"], ["OAuth", "OAuth2"], ["JWT"], ["SSO"],
  ["Datadog"], ["Splunk"], ["Grafana"], ["Prometheus"], ["New Relic"],
  ["Spark", "Apache Spark", "PySpark"], ["Airflow", "Apache Airflow"], ["dbt"], ["Databricks"],
  ["Pandas"], ["NumPy"], ["Machine Learning", "ML"], ["Deep Learning"], ["PyTorch"],
  ["TensorFlow"], ["scikit-learn", "sklearn"], ["NLP"], ["LLM", "LLMs", "Large Language Models"],
  ["Generative AI", "GenAI", "Gen AI"], ["RAG", "Retrieval Augmented Generation"],
  ["LangChain"], ["LangGraph"], ["LlamaIndex"], ["OpenAI"], ["Bedrock", "Amazon Bedrock"],
  ["Vertex AI"], ["Hugging Face", "HuggingFace"], ["Prompt engineering"], ["Vector database", "Vector DB"],
  ["pgvector"], ["Pinecone"], ["MLOps"], ["iOS"], ["Android"], ["React Native"], ["Flutter"],
  ["Electron"], ["PWA"], ["Accessibility", "WCAG", "a11y"], ["Figma"], ["SEO"],
  ["Salesforce"], ["ServiceNow"], ["SAP"], ["Power BI"], ["Tableau"], ["Excel"],
];

export function normalize(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/node\.js/g, "nodejs")
    .replace(/\.net\b/g, " dotnet")
    .replace(/c#/g, "csharp")
    .replace(/c\+\+/g, "cplusplus")
    .replace(/ci\/cd/g, "cicd")
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim()} `;
}

type Skill = { name: string; forms: string[] };

function buildSkills(extra: string[]): Skill[] {
  const out: Skill[] = VOCAB.map(([name, ...rest]) => ({
    name,
    forms: [name, ...rest].map((f) => normalize(f)).filter((f) => f.trim().length > 1),
  }));
  const known = new Set(out.flatMap((s) => s.forms));
  // The user's own listed skills count too ("Firebase Functions", "Gusto API").
  for (const raw of extra) {
    const name = raw.replace(/\s*\(.*\)\s*$/, "").trim();
    const form = normalize(name);
    const wordsCount = form.trim().split(" ").length;
    if (form.trim().length < 3 || wordsCount > 3 || known.has(form)) continue;
    if (/^ (go|ts|js|ai|ui|ux|api|apis|cloud|data|web|tools?|testing) $/.test(form)) continue;
    known.add(form);
    out.push({ name, forms: [form] });
  }
  return out;
}

function count(text: string, form: string): number {
  let n = 0;
  let i = text.indexOf(form);
  while (i !== -1) {
    n++;
    i = text.indexOf(form, i + form.length - 1);
  }
  return n;
}

export type JdKeyword = { name: string; weight: number; forms: string[] };

// The skills a job description asks for. `extraSkills` are the user's own
// listed skills, so niche ones they have are recognized too.
export function jdKeywords(title: string, jdText: string, extraSkills: string[] = []): JdKeyword[] {
  const t = normalize(title);
  const jd = normalize(jdText);
  const out: JdKeyword[] = [];
  for (const s of buildSkills(extraSkills)) {
    const inTitle = s.forms.some((f) => t.includes(f));
    const n = s.forms.reduce((sum, f) => sum + count(jd, f), 0);
    if (!inTitle && n === 0) continue;
    out.push({ name: s.name, forms: s.forms, weight: inTitle || n >= 2 ? 2 : 1 });
  }
  return out;
}

export type MatchScore = {
  score: number; // 0-100
  matched: string[];
  missing: string[];
  total: number; // number of JD skills found
};

export function scoreAgainst(keywords: JdKeyword[], resumeText: string): MatchScore | null {
  if (keywords.length < 3) return null; // not enough skills in the JD to say anything
  const text = normalize(resumeText);
  const matched: JdKeyword[] = [];
  const missing: JdKeyword[] = [];
  for (const k of keywords) (k.forms.some((f) => text.includes(f)) ? matched : missing).push(k);
  const totalW = keywords.reduce((s, k) => s + k.weight, 0);
  const gotW = matched.reduce((s, k) => s + k.weight, 0);
  const byWeight = (a: JdKeyword, b: JdKeyword) => b.weight - a.weight;
  return {
    score: Math.round((gotW / totalW) * 100),
    matched: matched.sort(byWeight).map((k) => k.name),
    missing: missing.sort(byWeight).map((k) => k.name),
    total: keywords.length,
  };
}

// Everything a reader of the resume would see, as plain text.
export function renderInputText(r: RenderInput): string {
  return [
    r.summary,
    ...r.skills.flatMap((s) => [s.category, ...s.items]),
    ...r.experience.flatMap((e) => [e.title, ...e.bullets.map((b) => b.text)]),
    ...r.projects.flatMap((p) => [p.name, p.context ?? "", ...p.bullets.map((b) => b.text)]),
    ...r.education.flatMap((e) => [e.degree, ...(e.coursework ?? [])]),
  ].join("\n");
}

// Rough LaTeX → text, good enough for keyword matching on a generated .tex.
export function texToText(tex: string): string {
  const body = tex.includes("\\begin{document}") ? tex.slice(tex.indexOf("\\begin{document}")) : tex;
  return body
    .replace(/(^|[^\\])%.*$/gm, "$1")
    .replace(/\\(#|&|%|\$|_|\{|\})/g, "$1")
    .replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, " ")
    .replace(/[{}]/g, " ");
}
