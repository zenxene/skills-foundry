---
name: "unfreeze"
description: "Clear the freeze boundary set by /freeze, allowing edits to all directories again. Use for: unfreeze edits, unlock all directories. (gstack)"
category: coding
license: "MIT"
source_repo: "garrytan/gstack"
source_url: "https://github.com/garrytan/gstack/blob/main/unfreeze/SKILL.md"
source_path: "unfreeze/SKILL.md"
collected_at: "2026-12-24T07:26:26.365Z"
raw_sha256: "db6b36886a1ec59524271d011ddc536cff9fd64ddd6ef7ac657ab2dea3e3c4e0"
curated_by: rules-v1
safety_flags: []
---
<!-- AUTO-GENERATED from SKILL.md.tmpl — do not edit directly -->
<!-- Regenerate: bun run gen:skill-docs -->

# /unfreeze — Clear Freeze Boundary

Remove the edit restriction that applies to this session: its own `/freeze`
boundary, or the shared one when it has none. Other sessions keep theirs.

## Clear the boundary

```bash
bash "$HOME/.claude/skills/gstack/freeze/bin/freeze-state.sh" clear
```

This is explicit user-requested removal, not investigation cleanup. The shared writer serializes it with acquisition, replacement and owner-checked release. On `FREEZE_BUSY` or unexpected state, leave everything untouched and report recovery; never delete state or a possibly active mutation lock directly.

Tell the user the result, including any `FREEZE_NOTE`: a shared boundary may still
apply after this session's own is gone. The `/freeze` hooks stay registered for the
session and allow everything once no boundary applies to it. To re-freeze, run
`/freeze` again.

---

Source: [garrytan/gstack](https://github.com/garrytan/gstack/blob/main/unfreeze/SKILL.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
