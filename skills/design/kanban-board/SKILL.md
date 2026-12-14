---
name: "kanban-board"
description: "| Kanban / task board with columns (To do / In progress / In review / Done), draggable-looking cards, assignee avatars, swimlanes, and a top filter bar. Use when the brief mentions \"kanban\", \"task board\", \"sprint board\", \"trello\", \"看板\"."
category: design
license: "Apache-2.0"
source_repo: "nexu-io/open-design"
source_url: "https://github.com/nexu-io/open-design/blob/main/design-templates/kanban-board/SKILL.md"
source_path: "design-templates/kanban-board/SKILL.md"
collected_at: "2026-12-14T15:39:19.267Z"
raw_sha256: "e16c5a931c651d4ea1371dfba9c88dc13ffe7fb1d746402ba7a890705ff505e5"
curated_by: rules-v1
safety_flags: []
---
# Kanban Board Skill

Produce a single-screen kanban board.

## Workflow

1. Read the active DESIGN.md.
2. Identify squad name, sprint number, columns, and member roster from the brief.
3. Layout:
   - Top bar: project crumb, sprint chip, filter row (members, labels, status), search.
   - 4 columns: Backlog, In progress, In review, Done. Each column has a count chip and an "+ add" affordance.
   - 3–6 cards per column. Each card: tag chip, title, assignee avatar, point estimate, progress (if applicable).
   - Sidebar (collapsible feel): "Sprint pulse" with progress bar, top assignees, blocked-tickets callout.
4. One inline `<style>`, semantic HTML.

## Output contract

```
<artifact identifier="kanban-board" type="text/html" title="Sprint Board">
<!doctype html>...</artifact>
```

---

Source: [nexu-io/open-design](https://github.com/nexu-io/open-design/blob/main/design-templates/kanban-board/SKILL.md) · license Apache-2.0 · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
