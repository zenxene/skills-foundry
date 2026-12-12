#!/usr/bin/env node
// skills-foundry curation layer: reads the raw/ archive as-is, applies rule-based
// classification + unified frontmatter + safety scanning over the whole skill
// bundle (SKILL.md plus companion files), and produces
// skills/<category>/<name>/ (curated SKILL.md + companion files byte-for-byte),
// catalog.json (per-entry `files` manifest with rawUrl + sha256, `dependencies`
// for ../ cross-skill references, `skippedFiles` / `missingReferences` for
// incomplete bundles), INDEX.md, and the README catalog section.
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
import { chmod, mkdir, readFile, readdir, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  BUNDLE_DIRS, ROOT, CATEGORIES, classify, extractBundleReferences, extractParentReferences,
  firstHeadingOrParagraph, hasHigh, loadConfig, parseFrontmatter, renderIndex,
  resolveParentReference, scanSafety, sha256, skillRawUrl, slugify,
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
    const bundleFiles = [];
    for (const b of s.bundle?.files ?? []) {
      const buf = await readFile(join(rawDir, slug, b.rawPath));
      bundleFiles.push({ ...b, buf, text: buf.toString('utf8') });
    }
    items.push({ meta, skill: s, text, bundleFiles });
  }
}
console.log(`raw archive: ${repoSlugs.length} repos / ${items.length} skills`);

// ---------- per-item curation decision ----------
const entries = [];
for (const { meta, skill, text, bundleFiles } of items) {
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
  // safety scan covers the whole bundle; flags carry the file they came from
  const flagSeen = new Set();
  const flags = [];
  for (const [file, fileText] of [['SKILL.md', text],
    ...bundleFiles.map((b) => [b.relPath, b.text])]) {
    for (const f of scanSafety(fileText)) {
      const flag = { ...f, file };
      const k = `${flag.file}|${flag.id}|${flag.severity}|${flag.note}|${flag.evidence}`;
      if (!flagSeen.has(k)) { flagSeen.add(k); flags.push(flag); }
    }
  }
  const order = { high: 0, medium: 1, low: 2 };
  flags.sort((a, b) => order[a.severity] - order[b.severity]
    || a.file.localeCompare(b.file) || a.id.localeCompare(b.id));
  const license = meta.license ?? data.license ?? null;

  let status;
  let reason = null;
  if (!license) { status = 'raw-only'; reason = 'no license; not redistributed'; }
  else if (!permissive.has(license)) { status = 'raw-only'; reason = `license ${license} is not on the permissive allowlist; pending manual review`; }
  else if (hasHigh(flags)) { status = 'quarantined'; reason = 'high-severity safety flags; quarantined pending manual review'; }
  else status = 'curated';

  const skillDir = skill.path.includes('/') ? skill.path.slice(0, skill.path.lastIndexOf('/')) : '';
  const bundleRelPaths = new Set(bundleFiles.map((b) => b.relPath));
  const skippedFiles = skill.bundle?.skipped ?? [];
  const isSkipped = (ref) => skippedFiles.some((s) => s.relPath === ref
    || (s.relPath.endsWith('/') && ref.startsWith(s.relPath))
    || (s.examples ?? []).includes(ref));
  const missingReferences = extractBundleReferences(text)
    .filter((ref) => ref !== 'SKILL.md' && !bundleRelPaths.has(ref)
      && !isSkipped(ref)
      && ![...bundleRelPaths].some((p) => p.startsWith(`${ref}/`)))
    .map((reference) => ({ reference, reason: 'referenced but not in source bundle' }));
  // ../ references resolve relative to the referencing file's own directory:
  // references/foo.md -> ../bar is bundle-internal, SKILL.md -> ../other is not.
  const parentRefMap = new Map();
  const addParentRefs = (fileText, fromDir) => {
    for (const ref of extractParentReferences(fileText)) {
      const resolvedPath = resolveParentReference(fromDir, ref);
      const k = `${ref}|${resolvedPath}`;
      if (!parentRefMap.has(k)) parentRefMap.set(k, { reference: ref, resolvedPath });
    }
  };
  addParentRefs(text, skillDir);
  // Instructional text only: code imports (../lib/...) are implementation
  // details already covered by bundle completeness, and would flood the
  // dependency list with test/build paths.
  for (const b of bundleFiles.filter((x) => /\.(md|mdx|txt)$/i.test(x.relPath))) {
    const relDir = b.relPath.includes('/') ? b.relPath.slice(0, b.relPath.lastIndexOf('/')) : '';
    addParentRefs(b.text, skillDir ? (relDir ? `${skillDir}/${relDir}` : skillDir) : relDir);
  }
  const parentRefs = [...parentRefMap.values()];
  entries.push({
    key, name, description, category, status, reason, flags, body,
    bundleFiles, skippedFiles, missingReferences, parentRefs, skillDir,
    bundleCollected: !!skill.bundle,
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


// ---------- dependencies: ../ references escaping the bundle ----------
// Resolved against same-repo collected skills. A dependency is fetchable only
// when it is itself a curated skill; repo files outside any collected skill
// (../../CONTRIBUTING.md, ../bin/...) and withheld skills are reported, and the
// router must surface them instead of fabricating the missing piece.
for (const e of entries) {
  const deps = new Map();
  const addDep = (dep) => {
    const k = dep.kind === 'skill' ? `skill:${dep.key}` : `${dep.kind}:${dep.resolvedPath ?? dep.reference}`;
    if (!deps.has(k)) deps.set(k, dep);
  };
  for (const { reference: ref, resolvedPath } of e.parentRefs) {
    if (resolvedPath === null) {
      addDep({ reference: ref, resolvedPath: null, kind: 'outside-repo', status: 'not-collected' });
      continue;
    }
    if (e.skillDir && (resolvedPath === e.skillDir || resolvedPath.startsWith(`${e.skillDir}/`))) continue;
    // root skill: paths inside its own companion territory are bundle-internal
    if (!e.skillDir && (!resolvedPath.includes('/')
      || BUNDLE_DIRS.includes(resolvedPath.split('/')[0]))) continue;
    const target = entries.find((o) => o !== e && o.sourceRepo === e.sourceRepo && o.skillDir
      && (resolvedPath === o.skillDir || resolvedPath.startsWith(`${o.skillDir}/`)
        || resolvedPath === o.sourcePath));
    if (target) {
      addDep({
        reference: ref, resolvedPath, kind: 'skill',
        key: target.key, name: target.name, status: target.status,
      });
    } else {
      addDep({ reference: ref, resolvedPath, kind: 'repo-file', status: 'not-collected' });
    }
  }
  // Name references to a sibling skill's bundle, e.g. `archify/bin/archify.mjs`
  // or ~/.claude/skills/gstack/bin/... (root skill, no ../ to resolve).
  const haystack = [e.body, ...e.bundleFiles.map((b) => b.text)].join('\n');
  for (const o of entries) {
    if (o === e || o.sourceRepo !== e.sourceRepo) continue;
    const tokens = [...new Set([o.skillDir.split('/').pop(), o.name])]
      .filter((t) => t && t.length >= 3);
    for (const token of tokens) {
      const re = new RegExp(
        `(?:^|[\\s\`("']|skills/)(${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/(?:bin|scripts?|references?|templates?|assets?|examples?|lib|docs|sections|SKILL\\.md)[A-Za-z0-9._\\-/]*)`);
      const m = haystack.match(re);
      if (m) {
        addDep({
          reference: m[1].replace(/[.,;:]+$/, ''),
          resolvedPath: o.sourcePath, kind: 'skill',
          key: o.key, name: o.name, status: o.status, via: 'name-reference',
        });
        break;
      }
    }
  }
  e.dependencies = [...deps.values()]
    .sort((a, b) => (a.resolvedPath ?? a.reference).localeCompare(b.resolvedPath ?? b.reference));
  e.bundleComplete = e.status === 'curated' && e.bundleCollected
    && e.skippedFiles.length === 0 && e.missingReferences.length === 0
    && e.dependencies.every((d) => d.kind === 'skill' && d.status === 'curated');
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

async function listFilesRecursive(dir, prefix = '') {
  const out = [];
  let dirents;
  try { dirents = await readdir(dir, { withFileTypes: true }); } catch { return out; }
  for (const d of dirents) {
    const rel = prefix ? `${prefix}/${d.name}` : d.name;
    if (d.isDirectory()) out.push(...await listFilesRecursive(join(dir, d.name), rel));
    else out.push(rel);
  }
  return out;
}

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
    ? `> Safety flags (automated scan; review manually before use): ${medium.map((f) => `${f.severity} ${f.note} (${f.file})`).join('; ')}\n\n`
    : '';
  const attribution = `\n\n---\n\nSource: [${e.sourceRepo}](${e.sourceUrl}) · license ${e.license} · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.\n`;
  const skillContent = fm + warn + e.body.trim() + attribution;

  // files manifest: SKILL.md (curated content hash) + companions byte-for-byte
  e.files = [
    {
      relPath: 'SKILL.md', path: e.path, rawUrl: e.rawUrl,
      sha256: sha256(Buffer.from(skillContent)), bytes: Buffer.byteLength(skillContent),
    },
    ...[...e.bundleFiles].sort((a, b) => a.relPath.localeCompare(b.relPath)).map((b) => {
      const path = `skills/${e.category}/${e.name}/${b.relPath}`;
      return {
        relPath: b.relPath, path, rawUrl: skillRawUrl(config, path),
        sha256: b.sha256, bytes: b.bytes,
        ...(b.executable ? { executable: true } : {}),
      };
    }),
  ];

  // remove stale generated files (bundle shrank / renamed) in provenance dirs
  let generated = false;
  try { await readFile(join(dir, '.provenance.json'), 'utf8'); generated = true; } catch { /* new or manual dir */ }
  if (generated) {
    const wantedFiles = new Set([...e.files.map((f) => f.relPath), '.provenance.json']);
    for (const rel of await listFilesRecursive(dir)) {
      if (!wantedFiles.has(rel)) {
        await rm(join(dir, rel));
        console.log(`removing stale generated file skills/${e.category}/${e.name}/${rel}`);
      }
    }
    // prune now-empty subdirectories, deepest first
    const subdirs = [];
    const collectDirs = async (d, prefix = '') => {
      for (const x of await readdir(d, { withFileTypes: true })) {
        if (!x.isDirectory()) continue;
        const rel = prefix ? `${prefix}/${x.name}` : x.name;
        subdirs.push(rel);
        await collectDirs(join(d, x.name), rel);
      }
    };
    await collectDirs(dir);
    for (const rel of subdirs.sort((a, b) => b.length - a.length)) {
      try { await rmdir(join(dir, rel)); } catch { /* not empty */ }
    }
  }

  await writeFile(join(dir, 'SKILL.md'), skillContent);
  for (const b of e.bundleFiles) {
    const target = join(dir, b.relPath);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, b.buf); // byte-for-byte from raw/
    await chmod(target, b.executable ? 0o755 : 0o644);
  }
  await writeFile(join(dir, '.provenance.json'), JSON.stringify({
    key: e.key, rawPath: e.rawPath, rawSha256: e.rawSha256, generatedBy: 'curate.mjs',
    files: e.files.map((f) => f.relPath),
  }, null, 2) + '\n');
}
for (const e of entries.filter((x) => x.status !== 'curated')) e.files = [];

// ---------- catalog.json ----------
const counts = {};
for (const e of entries) counts[e.status] = (counts[e.status] ?? 0) + 1;
const catalog = {
  generatedBy: 'curate.mjs',
  counts,
  categories: Object.keys(CATEGORIES),
  skills: entries
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
    .map(({ body, bundleFiles, parentRefs, skillDir, ...rest }) => rest),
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
    const bundleCount = Math.max(0, (e.files?.length ?? 1) - 1);
    const bundleNote = bundleCount ? `, bundle +${bundleCount} files` : '';
    const incompleteNote = e.bundleComplete === false ? ', bundle incomplete (see catalog)' : '';
    lines.push(`- [${e.name}](${e.path}) — ${e.description || '(no description)'} (source ${e.sourceRepo}, ${e.license}${flagNote}${bundleNote}${incompleteNote})`);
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
