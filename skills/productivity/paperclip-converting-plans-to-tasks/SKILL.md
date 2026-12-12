---
name: "paperclip-converting-plans-to-tasks"
description: "> Decide whether Paperclip work needs delegation, and connect justified tasks with owners and real dependencies. Use when turning an authorized plan into work."
category: productivity
license: "MIT"
source_repo: "paperclipai/paperclip"
source_url: "https://github.com/paperclipai/paperclip/blob/master/skills/paperclip-converting-plans-to-tasks/SKILL.md"
source_path: "skills/paperclip-converting-plans-to-tasks/SKILL.md"
collected_at: "2026-12-12T10:24:42.852Z"
raw_sha256: "a58770b215d802d3810252c4ecf2020d29ac1d93fb2415694003281e15db76be"
curated_by: rules-v1
safety_flags: []
---
# Plans to tasks

Keep small, cohesive work on its current ordinary task with one end-to-end owner.
A plan's steps, files, and phases do not each need a task.

Create a separate task only for a useful boundary: another owner or permission,
independent parallel output, a real prerequisite, independent review, or substantial
follow-up that needs its own lifecycle. Check the available agents before assigning.
Give each delegate enough context and a clear deliverable to work independently.
People read these descriptions: reference other tasks and documents with identifier links (for example `[BRA-2](/BRA/issues/BRA-2#document-plan)`), never raw UUIDs.

Set real dependencies through `blockedByIssueIds` (or the native dependency tool).
Parent/child nesting and prose do not delay execution. Independent work can start
now; dependent work must wait for its prerequisite. Verify the saved relationships.

Reviewers publish findings on their own review task and complete it, including an
adverse verdict. Make its description self-contained. Connect the verdict to the
owner who must act on it; do not require writes to the parent.

Honor existing authorization and approval boundaries. Use Paperclip's planning
mechanics when approval is required; decomposition does not create new approval gates.

---

Source: [paperclipai/paperclip](https://github.com/paperclipai/paperclip/blob/master/skills/paperclip-converting-plans-to-tasks/SKILL.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
