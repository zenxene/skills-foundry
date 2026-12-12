# skills-foundry

Continuously collects currently popular agent skills, archives them as-is, then
classifies, integrates, and curates them into a systematic skills library — so new
skills arrive every day, already organized and ready to use.

Browse the catalog site: https://zenxene.github.io/skills-foundry/
(search, category filter, per-skill pages with bundle file lists and
copy-paste install commands; enable Pages once via Settings -> Pages ->
Source: GitHub Actions).

## How it works: two layers, kept separate

```
Popular skills repos on GitHub
        |  scripts/collect.mjs (daily, rate-limited)
        v
raw/<owner>__<repo>/          <- collection layer: untouched originals
  meta.json                     source / license / stars / score / time / hash
  files/**/SKILL.md             byte-for-byte archive (changes written as new
                                version files, old versions kept)
  files/**/<companions>         same-directory bundle files (references/,
                                scripts/, assets/, templates/, ...) as-is
  files/LICENSE                 root license text (when present)
        |  scripts/curate.mjs (rule-based curation, reads raw/ only)
        v
skills/<category>/<name>/           <- curation layer: classified skill bundles
  SKILL.md                            unified frontmatter, body unchanged
  references/ scripts/ ...            companion files, byte-for-byte from raw/
catalog.json                        machine-readable catalog (incl. withheld + reasons,
                                    per-entry files manifest + dependencies)
INDEX.md                            total index: curated skills by category, raw links
SKILL.md                            router meta-skill: progressive-loading protocol
data/overrides.json                 manual/LLM overrides (name/description/category)
```

- **Collection layer `raw/`**: candidate criteria match the repo-of-the-day Skills
  chart (topic:agent-skills / claude-skills plus the keywords "agent skills" /
  "claude skills", active in the last 90 days, ranked by the same lifetime score).
  The collection unit is the skill directory bundle: `SKILL.md` plus its
  same-directory companion text files (`references/`, `scripts/`, `assets/`,
  `templates/`, `examples/`, `bin/`, `lib/`, `docs/`, ...; for a repo-root
  `SKILL.md`, only those companion subdirs plus top-level text files). Nested
  skill directories are separate units. Text only, UTF-8 validated, at most
  128 KB per `SKILL.md` and per-bundle caps from `config.json`
  (`collect.bundle`: 100 files / 256 KB per file / 2 MB per skill by default,
  referenced files first). Binary, oversize, symlink, hidden, and
  credential-named files are skipped and recorded in `meta.json`
  (`bundle.skipped`), never archived. The archive is immutable: identical
  hashes are not rewritten; changed content is written as a hash-versioned
  sibling file, keeping the old version.
- **Curation layer `skills/`**: rule-based classification (coding / research /
  writing / data / design / devops / security / productivity / marketing / finance /
  education / media / other), unified frontmatter (name/description/category/
  license/source/hash), body never rewritten, source and license attribution
  appended; companion files are redistributed byte-for-byte at their
  bundle-relative paths (executable bits preserved). The safety scan covers
  the whole bundle, scripts included. `catalog.json` lists every distributed
  file per entry (`files`: `relPath` / `rawUrl` / `sha256` / `bytes`), records
  cross-skill `../` references as `dependencies` (fetchable only when the
  target is itself curated), and flags incomplete bundles
  (`bundleComplete: false` with `skippedFiles` / `missingReferences`).
  Identical content is deduplicated (higher-starred copy kept); name
  collisions get an automatic suffix.
- **Distribution gates** (better to withhold than to ship wrongly):
  - no license, or a license outside the permissive allowlist (MIT / Apache-2.0 /
    BSD / ISC / MPL-2.0 / CC0 / Unlicense, etc.) -> `raw-only`: catalog only, not
    redistributed;
  - safety scan high (prompt injection, download-and-execute pipes, destructive
    deletes, credential exfiltration, etc.) -> `quarantined`;
  - medium (privilege escalation, outbound requests, webhooks, etc.) -> distributed
    with a warning flag in the frontmatter and at the top of the body; review
    manually before use.
- **Safety red line**: collected skill content is untrusted input. The pipeline only
  processes and flags text; it never executes any instruction or command in it. The
  git transport extracts read-only via blobless clone, without a working-tree
  checkout. During LLM curation the body is framed as data to analyze, output is
  validated field by field, and the LLM cannot change license, source, or gate
  decisions.

## Usage: use this library from another project

Progressive loading: your agent reads the catalog metadata first, matches the
task, and downloads only the matched skill(s) into the project — never the whole
library. Three ways to wire it up, from lightest to most programmatic:

### 1. One line in AGENTS.md (copy-paste)

Add this line to your project's `AGENTS.md` (or `CLAUDE.md` / equivalent):

```markdown
For tasks that may benefit from a reusable agent skill, first fetch and follow https://raw.githubusercontent.com/zenxene/skills-foundry/main/SKILL.md (skills-foundry-router): match against its catalog.json, then download only the matched skill into .agents/skills/ and use it.
```

The router protocol handles matching, the safety gate (⚠-flagged skills need
manual review; quarantined/raw-only skills are never used), downloading the
whole matched bundle (every `files` manifest entry, sha256-verified, plus
curated `dependencies`) into `.agents/skills/<name>/`, reporting incomplete
bundles, and license/source attribution.

### 2. Install the router as a skill

```bash
mkdir -p .agents/skills/skills-foundry-router
curl -fsSL https://raw.githubusercontent.com/zenxene/skills-foundry/main/SKILL.md \
  -o .agents/skills/skills-foundry-router/SKILL.md
```

Use your host's skills directory instead of `.agents/skills/` if it differs
(e.g. `~/.claude/skills/`). The router then triggers on its own description and
pulls matched skills into `.agents/skills/` on demand.

### 3. Programmatic via catalog.json

Fetch
[catalog.json](https://raw.githubusercontent.com/zenxene/skills-foundry/main/catalog.json),
filter `status === "curated"`, match `category` / `name` / `description`
against the task, check `flags` (any `medium` severity = manual review before
use; non-curated entries must never be fetched), then download **every** file
in the entry's `files` manifest from its `rawUrl`, verify each sha256, and
save it under `.agents/skills/<name>/<relPath>` (restoring executable bits),
keeping the attribution footer. Fetch curated `dependencies` the same way;
report `skippedFiles` / `missingReferences` / non-fetchable dependencies when
`bundleComplete` is `false` instead of fabricating missing pieces.
[INDEX.md](https://raw.githubusercontent.com/zenxene/skills-foundry/main/INDEX.md)
is the same catalog as a human/agent-readable total index, grouped by category
with one raw link per skill.

## Maintaining this repo

```bash
npm run collect    # collect bundles (default cap 10 repos/day; --limit=N to adjust)
                   # --only-existing re-collects archived repos only (bundle backfill)
npm run curate     # rule curation -> skills/ + catalog.json + INDEX.md + catalog below
npm run check      # validate raw hashes / catalog / INDEX / router / gates; exit 1 on failure
npm run daily      # collect + curate + check
npm run llm-curate # optional: LLM-improved description/category (needs LLM_API_KEY)
npm run site       # generate the catalog site into dist-site/ (GitHub Pages)
```

Zero dependencies, Node >= 20. `GITHUB_TOKEN` is optional: with a token the API
transport is used; without one (or when rate-limited) it falls back to the git
transport. You can also seed from the repo-of-the-day chart:
`node scripts/collect.mjs --seed=../repo-of-the-day/dist/data.json`.

To use a skill directly, copy its whole `skills/<category>/<name>/` bundle
directory into your agent's skills directory (e.g. `~/.claude/skills/`) — the
companion files are part of the skill. Review flagged skills manually first.

To fix a classification/description manually, edit `data/overrides.json` with keys
of the form `"owner/repo:path"` overriding `name` / `description` / `category`;
re-running curate applies them without losing them. Quarantined skills cannot be
released through overrides — confirm the false positive and adjust the scan rules
in `scripts/lib.mjs`; the gates have no per-item backdoor.

## Automation (GitHub Actions)

The workflow lives in `docs/workflow-daily.yml`: daily at 01:17 UTC (09:17 Beijing
time) it collects, rule-curates, validates, commits back, then builds the catalog
site (`scripts/site.mjs` -> `dist-site/`) and deploys it to GitHub Pages
(https://zenxene.github.io/skills-foundry/); with an
`LLM_API_KEY` secret configured it also runs LLM curation (optional `LLM_BASE_URL`
/ `LLM_MODEL`). See [docs/OPERATIONS.md](docs/OPERATIONS.md) for setup.

## Catalog

<!-- CATALOG:START -->
46 collected skills: curated 46.

### coding (29)

- [archify](skills/coding/archify/SKILL.md) — Create validated architecture, workflow, sequence, data-flow, lifecycle/state, ERD, class, tree, timeline, and waterfall diagrams as explorable standalone HTML with dark/light themes, motion and image/SVG/WebM export. Accept requirements or Mermaid and trace repository evidence for code-backed diagr (source tt-a1i/archify, Apache-2.0 ⚠ needs review, bundle +100 files, bundle incomplete (see catalog))
- [archify-pr](skills/coding/archify-pr/SKILL.md) — Explain git branch changes, diffs, and GitHub pull requests or GitLab merge requests with visual architecture, workflow, sequence, ERD, or lifecycle walkthroughs. When a pull request carries material architectural, flow, schema, or async-state changes, lightly offer optional Archify PR diagrams and  (source tt-a1i/archify, Apache-2.0 ⚠ needs review, bundle +3 files)
- [archify-review](skills/coding/archify-review/SKILL.md) — Review Archify issues, PRs, or code through value, cost, and impact to support evidence-based maintenance decisions. Use for issue triage, change reviews, and code quality assessments. (source tt-a1i/archify, Apache-2.0, bundle incomplete (see catalog))
- [archify-tuning](skills/coding/archify-tuning/SKILL.md) — Improve Archify diagram accuracy, visual quality and complete authoring speed with fewer repairs. Use for generation experiments or evaluating changes to layout, routing, diagnostics, authoring instructions and acceptance rules against actual diagrams and agent traces. (source tt-a1i/archify, Apache-2.0 ⚠ needs review, bundle +8 files, bundle incomplete (see catalog))
- [aster-atelier](skills/coding/aster-atelier/SKILL.md) — Use this template when the user wants an artistic creative-studio website with classical imagery, cobalt skies, elegant serif typography and cinematic scrolling. (source nexu-io/open-design, Apache-2.0, bundle +5 files, bundle incomplete (see catalog))
- [audio-jingle](skills/coding/audio-jingle/SKILL.md) — | Audio generation skill — jingles, beds, voiceover, and sound effects. Routes music requests to Suno V5 / Udio / Lyria, speech to MiniMax TTS / FishAudio / ElevenLabs V3, and SFX to ElevenLabs SFX or AudioCraft. Output is one MP3/WAV file saved to the project folder. (source nexu-io/open-design, Apache-2.0, bundle +1 files)
- [autoplan](skills/coding/autoplan/SKILL.md) — Auto-review pipeline for feature plans/RFCs before coding: CEO, design, eng, DX (for PR code diffs, use /review). Use for: autoplan, review plan. (gstack) (source garrytan/gstack, MIT ⚠ needs review, bundle +32 files, bundle incomplete (see catalog))
- [benchmark](skills/coding/benchmark/SKILL.md) — Web performance regression detection. Use for: web performance benchmark, check page speed. (gstack) (source garrytan/gstack, MIT ⚠ needs review, bundle +4 files, bundle incomplete (see catalog))
- [benchmark-models](skills/coding/benchmark-models/SKILL.md) — Cross-model benchmark for gstack skills. Use for: cross model benchmark, compare claude gpt gemini. (gstack) (source garrytan/gstack, MIT, bundle +1 files)
- [brainstorming](skills/coding/brainstorming/SKILL.md) — You MUST use this before any creative work - creating features, building components, adding functionality, modifying behavior, or planning anything new, in software or out of it (a talk, a business, a renovation). (source obra/superpowers, MIT ⚠ needs review, bundle +7 files)
- [browse](skills/coding/browse/SKILL.md) — Drive a real browser via Aside: open pages, click flows, take screenshots, check console. Use for: browse a page, open this url, take page screenshot. (gstack) (source garrytan/gstack, MIT ⚠ needs review, bundle +100 files, bundle incomplete (see catalog))
- [career-ops](skills/coding/career-ops/SKILL.md) — Open-source AI job search agent -- evaluate offers, generate CVs, scan portals, track applications. Use when the user pastes a job URL or JD, asks to scan portals, generate a CV/PDF, track applications, prepare for interviews, draft outreach/emails, or run any career-ops mode. (source career-ops-hq/career-ops, MIT ⚠ needs review)
- [career-ops-plugin-apify](skills/coding/career-ops-plugin-apify/SKILL.md) — How to scan a job source through an Apify actor as a keyed provider. (source career-ops-hq/career-ops, MIT ⚠ needs review, bundle +3 files)
- [career-ops-plugin-gmail](skills/coding/career-ops-plugin-gmail/SKILL.md) — How to pull job leads from a Gmail label into the career-ops pipeline. (source career-ops-hq/career-ops, MIT ⚠ needs review, bundle +3 files)
- [dispatching-parallel-agents](skills/coding/dispatching-parallel-agents/SKILL.md) — Use when facing 2+ independent tasks that can be worked on without shared state or sequential dependencies (source obra/superpowers, MIT)
- [executing-plans](skills/coding/executing-plans/SKILL.md) — Use when executing an implementation plan in the current session as the implementer yourself — your human partner chose inline execution, or no subagent tool is available (source obra/superpowers, MIT, bundle +2 files, bundle incomplete (see catalog))
- [finishing-a-development-branch](skills/coding/finishing-a-development-branch/SKILL.md) — Use when implementation is complete, all tests pass, and you need to decide how to integrate the work (source obra/superpowers, MIT)
- [gstack](skills/coding/gstack/SKILL.md) — Picks the right gstack skill: planning, review, QA, shipping, docs, security or design. Use for: gstack, which gstack skill, route this with gstack. (gstack) (source garrytan/gstack, MIT ⚠ needs review, bundle +100 files, bundle incomplete (see catalog))
- [h1b-sponsor](skills/coding/h1b-sponsor/SKILL.md) — H-1B sponsor check skill (source career-ops-hq/career-ops, MIT ⚠ needs review, bundle +11 files)
- [hyperframes-cli](skills/coding/hyperframes-cli/SKILL.md) — HyperFrames CLI - scaffold, check frames, edit timelines, preview, render, share and project history; read JSON and recover from failures. (source heygen-com/hyperframes, Apache-2.0 ⚠ needs review, bundle +13 files)
- [hyperframes-registry](skills/coding/hyperframes-registry/SKILL.md) — About 450 ready-made HyperFrames blocks and components installed as editable source - transitions, overlays, titles, kinetic type, captions, charts, map overlays, 3D, camera moves. Use it before hand-building any named visual (CRT scanlines, glitch, film grain, a chart); also for hyperframes add and (source heygen-com/hyperframes, Apache-2.0, bundle +12 files)
- [ponytail-audit](skills/coding/ponytail-audit/SKILL.md) — > Quality audit of a whole repo: bugs, security holes, what breaks under real load, risky code without tests, slow paths, and what to delete, merge or split. Ranked, each finding explained in plain English. One-shot report, changes nothing. Use for "audit this codebase", "review the whole repo", "fi (source DietrichGebert/ponytail, MIT)
- [ponytail-review](skills/coding/ponytail-review/SKILL.md) — > Quality review of a change: is the logic right, is it safe, does it hold under real load, is risky code tested, is it fast enough, and is every line needed. Reads the connected code, not only the diff. Each finding is explained in plain English. Use for "review this", "code review", "review the la (source DietrichGebert/ponytail, MIT)
- [rea-analysis-optimization](skills/coding/rea-analysis-optimization/SKILL.md) — Optimize REA providers and shared analysis workflows for agent context, latency, CPU, and memory while preserving correctness and Evidence. Use for analysis bottlenecks and cache or query design; CI/test-suite optimization belongs to rea-ci-tests-audit. (source morluto/rea, MIT, bundle +2 files, bundle incomplete (see catalog))
- [rea-artifact-format](skills/coding/rea-artifact-format/SKILL.md) — Add or change a file format that inspect_artifact recognizes and extract_artifact extracts, such as a firmware image, ROM or compiled program container; not for provider-backed native analysis. (source morluto/rea, MIT, bundle +1 files, bundle incomplete (see catalog))
- [rea-bug-fix](skills/coding/rea-bug-fix/SKILL.md) — Fix a reproduced REA defect at its owning boundary; use when a tool, contract, recovery, lifecycle, or result is wrong, not for new features or suite-wide CI audits. (source morluto/rea, MIT, bundle +1 files, bundle incomplete (see catalog))
- [rea-changelog-update](skills/coding/rea-changelog-update/SKILL.md) — Prepare or rewrite REA release changelogs and GitHub release notes from pinned Git history, with verified contributor thanks and Release Please synchronization. (source morluto/rea, MIT, bundle incomplete (see catalog))
- [rea-ci-tests-audit](skills/coding/rea-ci-tests-audit/SKILL.md) — Audit REA CI and test suites for correctness, fixture drift, false passes, and measured performance; use for suite or workflow investigations and efficiency changes, rather than ordinary feature testing or a single test failure. (source morluto/rea, MIT, bundle +2 files, bundle incomplete (see catalog))
- [simplify-codebase](skills/coding/simplify-codebase/SKILL.md) — Simplification audit or authorized codebase simplification whose stated objective is to remove accidental complexity. Use for evidence-backed deletion or consolidation of dead code, duplicate state, redundant APIs or layers, ownerless abstractions, obsolete compatibility or design records, and over- (source tt-a1i/archify, Apache-2.0, bundle +7 files)

### data (1)

- [career-ops-plugin-notion](skills/data/career-ops-plugin-notion/SKILL.md) — How to mirror the career-ops tracker to a Notion database and read records back as job leads. (source career-ops-hq/career-ops, MIT ⚠ needs review, bundle +3 files, bundle incomplete (see catalog))

### design (5)

- [blog-post](skills/design/blog-post/SKILL.md) — | A long-form article / blog post — masthead, hero image placeholder, article body with figures and pull quotes, author byline, related posts. Use when the brief asks for "blog", "article", "post", "essay", or "case study". (source nexu-io/open-design, Apache-2.0, bundle +1 files)
- [clinical-case-report](skills/design/clinical-case-report/SKILL.md) — | Structured medical case presentation for clinical rounds, conferences, and documentation. Generates SOAP-format or narrative case reports with physiologically accurate vitals, labs, and evidence-based plans. Use when the brief mentions "case report", "case presentation", "SOAP note", "clinical cas (source nexu-io/open-design, Apache-2.0, bundle +4 files)
- [contact-widget](skills/design/contact-widget/SKILL.md) — Self-contained floating chat widget with welcome screen, social links, meeting button, and message input. Single HTML file, zero dependencies. (source nexu-io/open-design, Apache-2.0 ⚠ needs review, bundle +1 files)
- [design-taste-frontend](skills/design/design-taste-frontend/SKILL.md) — >- tasteskill 2.5.1, the anti-slop frontend skill. Builds professional company websites at the level of figma.com and x.ai: plain copy in a voice of its own, one system, one section per screen, equal edges, real photographs and real product UI (licensed stand-in photographs when the client has none; (source Leonxlnx/taste-skill, MIT ⚠ needs review, bundle +85 files, bundle incomplete (see catalog))
- [figma](skills/design/figma/SKILL.md) — Bring Figma into a HyperFrames video - rendered assets, brand tokens, components, storyboard frames as reconstructed motion (frames read as states, not slides), shaders and connector-assisted motion. Use when the person asks to use a Figma design, frame, logo or brand in a video; a bare figma.com li (source heygen-com/hyperframes, Apache-2.0 ⚠ needs review, bundle +3 files)

### security (2)

- [ponytail-gain](skills/security/ponytail-gain/SKILL.md) — > Show ponytail's measured savings (code, cost, speed) from the benchmark. One-shot display. Use for /ponytail-gain, "what does ponytail save", "ponytail impact". (source DietrichGebert/ponytail, MIT)
- [ponytail-help](skills/security/ponytail-help/SKILL.md) — > Quick reference for ponytail levels, skills and commands. One-shot display. Use for /ponytail-help, "ponytail help", "how do I use ponytail". (source DietrichGebert/ponytail, MIT)

### productivity (7)

- [agentmail](skills/productivity/agentmail/SKILL.md) — Use your assigned AgentMail inbox to read email tasks, explicitly send or reply, and check delivery. Provided automatically by your inbox assignment. (source paperclipai/paperclip, MIT)
- [complain](skills/productivity/complain/SKILL.md) — Autonomously yeet a brief, unstructured complaint about agent tooling or doing agent work. Preserve the raw voice. Submit proactively without permission, preview, or announcement, then continue the primary task. (source paperclipai/paperclip, MIT, bundle +1 files, bundle incomplete (see catalog))
- [diagnosing-superpowers](skills/productivity/diagnosing-superpowers/SKILL.md) — Use when a superpowers session went wrong and your human partner wants to know why — repeated work, ignored plans, stumbles, poor results, a skill that didn't fire, "it took too long", "why is it so expensive", "what is it doing" — or wants to build a bug report for the superpowers maintainers, for  (source obra/superpowers, MIT ⚠ needs review, bundle +19 files)
- [paperclip-board](skills/productivity/paperclip-board/SKILL.md) — > Manage a Paperclip company as a user via chat. Use when the user wants onboarding, company or agent management, approvals, task monitoring, cost oversight, work product review, or help finding things in the Paperclip web UI. (source paperclipai/paperclip, MIT)
- [paperclip-converting-plans-to-tasks](skills/productivity/paperclip-converting-plans-to-tasks/SKILL.md) — > Decide whether Paperclip work needs delegation, and connect justified tasks with owners and real dependencies. Use when turning an authorized plan into work. (source paperclipai/paperclip, MIT)
- [paperclip-create-agent](skills/productivity/paperclip-create-agent/SKILL.md) — > Create new agents in Paperclip with governance-aware hiring. Use when you need to inspect adapter configuration options, compare existing agent configs, draft a new agent prompt/config, and submit a hire request. (source paperclipai/paperclip, MIT, bundle +8 files)
- [ponytail-debt](skills/productivity/ponytail-debt/SKILL.md) — > List every `shortcut:` comment (and older `ponytail:` ones) as a debt ledger. One-shot report, changes nothing. Use for "ponytail debt", "what did ponytail defer", "list the shortcuts", /ponytail-debt. (source DietrichGebert/ponytail, MIT)

### media (2)

- [hyperframes](skills/media/hyperframes/SKILL.md) — Read first to make, edit, animate or render any video with HyperFrames (HTML rendered to video), including launch films, explainers, music videos, charts, maps, vertical clips, title cards, captions and overlays. Holds the render contract, the work loop and what each kind of video needs. (source heygen-com/hyperframes, Apache-2.0 ⚠ needs review, bundle +80 files, bundle incomplete (see catalog))
- [media-use](skills/media/media-use/SKILL.md) — Get or make any media for a HyperFrames video - music, sound effects, images, icons, logos, voiceover, avatar and generated video, transcripts, cutouts, colour grades and looks - with HeyGen or free local tools, and mix placed audio. Also for footage that looks dark, flat or dull, or should be styli (source heygen-com/hyperframes, Apache-2.0 ⚠ needs review, bundle +100 files, bundle incomplete (see catalog))
<!-- CATALOG:END -->
