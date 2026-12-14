---
name: "trading-analysis-dashboard-template"
description: "| Professional trading analysis dashboard template (single-file HTML) with light/dark theme switch, dense market panels, chart interactions, demo/live playback, and command palette behavior. Use when users ask for a Wall-Street-style analytics terminal, trading cockpit, or high-tech financial dashbo"
category: design
license: "Apache-2.0"
source_repo: "nexu-io/open-design"
source_url: "https://github.com/nexu-io/open-design/blob/main/design-templates/trading-analysis-dashboard-template/SKILL.md"
source_path: "design-templates/trading-analysis-dashboard-template/SKILL.md"
collected_at: "2026-12-14T15:39:19.267Z"
raw_sha256: "c8aa0da35bd6d860226d74d7dd8c43fd2d46c62427fc7018de3992e9ad19d4d2"
curated_by: rules-v1
safety_flags: ["medium:dangerous-command"]
---
> Safety flags (automated scan; review manually before use): medium dynamic code execution (eval/exec) (assets/template.html)

# Trading Analysis Dashboard Template

Produce a premium, data-dense, Wall-Street style trading dashboard as a self-contained HTML artifact.

## Resource map

```text
trading-analysis-dashboard-template/
├── SKILL.md
├── assets/
│   └── template.html
├── references/
│   └── checklist.md
└── example.html
```

## Workflow

1. Read active `DESIGN.md`, then map typography/color/layout into CSS variables.
2. Copy `assets/template.html` to `index.html`.
3. Personalize headings, instrument names, and numeric labels to the user brief.
4. Preserve interaction fidelity:
   - Light/Dark mode switch
   - Live/Demo mode
   - Chart hover crosshair and tooltip
   - Click-to-focus chart (floating modal style)
   - Keyboard command palette (`/`)
5. Keep output single-file HTML (inline CSS + inline JS, no framework dependency).
6. Keep placeholders honest (`—` or neutral labels) where real numbers are unknown.
7. Validate against `references/checklist.md` before emitting.

## Output contract

One sentence before artifact, then:

```xml
<artifact identifier="trading-analysis-dashboard" type="text/html" title="Trading Analysis Dashboard">
<!doctype html>
<html>...</html>
</artifact>
```

---

Source: [nexu-io/open-design](https://github.com/nexu-io/open-design/blob/main/design-templates/trading-analysis-dashboard-template/SKILL.md) · license Apache-2.0 · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
