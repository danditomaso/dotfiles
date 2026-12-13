---
name: standup
description: Generate a daily standup message for MS Teams from Azure DevOps activity — what I did yesterday, what I'm working on today. Use when the user asks for their standup, standup message, or daily update.
---

Produce a standup message the user can paste into Teams. Gather facts with the
script, write the prose yourself, confirm before copying.

## 1. Collect the facts

```
node ~/.claude/skills/standup/collect.ts
```

Optional: `--date YYYY-MM-DD` (treat that day as "yesterday"), `--today
YYYY-MM-DD` (pretend "now" is that day — for testing), `--project`, `--org`,
`--user`. Defaults come from `config.json` in the skill directory.

It prints one JSON object and nothing else.

Auth comes from the PAT in `~/.ado_pat_standup`: `collect.ts` reads it and
passes it to `az` as `AZURE_DEVOPS_EXT_PAT`. Do not use `az devops login`; the
cached login can't resolve identities and the PR queries fail. Never print or
echo the PAT.

**If it exits with code 3**, it was not able to authenticate. It prints
instructions for creating a PAT and saving it to `~/.ado_pat_standup`. Show those instructions to the
user verbatim and stop — do not try to work around it or query anything else.
PATs expire, so this is a normal path, not a crisis.

## 2. Sort the activity by content, not by date

The JSON covers a **two-day window** on purpose. `ChangedDate` records when a
work item was *touched*, not when the work happened — the user typically moves
tickets the morning after doing the work, so items dated today often belong
under "yesterday".

Decide from the content of each item which half it belongs to. A merged PR is
almost always yesterday's work. A ticket moved to Resolved this morning usually
describes yesterday's work. A comment posted this morning is today's.

## 3. Draft the message

Format:

```
Standup <Month D>

Yesterday:

- <one line per item>

Today:

- <one line per item>

<blockers line>
```

The month is spelled out (`Standup August 20`), no colon after it. Bulleted
lines, not bare prose lines. No name line — the message is posted under the
user's own name.

A line backed by a work item links the item and quotes its title:

```
- Started briefly on [User Story 3715](https://dev.azure.com/.../_workitems/edit/3715): As a teacher or admin I can audit and reconcile a missing score.
- continue [User Story 3715](https://dev.azure.com/.../_workitems/edit/3715): As a teacher or admin I can audit and reconcile a missing score.
```

The link text is `<type> <id>` from the JSON (`User Story 3715`, `Bug 3712`),
the URL is the item's `url`, and everything after the colon is the item's title
verbatim. Everything before the link is your own short lead-in — "Started
briefly on", "continue", "Merged".

A line with no work item behind it is plain prose, no link:

```
- PR reviews for Dan
- Completed work on gradebook modifications/clearly indicating which drills were not excluded
```

Rules:

- **Only facts present in the JSON.** No invented file paths, metrics, test
  counts, or work. A thin day produces a short standup, not a padded one.
- Write the lead-in like the user, not like a changelog. The title after the
  colon is verbatim; the words in front of it are yours.
- Merge related items. A bug and the PR that fixed it are **one** line — link
  the work item, not the PR.
- If a merged line covers tickets you did not link individually, tag it with
  their kind — `(story)`, `(bug)`, `(story, bugs)`.
- Two to four lines per section. Pick what a teammate would care about; drop
  routine bookkeeping.
- **Never paste PR URLs or PR numbers.** Only work items get links.
- **No chasing items.** Work that is merely waiting on someone else's review
  does not belong in "today". Only list work the user is actually doing.
- If `warnings[]` is non-empty, tell the user which section may be incomplete
  (e.g. "review activity may be missing"). Never silently ship a standup with a
  known hole in it.

## 4. Confirm, then copy

Show the draft and ask for corrections. **Ask about blockers** — do not assert
"No blockers." on the user's behalf.

Once they approve, copy it as **rich text** — a plain `pbcopy` of markdown
pastes into Teams literally, showing `[User Story 3715](https://…)` and `- `
instead of a link and a bullet. Write the message as HTML and convert:

```
textutil -stdin -format html -convert rtf -stdout < <file>.html | pbcopy -Prefer rtf
```

The HTML is minimal: `<p>` for the header and the `Yesterday:`/`Today:` lines,
one `<ul>` per section, `<a href="…">` for the work-item links.

Confirm it is on the clipboard.

## Notes

- `prsOpen` is every currently-open PR the user authored, regardless of date.
  Useful for the "today" half, but do not dump the whole list — some have been
  open for weeks. Pick only the ones the user is still actively working on; a PR
  sitting in review is not a standup item.
- `prsReviewed` only contains PRs where the user genuinely commented in the
  window; the raw reviewer list is meaningless because they are a default
  reviewer on nearly every PR.
- See `DESIGN.md` for why each query is shaped the way it is.
