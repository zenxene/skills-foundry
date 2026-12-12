---
name: "archify-review"
description: "Review Archify issues, PRs, or code through value, cost, and impact to support evidence-based maintenance decisions. Use for issue triage, change reviews, and code quality assessments."
category: coding
license: "Apache-2.0"
source_repo: "tt-a1i/archify"
source_url: "https://github.com/tt-a1i/archify/blob/main/.agents/skills/archify-review/SKILL.md"
source_path: ".agents/skills/archify-review/SKILL.md"
collected_at: "2026-12-12T10:24:42.852Z"
raw_sha256: "8fee3d26c1f3d412cd1b59a7a707399f9824d4496a365efe7678f954e32ab291"
curated_by: rules-v1
safety_flags: []
---
# Archify Review

Judge whether a problem is worth addressing and an approach is worth maintaining over time.

- **Value**: Identify the real problem, who benefits, how often it occurs, its consequences, and whether it is worth addressing now.
- **Cost**: Consider implementation and verification effort, along with the future cost of understanding, changing, and maintaining the code. Prefer existing capabilities and keep the solution proportional to the problem.
- **Impact**: Identify affected behavior and modules, consequences for users and future development, and whether the change improves maintainability or adds coupling and constraints.

Consider maintainability, complexity, compatibility, performance, and other relevant concerns within these three dimensions, according to the specific problem.

Ground judgments in evidence: verify the target revision and relevant facts, distinguish direct verification from existing evidence and assumptions, and choose checks that resolve the key uncertainties.

Explain whether the work is worthwhile, the approach's cost and impact, any better alternatives, and unresolved questions that matter to the decision. Give reasons and scale the detail to the importance of each concern.

Start repository PR reviews with the [readiness gate](../../../REVIEWING.md#check-readiness-before-detailed-review) before detailed investigation or delegation. Continue with the impact-based review and visual comparison procedure in [REVIEWING.md](../../../REVIEWING.md); contribution requirements live in [CONTRIBUTING.md](../../../CONTRIBUTING.md).

---

Source: [tt-a1i/archify](https://github.com/tt-a1i/archify/blob/main/.agents/skills/archify-review/SKILL.md) · license Apache-2.0 · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
