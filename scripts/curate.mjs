#!/usr/bin/env node
// skills-foundry curation layer: reads the raw/ archive as-is, applies rule-based
// classification + unified frontmatter + safety scanning, and produces
// skills/<category>/<name>/SKILL.md, catalog.json, INDEX.md (total index with raw
// links, grouped by category), and the README catalog section.
// raw/ is read-only and never modified.
//
// Distribution gates:
// - no license or non-permissive license -> raw-only: catalog only, not redistributed
// - safety scan high -> quarantined, kept out of skills/
// - medium -> included in skills/ but flagged in frontmatter and at the top of the
//   body; manual review required
// - duplicate content hash -> keep the higher-starred repo's copy, rest duplicate-of
// Manual/LLM overrides live in data/overrides.json (key "owner/repo:path") and may
// override name/description/category; they survive rule re-runs.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ROOT, CATEGORIES, classify, firstHeadingOrParagraph, hasHigh,
  loadConfig, parseFrontmatter, renderIndex, scanSafety, skillRawUrl, slugify,
} from './lib.mjs';

const config = await loadConfig();
const permissive = new Set(config.curate.permissiveLicenses);
let overrides = {};
try { overrides = JSON.parse(await readFile(join(ROOT, 'data/overrides.json'), 'utf8')); } catch { /* no overrides */ }

// ---------- read raw/ ----------
const rawDir = join(ROOT, 'raw');
const repoSlugs = (await readdir(rawDir, { withFileTypes: true }))
  .filter((e) => e.isDirectory()).map((e) => e.name).sort();
const items = [];
for (const slug of repoSlugs) {
  let meta;
  try { meta = JSON.parse(await readFile(join(rawDir, slug, 'meta.json'), 'utf8')); } catch { continue; }
  for (const s of meta.skills ?? []) {
    const text = await readFile(join(rawDir, slug, s.rawPath), 'utf8');
    items.push({ meta, skill: s, text });
  }
}
console.log(`raw archive: ${repoSlugs.length} repos / ${items.length} skills`);

// ---------- per-item curation decision ----------
const entries = [];
for (const { meta, skill, text } of items) {
  const { data, body } = parseFrontmatter(text);
  const key = `${meta.fullName}:${skill.path}`;
  const ov = overrides[key] ?? {};
  const rawName = ov.name ?? data.name ?? skill.path.split('/').slice(-2, -1)[0] ?? meta.fullName.split('/')[1];
  const name = slugify(rawName, slugify(meta.fullName.split('/')[1]));
  const description = String(ov.description ?? data.description
    ?? firstHeadingOrParagraph(body) ?? meta.description ?? '')
    .replace(/\s+/g, ' ').trim().slice(0, 300);
  const category = CATEGORIES[ov.category] ? ov.category
    : classify(`${name} ${description} ${meta.description} ${(meta.topics ?? []).join(' ')} ${body.slice(0, 2000)}`);
  const flags = scanSafety(text);
  const license = meta.license ?? data.license ?? null;

  let status;
  let reason = null;
  if (!license) { status = 'raw-only'; reason = 'no license; not redistributed'; }
  else if (!permissive.has(license)) { status = 'raw-only'; reason = `license ${license} is not on the permissive allowlist; pending manual review`; }
  else if (hasHigh(flags)) { status = 'quarantined'; reason = 'high-severity safety flags; quarantined pending manual review'; }
  else status = 'curated';

  entries.push({
    key, name, description, category, status, reason, flags, body,
    sourceRepo: meta.fullName, sourcePath: skill.path, sourceUrl: skill.sourceUrl,
    license, stars: meta.stars, score: meta.score,
    collectedAt: skill.fetchedAt, rawSha256: skill.sha256,
    rawPath: `raw/${slugify(meta.fullName.split('/')[0])}__${slugify(meta.fullName.split('/')[1])}/${skill.rawPath}`,
  });
}

// ---------- dedupe: same hash keeps higher stars; same name gets owner suffix ----------
const byHash = new Map();
for (const e of [...entries].sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0))) {
  if (e.status !== 'curated') continue;
  const winner = byHash.get(e.rawSha256);
  if (winner) { e.status = 'duplicate-of'; e.reason = `identical content to ${winner.key}`; }
  else byHash.set(e.rawSha256, e);
}
const usedNames = new Set();
for (const e of entries.filter((x) => x.status === 'curated')
  .sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0))) {
  if (usedNames.has(`${e.category}/${e.name}`)) {
    e.name = `${e.name}-${slugify(e.sourceRepo.split('/')[0])}`;
  }
  let n = 2;
  const base = e.name;
  while (usedNames.has(`${e.category}/${e.name}`)) e.name = `${base}-${n++}`;
  usedNames.add(`${e.category}/${e.name}`);
  e.path = `skills/${e.category}/${e.name}/SKILL.md`;
  e.rawUrl = skillRawUrl(config, e.path);
}

// ---------- write skills/ (only generated dirs with .provenance.json are cleaned) ----------
const skillsDir = join(ROOT, 'skills');
await mkdir(skillsDir, { recursive: true });
const wanted = new Set(entries.filter((e) => e.status === 'curated')
  .map((e) => `${e.category}/${e.name}`));
for (const cat of await readdir(skillsDir, { withFileTypes: true })) {
  if (!cat.isDirectory()) continue;
  for (const d of await readdir(join(skillsDir, cat.name), { withFileTypes: true })) {
    if (!d.isDirectory() || wanted.has(`${cat.name}/${d.name}`)) continue;
    try {
      await readFile(join(skillsDir, cat.name, d.name, '.provenance.json'), 'utf8');
      await rm(join(skillsDir, cat.name, d.name), { recursive: true });
      console.log(`removing stale generated dir skills/${cat.name}/${d.name}`);
    } catch { /* no provenance marker = manual directory, keep */ }
  }
}

const yamlStr = (v) => JSON.stringify(String(v ?? ''));
for (const e of entries.filter((x) => x.status === 'curated')) {
  const dir = join(ROOT, 'skills', e.category, e.name);
  await mkdir(dir, { recursive: true });
  const medium = e.flags.filter((f) => f.severity !== 'low');
  const fm = [
    '---',
    `name: ${yamlStr(e.name)}`,
    `description: ${yamlStr(e.description)}`,
    `category: ${e.category}`,
    `license: ${yamlStr(e.license)}`,
    `source_repo: ${yamlStr(e.sourceRepo)}`,
    `source_url: ${yamlStr(e.sourceUrl)}`,
    `source_path: ${yamlStr(e.sourcePath)}`,
    `collected_at: ${yamlStr(e.collectedAt)}`,
    `raw_sha256: ${yamlStr(e.rawSha256)}`,
    'curated_by: rules-v1',
    `safety_flags: ${JSON.stringify(e.flags.map((f) => `${f.severity}:${f.id}`))}`,
    '---',
    '',
  ].join('\n');
  const warn = medium.length
    ? `> Safety flags (automated scan; review manually before use): ${medium.map((f) => `${f.severity} ${f.note}`).join('; ')}\n\n`
    : '';
  const attribution = `\n\n---\n\nSource: [${e.sourceRepo}](${e.sourceUrl}) · license ${e.license} · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.\n`;
  await writeFile(join(dir, 'SKILL.md'), fm + warn + e.body.trim() + attribution);
  await writeFile(join(dir, '.provenance.json'), JSON.stringify({
    key: e.key, rawPath: e.rawPath, rawSha256: e.rawSha256, generatedBy: 'curate.mjs',
  }, null, 2) + '\n');
}

// ---------- catalog.json ----------
const counts = {};
for (const e of entries) counts[e.status] = (counts[e.status] ?? 0) + 1;
const catalog = {
  generatedBy: 'curate.mjs',
  counts,
  categories: Object.keys(CATEGORIES),
  skills: entries
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
    .map(({ body, ...rest }) => rest),
};
const catalogText = JSON.stringify(catalog, null, 2) + '\n';
let prevCatalog = null;
try { prevCatalog = await readFile(join(ROOT, 'catalog.json'), 'utf8'); } catch { /* first run */ }
if (prevCatalog !== catalogText) await writeFile(join(ROOT, 'catalog.json'), catalogText);

// ---------- INDEX.md (total index; rendered from the same entries as catalog) ----------
const indexText = renderIndex(catalog.skills, config);
let prevIndex = null;
try { prevIndex = await readFile(join(ROOT, 'INDEX.md'), 'utf8'); } catch { /* first run */ }
if (prevIndex !== indexText) await writeFile(join(ROOT, 'INDEX.md'), indexText);

// ---------- README catalog section (rewritten between markers; outside untouched) ----------
const curated = entries.filter((e) => e.status === 'curated');
const lines = [`${entries.length} collected skills: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(' · ')}.`, ''];
for (const cat of Object.keys(CATEGORIES)) {
  const inCat = curated.filter((e) => e.category === cat);
  if (!inCat.length) continue;
  lines.push(`### ${cat} (${inCat.length})`, '');
  for (const e of inCat) {
    const flagNote = e.flags.some((f) => f.severity === 'medium') ? ' ⚠ needs review' : '';
    lines.push(`- [${e.name}](${e.path}) — ${e.description || '(no description)'} (source ${e.sourceRepo}, ${e.license}${flagNote})`);
  }
  lines.push('');
}
const held = entries.filter((e) => e.status !== 'curated');
if (held.length) {
  lines.push('### Not distributed (raw-only / quarantined / duplicate)', '');
  for (const e of held) lines.push(`- ${e.name} (${e.sourceRepo}) — ${e.status}: ${e.reason}`);
  lines.push('');
}
try {
  const readmePath = join(ROOT, 'README.md');
  const readme = await readFile(readmePath, 'utf8');
  const section = `<!-- CATALOG:START -->\n${lines.join('\n')}<!-- CATALOG:END -->`;
  const next = /<!-- CATALOG:START -->[\s\S]*?<!-- CATALOG:END -->/.test(readme)
    ? readme.replace(/<!-- CATALOG:START -->[\s\S]*?<!-- CATALOG:END -->/, section)
    : `${readme.trim()}\n\n## Catalog\n\n${section}\n`;
  if (next !== readme) await writeFile(readmePath, next);
} catch { console.warn('README.md not found; skipping catalog section'); }

console.log(`curate done: ${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(' ')}`);
