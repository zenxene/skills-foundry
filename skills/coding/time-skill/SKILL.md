---
name: "time-skill"
description: "Display the current time in Pakistan Standard Time (PKT, UTC+5). Use when the user asks for the current time, Pakistan time, or PKT."
category: coding
license: "MIT"
source_repo: "shanraisshan/claude-code-best-practice"
source_url: "https://github.com/shanraisshan/claude-code-best-practice/blob/main/.claude/skills/time-skill/SKILL.md"
source_path: ".claude/skills/time-skill/SKILL.md"
collected_at: "2026-12-19T06:11:45.448Z"
raw_sha256: "57ce908855a6c6ecfe22420e966bf863d1cf6b0684e951cb6c4c8bfaf68b2466"
curated_by: rules-v1
safety_flags: []
---
# Time Skill

This skill displays the current date and time in Pakistan Standard Time (PKT).

## Task

Display the current date and time in Pakistan Standard Time (UTC+5).

## Instructions

1. **Get Current Time**: Run the following bash command:
   ```
   TZ='Asia/Karachi' date '+%Y-%m-%d %H:%M:%S %Z'
   ```

2. **Display Result**: Show the time in this format:
   ```
   Current Time in Pakistan (PKT): YYYY-MM-DD HH:MM:SS PKT
   ```

## Requirements

- Always use the `Asia/Karachi` timezone (UTC+5)
- Use 24-hour format
- Include the date alongside the time
- Keep the output concise — no extra commentary

---

Source: [shanraisshan/claude-code-best-practice](https://github.com/shanraisshan/claude-code-best-practice/blob/main/.claude/skills/time-skill/SKILL.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
