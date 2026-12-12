#!/usr/bin/env node
// skills-foundry 改造层：读 raw/ 原样存档，规则分类 + frontmatter 统一 +
// 安全扫描，产出 skills/<category>/<name>/SKILL.md、catalog.json 与
// README 目录段。raw/ 只读，永不改动。
//
// 分发门禁：
// - 无 license 或非宽松 license → raw-only，只进 catalog，不改造分发
// - 安全扫描 high → quarantined 隔离，不进 skills/
// - medium → 进 skills/ 但 frontmatter 与正文头部打标记，需人工复核
// - 内容 hash 重复 → 保留高 stars 仓库一份，其余 duplicate-of
// 人工/LLM 覆盖写 data/overrides.json（键 "owner/repo:path"），
// 可覆盖 name/description/category，规则重跑不丢失。
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ROOT, CATEGORIES, classify, firstHeadingOrParagraph, hasHigh,
  loadConfig, parseFrontmatter, scanSafety, slugify,
} from './lib.mjs';

const config = await loadConfig();
const permissive = new Set(config.curate.permissiveLicenses);
let overrides = {};
try { overrides = JSON.parse(await readFile(join(ROOT, 'data/overrides.json'), 'utf8')); } catch { /* 无覆盖 */ }

// ---------- 读 raw/ ----------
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
console.log(`raw 存档：${repoSlugs.length} 个仓库 / ${items.length} 个 skill`);

// ---------- 逐条改造判定 ----------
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
  if (!license) { status = 'raw-only'; reason = '无 license，不改造分发'; }
  else if (!permissive.has(license)) { status = 'raw-only'; reason = `license ${license} 非宽松许可白名单，待人工确认`; }
  else if (hasHigh(flags)) { status = 'quarantined'; reason = '安全扫描 high 标记，隔离待人工复核'; }
  else status = 'curated';

  entries.push({
    key, name, description, category, status, reason, flags, body,
    sourceRepo: meta.fullName, sourcePath: skill.path, sourceUrl: skill.sourceUrl,
    license, stars: meta.stars, score: meta.score,
    collectedAt: skill.fetchedAt, rawSha256: skill.sha256,
    rawPath: `raw/${slugify(meta.fullName.split('/')[0])}__${slugify(meta.fullName.split('/')[1])}/${skill.rawPath}`,
  });
}

// ---------- 去重：同 hash 保留高 stars；同名不同内容加 owner 后缀 ----------
const byHash = new Map();
for (const e of [...entries].sort((a, b) => (b.stars ?? 0) - (a.stars ?? 0))) {
  if (e.status !== 'curated') continue;
  const winner = byHash.get(e.rawSha256);
  if (winner) { e.status = 'duplicate-of'; e.reason = `与 ${winner.key} 内容相同`; }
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
}

// ---------- 写 skills/（只清理带 .provenance.json 的生成目录，人工目录不动） ----------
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
      console.log(`清理过期生成目录 skills/${cat.name}/${d.name}`);
    } catch { /* 无 provenance 标记 = 人工目录，保留 */ }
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
    ? `> 安全标记（自动扫描，使用前请人工复核）：${medium.map((f) => `${f.severity} ${f.note}`).join('；')}\n\n`
    : '';
  const attribution = `\n\n---\n\n来源：[${e.sourceRepo}](${e.sourceUrl}) · license ${e.license} · 由 skills-foundry 规则改造（frontmatter 统一/分类），正文未改写。\n`;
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
try { prevCatalog = await readFile(join(ROOT, 'catalog.json'), 'utf8'); } catch { /* 首次 */ }
if (prevCatalog !== catalogText) await writeFile(join(ROOT, 'catalog.json'), catalogText);

// ---------- README 目录段（标记之间重写，标记外人工内容不动） ----------
const curated = entries.filter((e) => e.status === 'curated');
const lines = [`共 ${entries.length} 个收集 skill：${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(' · ')}。`, ''];
for (const cat of Object.keys(CATEGORIES)) {
  const inCat = curated.filter((e) => e.category === cat);
  if (!inCat.length) continue;
  lines.push(`### ${cat}（${inCat.length}）`, '');
  for (const e of inCat) {
    const flagNote = e.flags.some((f) => f.severity === 'medium') ? ' ⚠ 待复核' : '';
    lines.push(`- [${e.name}](${e.path}) — ${e.description || '（无描述）'}（来源 ${e.sourceRepo}，${e.license}${flagNote}）`);
  }
  lines.push('');
}
const held = entries.filter((e) => e.status !== 'curated');
if (held.length) {
  lines.push('### 未分发（raw-only / quarantined / duplicate）', '');
  for (const e of held) lines.push(`- ${e.name}（${e.sourceRepo}）— ${e.status}：${e.reason}`);
  lines.push('');
}
try {
  const readmePath = join(ROOT, 'README.md');
  const readme = await readFile(readmePath, 'utf8');
  const section = `<!-- CATALOG:START -->\n${lines.join('\n')}<!-- CATALOG:END -->`;
  const next = /<!-- CATALOG:START -->[\s\S]*?<!-- CATALOG:END -->/.test(readme)
    ? readme.replace(/<!-- CATALOG:START -->[\s\S]*?<!-- CATALOG:END -->/, section)
    : `${readme.trim()}\n\n## 目录\n\n${section}\n`;
  if (next !== readme) await writeFile(readmePath, next);
} catch { console.warn('README.md 不存在，跳过目录段'); }

console.log(`改造完成：${Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(' ')}`);
