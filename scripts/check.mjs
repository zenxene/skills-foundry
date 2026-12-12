#!/usr/bin/env node
// skills-foundry 校验：raw hash 与 meta 一致、catalog 与文件系统一致、
// 分发门禁未被绕过（无 license / high 标记不得出现在 skills/）、
// frontmatter 完整、分类合法、名称不重复。任一 error → 退出码 1。
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, CATEGORIES, hasHigh, loadConfig, parseFrontmatter, scanSafety, sha256 } from './lib.mjs';

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);
const config = await loadConfig();
const permissive = new Set(config.curate.permissiveLicenses);

// ---------- raw/ 完整性 ----------
const rawDir = join(ROOT, 'raw');
let rawCount = 0;
for (const slug of (await readdir(rawDir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name)) {
  let meta;
  try { meta = JSON.parse(await readFile(join(rawDir, slug, 'meta.json'), 'utf8')); }
  catch { err(`raw/${slug}/meta.json 缺失或非法 JSON`); continue; }
  if (!meta.fullName || !meta.firstCollectedAt) err(`raw/${slug} meta 缺 fullName/firstCollectedAt`);
  for (const s of meta.skills ?? []) {
    rawCount++;
    if (s.rawPath.includes('..')) { err(`raw/${slug} rawPath 越界：${s.rawPath}`); continue; }
    try {
      const buf = await readFile(join(rawDir, slug, s.rawPath));
      if (sha256(buf) !== s.sha256) err(`raw/${slug}/${s.rawPath} hash 与 meta 不一致（raw 被改动？）`);
      if (buf.length !== s.bytes) err(`raw/${slug}/${s.rawPath} 字节数与 meta 不一致`);
    } catch { err(`raw/${slug}/${s.rawPath} 文件缺失`); }
  }
  if (meta.licenseFile) {
    try {
      const buf = await readFile(join(rawDir, slug, meta.licenseFile.rawPath));
      if (sha256(buf) !== meta.licenseFile.sha256) err(`raw/${slug} LICENSE hash 不一致`);
    } catch { err(`raw/${slug} LICENSE 文件缺失`); }
  }
}

// ---------- catalog 与 skills/ 一致性 ----------
let catalog;
try { catalog = JSON.parse(await readFile(join(ROOT, 'catalog.json'), 'utf8')); }
catch { err('catalog.json 缺失或非法 JSON（先跑 curate）'); catalog = { skills: [] }; }

const seenPaths = new Set();
for (const e of catalog.skills ?? []) {
  if (!CATEGORIES[e.category]) err(`catalog ${e.key} 分类非法：${e.category}`);
  if (e.status === 'curated') {
    if (!permissive.has(e.license)) err(`catalog ${e.key} 已分发但 license 不在白名单：${e.license}`);
    if (hasHigh(e.flags ?? [])) err(`catalog ${e.key} 已分发但含 high 安全标记`);
    if (!e.path) { err(`catalog ${e.key} curated 但无 path`); continue; }
    if (seenPaths.has(e.path)) err(`catalog path 重复：${e.path}`);
    seenPaths.add(e.path);
    try {
      const text = await readFile(join(ROOT, e.path), 'utf8');
      const { data } = parseFrontmatter(text);
      for (const k of ['name', 'description', 'category', 'license', 'source_repo', 'source_url', 'raw_sha256']) {
        if (!data[k]) err(`${e.path} frontmatter 缺 ${k}`);
      }
      if (data.raw_sha256 && data.raw_sha256 !== e.rawSha256) err(`${e.path} raw_sha256 与 catalog 不一致`);
      // 正文复扫：改造层不得引入新的 high 标记（来源正文 high 本应被隔离）
      if (hasHigh(scanSafety(text))) err(`${e.path} 正文复扫出现 high 安全标记`);
    } catch { err(`catalog 指向的文件缺失：${e.path}`); }
  } else if (e.path) {
    err(`catalog ${e.key} 状态 ${e.status} 却有分发 path`);
  }
}

// skills/ 中带 provenance 的目录必须都在 catalog 里；无标记目录只警告
const skillsDir = join(ROOT, 'skills');
try {
  for (const cat of (await readdir(skillsDir, { withFileTypes: true })).filter((e) => e.isDirectory())) {
    if (!CATEGORIES[cat.name]) warn(`skills/${cat.name} 不是已知分类`);
    for (const d of (await readdir(join(skillsDir, cat.name), { withFileTypes: true })).filter((e) => e.isDirectory())) {
      const p = `skills/${cat.name}/${d.name}/SKILL.md`;
      try {
        await readFile(join(skillsDir, cat.name, d.name, '.provenance.json'), 'utf8');
        if (!seenPaths.has(p)) err(`${p} 是生成目录但不在 catalog（跑 curate 同步）`);
      } catch { warn(`skills/${cat.name}/${d.name} 无 provenance 标记（人工目录？）`); }
    }
  }
} catch { err('skills/ 目录缺失'); }

// ---------- README 目录段 ----------
try {
  const readme = await readFile(join(ROOT, 'README.md'), 'utf8');
  if (!readme.includes('<!-- CATALOG:START -->')) warn('README 缺 CATALOG 标记段');
} catch { err('README.md 缺失'); }

console.log(`校验：raw ${rawCount} 个 skill，catalog ${(catalog.skills ?? []).length} 条，分发 ${seenPaths.size} 个`);
for (const w of warnings) console.warn(`WARN ${w}`);
for (const e of errors) console.error(`ERROR ${e}`);
if (errors.length) { console.error(`校验失败：${errors.length} 个错误`); process.exit(1); }
console.log('校验通过');
