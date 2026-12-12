#!/usr/bin/env node
// skills-foundry validation: raw hashes match meta, catalog matches the filesystem,
// distribution gates were not bypassed (no-license / high-flagged items must not
// appear in skills/), frontmatter complete, categories valid, names unique,
// INDEX.md exactly matches the catalog, and the root SKILL.md router carries the
// canonical progressive-loading URLs and safety gates.
// Any error -> exit code 1.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ROOT, CATEGORIES, hasHigh, loadConfig, parseFrontmatter, renderIndex,
  repoRawBase, scanSafety, sha256, skillRawUrl,
} from './lib.mjs';

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);
const config = await loadConfig();
const permissive = new Set(config.curate.permissiveLicenses);

// ---------- raw/ integrity ----------
const rawDir = join(ROOT, 'raw');
let rawCount = 0;
for (const slug of (await readdir(rawDir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name)) {
  let meta;
  try { meta = JSON.parse(await readFile(join(rawDir, slug, 'meta.json'), 'utf8')); }
  catch { err(`raw/${slug}/meta.json missing or invalid JSON`); continue; }
  if (!meta.fullName || !meta.firstCollectedAt) err(`raw/${slug} meta missing fullName/firstCollectedAt`);
  for (const s of meta.skills ?? []) {
    rawCount++;
    if (s.rawPath.includes('..')) { err(`raw/${slug} rawPath escapes archive: ${s.rawPath}`); continue; }
    try {
      const buf = await readFile(join(rawDir, slug, s.rawPath));
      if (sha256(buf) !== s.sha256) err(`raw/${slug}/${s.rawPath} hash does not match meta (raw modified?)`);
      if (buf.length !== s.bytes) err(`raw/${slug}/${s.rawPath} byte count does not match meta`);
    } catch { err(`raw/${slug}/${s.rawPath} file missing`); }
  }
  if (meta.licenseFile) {
    try {
      const buf = await readFile(join(rawDir, slug, meta.licenseFile.rawPath));
      if (sha256(buf) !== meta.licenseFile.sha256) err(`raw/${slug} LICENSE hash mismatch`);
    } catch { err(`raw/${slug} LICENSE file missing`); }
  }
}

// ---------- catalog vs skills/ consistency ----------
let catalog;
try { catalog = JSON.parse(await readFile(join(ROOT, 'catalog.json'), 'utf8')); }
catch { err('catalog.json missing or invalid JSON (run curate first)'); catalog = { skills: [] }; }

const seenPaths = new Set();
for (const e of catalog.skills ?? []) {
  if (!CATEGORIES[e.category]) err(`catalog ${e.key} invalid category: ${e.category}`);
  if (e.status === 'curated') {
    if (!permissive.has(e.license)) err(`catalog ${e.key} distributed but license not on allowlist: ${e.license}`);
    if (hasHigh(e.flags ?? [])) err(`catalog ${e.key} distributed but has high-severity safety flags`);
    if (!e.path) { err(`catalog ${e.key} curated but has no path`); continue; }
    if (e.rawUrl !== skillRawUrl(config, e.path)) err(`catalog ${e.key} rawUrl does not match path: ${e.rawUrl}`);
    if (seenPaths.has(e.path)) err(`duplicate catalog path: ${e.path}`);
    seenPaths.add(e.path);
    try {
      const text = await readFile(join(ROOT, e.path), 'utf8');
      const { data } = parseFrontmatter(text);
      for (const k of ['name', 'description', 'category', 'license', 'source_repo', 'source_url', 'raw_sha256']) {
        if (!data[k]) err(`${e.path} frontmatter missing ${k}`);
      }
      if (data.raw_sha256 && data.raw_sha256 !== e.rawSha256) err(`${e.path} raw_sha256 does not match catalog`);
      // rescan body: curation must not introduce new high flags (source high = quarantined)
      if (hasHigh(scanSafety(text))) err(`${e.path} rescan found high-severity safety flags`);
    } catch { err(`catalog points at missing file: ${e.path}`); }
  } else if (e.path || e.rawUrl) {
    err(`catalog ${e.key} status ${e.status} but has a distribution path/rawUrl`);
  }
}

// provenance-marked dirs in skills/ must all be in catalog; unmarked dirs only warn
const skillsDir = join(ROOT, 'skills');
try {
  for (const cat of (await readdir(skillsDir, { withFileTypes: true })).filter((e) => e.isDirectory())) {
    if (!CATEGORIES[cat.name]) warn(`skills/${cat.name} is not a known category`);
    for (const d of (await readdir(join(skillsDir, cat.name), { withFileTypes: true })).filter((e) => e.isDirectory())) {
      const p = `skills/${cat.name}/${d.name}/SKILL.md`;
      try {
        await readFile(join(skillsDir, cat.name, d.name, '.provenance.json'), 'utf8');
        if (!seenPaths.has(p)) err(`${p} is a generated dir but not in catalog (run curate to sync)`);
      } catch { warn(`skills/${cat.name}/${d.name} has no provenance marker (manual directory?)`); }
    }
  }
} catch { err('skills/ directory missing'); }

// ---------- README catalog section ----------
const rawBase = repoRawBase(config);
try {
  const readme = await readFile(join(ROOT, 'README.md'), 'utf8');
  if (!readme.includes('<!-- CATALOG:START -->')) warn('README missing CATALOG marker section');
  if (!readme.includes(`${rawBase}/SKILL.md`)) err('README missing canonical router URL (Usage: copy-link integration)');
} catch { err('README.md missing'); }

// ---------- INDEX.md must exactly match the catalog ----------
try {
  const index = await readFile(join(ROOT, 'INDEX.md'), 'utf8');
  if (index !== renderIndex(catalog.skills ?? [], config)) {
    err('INDEX.md does not match catalog.json (run curate to regenerate)');
  }
} catch { err('INDEX.md missing (run curate first)'); }

// ---------- root SKILL.md router (progressive-loading meta-skill) ----------
try {
  const router = await readFile(join(ROOT, 'SKILL.md'), 'utf8');
  const { data } = parseFrontmatter(router);
  if (data.name !== 'skills-foundry-router') err(`root SKILL.md name must be skills-foundry-router, got: ${data.name}`);
  if (!data.description) err('root SKILL.md frontmatter missing description');
  for (const needle of [
    `${rawBase}/catalog.json`,
    `${rawBase}/INDEX.md`,
    `${rawBase}/skills/<category>/<name>/SKILL.md`,
    '.agents/skills/',
    'quarantined',
    '⚠',
  ]) {
    if (!router.includes(needle)) err(`root SKILL.md router missing: ${needle}`);
  }
} catch { err('root SKILL.md router missing'); }

console.log(`check: raw ${rawCount} skills, catalog ${(catalog.skills ?? []).length} entries, distributed ${seenPaths.size}`);
for (const w of warnings) console.warn(`WARN ${w}`);
for (const e of errors) console.error(`ERROR ${e}`);
if (errors.length) { console.error(`check failed: ${errors.length} errors`); process.exit(1); }
console.log('check passed');
