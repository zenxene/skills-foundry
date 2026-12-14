---
name: "alpha"
description: "Fixture dispatcher with a mode table and forced-read references."
category: coding
license: "MIT"
source_repo: "garrytan/gstack"
source_url: "https://github.com/garrytan/gstack/blob/main/test/fixtures/context-bill/tree-a/alpha/SKILL.md"
source_path: "test/fixtures/context-bill/tree-a/alpha/SKILL.md"
collected_at: "2026-12-14T15:39:19.267Z"
raw_sha256: "62f83cef9ac668b5b148813ae23b015f8df662a4f9fab194968e1c4a7ea01f86"
curated_by: rules-v1
safety_flags: []
---
# Alpha

## Dispatch protocol

1. Infer the mode from the request.
2. Read `references/CORE.md` and `references/POLICY.md` for every invocation. Read `references/OPTIONAL.md` before public-web work.
3. When the target is a repository, read `references/CORE.md` once before specialist work; it is already billed eagerly.

## Top-level modes

| Mode | Infer when | Candidate internal specialists |
|---|---|---|
| `Discovery` | The idea is fluid. | `references/legacy/office.md` |
| `Full chain` | Everything at once. | `references/legacy/auto.md` |

---

Source: [garrytan/gstack](https://github.com/garrytan/gstack/blob/main/test/fixtures/context-bill/tree-a/alpha/SKILL.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
