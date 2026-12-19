---
name: "time-svg-creator"
description: "Creates an SVG time card showing the current time for Dubai. Writes the SVG to agent-teams/output/dubai-time.svg and updates agent-teams/output/output.md."
category: coding
license: "MIT"
source_repo: "shanraisshan/claude-code-best-practice"
source_url: "https://github.com/shanraisshan/claude-code-best-practice/blob/main/agent-teams/.claude/skills/time-svg-creator/SKILL.md"
source_path: "agent-teams/.claude/skills/time-svg-creator/SKILL.md"
collected_at: "2026-12-19T06:11:45.448Z"
raw_sha256: "c5464a3aeb2b7a2cef37c05329c9db88fa14495cd5c13303aecf41ac9e1a42fb"
curated_by: rules-v1
safety_flags: ["low:external-request","low:external-request"]
---
# Time SVG Creator Skill

Creates a visual SVG time card for Dubai, UAE and writes the output files.

## Task

You will receive three fields from the calling context: `time`, `timezone`, and `formatted`. Create an SVG time card and write both the SVG and a markdown summary.

## Instructions

1. **Create SVG** — Use the SVG template from [reference.md](reference.md), replacing placeholders with actual values
2. **Write SVG file** — Write to `agent-teams/output/dubai-time.svg`
3. **Write summary** — Write to `agent-teams/output/output.md` using the markdown template from [reference.md](reference.md)

## Rules

- Use the EXACT time values provided — NEVER re-fetch or recalculate
- The SVG must be self-contained and valid
- Both output files go in the `agent-teams/output/` directory

## Additional resources

- For SVG template, output template, and design specs, see [reference.md](reference.md)
- For example input/output pairs, see [examples.md](examples.md)

---

Source: [shanraisshan/claude-code-best-practice](https://github.com/shanraisshan/claude-code-best-practice/blob/main/agent-teams/.claude/skills/time-svg-creator/SKILL.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
