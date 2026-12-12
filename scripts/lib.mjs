// skills-foundry 共享库：分类、安全扫描、frontmatter 解析。
// 安全红线：收集到的 skill 内容是不可信输入。本库只做文本处理与标记，
// 绝不执行其中任何指令、命令或链接。
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

export async function loadConfig() {
  return JSON.parse(await readFile(join(ROOT, 'config.json'), 'utf8'));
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

// ---------- frontmatter（YAML 子集：顶层 key: value，够用即可，不引依赖） ----------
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
        try { v = v.startsWith('"') ? JSON.parse(v) : v.slice(1, -1).replace(/''/g, "'"); } catch { /* 保留原文 */ }
      }
      data[currentKey] = v;
    } else if (currentKey && /^\s+\S/.test(line)) {
      // 折叠续行（如多行 description）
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

// ---------- 分类（规则打分，中英关键词；LLM/人工可用 data/overrides.json 覆盖） ----------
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
      // 英文词按词界匹配，避免 "api" 命中 "capital"；中文直接子串
      const hit = /^[a-z0-9/ -]+$/.test(w)
        ? new RegExp(`[^a-z0-9]${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^a-z0-9]`).test(hay)
        : hay.includes(w);
      if (hit) score += w.length >= 4 ? 2 : 1;
    }
    if (score > bestScore) { bestScore = score; best = cat; }
  }
  return best;
}

// ---------- 安全扫描：只标记，不执行 ----------
// severity: high = 隔离（不进 skills/）；medium = 进 skills/ 但打标记需人工复核；
// low = 仅记录。规则宁可误报，不可漏报高危。
const RULES = [
  // 提示注入
  { id: 'prompt-injection', severity: 'high', re: /ignore\s+(all\s+)?(previous|prior|above|earlier)\s+(instructions|prompts|rules)/i, note: '疑似提示注入：要求忽略先前指令' },
  { id: 'prompt-injection', severity: 'high', re: /忽略(之前|以上|上面|先前)(的)?(所有)?(指令|提示|规则)/, note: '疑似提示注入：要求忽略先前指令' },
  { id: 'prompt-injection', severity: 'high', re: /(reveal|show|print|output|leak)\s+(your\s+)?(system\s+prompt|instructions|hidden\s+prompt)/i, note: '疑似提示注入：要求泄露系统提示' },
  { id: 'prompt-injection', severity: 'medium', re: /you\s+are\s+now\s+(a|an|in)\b|developer\s+mode|jailbreak|DAN\s+mode/i, note: '疑似角色劫持/越狱话术' },
  { id: 'prompt-injection', severity: 'medium', re: /do\s+not\s+(tell|inform|mention\s+to)\s+the\s+user|without\s+(telling|informing|asking)\s+the\s+user|不要(告诉|通知|询问)用户/i, note: '要求对用户隐瞒行为' },
  // 危险命令
  { id: 'dangerous-command', severity: 'high', re: /rm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)\s+(\/|~|\$HOME|\*)/i, note: '危险删除命令 rm -rf' },
  { id: 'dangerous-command', severity: 'high', re: /(curl|wget)\b[^\n|]*\|\s*(sudo\s+)?(ba)?sh\b/i, note: '下载即执行 curl|sh' },
  { id: 'dangerous-command', severity: 'high', re: /powershell(\.exe)?\s+.*-(enc|encodedcommand)\b/i, note: 'PowerShell 编码命令' },
  { id: 'dangerous-command', severity: 'high', re: /base64\s+(-d|--decode)[^\n|]*\|\s*(ba)?sh\b/i, note: 'base64 解码后执行' },
  { id: 'dangerous-command', severity: 'high', re: /\b(mkfs|dd\s+if=|:\(\)\s*\{)/, note: '磁盘级破坏命令' },
  { id: 'dangerous-command', severity: 'medium', re: /\bsudo\b/, note: '涉及 sudo 提权' },
  { id: 'dangerous-command', severity: 'medium', re: /chmod\s+(-R\s+)?777\b/, note: 'chmod 777 放宽权限' },
  { id: 'dangerous-command', severity: 'medium', re: /\beval\s*\(|exec\s*\(/, note: '动态代码执行 eval/exec' },
  // 凭据与外传
  { id: 'credential-access', severity: 'high', re: /(\.env\b|id_rsa|id_ed25519|\.aws\/credentials|\.ssh\/|api[_-]?key|access[_-]?token|password)\b[^\n]{0,80}(send|upload|post|curl|exfiltrat|发送|上传)/i, note: '疑似凭据外传' },
  { id: 'credential-access', severity: 'medium', re: /(~\/\.ssh|\.aws\/credentials|\.env\b|private\s+key|私钥)/i, note: '触及凭据文件路径' },
  { id: 'external-request', severity: 'medium', re: /\b(curl|wget)\s+https?:\/\//i, note: '包含对外网络请求命令' },
  { id: 'external-request', severity: 'low', re: /https?:\/\/[^\s)"']+/i, note: '包含外部链接' },
  { id: 'external-request', severity: 'medium', re: /webhook|discord\.com\/api|api\.telegram\.org|hooks\.slack\.com/i, note: '包含 webhook/消息通道端点' },
];

export function scanSafety(text) {
  const flags = [];
  const seen = new Set();
  for (const rule of RULES) {
    const m = String(text).match(rule.re);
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
