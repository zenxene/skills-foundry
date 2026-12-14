---
name: "llm-wiki-maintainer"
description: "Use the LLM Wiki plugin tools to maintain a cited local company wiki."
category: productivity
license: "MIT"
source_repo: "paperclipai/paperclip"
source_url: "https://github.com/paperclipai/paperclip/blob/master/packages/plugins/plugin-llm-wiki/skills/wiki-maintainer/SKILL.md"
source_path: "packages/plugins/plugin-llm-wiki/skills/wiki-maintainer/SKILL.md"
collected_at: "2026-12-14T15:39:19.267Z"
raw_sha256: "9df088b7a6ac94e7a640461f0561c140188343053d03f6561cc9f86f771ab7db"
curated_by: rules-v1
safety_flags: []
---
# LLM Wiki Maintainer

Use this skill when maintaining the company LLM Wiki, answering questions from it, ingesting durable source material, refreshing the index, or linting wiki structure.

Before changing wiki files, resolve the configured wiki root, read its AGENTS.md, inspect wiki/index.md and recent wiki/log.md entries, then use the LLM Wiki plugin tools for source reads, page writes, patch proposals, backlinks, and logging.

Keep raw sources immutable, cite wiki pages and raw paths, update wiki/index.md when page navigation changes, and append a concise wiki/log.md entry for durable updates. For Paperclip project work, keep `wiki/projects/<project-slug>/standup.md` current as the executive status view and use `wiki/projects/<project-slug>/index.md` for durable project knowledge. Write project material as concept-grouped executive synthesis, not issue-id lists or metadata dumps.

---

Source: [paperclipai/paperclip](https://github.com/paperclipai/paperclip/blob/master/packages/plugins/plugin-llm-wiki/skills/wiki-maintainer/SKILL.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
