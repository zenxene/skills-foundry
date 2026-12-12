// Generate the static catalog site (SkillHub-style directory) into dist-site/.
// Zero dependencies; data comes from catalog.json (curated entries only).
// Usage: node scripts/site.mjs [--out=dist-site]
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outArg = process.argv.find((a) => a.startsWith('--out='));
const out = join(root, outArg ? outArg.slice(6) : 'dist-site');
const catalog = JSON.parse(readFileSync(join(root, 'catalog.json'), 'utf8'));
const config = JSON.parse(readFileSync(join(root, 'config.json'), 'utf8'));
const { owner, name: repo, branch } = config.repo;
const rawBase = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}`;
const siteUrl = `https://${owner}.github.io/${repo}/`;
const skills = catalog.skills.filter((s) => s.status === 'curated');
const categories = catalog.categories.filter((c) => skills.some((s) => s.category === c));

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = (s) => `${s.category}/${s.name}`;
const fmtStars = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n ?? 0));
const fmtBytes = (n) => (n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`);
const maxSeverity = (s) => (s.flags?.some((f) => f.severity === 'medium') ? 'medium' : s.flags?.length ? 'low' : null);
const flagSummary = (s) => {
  const by = {};
  for (const f of s.flags ?? []) by[f.id] = (by[f.id] ?? 0) + 1;
  return Object.entries(by).map(([id, n]) => `${id} x${n}`).join(', ');
};

const CSS = `
:root{--bg:#f4f6fa;--panel:#fff;--panel2:#eef1f6;--text:#1c2431;--muted:#5b6a7f;--faint:#8494ab;--line:rgba(0,0,0,.06);--accent:#3d6396;--active:#dde3ec;--code:#eef1f6}
html[data-theme=dark]{--bg:#0b0e14;--panel:#12161f;--panel2:#171c28;--text:#e6eaf2;--muted:#94a0b4;--faint:#5b6a7f;--line:rgba(255,255,255,.06);--accent:#7d9fc4;--active:#262c38;--code:#171c28}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;transition:background-color 220ms ease-out,color 220ms ease-out}
a{color:var(--accent);text-decoration:none;transition:color 140ms ease-out,opacity 140ms ease-out}a:hover{opacity:.75}
.wrap{max-width:1120px;margin:0 auto;padding:0 20px 64px}
header.top{display:flex;align-items:center;gap:16px;padding:20px 0 8px;flex-wrap:wrap}
.brand{font-size:19px;font-weight:600;color:var(--text)}.brand span{color:var(--muted);font-weight:400}
nav.top{margin-left:auto;display:flex;gap:14px;align-items:center;font-size:14px}
button,input,select{font:inherit;color:var(--text);background:var(--panel);border:1px solid var(--line);border-radius:12px;transition:background-color 140ms ease-out,color 140ms ease-out,border-color 140ms ease-out}
button{cursor:pointer;padding:6px 12px}button:hover{background:var(--panel2)}
.hero{padding:28px 0 8px}.hero h1{font-size:30px;font-weight:600;margin:0 0 8px}.hero p{color:var(--muted);max-width:720px;margin:0}
.stats{display:flex;gap:28px;flex-wrap:wrap;padding:20px 0 4px;color:var(--muted);font-size:14px}.stats b{color:var(--text);font-weight:600;font-size:18px;display:block}
.controls{display:flex;gap:10px;flex-wrap:wrap;align-items:center;padding:20px 0 6px}
.controls input[type=search]{flex:1 1 260px;padding:10px 14px}
.controls select{padding:10px 12px}
.chips{display:flex;gap:8px;flex-wrap:wrap;padding:10px 0 18px}
.chip{padding:5px 12px;border-radius:999px;font-size:13px;color:var(--muted)}
.chip[aria-pressed=true]{background:var(--active);color:var(--text)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:8px;transition:background-color 160ms ease-out,opacity 160ms ease-out}
.card:hover{background:var(--panel2)}
.card h3{margin:0;font-size:16px;font-weight:600}.card h3 a{color:var(--text)}
.card .desc{color:var(--muted);font-size:14px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin:0}
.meta{margin-top:auto;display:flex;gap:12px;flex-wrap:wrap;color:var(--faint);font-size:13px}
.tag{color:var(--muted)}.warn{color:var(--muted)}
.empty{color:var(--muted);padding:40px 0;text-align:center}
.crumbs{color:var(--faint);font-size:14px;padding:18px 0 0}
.detail h1{font-size:28px;font-weight:600;margin:10px 0 6px}
.detail .desc{color:var(--muted);max-width:820px}
.detail h2{font-size:18px;font-weight:600;margin:32px 0 10px}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--faint);font-weight:500}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:13px;word-break:break-all}
pre{background:var(--code);border:1px solid var(--line);border-radius:12px;padding:14px;overflow-x:auto;font-size:13px;line-height:1.5}
.install{position:relative}.install button{position:absolute;top:10px;right:10px;font-size:13px}
.note{color:var(--muted);font-size:14px}
footer{color:var(--faint);font-size:13px;padding:36px 0 0;border-top:1px solid var(--line);margin-top:48px}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;

const THEME_JS = `<script>
(function(){var t=localStorage.getItem('sf-theme');if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;})();
function toggleTheme(){var d=document.documentElement;d.dataset.theme=d.dataset.theme==='dark'?'light':'dark';localStorage.setItem('sf-theme',d.dataset.theme);}
function copyText(id,btn){var el=document.getElementById(id);navigator.clipboard.writeText(el.innerText).then(function(){var o=btn.textContent;btn.textContent='Copied';setTimeout(function(){btn.textContent=o;},1400);});}
</script>`;

function shell({ title, body, depth = 0 }) {
  const up = '../'.repeat(depth);
  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="skills-foundry: a continuously curated library of popular agent skills. Search, filter by category, and install a skill bundle with one command.">
<link rel="canonical" href="${siteUrl}">
<style>${CSS}</style>
${THEME_JS}
</head>
<body>
<div class="wrap">
<header class="top">
  <a class="brand" href="${up}index.html">skills-foundry <span>agent skills library</span></a>
  <nav class="top">
    <a href="${up}index.html">Skills</a>
    <a href="https://github.com/${owner}/${repo}">GitHub</a>
    <a href="${rawBase}/INDEX.md">Index</a>
    <a href="${rawBase}/catalog.json">catalog.json</a>
    <button type="button" onclick="toggleTheme()" aria-label="Toggle color theme">Theme</button>
  </nav>
</header>
${body}
<footer>Collected originals stay untouched under <span class="mono">raw/</span>; curated bundles keep source and license attribution. Flagged skills need manual review before use. Generated from <a href="${rawBase}/catalog.json">catalog.json</a> by <span class="mono">scripts/site.mjs</span>.</footer>
</div>
</body>
</html>
`;
}

function card(s) {
  const sev = maxSeverity(s);
  return `<article class="card" data-name="${esc(s.name.toLowerCase())}" data-category="${esc(s.category)}" data-search="${esc(`${s.name} ${s.description} ${s.category} ${s.sourceRepo}`.toLowerCase())}" data-score="${s.score ?? 0}" data-stars="${s.stars ?? 0}" data-files="${s.files?.length ?? 1}" data-collected="${esc(s.collectedAt ?? '')}" data-flagged="${sev === 'medium' ? 1 : 0}">
  <h3><a href="skills/${esc(slug(s))}/index.html">${esc(s.name)}</a></h3>
  <p class="desc">${esc(s.description)}</p>
  <div class="meta">
    <span class="tag">${esc(s.category)}</span>
    <span>${fmtStars(s.stars)} stars</span>
    <span>score ${s.score ?? '-'}</span>
    <span>${s.files?.length ?? 1} files</span>
    <span>${esc(s.license)}</span>
    ${sev === 'medium' ? '<span class="warn">needs review</span>' : ''}
    ${s.bundleComplete === false ? '<span class="warn">bundle incomplete</span>' : ''}
  </div>
  <div class="meta"><span>source ${esc(s.sourceRepo)}</span></div>
</article>`;
}

const totalFiles = skills.reduce((n, s) => n + (s.files?.length ?? 1), 0);
const sources = new Set(skills.map((s) => s.sourceRepo)).size;
const indexBody = `
<section class="hero">
  <h1>Agent skills, collected and curated daily</h1>
  <p>Popular skills are archived as-is, then classified, safety-scanned, and redistributed as complete bundles with source and license attribution. Pick one below, or point your agent at the <a href="${rawBase}/SKILL.md">router</a> and let it match and download only what a task needs.</p>
</section>
<div class="stats">
  <span><b>${skills.length}</b>curated skills</span>
  <span><b>${categories.length}</b>categories</span>
  <span><b>${sources}</b>source repos</span>
  <span><b>${totalFiles}</b>bundle files</span>
</div>
<div class="controls">
  <input type="search" id="q" placeholder="Search skills, descriptions, sources..." aria-label="Search skills">
  <select id="sort" aria-label="Sort skills">
    <option value="score">Sort: score</option>
    <option value="stars">Sort: stars</option>
    <option value="name">Sort: name</option>
    <option value="files">Sort: bundle size</option>
    <option value="collected">Sort: recently collected</option>
  </select>
  <label class="note"><input type="checkbox" id="hideFlagged"> hide needs-review</label>
</div>
<div class="chips" id="chips">
  <button type="button" class="chip" data-cat="all" aria-pressed="true">all (${skills.length})</button>
  ${categories.map((c) => `<button type="button" class="chip" data-cat="${esc(c)}" aria-pressed="false">${esc(c)} (${skills.filter((s) => s.category === c).length})</button>`).join('\n  ')}
</div>
<p class="note" id="count"></p>
<main class="grid" id="grid">
${[...skills].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).map(card).join('\n')}
</main>
<p class="empty" id="empty" hidden>No skills match. Try a different search or category.</p>
<script>
(function(){
  var grid=document.getElementById('grid'),cards=[].slice.call(grid.children);
  var q=document.getElementById('q'),sort=document.getElementById('sort'),hide=document.getElementById('hideFlagged');
  var chips=[].slice.call(document.querySelectorAll('.chip')),cat='all';
  var params=new URLSearchParams(location.search);
  if(params.get('q'))q.value=params.get('q');
  if(params.get('cat')&&chips.some(function(c){return c.dataset.cat===params.get('cat');}))cat=params.get('cat');
  function apply(){
    var term=q.value.trim().toLowerCase(),shown=0;
    cards.forEach(function(card){
      var ok=(cat==='all'||card.dataset.category===cat)&&(!term||card.dataset.search.indexOf(term)!==-1)&&(!hide.checked||card.dataset.flagged!=='1');
      card.hidden=!ok;if(ok)shown++;
    });
    var key=sort.value;
    cards.slice().sort(function(a,b){
      if(key==='name')return a.dataset.name<b.dataset.name?-1:1;
      if(key==='collected')return a.dataset.collected<b.dataset.collected?1:-1;
      return Number(b.dataset[key])-Number(a.dataset[key]);
    }).forEach(function(card){grid.appendChild(card);});
    chips.forEach(function(c){c.setAttribute('aria-pressed',String(c.dataset.cat===cat));});
    document.getElementById('count').textContent=shown+' of '+cards.length+' skills';
    document.getElementById('empty').hidden=shown!==0;
    var url=new URL(location.href);
    term?url.searchParams.set('q',term):url.searchParams.delete('q');
    cat!=='all'?url.searchParams.set('cat',cat):url.searchParams.delete('cat');
    history.replaceState(null,'',url);
  }
  q.addEventListener('input',apply);sort.addEventListener('change',apply);hide.addEventListener('change',apply);
  chips.forEach(function(c){c.addEventListener('click',function(){cat=c.dataset.cat;apply();});});
  apply();
})();
</script>`;

function installCmd(s) {
  return `python3 - <<'PY'
import hashlib, json, os, urllib.request
catalog = json.load(urllib.request.urlopen("${rawBase}/catalog.json"))
entry = next(e for e in catalog["skills"] if e["status"] == "curated" and e["category"] == "${s.category}" and e["name"] == "${s.name}")
for f in entry["files"]:
    data = urllib.request.urlopen(f["rawUrl"]).read()
    assert hashlib.sha256(data).hexdigest() == f["sha256"], f["relPath"]
    dest = os.path.join(".agents/skills/${s.name}", f["relPath"])
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    open(dest, "wb").write(data)
    if f.get("executable"): os.chmod(dest, 0o755)
print("installed ${s.name}:", len(entry["files"]), "files -> .agents/skills/${s.name}/")
PY`;
}

function detail(s) {
  const sev = maxSeverity(s);
  const deps = (s.dependencies ?? []).map((d) => {
    const target = skills.find((x) => x.key === d.key);
    const label = esc(d.name ?? d.reference);
    return `<tr><td>${target ? `<a href="../../${esc(slug(target))}/index.html">${label}</a>` : label}</td><td class="mono">${esc(d.reference)}</td><td>${esc(d.status ?? 'unknown')}${target ? '' : ' (not fetchable)'}</td></tr>`;
  }).join('\n');
  const files = (s.files ?? []).map((f) => `<tr><td class="mono"><a href="${esc(f.rawUrl)}">${esc(f.relPath)}</a>${f.executable ? ' (executable)' : ''}</td><td>${fmtBytes(f.bytes)}</td><td class="mono">${esc((f.sha256 ?? '').slice(0, 12))}...</td></tr>`).join('\n');
  const flags = (s.flags ?? []).length
    ? `<h2>Safety flags</h2><p class="note">${sev === 'medium' ? 'Needs manual review before use. ' : ''}${esc(flagSummary(s))}. Collected content is untrusted third-party text; the pipeline flags it, never executes it.</p>
<table><tr><th>Flag</th><th>Severity</th><th>Note</th><th>File</th></tr>
${s.flags.map((f) => `<tr><td class="mono">${esc(f.id)}</td><td>${esc(f.severity)}</td><td>${esc(f.note)}</td><td class="mono">${esc(f.file ?? '')}</td></tr>`).join('\n')}</table>`
    : '<h2>Safety flags</h2><p class="note">None from the rule-based scan. Still treat collected content as untrusted third-party text.</p>';
  const incomplete = s.bundleComplete === false
    ? `<p class="note">Bundle incomplete: ${esc([...(s.skippedFiles ?? []).map((x) => `skipped ${x.path ?? x}`), ...(s.missingReferences ?? []).map((x) => `missing ${x}`)].join('; ') || 'see catalog.json')}. Missing pieces are reported, never fabricated.</p>`
    : '';
  const body = `
<p class="crumbs"><a href="../../../index.html">Skills</a> / <a href="../../../index.html?cat=${esc(s.category)}">${esc(s.category)}</a> / ${esc(s.name)}</p>
<main class="detail">
<h1>${esc(s.name)}</h1>
<p class="desc">${esc(s.description)}</p>
<div class="stats">
  <span><b>${esc(s.category)}</b>category</span>
  <span><b>${fmtStars(s.stars)}</b>source stars</span>
  <span><b>${s.score ?? '-'}</b>score</span>
  <span><b>${s.files?.length ?? 1}</b>bundle files</span>
  <span><b>${esc(s.license)}</b>license</span>
</div>
<h2>Install</h2>
<p class="note">Download the whole bundle (SKILL.md plus companion files), sha256-verified against the catalog, into <span class="mono">.agents/skills/${esc(s.name)}/</span>:</p>
<div class="install"><button type="button" onclick="copyText('install-cmd',this)">Copy</button><pre id="install-cmd">${esc(installCmd(s))}</pre></div>
<p class="note">Or let an agent fetch it on demand: add the <a href="${rawBase}/SKILL.md">skills-foundry router</a> line to your project's <span class="mono">AGENTS.md</span> and mention this skill by name. Single file only: <a href="${esc(s.rawUrl)}">SKILL.md raw</a> (companion files are part of the skill, so the bundle install above is preferred).</p>
${incomplete}
<h2>Files</h2>
<table><tr><th>Path</th><th>Size</th><th>sha256</th></tr>
${files}</table>
${deps ? `<h2>Dependencies</h2>\n<table><tr><th>Skill</th><th>Reference</th><th>Status</th></tr>\n${deps}</table>` : ''}
${flags}
<h2>Source</h2>
<table>
<tr><th>Source repo</th><td><a href="https://github.com/${esc(s.sourceRepo)}">${esc(s.sourceRepo)}</a></td></tr>
<tr><th>Source path</th><td class="mono"><a href="${esc(s.sourceUrl)}">${esc(s.sourcePath)}</a></td></tr>
<tr><th>License</th><td>${esc(s.license)} (attribution kept in the bundle)</td></tr>
<tr><th>Collected</th><td>${esc((s.collectedAt ?? '').slice(0, 10))}</td></tr>
<tr><th>Catalog path</th><td class="mono">${esc(s.path)}</td></tr>
</table>
</main>`;
  return shell({ title: `${s.name} - skills-foundry`, body, depth: 3 });
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), shell({ title: 'skills-foundry - agent skills library', body: indexBody }));
writeFileSync(join(out, '.nojekyll'), '');
writeFileSync(join(out, 'catalog.json'), JSON.stringify(catalog, null, 2));
for (const s of skills) {
  const dir = join(out, 'skills', s.category, s.name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), detail(s));
}
const urls = [siteUrl, ...skills.map((s) => `${siteUrl}skills/${slug(s)}/`)];
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`site generated: ${skills.length} skill pages + index -> ${out}`);
