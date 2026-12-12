---
name: "career-ops-plugin-notion"
description: "How to mirror the career-ops tracker to a Notion database and read records back as job leads."
category: data
license: "MIT"
source_repo: "career-ops-hq/career-ops"
source_url: "https://github.com/career-ops-hq/career-ops/blob/main/plugins/notion/skill.md"
source_path: "plugins/notion/skill.md"
collected_at: "2026-12-12T10:24:42.852Z"
raw_sha256: "e55045b4a64b92b700289eb4564641773a78abf7add2957b318da4b8246c5c33"
curated_by: rules-v1
safety_flags: ["medium:credential-access","medium:credential-access","medium:credential-access","low:external-request","low:external-request"]
---
> Safety flags (automated scan; review manually before use): medium touches credential file paths (_notion.mjs); medium touches credential file paths (index.mjs); medium touches credential file paths (SKILL.md)

# notion plugin

Mirrors your application tracker to a Notion database (export) and reads records
back into the pipeline (search). `data/applications.md` stays the source of
truth — Notion is an additive mirror.

## Commands

- `node plugins.mjs run notion export` — push each tracker row (company / role /
  status / score) to the "Applications" database under your Career Ops page.
  Add `--dry-run` to preview without writing.
- `node plugins.mjs run notion search "<query>"` — return Notion records that
  carry a job URL, matching the query, and append them to the pipeline.

## Setup

A "Career Ops" parent page in Notion containing an "Applications" database with
Company / Role / Status / Score / URL properties, shared with your internal
integration. Put `NOTION_ACCESS_TOKEN` + `NOTION_PARENT_PAGE_ID` in `.env`.
Step-by-step setup: `docs/NOTION_SETUP.md`.

## Data it produces

`search` returns `Job[]` ({ title, url, company, location }) for records that
have a job URL; the engine writes them to the pipeline. `export` returns
{ pushed: N } — it never writes local files.

---

Source: [career-ops-hq/career-ops](https://github.com/career-ops-hq/career-ops/blob/main/plugins/notion/skill.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
