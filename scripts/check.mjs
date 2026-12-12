#!/usr/bin/env node
// skills-foundry validation: raw hashes match meta (SKILL.md and every bundle
// companion), catalog matches the filesystem (per-entry files manifest hashes,
// rawUrls, exact distributed file set, executable bits, dependencies and
// skipped/missing records carry no fetchable links), distribution gates were
// not bypassed (no-license / high-flagged items must not appear in skills/),
// frontmatter complete, categories valid, names unique, INDEX.md exactly
// matches the catalog, and the root SKILL.md router carries the canonical
// progressive-loading URLs, bundle protocol, and safety gates.
// Any error -> exit code 1.
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ROOT, CATEGORIES, hasHigh, isSafeRelPath, loadConfig, parseFrontmatter,
  renderIndex, repoRawBase, scanSafety, sha256, skillRawUrl,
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
let rawBundleCount = 0;
const rawSkillByRawPath = new Map(); // "<slug>/<skill.rawPath>" -> meta skill entry
for (const slug of (await readdir(rawDir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name)) {
  let meta;
  try { meta = JSON.parse(await readFile(join(rawDir, slug, 'meta.json'), 'utf8')); }
  catch { err(`raw/${slug}/meta.json missing or invalid JSON`); continue; }
  if (!meta.fullName || !meta.firstCollectedAt) err(`raw/${slug} meta missing fullName/firstCollectedAt`);
  for (const s of meta.skills ?? []) {
    rawCount++;
    rawSkillByRawPath.set(`${slug}/${s.rawPath}`, s);
    for (const b of s.bundle?.files ?? []) {
      rawBundleCount++;
      if (!isSafeRelPath(b.relPath)) { err(`raw/${slug} bundle relPath unsafe: ${b.relPath}`); continue; }
      if (b.rawPath.includes('..')) { err(`raw/${slug} bundle rawPath escapes archive: ${b.rawPath}`); continue; }
      try {
        const buf = await readFile(join(rawDir, slug, b.rawPath));
        if (sha256(buf) !== b.sha256) err(`raw/${slug}/${b.rawPath} bundle hash does not match meta (raw modified?)`);
        if (buf.length !== b.bytes) err(`raw/${slug}/${b.rawPath} bundle byte count does not match meta`);
      } catch { err(`raw/${slug}/${b.rawPath} bundle file missing`); }
    }
    for (const sk of s.bundle?.skipped ?? []) {
      if (!sk.relPath || !sk.reason) err(`raw/${slug} bundle skipped entry missing relPath/reason`);
    }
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
    // bundle files manifest: every distributed file listed, hashed, fetchable;
    // companions byte-for-byte identical to the raw archive
    const rawSkill = rawSkillByRawPath.get(String(e.rawPath ?? '').replace(/^raw\//, ''));
    const rawBundleByRel = new Map((rawSkill?.bundle?.files ?? []).map((b) => [b.relPath, b]));
    if (!Array.isArray(e.files) || !e.files.length) {
      err(`catalog ${e.key} curated but has no files manifest`);
    } else {
      if (e.files[0].relPath !== 'SKILL.md' || e.files[0].path !== e.path) {
        err(`catalog ${e.key} files[0] must be the SKILL.md at path`);
      }
      const seenRel = new Set();
      for (const f of e.files) {
        if (!isSafeRelPath(f.relPath)) { err(`catalog ${e.key} unsafe bundle relPath: ${f.relPath}`); continue; }
        if (seenRel.has(f.relPath)) err(`catalog ${e.key} duplicate bundle relPath: ${f.relPath}`);
        seenRel.add(f.relPath);
        const expectedPath = `${e.path.slice(0, -'SKILL.md'.length)}${f.relPath}`;
        if (f.path !== expectedPath) err(`catalog ${e.key} file ${f.relPath} path mismatch: ${f.path}`);
        if (f.rawUrl !== skillRawUrl(config, f.path)) err(`catalog ${e.key} file ${f.relPath} rawUrl does not match path`);
        try {
          const buf = await readFile(join(ROOT, f.path));
          if (sha256(buf) !== f.sha256) err(`${f.path} hash does not match catalog files manifest`);
          if (buf.length !== f.bytes) err(`${f.path} byte count does not match catalog files manifest`);
          const st = await stat(join(ROOT, f.path));
          const isExec = (st.mode & 0o111) !== 0;
          if (!!f.executable !== isExec) err(`${f.path} executable bit mismatch (catalog ${!!f.executable}, fs ${isExec})`);
          if (f.relPath !== 'SKILL.md') {
            const rawBundle = rawBundleByRel.get(f.relPath);
            if (!rawBundle) err(`catalog ${e.key} bundle file ${f.relPath} not in raw archive`);
            else if (rawBundle.sha256 !== f.sha256) err(`catalog ${e.key} bundle file ${f.relPath} differs from raw (must be byte-for-byte)`);
            if (hasHigh(scanSafety(buf.toString('utf8')))) err(`${f.path} rescan found high-severity safety flags`);
          }
        } catch {
          err(`catalog ${e.key} bundle file missing or unreadable: ${f.path}`);
        }
      }
      for (const rel of rawBundleByRel.keys()) {
        if (!seenRel.has(rel)) err(`catalog ${e.key} raw bundle file not distributed: ${rel} (run curate)`);
      }
      // exact distributed file set: no stale or unlisted generated files
      const dirPath = join(ROOT, e.path.slice(0, -'/SKILL.md'.length));
      const onDisk = [];
      const walk = async (d, prefix = '') => {
        let dirents;
        try { dirents = await readdir(d, { withFileTypes: true }); } catch { return; }
        for (const x of dirents) {
          const rel = prefix ? `${prefix}/${x.name}` : x.name;
          if (x.isDirectory()) await walk(join(d, x.name), rel);
          else onDisk.push(rel);
        }
      };
      await walk(dirPath);
      const wanted = new Set([...seenRel, '.provenance.json']);
      for (const rel of onDisk) {
        if (!wanted.has(rel)) err(`${e.path} directory has unlisted file ${rel} (run curate to sync)`);
      }
    }
    if (typeof e.bundleComplete !== 'boolean') err(`catalog ${e.key} missing bundleComplete`);
    if (e.bundleComplete && ((e.skippedFiles?.length ?? 0) || (e.missingReferences?.length ?? 0)
      || (e.dependencies ?? []).some((d) => d.kind !== 'skill' || d.status !== 'curated'))) {
      err(`catalog ${e.key} bundleComplete=true but skipped/missing/non-curated dependencies present`);
    }
  } else {
    if (e.path || e.rawUrl) err(`catalog ${e.key} status ${e.status} but has a distribution path/rawUrl`);
    if ((e.files ?? []).length) err(`catalog ${e.key} status ${e.status} but has a files manifest`);
  }
  // dependencies / skipped / missing: recorded for every entry, never fetchable
  for (const d of e.dependencies ?? []) {
    if (!d.reference || !d.kind || !d.status) err(`catalog ${e.key} dependency missing reference/kind/status`);
    if (d.rawUrl || d.path) err(`catalog ${e.key} dependency must not carry a fetchable path/rawUrl`);
    if (d.kind === 'skill' && !d.key) err(`catalog ${e.key} skill dependency missing key`);
  }
  for (const s of [...(e.skippedFiles ?? []), ...(e.missingReferences ?? [])]) {
    if (s.rawUrl || s.path) err(`catalog ${e.key} skipped/missing entry must not carry a fetchable path/rawUrl`);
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
    'files',
    'sha256',
    'dependencies',
    'bundleComplete',
  ]) {
    if (!router.includes(needle)) err(`root SKILL.md router missing: ${needle}`);
  }
} catch { err('root SKILL.md router missing'); }

console.log(`check: raw ${rawCount} skills (+${rawBundleCount} bundle files), catalog ${(catalog.skills ?? []).length} entries, distributed ${seenPaths.size}`);
for (const w of warnings) console.warn(`WARN ${w}`);
for (const e of errors) console.error(`ERROR ${e}`);
if (errors.length) { console.error(`check failed: ${errors.length} errors`); process.exit(1); }
console.log('check passed');
