---
name: housekeeping-stories
description: Create a parent User Story in a sprint (or reuse an existing one) and a "Housekeeping:" child story under it for each housekeeping item, with optional PR links, in Azure DevOps. Use when the user wants housekeeping, cleanup or chore work tracked as stories under one parent in a sprint.
---

Turns a list of housekeeping items into Azure DevOps stories: one parent, one child per item.

## 1. Build the plan

Write the plan as JSON. Ask only for what the request leaves out: the sprint number and the items.

```json
{
  "sprint": 9,
  "parent": { "title": "v3 cleanup", "feature": 3914 },
  "tags": ["api-v3"],
  "items": [
    { "title": "outbox improvements", "prs": [666], "description": "<p>Optional HTML.</p>" }
  ]
}
```

- `parent` is `{ "id": 4193 }` to put the items under an existing story, or `{ "title", "description"?, "feature"? }` to create one. `feature` is the new parent's own parent.
- Each child gets the `Housekeeping: ` title prefix (unless it already has one), the `housekeeping` tag plus `tags`, the sprint, and is assigned to the user in `config.json`.
- `prs` are linked to that child, never to the parent.
- Descriptions are HTML. No em or en dashes.

## 2. Dry run, confirm, create

```
node ~/.claude-p/skills/housekeeping-stories/create.ts --dry-run < plan.json
```

Show the user the parent and child titles from the output and confirm. Then run it again without `--dry-run`. It prints the ids it created.

Uses the cached `az devops login` (see the azure-devops-cli-auth memory). The script stops on the first failed `az` call; check what it created before re-running, so nothing is created twice.
