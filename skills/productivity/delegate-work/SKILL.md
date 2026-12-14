---
name: "delegate-work"
description: "Delegate user-requested work to an existing Paperclip agent, with a durable task reference and clear execution expectations."
category: productivity
license: "MIT"
source_repo: "paperclipai/paperclip"
source_url: "https://github.com/paperclipai/paperclip/blob/master/integrations/assistant-plugins/shared/skills/delegate-work/SKILL.md"
source_path: "integrations/assistant-plugins/shared/skills/delegate-work/SKILL.md"
collected_at: "2026-12-14T15:39:19.267Z"
raw_sha256: "e5a11b8e1d9e6f67bcfa71b3cc1b667fefeda90bb857a16054bb8abc04b9dcb1"
curated_by: rules-v1
safety_flags: []
---
Identify the connected person and company with `paperclip_connection`. List agents and, if relevant, projects. Select the agent suited to the requested outcome. Resolve ambiguity about team, scope or assignee with the user before creating work. Report paused or unavailable agents; do not promise they will run.

Prepare a task with the objective, relevant user-provided context, constraints and expected deliverable. Explain that delegation can start autonomous agent work using the team's separately configured execution capacity and budget. The user's request to delegate is sufficient authorization when its scope is clear.

Create one UUID requestId for the intended task, then call `paperclip_create_task`. Reuse that UUID and identical arguments if the same call must be retried. After an unknown outcome or disconnected call, inspect tasks before doing anything else. Never switch to a new requestId to force the action through.

Return the durable task ID and link. Distinguish submitted, running, blocked and completed states based on returned evidence. The task can continue after this conversation closes. Retrieve progress with `paperclip_read_task`; do not poll continuously. Direct setup and approval decisions to Paperclip's UI. Installing the plugin does not create teams or supply model credentials.

---

Source: [paperclipai/paperclip](https://github.com/paperclipai/paperclip/blob/master/integrations/assistant-plugins/shared/skills/delegate-work/SKILL.md) · license MIT · Curated by skills-foundry rules (unified frontmatter/classification); body unchanged.
