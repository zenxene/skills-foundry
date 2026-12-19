---
name: "time-fetcher"
description: "Instructions for fetching current Dubai time via bash command"
category: coding
license: "MIT"
source_repo: "shanraisshan/claude-code-best-practice"
source_url: "https://github.com/shanraisshan/claude-code-best-practice/blob/main/agent-teams/.claude/skills/time-fetcher/SKILL.md"
source_path: "agent-teams/.claude/skills/time-fetcher/SKILL.md"
collected_at: "2026-12-19T06:11:45.448Z"
raw_sha256: "ebb2b8cbd17d976ff7e4768d03b055adf67aaa9c1b5fb2467e4584ffaeb44cac"
curated_by: rules-v1
safety_flags: []
---
## Dubai Time Fetcher

### Command

```bash
TZ='Asia/Dubai' date '+%Y-%m-%d %H:%M:%S %Z'
```

### Expected Output Format

`YYYY-MM-DD HH:MM:SS +04` (Gulf Standard Time)

### Timezone Details

- Timezone: Asia/Dubai
- Offset: UTC+4
- Abbreviation: GST (Gulf Standard Time)
- Dubai does not observe daylight saving time

### Return Format

Provide the following fields:
- `time`: Just the time portion (HH:MM:SS)
- `timezone`: "GST (UTC+4)"
- `formatted`: The full output string from the command

---

Source: [shanraisshan/claude-code-best-practice](https://github.com/shanraisshan/claude-code-best-practice/blob/main/agent-teams/.claude/skills/time-fetcher/SKILL.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
