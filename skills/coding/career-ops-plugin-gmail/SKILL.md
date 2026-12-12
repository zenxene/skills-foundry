---
name: "career-ops-plugin-gmail"
description: "How to pull job leads from a Gmail label into the career-ops pipeline."
category: coding
license: "MIT"
source_repo: "career-ops-hq/career-ops"
source_url: "https://github.com/career-ops-hq/career-ops/blob/main/plugins/gmail/skill.md"
source_path: "plugins/gmail/skill.md"
collected_at: "2026-12-12T10:24:42.852Z"
raw_sha256: "c2cf57219638df1b923863a95c65eb9bd809180ec66f790963bf3feb78f232da"
curated_by: rules-v1
safety_flags: ["medium:dangerous-command","medium:credential-access","medium:credential-access","low:external-request","low:external-request","low:external-request"]
---
> Safety flags (automated scan; review manually before use): medium dynamic code execution (eval/exec) (_helpers.mjs); medium touches credential file paths (index.mjs); medium touches credential file paths (SKILL.md)

# gmail plugin

Reads a Gmail label, extracts clean job URLs from authentic (DMARC-passing)
emails, and returns them as leads. The engine writes them to the pipeline.

## Command

- `node plugins.mjs run gmail` — ingest new leads from the configured label.

## Setup

Put `GMAIL_CLIENT_ID` + `GMAIL_CLIENT_SECRET` + `GMAIL_REFRESH_TOKEN` in `.env`
(an OAuth Desktop client + a refresh token from the consent flow). Configure the
label + lookback in `config/plugins.yml`:

```yaml
plugins:
  gmail: { enabled: true, label: "Job Leads", days_back: 7 }
```

## Data it produces

`Job[]` ({ title, url, company, location }) — the engine de-dups against the
pipeline and appends new ones. It maintains its own processed-message cursor in
`data/gmail-state.json`, under your data root, to avoid re-reading the same
emails.

---

Source: [career-ops-hq/career-ops](https://github.com/career-ops-hq/career-ops/blob/main/plugins/gmail/skill.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
