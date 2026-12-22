#!/usr/bin/env node
// Generate .agents/plugins/marketplace.json (Codex) and
// .claude-plugin/marketplace.json (Claude Code) from catalog.json.
// Catalog is the single source of truth; never hand-edit the outputs.
// Entries point at each skill's original repo subdirectory (git-subdir).
// Repo-root skills cannot be expressed as git-subdir and are excluded
// (listed in the check report, never silently dropped).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const catalog = JSON.parse(readFileSync(join(root, "catalog.json"), "utf8"));
const skills = catalog.skills;

const seen = new Map();
const conflicts = [];
const excluded = [];
const warnings = [];
const entries = [];

for (const s of skills) {
  if (seen.has(s.name)) conflicts.push({ name: s.name, a: seen.get(s.name), b: s.key });
  seen.set(s.name, s.key);
  const dir = dirname(s.sourcePath); // "." for repo-root SKILL.md
  if (dir === ".") {
    excluded.push({ name: s.name, repo: s.sourceRepo, sourcePath: s.sourcePath,
      reason: "repo-root skill: git-subdir requires a subdirectory path" });
    continue;
  }
  const base = dir.split("/").pop();
  if (base !== s.name) warnings.push({ name: s.name, repo: s.sourceRepo,
    sourcePath: s.sourcePath, note: `directory "${base}" != skill name; registered as ${s.name}:<frontmatter name>` });
  if (!s.sourcePath.endsWith("/SKILL.md")) warnings.push({ name: s.name, repo: s.sourceRepo,
    sourcePath: s.sourcePath, note: "file is not named SKILL.md (case); loaders may not discover it" });
  entries.push({ s, dir, base, parent: dirname(dir) });
}

const url = (repo) => `https://github.com/${repo}.git`;

const codex = {
  name: "skills-foundry",
  interface: { displayName: "skills-foundry" },
  plugins: entries.map(({ s, dir }) => ({
    name: s.name,
    source: { source: "git-subdir", url: url(s.sourceRepo), path: `./${dir}` },
    policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" },
    category: s.category,
  })),
};

const claude = {
  name: "skills-foundry",
  owner: { name: "zenxene" },
  metadata: { description: "Curated agent skills from skills-foundry (catalog-generated; do not hand-edit)." },
  plugins: entries.map(({ s, base, parent }) => ({
    name: s.name,
    description: s.description,
    author: { name: s.sourceRepo.split("/")[0] },
    category: s.category,
    source: { source: "git-subdir", url: url(s.sourceRepo), path: parent === "." ? base : parent },
    strict: false,
    skills: parent === "." ? ["./"] : [`./${base}`],
  })),
};

for (const [rel, data] of [[".agents/plugins/marketplace.json", codex],
                           [".claude-plugin/marketplace.json", claude]]) {
  mkdirSync(join(root, dirname(rel)), { recursive: true });
  // Minified: pretty-printed lists exceed the cloud single-file push limit.
  writeFileSync(join(root, rel), JSON.stringify(data) + "\n");
}

console.log(JSON.stringify({
  catalog: skills.length, listed: entries.length,
  conflicts, excluded, warnings,
}, null, 2));
