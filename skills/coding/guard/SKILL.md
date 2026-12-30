---
name: "guard"
description: "Full safety mode: destructive command warnings + directory-scoped edits. Use for: full safety mode, guard against mistakes. (gstack)"
category: coding
license: "MIT"
source_repo: "garrytan/gstack"
source_url: "https://github.com/garrytan/gstack/blob/main/guard/SKILL.md"
source_path: "guard/SKILL.md"
collected_at: "2026-12-30T07:54:27.483Z"
raw_sha256: "06d4671271f02bdc8291f526fcc063df239fdde9e8fe7606274edd7523826e62"
curated_by: rules-v1
safety_flags: []
---
<!-- AUTO-GENERATED from SKILL.md.tmpl — do not edit directly -->
<!-- Regenerate: bun run gen:skill-docs -->

# /guard — Full Safety Mode

Activates both destructive command warnings and directory-scoped edit restrictions.
This is the combination of `/careful` + `/freeze` in a single command.

**Dependency note:** This skill references hook scripts from the sibling `/careful`
and `/freeze` skill directories. Both must be installed (they are installed together
by the gstack setup script).

## Setup

Turn on every destructive-command check for this session, in Codex and in
subagents too; pass on what it says if it isn't `CAREFUL_SESSION=on`:
```bash
bash "$HOME/.claude/skills/gstack/careful/bin/careful-session.sh" on
```

Ask the user which directory to restrict edits to. Use AskUserQuestion:

- Question: "Guard mode: which directory should edits be restricted to? Destructive command warnings are now on. Files outside the chosen path will be blocked from editing."
- Text input (not multiple choice) — the user types a path.

Once the user provides a directory path:

Set the user-selected boundary with the shared writer, which resolves a physical absolute path and serializes replacement with investigation cleanup:
```bash
bash "$HOME/.claude/skills/gstack/freeze/bin/freeze-state.sh" set "<user-provided-path>"
```

On helper failure, do not claim the boundary is active. Preserve the state and report recovery; never bypass the shared writer with a direct write or deletion.

Tell the user:
- "**Guard mode active.** Two protections are now running:"
- "1. **Destructive command guard** — rm -rf, SQL DELETE and DROP TABLE, force-push, etc. warn before executing (overridable); catastrophic shapes (recursive delete of /, ~ or a system folder, force-push to main or the default branch, wiping a disk) are hard-denied"
- "2. **Edit boundary** — file edits restricted to `<path>/`. Edits outside this directory are blocked."
- "To remove the persistent edit boundary, run `/unfreeze`. Ending the session stops its hooks but does not delete that boundary."
- Who the edit boundary restricts: this session only when the helper printed `FREEZE_SCOPE=session`, every session without its own when it printed `shared`. Pass on any `FREEZE_NOTE`.

## What's protected

See `/careful` for the full list of destructive command patterns and safe exceptions.
Its SQL rule applies here too: get a yes before any SQL that deletes rows, with
or without a `WHERE`, through any tool. The hook never sees database or MCP tools,
or SQL in a file.
See `/freeze` for how edit boundary enforcement works.

---

Source: [garrytan/gstack](https://github.com/garrytan/gstack/blob/main/guard/SKILL.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
