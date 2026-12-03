// End-to-end smoke test: load the seeded profile, render the LaTeX, compile
// to PDF via generate-latex.mjs. Used as the "is the pipeline alive?" check
// after schema or template changes.
//
// Run: npm run resume:test

import "dotenv/config";
import { promises as fs } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadProfile, disconnect } from "../src/lib/profile.js";
import { renderTex } from "../src/lib/latex.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

function run(cmd: string, args: string[], cwd: string): Promise<number> {
  return new Promise((resolve) => {
    const proc = spawn(cmd, args, { cwd, stdio: "inherit" });
    proc.on("close", (code) => resolve(code ?? 1));
  });
}

async function main() {
  // Optional: --profile <id> renders that resume profile; default otherwise.
  const i = process.argv.indexOf("--profile");
  const profileId = i >= 0 ? Number(process.argv[i + 1]) : null;
  const profile = await loadProfile(Number.isInteger(profileId) ? profileId : null);
  const tex = await renderTex(profile, path.join(projectRoot, "templates", "cv-template.tex"));

  const outDir = path.join(projectRoot, "output");
  await fs.mkdir(outDir, { recursive: true });

  const texPath = path.join(outDir, "cv-test.tex");
  const pdfPath = path.join(outDir, "cv-test.pdf");
  await fs.writeFile(texPath, tex, "utf-8");

  console.log(`Wrote ${texPath} (${tex.length} bytes)`);
  console.log("Compiling via generate-latex.mjs...");

  const code = await run(
    "node",
    [path.join(projectRoot, "scripts", "generate-latex.mjs"), texPath, pdfPath],
    projectRoot,
  );

  if (code === 0) {
    console.log(`✓ PDF generated at ${pdfPath}`);
  } else {
    console.error(`✗ Compile failed with exit code ${code}`);
  }
  await disconnect();
  process.exit(code);
}

main().catch(async (e) => {
  console.error(e);
  await disconnect();
  process.exit(1);
});
