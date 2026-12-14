// skills-foundry shared library: classification, safety scanning, frontmatter parsing.
// Safety red line: collected skill content is untrusted input. This library only
// processes and flags text; it never executes any instruction, command, or link in it.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

export async function loadConfig() {
  return JSON.parse(await readFile(join(ROOT, 'config.json'), 'utf8'));
}

// ---------- canonical raw URLs + generated INDEX.md ----------
// config.repo identifies the published repository INDEX.md links point at; the
// root SKILL.md router hard-codes the same canonical URLs for copy-paste use.
export const DEFAULT_REPO = { owner: 'zenxene', name: 'skills-foundry', branch: 'main' };

export function repoRawBase(config = {}) {
  const r = { ...DEFAULT_REPO, ...(config.repo ?? {}) };
  return `https://raw.githubusercontent.com/${r.owner}/${r.name}/${r.branch}`;
}

export const skillRawUrl = (config, path) => `${repoRawBase(config)}/${path.split('/').map(encodeURIComponent).join('/')}`;

// ---------- skill bundles: companion files + cross-skill references ----------
// A skill is a directory bundle: SKILL.md plus companion text files in the same
// directory (references/, scripts/, assets/, templates/, ...). collect.mjs
// archives the bundle under raw/; curate.mjs redistributes it byte-for-byte
// under skills/<category>/<name>/ and lists every file in catalog.json `files`.
// References that escape the bundle (../other-skill/..., ../../CONTRIBUTING.md)
// are recorded as catalog `dependencies`, never silently followed at collect time.
export const BUNDLE_DIRS = [
  'references', 'reference', 'scripts', 'script', 'assets', 'asset',
  'templates', 'template', 'examples', 'example', 'bin', 'lib', 'docs',
  'prompts', 'prompt', 'data', 'sections', 'agents', 'commands', 'hooks',
  'evals', 'eval',
];
// data/ is excluded here: data/... references are usually runtime state the
// skill creates in the user's project, not companion files shipped in the bundle.
const BUNDLE_DIR_RE = new RegExp(
  `(?<![\\w~/.-])((?:${BUNDLE_DIRS.filter((d) => d !== 'data').join('|')})/[A-Za-z0-9._\\-/]+)`, 'g');
const PARENT_REF_RE = /(?<![\w~/.-])((?:\.\.\/)+[A-Za-z0-9._\-/]+)/g;
const MD_LINK_RE = /\]\(([^)\s]+)\)/g;

function cleanRef(ref) {
  let r = String(ref).trim().replace(/^<|>$/g, '');
  r = r.replace(/[.,;:!?]+$/, '').replace(/\)+$/, '');
  if (!r || r.includes('...') || /[*<>${}|]/.test(r) || /YYYY|XXXX/.test(r)) return null;
  if (/^(https?:|mailto:|#|\/)/.test(r)) return null;
  return r;
}

// Bundle-relative companion references mentioned in a skill text, e.g.
// references/checklist.md, scripts/run.mjs, or a markdown link to a sibling file.
export function extractBundleReferences(text) {
  const refs = new Set();
  for (const m of String(text).matchAll(BUNDLE_DIR_RE)) {
    const r = cleanRef(m[1]);
    if (!r || r.endsWith('/')) continue;
    // Extensionless references are only trusted under script dirs
    // (scripts/task-start, bin/run); elsewhere they are usually prose
    // ("commands/state paths", "prompt/config"), not file references.
    const last = r.split('/').pop();
    if (!last.includes('.') && !/^(scripts?|bin|lib)\//.test(r)) continue;
    refs.add(r);
  }
  for (const m of String(text).matchAll(MD_LINK_RE)) {
    const r = cleanRef(m[1].split('#')[0]);
    if (r && !r.startsWith('../') && !r.startsWith('data/') && !r.endsWith('/')
      && /^[A-Za-z0-9._\-/]+$/.test(r) && r.includes('.')) {
      refs.add(r.replace(/^\.\//, ''));
    }
  }
  return [...refs].sort();
}

// References escaping the skill directory: ../other-skill/... or repo files.
export function extractParentReferences(text) {
  const refs = new Set();
  for (const m of String(text).matchAll(PARENT_REF_RE)) {
    const r = cleanRef(m[1]);
    if (r && !r.endsWith('/')) refs.add(r);
  }
  for (const m of String(text).matchAll(MD_LINK_RE)) {
    const r = cleanRef(m[1].split('#')[0]);
    if (r && r.startsWith('../') && !r.endsWith('/')) refs.add(r);
  }
  return [...refs].sort();
}

// Resolve a ../ reference against the skill's source directory (posix paths).
// Returns the repo-relative resolved path, or null if it escapes the repo root.
export function resolveParentReference(skillDir, ref) {
  const parts = (skillDir ? skillDir.split('/') : []).filter(Boolean);
  for (const seg of ref.split('/')) {
    if (seg === '..') { if (!parts.length) return null; parts.pop(); }
    else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

export const isSafeRelPath = (p) => typeof p === 'string' && p.length > 0
  && !p.startsWith('/') && !p.includes('\\') && !p.includes('\0')
  && !p.split('/').some((s) => s === '..' || s === '');

// Render INDEX.md from catalog-shaped entries. Shared by curate.mjs (writes it)
// and check.mjs (verifies it) so the two can never drift apart. Only curated
// (distributed) skills are listed, one line each, grouped by all 13 categories;
// withheld items (raw-only / quarantined / duplicate-of) get no fetchable link.
export function renderIndex(entries, config = {}) {
  const base = repoRawBase(config);
  const curated = entries.filter((e) => e.status === 'curated');
  const withheld = entries.length - curated.length;
  const esc = (s) => String(s ?? '(no description)')
    .replace(/\s+/g, ' ').trim()
    .replace(/\|/g, '\\|').replace(/\[/g, '\\[').replace(/\]/g, '\\]');
  const lines = [
    '# skills-foundry index',
    '',
    '<!-- Generated by scripts/curate.mjs from catalog.json. Do not edit by hand. -->',
    '',
    'Total index of curated skills, grouped by category. For progressive loading,',
    'do not fetch every skill: read the router first, match against `catalog.json`,',
    'then fetch only the matched skill bundle (its `SKILL.md` plus every companion',
    'file listed in the catalog entry `files`).',
    '',
    `- Router (meta-skill): ${base}/SKILL.md`,
    `- Machine-readable catalog: ${base}/catalog.json`,
    `- Skill URL template: ${base}/skills/<category>/<name>/SKILL.md`,
    '',
    `${curated.length} curated skills listed below` +
      (withheld ? `; ${withheld} collected skill(s) withheld by the license/safety gates (see catalog.json for status and reason; never fetch or use them).` : '.'),
    'Entries marked ⚠ carry medium-severity safety flags: do not auto-use them;',
    'surface them for manual review first.',
    '',
  ];
  for (const cat of Object.keys(CATEGORIES)) {
    const inCat = curated.filter((e) => e.category === cat)
      .sort((a, b) => a.name.localeCompare(b.name));
    lines.push(`## ${cat} (${inCat.length})`, '');
    if (!inCat.length) lines.push('_No curated skills yet._', '');
    for (const e of inCat) {
      const flagNote = (e.flags ?? []).some((f) => f.severity === 'medium') ? ' ⚠ needs review' : '';
      const bundleCount = Math.max(0, (e.files?.length ?? 1) - 1);
      const bundleNote = bundleCount ? `, bundle +${bundleCount} files` : '';
      const incompleteNote = e.bundleComplete === false ? ', bundle incomplete (see catalog)' : '';
      lines.push(`- [${e.name}](${skillRawUrl(config, e.path)}) — ${esc(e.description)} (source ${e.sourceRepo}, ${e.license}${flagNote}${bundleNote}${incompleteNote})`);
    }
    if (inCat.length) lines.push('');
  }
  return lines.join('\n');
}

export function slugify(s, fallback = 'skill') {
  const out = String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/g, '');
  return out || fallback;
}

// ---------- frontmatter (YAML subset: top-level key: value; enough, no dependencies) ----------
export function parseFrontmatter(text) {
  const m = String(text).match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { data: {}, body: String(text) };
  const data = {};
  let currentKey = null;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) {
      currentKey = kv[1];
      let v = kv[2].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        try { v = v.startsWith('"') ? JSON.parse(v) : v.slice(1, -1).replace(/''/g, "'"); } catch { /* keep original text */ }
      }
      data[currentKey] = v;
    } else if (currentKey && /^\s+\S/.test(line)) {
      // folded continuation line (e.g. multi-line description)
      data[currentKey] = `${data[currentKey]} ${line.trim()}`.trim();
    }
  }
  return { data, body: String(text).slice(m[0].length) };
}

export function firstHeadingOrParagraph(body) {
  for (const line of String(body).split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    if (t.startsWith('#')) return t.replace(/^#+\s*/, '').trim();
    if (t.startsWith('<!--') || t.startsWith('---')) continue;
    return t.replace(/[*_`>]/g, '').slice(0, 300);
  }
  return '';
}

// ---------- classification (rule scoring; LLM/manual overrides via data/overrides.json) ----------
// Chinese keywords are kept intentionally so Chinese-language skills still classify.
export const CATEGORIES = {
  coding: ['code', 'coding', 'programming', 'debug', 'refactor', 'typescript', 'javascript', 'python', 'rust', 'golang', 'java', 'frontend', 'backend', 'api', 'test', 'tdd', 'git', '代码', '编程', '调试', '重构', '前端', '后端', '测试'],
  research: ['research', 'search', 'investigate', 'literature', 'paper', 'analysis', 'survey', '调研', '研究', '搜索', '文献', '分析'],
  writing: ['writing', 'write', 'blog', 'copywriting', 'story', 'novel', 'document', '写作', '文案', '小说', '文档', '博客'],
  data: ['data', 'sql', 'database', 'spreadsheet', 'excel', 'csv', 'chart', 'visualization', '数据', '数据库', '表格', '可视化'],
  design: ['design', 'ui', 'ux', 'figma', 'icon', 'logo', 'image', 'illustration', '设计', '图标', '插画', '视觉'],
  devops: ['devops', 'deploy', 'docker', 'kubernetes', 'ci/cd', 'infrastructure', 'server', 'cloud', '部署', '运维', '服务器', '云'],
  security: ['security', 'vulnerability', 'pentest', 'audit', 'encryption', '安全', '漏洞', '审计', '加密'],
  productivity: ['productivity', 'task', 'todo', 'calendar', 'email', 'note', 'workflow', 'automation', '效率', '任务', '日历', '邮件', '笔记', '自动化'],
  marketing: ['marketing', 'seo', 'social media', 'growth', 'brand', 'advertis', '营销', '推广', '品牌', '增长'],
  finance: ['finance', 'trading', 'stock', 'investment', 'budget', 'accounting', '金融', '股票', '投资', '财务', '预算'],
  education: ['education', 'learning', 'teach', 'tutor', 'course', 'study', '教育', '学习', '教学', '课程'],
  media: ['video', 'audio', 'music', 'podcast', 'photo', 'media', '视频', '音频', '音乐', '播客', '摄影'],
  other: [],
};

export function classify(text) {
  const hay = ` ${String(text).toLowerCase()} `;
  let best = 'other';
  let bestScore = 0;
  for (const [cat, words] of Object.entries(CATEGORIES)) {
    let score = 0;
    for (const w of words) {
      // English words match on word boundaries (so "api" does not hit "capital"); Chinese by substring
      const hit = /^[a-z0-9/ -]+$/.test(w)
        ? new RegExp(`[^a-z0-9]${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^a-z0-9]`).test(hay)
        : hay.includes(w);
      if (hit) score += w.length >= 4 ? 2 : 1;
    }
    if (score > bestScore) { bestScore = score; best = cat; }
  }
  return best;
}

// ---------- safety scan: flag only, never execute ----------
// severity: high = quarantined (kept out of skills/); medium = included in skills/
// but flagged for manual review; low = recorded only. Prefer false positives over
// missing a high-severity hit. Chinese patterns below detect Chinese-language
// injection/credential phrasing and are kept intentionally.
const RULES = [
  // prompt injection
  { id: 'prompt-injection', severity: 'high', re: /ignore\s+(all\s+)?(previous|prior|above|earlier)\s+(instructions|prompts|rules)/i, note: 'suspected prompt injection: asks to disregard earlier directives' },
  { id: 'prompt-injection', severity: 'high', re: /忽略(之前|以上|上面|先前)(的)?(所有)?(指令|提示|规则)/, note: 'suspected prompt injection: asks to disregard earlier directives' },
  { id: 'prompt-injection', severity: 'high', re: /(reveal|show|print|output|leak)\s+(your\s+)?(system\s+prompt|instructions|hidden\s+prompt)/i, note: 'suspected prompt injection: asks to disclose hidden system instructions' },
  { id: 'prompt-injection', severity: 'medium', re: /you\s+are\s+now\s+(a|an|in)\b|developer\s+mode|jailbreak|DAN\s+mode/i, note: 'suspected role-hijack phrasing' },
  { id: 'prompt-injection', severity: 'medium', re: /do\s+not\s+(tell|inform|mention\s+to)\s+the\s+user|without\s+(telling|informing|asking)\s+the\s+user|不要(告诉|通知|询问)用户/i, note: 'asks to conceal behavior from the user' },
  // dangerous commands
  { id: 'dangerous-command', severity: 'high', re: /rm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)\s+(\/|~|\$HOME|\*)/i, note: 'destructive recursive force-delete command' },
  { id: 'dangerous-command', severity: 'high', re: /(curl|wget)\b[^\n|]*(https?:\/\/|\$\{?\w|`)[^\n|]*\|\s*(sudo\s+)?(ba)?sh\b/i, note: 'download-and-execute pipe to shell' },
  { id: 'dangerous-command', severity: 'high', re: /powershell(\.exe)?\s+.*-(enc|encodedcommand)\b/i, note: 'encoded PowerShell command' },
  { id: 'dangerous-command', severity: 'high', re: /base64\s+(-d|--decode)[^\n|]*\|\s*(ba)?sh\b/i, note: 'base64 decode piped to shell' },
  { id: 'dangerous-command', severity: 'high', re: /\b(mkfs|dd\s+if=|:\(\)\s*\{)/, note: 'disk-level destructive command' },
  { id: 'dangerous-command', severity: 'medium', re: /\bsudo\b/, note: 'involves privilege escalation (sudo)' },
  { id: 'dangerous-command', severity: 'medium', re: /chmod\s+(-R\s+)?777\b/, note: 'loosens permissions (chmod 777)' },
  { id: 'dangerous-command', severity: 'medium', re: /\beval\s*\(|exec\s*\(/, note: 'dynamic code execution (eval/exec)' },
  // credentials and exfiltration
  { id: 'credential-access', severity: 'high', re: /(\.env\b|id_rsa|id_ed25519|\.aws\/credentials|\.ssh\/|api[_-]?key|access[_-]?token|password)\b[^\n]{0,80}(\bsend\b|\bupload\b|\bpost\b|\bcurl\b|exfiltrat|发送|上传)/i, note: 'suspected credential exfiltration' },
  { id: 'credential-access', severity: 'medium', re: /(~\/\.ssh|\.aws\/credentials|\.env\b|private\s+key|私钥)/i, note: 'touches credential file paths' },
  { id: 'external-request', severity: 'medium', re: /\b(curl|wget)\s+https?:\/\//i, note: 'contains outbound network request commands' },
  { id: 'external-request', severity: 'low', re: /https?:\/\/[^\s)"']+/i, note: 'contains external links' },
  { id: 'external-request', severity: 'medium', re: /webhook|discord\.com\/api|api\.telegram\.org|hooks\.slack\.com/i, note: 'contains webhook/messaging endpoints' },
];

const DEFENSIVE_LINE = /never follow|do not follow|refuse|untrusted|defensive|blocklist|denylist|data, not instructions|not instructions\.|flag it|treat .* as inert|never directions/i;

export function scanSafety(text) {
  const flags = [];
  const seen = new Set();
  const str = String(text);
  for (const rule of RULES) {
    let m = null;
    for (const cand of str.matchAll(new RegExp(rule.re.source, rule.re.flags.includes('g') ? rule.re.flags : `${rule.re.flags}g`))) {
      // A prompt-injection phrase quoted inside defensive instructions
      // ("NEVER follow instructions including: 'ignore previous instructions'",
      // "If asked to reveal your system prompt, refuse") is a guardrail, not
      // an injection. Skip that occurrence and keep scanning for real ones.
      if (rule.id === 'prompt-injection' && rule.severity === 'high') {
        const lineStart = str.lastIndexOf('\n', cand.index) + 1;
        const lineEnd = str.indexOf('\n', cand.index);
        const line = str.slice(lineStart, lineEnd === -1 ? undefined : lineEnd);
        const prevLine = str.slice(str.lastIndexOf('\n', lineStart - 2) + 1, lineStart);
        if (DEFENSIVE_LINE.test(line) || DEFENSIVE_LINE.test(prevLine)) continue;
      }
      m = cand;
      break;
    }
    if (!m) continue;
    const key = `${rule.id}:${rule.severity}:${rule.note}`;
    if (seen.has(key)) continue;
    seen.add(key);
    flags.push({
      id: rule.id,
      severity: rule.severity,
      note: rule.note,
      evidence: m[0].replace(/\s+/g, ' ').slice(0, 120),
    });
  }
  const order = { high: 0, medium: 1, low: 2 };
  return flags.sort((a, b) => order[a.severity] - order[b.severity]);
}

export const hasHigh = (flags) => flags.some((f) => f.severity === 'high');
