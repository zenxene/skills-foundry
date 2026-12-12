#!/usr/bin/env node
// skills-foundry 收集层：从 GitHub 拉取流行 agent skills 仓库的 SKILL.md，
// 原样存入 raw/（不可变存档 + 来源/license/时间/hash 元数据）。
//
// 候选逻辑与 repo-of-the-day Skills 榜一致：topic:agent-skills /
// claude-skills + 关键词 "agent skills" / "claude skills"，近 activeDays
// 天活跃，同一终身评分排序（velocity/stars/forks/recency/license/
// description/topics，满分 100）。
//
// 安全红线：收集内容是不可信输入。只抓文本（SKILL.md 与根目录 LICENSE），
// 大小上限、UTF-8 校验、路径校验；绝不执行、checkout 或运行其中任何东西。
// git 通道仅 blobless 克隆 + ls-tree/show 只读提取，不 checkout 工作区。
//
// 用法：node scripts/collect.mjs [--limit=10] [--max-candidates=40]
//       [--transport=auto|api|git] [--seed=<data.json>] [--dry-run]
// 环境：GITHUB_TOKEN 可选（Actions 内置 token 即可），无 token 自动降级 git 通道。
import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { ROOT, loadConfig, sha256, slugify } from './lib.mjs';

const execFileP = promisify(execFile);
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));
const config = await loadConfig();
const cfg = { ...config.collect };
if (args.limit) cfg.limit = +args.limit;
if (args['max-candidates']) cfg.maxCandidates = +args['max-candidates'];
const transport = args.transport ?? 'auto';
const dryRun = !!args['dry-run'];
const DAY = 86_400_000;
const now = new Date();

const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'skills-foundry', 'X-GitHub-Api-Version': '2022-11-28' };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function ghJson(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const err = new Error(`GitHub API ${res.status} ${url}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// ---------- 候选池（与 repo-of-the-day Skills 榜同口径） ----------
const SKILL_TOPICS = new Set(['agent-skills', 'claude-skills', 'ai-skills', 'agent-skill', 'claude-skill']);
const isSkillRepo = (r) => (r.topics ?? []).some((t) => SKILL_TOPICS.has(t))
  || /skill/i.test(`${r.name} ${r.description ?? ''}`);

function scoreRepo(r) {
  const W = { velocity: 35, stars: 20, forks: 10, recency: 15, license: 5, description: 5, topics: 10 };
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const logScale = (v, cap) => clamp01(Math.log10(1 + Math.max(0, v)) / Math.log10(1 + cap));
  const ageDays = Math.max(1, (now - new Date(r.created_at)) / DAY);
  const velocity = (r.stargazers_count ?? 0) / ageDays;
  const pushAge = Math.max(0, (now - new Date(r.pushed_at)) / DAY);
  const total = W.velocity * logScale(velocity, 2000)
    + W.stars * logScale(r.stargazers_count ?? 0, 500000)
    + W.forks * logScale(r.forks_count ?? 0, 50000)
    + W.recency * clamp01(1 - pushAge / 30)
    + (licenseOf(r) ? W.license : 0)
    + (r.description ? (r.description.length >= 30 ? W.description : 3) : 0)
    + W.topics * clamp01((r.topics?.length ?? 0) / 5);
  return +total.toFixed(1);
}
const licenseOf = (r) => {
  const id = r.license?.spdx_id ?? r.license ?? null;
  return id && id !== 'NOASSERTION' ? id : null;
};

async function candidates() {
  const byName = new Map();
  if (args.seed) {
    // 可选：直接用 repo-of-the-day 的 dist/data.json skillsTop 作种子
    const seed = JSON.parse(await readFile(args.seed, 'utf8'));
    for (const r of seed.skillsTop ?? []) {
      byName.set(r.fullName, {
        full_name: r.fullName, name: r.name, description: r.description,
        stargazers_count: r.stars, forks_count: r.forks, topics: r.topics ?? [],
        license: r.license ? { spdx_id: r.license } : null,
        html_url: r.htmlUrl, created_at: r.createdAt, pushed_at: r.pushedAt,
        default_branch: null,
      });
    }
    console.log(`种子候选 ${byName.size} 个（${args.seed}）`);
  }
  const since = new Date(now - cfg.activeDays * DAY).toISOString().slice(0, 10);
  let failures = 0;
  for (const tpl of cfg.queries) {
    const q = tpl.replaceAll('{since}', since).replaceAll('{minStars}', cfg.minStars);
    try {
      const data = await ghJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=${cfg.perQuery}`);
      for (const r of data.items ?? []) if (!byName.has(r.full_name)) byName.set(r.full_name, r);
    } catch (e) { failures++; console.warn(`查询失败（${e.message}）`); }
  }
  const exclRepos = new Set((cfg.exclude?.repos ?? []).map((s) => s.toLowerCase()));
  const exclOwners = new Set((cfg.exclude?.owners ?? []).map((s) => s.toLowerCase()));
  const ranked = [...byName.values()]
    .filter((r) => !r.fork && !r.archived && r.description
      && (r.stargazers_count ?? 0) >= cfg.minStars
      && !exclRepos.has(r.full_name.toLowerCase())
      && !exclOwners.has(r.full_name.split('/')[0].toLowerCase())
      && isSkillRepo(r)
      && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r.full_name))
    .map((r) => ({ repo: r, score: scoreRepo(r) }))
    .sort((a, b) => b.score - a.score);
  console.log(`候选池 ${byName.size} 个，达标 ${ranked.length} 个（${failures} 路查询失败）`);
  return ranked;
}

// ---------- 仓库文件清单与内容提取（api / git 双通道） ----------
const isSkillPath = (p) => /(^|\/)SKILL\.md$/i.test(p);
const isLicensePath = (p) => /^(LICENSE|LICENCE|COPYING)(\.(md|txt))?$/i.test(p);
const safePath = (p) => !p.startsWith('/') && !p.split('/').includes('..') && !p.includes('\\') && !p.includes('\0');

function pickFiles(entries) {
  // entries: [{path, size}] → 选 SKILL.md（浅路径优先）+ 根目录 LICENSE
  const skills = entries
    .filter((e) => isSkillPath(e.path) && safePath(e.path) && e.size > 0 && e.size <= cfg.maxFileBytes)
    .sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path))
    .slice(0, cfg.maxSkillsPerRepo);
  const license = entries.find((e) => isLicensePath(e.path) && e.size > 0 && e.size <= cfg.maxFileBytes) ?? null;
  return { skills, license };
}

async function viaApi(r) {
  const branch = r.default_branch ?? (await ghJson(`https://api.github.com/repos/${r.full_name}`)).default_branch;
  const tree = await ghJson(`https://api.github.com/repos/${r.full_name}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  const entries = (tree.tree ?? []).filter((e) => e.type === 'blob').map((e) => ({ path: e.path, size: e.size ?? 0 }));
  const { skills, license } = pickFiles(entries);
  const fetchRaw = async (p) => {
    const url = `https://raw.githubusercontent.com/${r.full_name}/${branch}/${p.split('/').map(encodeURIComponent).join('/')}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'skills-foundry' } });
    if (!res.ok) throw new Error(`raw ${res.status} ${p}`);
    return Buffer.from(await res.arrayBuffer());
  };
  return {
    branch,
    truncated: !!tree.truncated,
    files: await Promise.all(skills.map(async (s) => ({ ...s, content: await fetchRaw(s.path) }))),
    licenseFile: license ? { ...license, content: await fetchRaw(license.path) } : null,
  };
}

async function viaGit(r) {
  const dir = join(tmpdir(), `skills-foundry-${slugify(r.full_name)}-${process.pid}`);
  await rm(dir, { recursive: true, force: true });
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1' };
  try {
    // blobless + no-checkout：只拿树结构，不落工作区、不跑任何仓库代码/钩子
    await execFileP('git', ['clone', '--depth', '1', '--filter=blob:none', '--no-checkout', '--single-branch',
      `https://github.com/${r.full_name}.git`, dir], { env, timeout: 90_000, maxBuffer: 8 * 1024 * 1024 });
    const branch = (await execFileP('git', ['-C', dir, 'rev-parse', '--abbrev-ref', 'HEAD'], { env })).stdout.trim();
    const { stdout } = await execFileP('git', ['-C', dir, 'ls-tree', '-r', '-l', '-z', 'HEAD'],
      { env, timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
    const entries = stdout.split('\0').filter(Boolean).map((line) => {
      const m = line.match(/^\d+ blob [0-9a-f]+\s+(\d+|-)\t(.+)$/s);
      return m ? { size: m[1] === '-' ? 0 : +m[1], path: m[2] } : null;
    }).filter(Boolean);
    const { skills, license } = pickFiles(entries);
    const show = async (p) => {
      const { stdout: buf } = await execFileP('git', ['-C', dir, 'show', `HEAD:${p}`],
        { env, timeout: 60_000, maxBuffer: cfg.maxFileBytes + 1024, encoding: 'buffer' });
      return buf;
    };
    const files = [];
    for (const s of skills) files.push({ ...s, content: await show(s.path) });
    return { branch, truncated: false, files, licenseFile: license ? { ...license, content: await show(license.path) } : null };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function fetchRepo(r) {
  if (transport === 'git') return viaGit(r);
  try {
    return await viaApi(r);
  } catch (e) {
    if (transport === 'api') throw e;
    console.warn(`  API 通道失败（${e.message}），降级 git 通道`);
    return viaGit(r);
  }
}

// ---------- raw/ 原样存档（不可变：同 hash 不重写，变化写新版本文件） ----------
function decodeText(buf, path) {
  if (buf.length > cfg.maxFileBytes) throw new Error(`${path} 超过大小上限 ${cfg.maxFileBytes}`);
  if (buf.includes(0)) throw new Error(`${path} 含 NUL 字节，非文本，拒绝`);
  return new TextDecoder('utf-8', { fatal: true }).decode(buf); // 非法 UTF-8 抛错
}

async function storeRepo(r, score, fetched) {
  const slug = `${slugify(r.full_name.split('/')[0])}__${slugify(r.full_name.split('/')[1])}`;
  const repoDir = join(ROOT, 'raw', slug);
  let meta = null;
  try { meta = JSON.parse(await readFile(join(repoDir, 'meta.json'), 'utf8')); } catch { /* 首次收集 */ }
  const prevByPath = new Map((meta?.skills ?? []).map((s) => [s.path, s]));
  const license = licenseOf(r);
  const skills = [];
  let changed = false;

  for (const f of fetched.files) {
    decodeText(f.content, f.path); // 校验文本性，内容原样存字节
    const hash = sha256(f.content);
    const prev = prevByPath.get(f.path);
    if (prev && prev.sha256 === hash) { skills.push(prev); continue; }
    // 新文件或内容变化：变化时写版本文件，旧版保留不动
    const rel = prev
      ? join('files', dirname(f.path), `SKILL.${hash.slice(0, 12)}.md`)
      : join('files', f.path);
    if (!dryRun) {
      await mkdir(join(repoDir, dirname(rel)), { recursive: true });
      await writeFile(join(repoDir, rel), f.content);
    }
    changed = true;
    skills.push({
      path: f.path,
      rawPath: rel.split('\\').join('/'),
      sha256: hash,
      bytes: f.content.length,
      fetchedAt: now.toISOString(),
      sourceUrl: `https://github.com/${r.full_name}/blob/${fetched.branch}/${f.path}`,
      ...(prev ? { previousSha256: prev.sha256 } : {}),
    });
  }

  let licenseFile = meta?.licenseFile ?? null;
  if (fetched.licenseFile) {
    decodeText(fetched.licenseFile.content, fetched.licenseFile.path);
    const hash = sha256(fetched.licenseFile.content);
    if (!licenseFile || licenseFile.sha256 !== hash) {
      const rel = join('files', fetched.licenseFile.path);
      if (!dryRun) {
        await mkdir(join(repoDir, 'files'), { recursive: true });
        await writeFile(join(repoDir, rel), fetched.licenseFile.content);
      }
      licenseFile = { path: fetched.licenseFile.path, rawPath: rel.split('\\').join('/'), sha256: hash, bytes: fetched.licenseFile.content.length };
      changed = true;
    }
  }

  const nextMeta = {
    fullName: r.full_name,
    htmlUrl: r.html_url ?? `https://github.com/${r.full_name}`,
    description: r.description ?? '',
    stars: r.stargazers_count ?? null,
    forks: r.forks_count ?? null,
    topics: r.topics ?? [],
    score,
    // 无 license（或 NOASSERTION）→ license=null，curate 标记 raw-only，不改造分发
    license,
    licenseFile,
    defaultBranch: fetched.branch,
    treeTruncated: fetched.truncated,
    firstCollectedAt: meta?.firstCollectedAt ?? now.toISOString(),
    lastCollectedAt: changed || !meta ? now.toISOString() : meta.lastCollectedAt,
    skills,
  };
  if (!dryRun && (changed || !meta)) {
    await mkdir(repoDir, { recursive: true });
    await writeFile(join(repoDir, 'meta.json'), JSON.stringify(nextMeta, null, 2) + '\n');
  }
  return { slug, skills: skills.length, changed, license };
}

// ---------- 主流程 ----------
const ranked = await candidates();
let collectedRepos = 0;
let collectedSkills = 0;
let examined = 0;
for (const { repo: r, score } of ranked) {
  if (collectedRepos >= cfg.limit || collectedSkills >= cfg.maxSkillsTotal) break;
  if (examined >= cfg.maxCandidates) break;
  examined++;
  try {
    const fetched = await fetchRepo(r);
    if (!fetched.files.length) {
      console.log(`- ${r.full_name}（评分 ${score}）：无合格 SKILL.md，跳过`);
      continue;
    }
    const res = await storeRepo(r, score, fetched);
    collectedRepos++;
    collectedSkills += res.skills;
    console.log(`+ ${r.full_name}（评分 ${score}，${res.license ?? '无 license'}）：${res.skills} 个 skill${res.changed ? '' : '（无变化）'}${dryRun ? ' [dry-run]' : ''}`);
  } catch (e) {
    console.warn(`! ${r.full_name} 收集失败：${e.message}`);
  }
}
console.log(`收集完成：考察 ${examined} 个候选，存档 ${collectedRepos} 个仓库 / ${collectedSkills} 个 skill（上限 ${cfg.limit} 仓库）`);
if (!collectedRepos) process.exitCode = 1;
