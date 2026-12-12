#!/usr/bin/env node
// skills-foundry collection layer: fetches SKILL.md files from popular agent-skills
// repos on GitHub and archives them as-is under raw/ (immutable archive plus
// source/license/time/hash metadata).
//
// Candidate logic matches the repo-of-the-day Skills chart: topic:agent-skills /
// claude-skills plus the keywords "agent skills" / "claude skills", active within
// activeDays, ranked by the same lifetime score (velocity/stars/forks/recency/
// license/description/topics, out of 100).
//
// Safety red line: collected content is untrusted input. Text only (SKILL.md and
// root LICENSE), with size limits, UTF-8 validation, and path validation; nothing
// is ever executed, checked out, or run. The git transport is a blobless clone
// with ls-tree/show read-only extraction, no working-tree checkout.
//
// Usage: node scripts/collect.mjs [--limit=10] [--max-candidates=40]
//        [--transport=auto|api|git] [--seed=<data.json>] [--dry-run]
// Env: GITHUB_TOKEN optional (the built-in Actions token works); without a token
// the git transport is used as fallback.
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

// ---------- candidate pool (same criteria as the repo-of-the-day Skills chart) ----------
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
    // optional: seed directly from repo-of-the-day dist/data.json skillsTop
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
    console.log(`seed candidates: ${byName.size} (${args.seed})`);
  }
  const since = new Date(now - cfg.activeDays * DAY).toISOString().slice(0, 10);
  let failures = 0;
  for (const tpl of cfg.queries) {
    const q = tpl.replaceAll('{since}', since).replaceAll('{minStars}', cfg.minStars);
    try {
      const data = await ghJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=${cfg.perQuery}`);
      for (const r of data.items ?? []) if (!byName.has(r.full_name)) byName.set(r.full_name, r);
    } catch (e) { failures++; console.warn(`query failed (${e.message})`); }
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
  console.log(`candidate pool: ${byName.size}, qualified: ${ranked.length} (${failures} queries failed)`);
  return ranked;
}

// ---------- repo file listing and content extraction (api / git transports) ----------
const isSkillPath = (p) => /(^|\/)SKILL\.md$/i.test(p);
const isLicensePath = (p) => /^(LICENSE|LICENCE|COPYING)(\.(md|txt))?$/i.test(p);
const safePath = (p) => !p.startsWith('/') && !p.split('/').includes('..') && !p.includes('\\') && !p.includes('\0');

function pickFiles(entries) {
  // entries: [{path, size}] -> pick SKILL.md files (shallow paths first) + root LICENSE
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
    // blobless + no-checkout: tree structure only, no working tree, no repo code/hooks run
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
    console.warn(`  API transport failed (${e.message}); falling back to git transport`);
    return viaGit(r);
  }
}

// ---------- raw/ as-is archive (immutable: same hash not rewritten, changes versioned) ----------
function decodeText(buf, path) {
  if (buf.length > cfg.maxFileBytes) throw new Error(`${path} exceeds size limit ${cfg.maxFileBytes}`);
  if (buf.includes(0)) throw new Error(`${path} contains NUL bytes; not text, rejected`);
  return new TextDecoder('utf-8', { fatal: true }).decode(buf); // throws on invalid UTF-8
}

async function storeRepo(r, score, fetched) {
  const slug = `${slugify(r.full_name.split('/')[0])}__${slugify(r.full_name.split('/')[1])}`;
  const repoDir = join(ROOT, 'raw', slug);
  let meta = null;
  try { meta = JSON.parse(await readFile(join(repoDir, 'meta.json'), 'utf8')); } catch { /* first collection */ }
  const prevByPath = new Map((meta?.skills ?? []).map((s) => [s.path, s]));
  const license = licenseOf(r);
  const skills = [];
  let changed = false;

  for (const f of fetched.files) {
    decodeText(f.content, f.path); // validate text; store original bytes as-is
    const hash = sha256(f.content);
    const prev = prevByPath.get(f.path);
    if (prev && prev.sha256 === hash) { skills.push(prev); continue; }
    // new file or changed content: changes go to a versioned file, old version kept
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
    // no license (or NOASSERTION) -> license=null; curate marks raw-only, not redistributed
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

// ---------- main ----------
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
      console.log(`- ${r.full_name} (score ${score}): no qualifying SKILL.md, skipping`);
      continue;
    }
    const res = await storeRepo(r, score, fetched);
    collectedRepos++;
    collectedSkills += res.skills;
    console.log(`+ ${r.full_name} (score ${score}, ${res.license ?? 'no license'}): ${res.skills} skills${res.changed ? '' : ' (unchanged)'}${dryRun ? ' [dry-run]' : ''}`);
  } catch (e) {
    console.warn(`! ${r.full_name} collection failed: ${e.message}`);
  }
}
console.log(`collection done: examined ${examined} candidates, archived ${collectedRepos} repos / ${collectedSkills} skills (limit ${cfg.limit} repos)`);
if (!collectedRepos) process.exitCode = 1;
