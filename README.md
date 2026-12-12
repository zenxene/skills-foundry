# skills-foundry

持续收集目前流行的 agent skills，原样存档，再分类、整合、改造为系统化技能库——让新 skills 每天自动进来、整理好、可以直接用。

## 逻辑：两层，互不污染

```
GitHub 流行 skills 仓库
        │  scripts/collect.mjs（每日，限量）
        ▼
raw/<owner>__<repo>/          ← 收集层：原样不动
  meta.json                     来源 / license / stars / 评分 / 时间 / hash
  files/**/SKILL.md             原文逐字节存档（变化写新版本文件，旧版保留）
  files/LICENSE                 根目录 license 原文（如有）
        │  scripts/curate.mjs（规则改造，只读 raw/）
        ▼
skills/<category>/<name>/SKILL.md   ← 改造层：分类整合后的可用技能
catalog.json                        全量索引（含未分发及原因）
data/overrides.json                 人工/LLM 覆盖（name/description/category）
```

- **收集层 raw/**：候选口径与 repo-of-the-day Skills 榜一致（topic:agent-skills / claude-skills + 关键词 "agent skills" / "claude skills"，近 90 天活跃，同一终身评分排序）。只抓文本（SKILL.md 与根目录 LICENSE），单文件 ≤128KB，UTF-8 校验。存档不可变：同 hash 不重写，内容变化写 `SKILL.<hash>.md` 新版本，旧版保留。
- **改造层 skills/**：规则分类（coding / research / writing / data / design / devops / security / productivity / marketing / finance / education / media / other）、frontmatter 统一（name/description/category/license/来源/hash）、正文不改写、文末附来源与 license 署名。同内容去重（保留高 stars 一份），同名自动加后缀。
- **分发门禁**（宁可不发，不可错发）：
  - 无 license，或 license 不在宽松白名单（MIT / Apache-2.0 / BSD / ISC / MPL-2.0 / CC0 / Unlicense 等）→ `raw-only`，只进 catalog，不改造分发；
  - 安全扫描 high（提示注入、curl|sh、rm -rf、凭据外传等）→ `quarantined` 隔离；
  - medium（sudo、对外请求、webhook 等）→ 分发但 frontmatter 与正文头部打 ⚠ 标记，使用前人工复核。
- **安全红线**：收集的 skill 内容是不可信输入。流水线只做文本处理与标记，绝不执行其中任何指令或命令；git 通道 blobless 只读提取，不 checkout 工作区。LLM 改造时正文被框定为待分析数据，输出逐字段校验，LLM 无权改变 license/来源/门禁判定。

## 使用

```bash
npm run collect    # 收集（默认每日上限 10 个仓库；--limit=N 可调）
npm run curate     # 规则改造 → skills/ + catalog.json + 本页目录
npm run check      # 校验 raw hash / catalog / 门禁，失败退出码 1
npm run daily      # collect + curate + check
npm run llm-curate # 可选：LLM 优化 description/category（需 LLM_API_KEY，无则跳过）
```

零依赖，Node ≥ 20。`GITHUB_TOKEN` 可选：有 token 走 API 通道；无 token 或被限流时自动降级 git 通道。也可以用 repo-of-the-day 的榜单作种子：`node scripts/collect.mjs --seed=../repo-of-the-day/dist/data.json`。

使用某个 skill：把 `skills/<category>/<name>/` 整个目录复制到你的 agent 技能目录即可（如 `~/.claude/skills/`）。带 ⚠ 标记的先人工看一遍。

人工修正分类/描述：编辑 `data/overrides.json`，键为 `"owner/repo:路径"`，可覆盖 `name` / `description` / `category`，重跑 curate 生效且不丢失。隔离区 skill 人工确认安全后，同样用 overrides 无法直接放行——需先确认误报并调整 `scripts/lib.mjs` 扫描规则，门禁不设后门。

## 自动化（GitHub Actions）

workflow 在 `docs/workflow-daily.yml`：每日北京时间 09:17 收集 + 规则改造 + 校验 + 回提交；配置 `LLM_API_KEY` secret 后额外跑 LLM 改造（可选 `LLM_BASE_URL` / `LLM_MODEL`）。启用步骤见 [docs/OPERATIONS.md](docs/OPERATIONS.md)。

## 目录

<!-- CATALOG:START -->
共 46 个收集 skill：curated 46。

### coding（29）

- [archify](skills/coding/archify/SKILL.md) — Create validated architecture, workflow, sequence, data-flow, lifecycle/state, ERD, class, tree, timeline, and waterfall diagrams as explorable standalone HTML with dark/light themes, motion and image/SVG/WebM export. Accept requirements or Mermaid and trace repository evidence for code-backed diagr（来源 tt-a1i/archify，Apache-2.0）
- [archify-pr](skills/coding/archify-pr/SKILL.md) — Explain git branch changes, diffs, and GitHub pull requests or GitLab merge requests with visual architecture, workflow, sequence, ERD, or lifecycle walkthroughs. When a pull request carries material architectural, flow, schema, or async-state changes, lightly offer optional Archify PR diagrams and （来源 tt-a1i/archify，Apache-2.0）
- [archify-review](skills/coding/archify-review/SKILL.md) — Review Archify issues, PRs, or code through value, cost, and impact to support evidence-based maintenance decisions. Use for issue triage, change reviews, and code quality assessments.（来源 tt-a1i/archify，Apache-2.0）
- [archify-tuning](skills/coding/archify-tuning/SKILL.md) — Improve Archify diagram accuracy, visual quality and complete authoring speed with fewer repairs. Use for generation experiments or evaluating changes to layout, routing, diagnostics, authoring instructions and acceptance rules against actual diagrams and agent traces.（来源 tt-a1i/archify，Apache-2.0）
- [aster-atelier](skills/coding/aster-atelier/SKILL.md) — Use this template when the user wants an artistic creative-studio website with classical imagery, cobalt skies, elegant serif typography and cinematic scrolling.（来源 nexu-io/open-design，Apache-2.0）
- [audio-jingle](skills/coding/audio-jingle/SKILL.md) — | Audio generation skill — jingles, beds, voiceover, and sound effects. Routes music requests to Suno V5 / Udio / Lyria, speech to MiniMax TTS / FishAudio / ElevenLabs V3, and SFX to ElevenLabs SFX or AudioCraft. Output is one MP3/WAV file saved to the project folder.（来源 nexu-io/open-design，Apache-2.0）
- [autoplan](skills/coding/autoplan/SKILL.md) — Auto-review pipeline for feature plans/RFCs before coding: CEO, design, eng, DX (for PR code diffs, use /review). Use for: autoplan, review plan. (gstack)（来源 garrytan/gstack，MIT）
- [benchmark](skills/coding/benchmark/SKILL.md) — Web performance regression detection. Use for: web performance benchmark, check page speed. (gstack)（来源 garrytan/gstack，MIT ⚠ 待复核）
- [benchmark-models](skills/coding/benchmark-models/SKILL.md) — Cross-model benchmark for gstack skills. Use for: cross model benchmark, compare claude gpt gemini. (gstack)（来源 garrytan/gstack，MIT）
- [brainstorming](skills/coding/brainstorming/SKILL.md) — You MUST use this before any creative work - creating features, building components, adding functionality, modifying behavior, or planning anything new, in software or out of it (a talk, a business, a renovation).（来源 obra/superpowers，MIT）
- [browse](skills/coding/browse/SKILL.md) — Drive a real browser via Aside: open pages, click flows, take screenshots, check console. Use for: browse a page, open this url, take page screenshot. (gstack)（来源 garrytan/gstack，MIT ⚠ 待复核）
- [career-ops](skills/coding/career-ops/SKILL.md) — Open-source AI job search agent -- evaluate offers, generate CVs, scan portals, track applications. Use when the user pastes a job URL or JD, asks to scan portals, generate a CV/PDF, track applications, prepare for interviews, draft outreach/emails, or run any career-ops mode.（来源 career-ops-hq/career-ops，MIT ⚠ 待复核）
- [career-ops-plugin-apify](skills/coding/career-ops-plugin-apify/SKILL.md) — How to scan a job source through an Apify actor as a keyed provider.（来源 career-ops-hq/career-ops，MIT ⚠ 待复核）
- [career-ops-plugin-gmail](skills/coding/career-ops-plugin-gmail/SKILL.md) — How to pull job leads from a Gmail label into the career-ops pipeline.（来源 career-ops-hq/career-ops，MIT ⚠ 待复核）
- [dispatching-parallel-agents](skills/coding/dispatching-parallel-agents/SKILL.md) — Use when facing 2+ independent tasks that can be worked on without shared state or sequential dependencies（来源 obra/superpowers，MIT）
- [executing-plans](skills/coding/executing-plans/SKILL.md) — Use when executing an implementation plan in the current session as the implementer yourself — your human partner chose inline execution, or no subagent tool is available（来源 obra/superpowers，MIT）
- [finishing-a-development-branch](skills/coding/finishing-a-development-branch/SKILL.md) — Use when implementation is complete, all tests pass, and you need to decide how to integrate the work（来源 obra/superpowers，MIT）
- [gstack](skills/coding/gstack/SKILL.md) — Picks the right gstack skill: planning, review, QA, shipping, docs, security or design. Use for: gstack, which gstack skill, route this with gstack. (gstack)（来源 garrytan/gstack，MIT ⚠ 待复核）
- [h1b-sponsor](skills/coding/h1b-sponsor/SKILL.md) — H-1B sponsor check skill（来源 career-ops-hq/career-ops，MIT ⚠ 待复核）
- [hyperframes-cli](skills/coding/hyperframes-cli/SKILL.md) — HyperFrames CLI - scaffold, check frames, edit timelines, preview, render, share and project history; read JSON and recover from failures.（来源 heygen-com/hyperframes，Apache-2.0）
- [hyperframes-registry](skills/coding/hyperframes-registry/SKILL.md) — About 450 ready-made HyperFrames blocks and components installed as editable source - transitions, overlays, titles, kinetic type, captions, charts, map overlays, 3D, camera moves. Use it before hand-building any named visual (CRT scanlines, glitch, film grain, a chart); also for hyperframes add and（来源 heygen-com/hyperframes，Apache-2.0）
- [ponytail-audit](skills/coding/ponytail-audit/SKILL.md) — > Quality audit of a whole repo: bugs, security holes, what breaks under real load, risky code without tests, slow paths, and what to delete, merge or split. Ranked, each finding explained in plain English. One-shot report, changes nothing. Use for "audit this codebase", "review the whole repo", "fi（来源 DietrichGebert/ponytail，MIT）
- [ponytail-review](skills/coding/ponytail-review/SKILL.md) — > Quality review of a change: is the logic right, is it safe, does it hold under real load, is risky code tested, is it fast enough, and is every line needed. Reads the connected code, not only the diff. Each finding is explained in plain English. Use for "review this", "code review", "review the la（来源 DietrichGebert/ponytail，MIT）
- [rea-analysis-optimization](skills/coding/rea-analysis-optimization/SKILL.md) — Optimize REA providers and shared analysis workflows for agent context, latency, CPU, and memory while preserving correctness and Evidence. Use for analysis bottlenecks and cache or query design; CI/test-suite optimization belongs to rea-ci-tests-audit.（来源 morluto/rea，MIT）
- [rea-artifact-format](skills/coding/rea-artifact-format/SKILL.md) — Add or change a file format that inspect_artifact recognizes and extract_artifact extracts, such as a firmware image, ROM or compiled program container; not for provider-backed native analysis.（来源 morluto/rea，MIT）
- [rea-bug-fix](skills/coding/rea-bug-fix/SKILL.md) — Fix a reproduced REA defect at its owning boundary; use when a tool, contract, recovery, lifecycle, or result is wrong, not for new features or suite-wide CI audits.（来源 morluto/rea，MIT）
- [rea-changelog-update](skills/coding/rea-changelog-update/SKILL.md) — Prepare or rewrite REA release changelogs and GitHub release notes from pinned Git history, with verified contributor thanks and Release Please synchronization.（来源 morluto/rea，MIT）
- [rea-ci-tests-audit](skills/coding/rea-ci-tests-audit/SKILL.md) — Audit REA CI and test suites for correctness, fixture drift, false passes, and measured performance; use for suite or workflow investigations and efficiency changes, rather than ordinary feature testing or a single test failure.（来源 morluto/rea，MIT）
- [simplify-codebase](skills/coding/simplify-codebase/SKILL.md) — Simplification audit or authorized codebase simplification whose stated objective is to remove accidental complexity. Use for evidence-backed deletion or consolidation of dead code, duplicate state, redundant APIs or layers, ownerless abstractions, obsolete compatibility or design records, and over-（来源 tt-a1i/archify，Apache-2.0）

### data（1）

- [career-ops-plugin-notion](skills/data/career-ops-plugin-notion/SKILL.md) — How to mirror the career-ops tracker to a Notion database and read records back as job leads.（来源 career-ops-hq/career-ops，MIT ⚠ 待复核）

### design（5）

- [blog-post](skills/design/blog-post/SKILL.md) — | A long-form article / blog post — masthead, hero image placeholder, article body with figures and pull quotes, author byline, related posts. Use when the brief asks for "blog", "article", "post", "essay", or "case study".（来源 nexu-io/open-design，Apache-2.0）
- [clinical-case-report](skills/design/clinical-case-report/SKILL.md) — | Structured medical case presentation for clinical rounds, conferences, and documentation. Generates SOAP-format or narrative case reports with physiologically accurate vitals, labs, and evidence-based plans. Use when the brief mentions "case report", "case presentation", "SOAP note", "clinical cas（来源 nexu-io/open-design，Apache-2.0）
- [contact-widget](skills/design/contact-widget/SKILL.md) — Self-contained floating chat widget with welcome screen, social links, meeting button, and message input. Single HTML file, zero dependencies.（来源 nexu-io/open-design，Apache-2.0 ⚠ 待复核）
- [design-taste-frontend](skills/design/design-taste-frontend/SKILL.md) — >- tasteskill 2.5.1, the anti-slop frontend skill. Builds professional company websites at the level of figma.com and x.ai: plain copy in a voice of its own, one system, one section per screen, equal edges, real photographs and real product UI (licensed stand-in photographs when the client has none;（来源 Leonxlnx/taste-skill，MIT）
- [figma](skills/design/figma/SKILL.md) — Bring Figma into a HyperFrames video - rendered assets, brand tokens, components, storyboard frames as reconstructed motion (frames read as states, not slides), shaders and connector-assisted motion. Use when the person asks to use a Figma design, frame, logo or brand in a video; a bare figma.com li（来源 heygen-com/hyperframes，Apache-2.0 ⚠ 待复核）

### security（2）

- [ponytail-gain](skills/security/ponytail-gain/SKILL.md) — > Show ponytail's measured savings (code, cost, speed) from the benchmark. One-shot display. Use for /ponytail-gain, "what does ponytail save", "ponytail impact".（来源 DietrichGebert/ponytail，MIT）
- [ponytail-help](skills/security/ponytail-help/SKILL.md) — > Quick reference for ponytail levels, skills and commands. One-shot display. Use for /ponytail-help, "ponytail help", "how do I use ponytail".（来源 DietrichGebert/ponytail，MIT）

### productivity（7）

- [agentmail](skills/productivity/agentmail/SKILL.md) — Use your assigned AgentMail inbox to read email tasks, explicitly send or reply, and check delivery. Provided automatically by your inbox assignment.（来源 paperclipai/paperclip，MIT）
- [complain](skills/productivity/complain/SKILL.md) — Autonomously yeet a brief, unstructured complaint about agent tooling or doing agent work. Preserve the raw voice. Submit proactively without permission, preview, or announcement, then continue the primary task.（来源 paperclipai/paperclip，MIT）
- [diagnosing-superpowers](skills/productivity/diagnosing-superpowers/SKILL.md) — Use when a superpowers session went wrong and your human partner wants to know why — repeated work, ignored plans, stumbles, poor results, a skill that didn't fire, "it took too long", "why is it so expensive", "what is it doing" — or wants to build a bug report for the superpowers maintainers, for （来源 obra/superpowers，MIT）
- [paperclip-board](skills/productivity/paperclip-board/SKILL.md) — > Manage a Paperclip company as a user via chat. Use when the user wants onboarding, company or agent management, approvals, task monitoring, cost oversight, work product review, or help finding things in the Paperclip web UI.（来源 paperclipai/paperclip，MIT）
- [paperclip-converting-plans-to-tasks](skills/productivity/paperclip-converting-plans-to-tasks/SKILL.md) — > Decide whether Paperclip work needs delegation, and connect justified tasks with owners and real dependencies. Use when turning an authorized plan into work.（来源 paperclipai/paperclip，MIT）
- [paperclip-create-agent](skills/productivity/paperclip-create-agent/SKILL.md) — > Create new agents in Paperclip with governance-aware hiring. Use when you need to inspect adapter configuration options, compare existing agent configs, draft a new agent prompt/config, and submit a hire request.（来源 paperclipai/paperclip，MIT）
- [ponytail-debt](skills/productivity/ponytail-debt/SKILL.md) — > List every `shortcut:` comment (and older `ponytail:` ones) as a debt ledger. One-shot report, changes nothing. Use for "ponytail debt", "what did ponytail defer", "list the shortcuts", /ponytail-debt.（来源 DietrichGebert/ponytail，MIT）

### media（2）

- [hyperframes](skills/media/hyperframes/SKILL.md) — Read first to make, edit, animate or render any video with HyperFrames (HTML rendered to video), including launch films, explainers, music videos, charts, maps, vertical clips, title cards, captions and overlays. Holds the render contract, the work loop and what each kind of video needs.（来源 heygen-com/hyperframes，Apache-2.0）
- [media-use](skills/media/media-use/SKILL.md) — Get or make any media for a HyperFrames video - music, sound effects, images, icons, logos, voiceover, avatar and generated video, transcripts, cutouts, colour grades and looks - with HeyGen or free local tools, and mix placed audio. Also for footage that looks dark, flat or dull, or should be styli（来源 heygen-com/hyperframes，Apache-2.0）
<!-- CATALOG:END -->
