# standup skill — design

Generates a Microsoft Teams standup message ("what I did yesterday" / "what I'm
working on today") from Azure DevOps activity.

Written 2026-08-12. Every mechanic below was verified against live ADO data
before being written down — see "Verified findings".

## Shape

Standalone and self-contained. Two files plus config:

```
~/.claude/skills/standup/
  SKILL.md      # drives the run: synthesis, confirmation, formatting
  collect.ts    # the only code; node runs it directly (no build, no deps)
  config.json   # org, project, user — created on first run
  DESIGN.md     # this file
```

The split is deliberate: `collect.ts` produces **facts only** (JSON), and
`SKILL.md` produces **prose**. No template can turn a work-item title into
"Continued work on ensuring students don't lose drill history if they
reconnect/refresh their browser" — that needs judgement. But the ADO querying is
fiddly and order-dependent, so it is frozen in code and independently runnable:

```
node collect.ts --date 2026-08-11
```

When a message looks wrong, read the JSON.

## Data collection

All `az` calls pass `--org` and `--project` **explicitly**. Configure-defaults
are not reliable across shells (observed: a shell resolving the project to `som`
when the configured default was `Drills App`).

### Auth

The PAT lives in `~/.ado_pat_standup` (mode 600). `collect.ts` reads it and sets
`AZURE_DEVOPS_EXT_PAT` for the `az` calls it spawns, unless that variable is
already set. The cached `az devops login` is not used: with it the identity
lookup behind the PR queries fails with "requires user authentication". PAT scopes needed: **Work Items
(Read)**, **Code (Read)**, **Pull Request Threads (Read)**. Nothing needs write.

`collect.ts` runs a cheap preflight (`az devops project list`) before any real
query. On failure it exits with code 3 and prints the token URL, the scopes, and
where to save the token — one clear message instead of four confusing query failures.
Detection keys off `TF400813`, `401`, and the CLI's own "you need to run the
login command".

### Identity

Not auto-discoverable. `@me` does not resolve for `--creator`, and the
`profile` / `connectionData` areas are not exposed by `az devops invoke` on this
org. So the user's email lives in `config.json`.

WIQL uses `@Me` (resolved from the token); PR filters use the configured email.

### The window is two days, not one

`[System.ChangedDate]` records when the ticket was *touched*, not when the work
happened. Verified: a strict Aug 11 window returned 2 work items, while the two
items the user's own standup led with (#3753, #3709) showed as changed Aug 12,
because that is when they were moved.

So `collect.ts` returns a **two-day window** (yesterday 00:00 → tomorrow 00:00)
and `SKILL.md` sorts activity into yesterday/today **by content, not timestamp**.

"Yesterday" means the previous *working* day: on a Monday that is Friday, and
the window sweeps the weekend so nothing is lost.

### Three queries, independent

Each runs on its own. A failure lands in `warnings[]`; the others still return.
Never all-or-nothing — a degraded standup beats no standup, and the user is told
which part is incomplete.

1. **Work items** — WIQL `[System.ChangedBy] = @Me` in the window, any state
   (not just Closed: "continued work on…" matters). The WIQL response carries
   ids only, so each item is fetched for type/state/title.

2. **PRs authored** — `az repos pr list --creator <email> --status all`,
   filtered to created/closed inside the window.

3. **PRs reviewed** — the reviewer list alone is worthless: the user is a
   default reviewer on **all 100** returned PRs, including their own. Real
   review activity is only found by fetching comment threads and matching
   author + date:

   ```
   az devops invoke --area git --resource pullRequestThreads \
     --route-parameters project=<proj> repositoryId=<repo> pullRequestId=<id>
   ```

   Candidates are capped (PRs not authored by the user, touched recently) so
   this stays a handful of calls. System-generated comments have **null
   content** — must be guarded, and `commentType == "system"` skipped.

### URLs

Both are **constructed**; neither can be read off the payload:

- PR: `<org>/<project-urlencoded>/_git/<repo>/pullrequest/<id>`.
  `az repos pr list` omits `repository.webUrl` (only `pr show` returns it), so
  reading it produced bare `/pullrequest/<id>` links.
- Work item: `<org>/<project-urlencoded>/_workitems/edit/<id>`.
  Work items have no `_links.html`.

Work-item URLs are printed in the standup as markdown links; PR URLs are
carried in the JSON but never printed (see *Message format*).

## Output

`collect.ts` prints one object:

```jsonc
{
  "yesterday": "2026-08-11",
  "today": "2026-08-12",
  "org": "...", "project": "...", "user": "...",
  "workItems":   [{ id, type, state, title, changedDate, url }],
  "prsAuthored": [{ id, repo, title, status, createdAt, closedAt, url }],
  "prsReviewed": [{ id, repo, title, author, url, comments: [{ date, text }] }],
  "warnings":    ["..."]
}
```

## The run (SKILL.md)

1. Run `collect.ts`. On exit code 3, show the PAT setup instructions and stop.
2. Sort activity into yesterday/today by content.
3. Draft in the user's format and voice, using **only** facts in the JSON — no
   invented file paths, metrics, or work.
4. Show the draft. Ask for corrections. Ask about blockers rather than
   asserting "No blockers."
5. On approval, write the message as HTML and put it on the clipboard as RTF.
6. Surface any `warnings[]` — e.g. "review activity may be missing" — never
   silently produce a standup with a hole in it.

## Message format

```
Standup <Month D>

Yesterday:

- <one line per item>

Today:

- <one line per item>

<blockers line>
```

Matched to the format the user's team already posts in Teams (2026-08-20):
spelled-out month with no colon, `Yesterday:`/`Today:` headings, bulleted
lines, no name line.

Work items are **hyperlinked**: `[<type> <id>](<url>): <title verbatim>`,
preceded by a short lead-in of the writer's own words ("Started briefly on",
"continue"). PRs are never linked and never numbered — only work items carry
links. Lines with no ticket behind them stay plain prose; a merged line
covering tickets that were not individually linked keeps a kind tag —
`(story)`, `(bug)`.

Delivery is a **rich-text clipboard**, not `pbcopy` of markdown: Teams converts
markdown as you type, not on paste, so a plain-text paste lands literal
(`[User Story 3715](https://…)`) and the bullets break too. The message is
written as HTML and put on the clipboard via
`textutil -stdin -format html -convert rtf -stdout | pbcopy -Prefer rtf`.

History: links on IDs (`([app !229](url))`) were dropped 2026-08-20 at the
user's request, then reinstated the same day in this work-item-only shape after
the user shared the team's actual format.

## Verified findings (2026-08-12)

Confirmed against live data, not assumed:

- The PAT is read from `~/.ado_pat_standup` inside `collect.ts`, so no command
  line carries the secret. The cached `az devops login` stopped resolving
  identities (2026-10-15), which broke every PR query.
- `az boards query` WIQL with `@Me` + `ChangedDate` works; returns ids only.
- `az repos pr list --creator <email>` works; `@me` does **not** resolve.
- `--reviewer` returns everything (default reviewer) — thread check required.
- `pullRequestThreads` via `az devops invoke --area git` works.
- Null comment content crashes naive filters (observed on PR 226).
- `ChangedDate` ≠ when the work happened.
- Work items have no `_links.html`; `pr list` has no `repository.webUrl`.
  Both URLs must be constructed.
- Identity is not discoverable: `@me` fails for `--creator`, and the `profile`
  and `connectionData` areas are not present on this org.
- `config.json`'s `displayName` is unused since the name line was dropped
  (2026-08-20); it is kept only in case the format changes back.

End-to-end run (2026-08-11 → 2026-08-12) returned 7 work items, 3 authored PRs,
1 reviewed PR, 0 warnings — matching facts verified by hand. Auth-failure path
exits 3 with the PAT instructions. Monday correctly looks back to Friday.
