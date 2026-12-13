---
name: review
description: Use when the user passes a feature, user story or task to plan or build, when a plan is ready for their approval, or when code changes are ready for them to look at. Also when the user says "review", "let me annotate", "open it in tuicr" or asks to comment on a plan or diff.
---

# tuicr review checkpoints

The user reviews in tuicr and comments on lines; you read the comments and act on them. There are two checkpoints, and both use the same loop: the plan before any code is written, and the diff after it is built.

`review.sh` (beside this file) opens tuicr in a Rex pane to the right, waits until the user quits it, prints their comments as JSON and clears them. Run it with Bash and `run_in_background: true`: the user may take a long time, and you are notified when they quit. Tell them in one line that the review is open and that `:wq` hands it back (tuicr then asks whether to copy the review to the clipboard; either answer is fine). Don't poll, and don't end the turn with a question while it is open.

## 1. Plan checkpoint

Any plan, proposal or list of changes to make goes through this checkpoint, so the user can comment on its lines. Never show one only in chat, a pager or another read-only pane.

For a Python or FastAPI API, the `python-feature-design` skill replaces this checkpoint; for an Expo or React Native app, `expo-feature-design` does. Use it instead.

Before writing code for a feature or story:

1. Write the plan to `plan.md` in the session scratchpad directory (not the repo). Short lines, one decision or step per line, since a comment anchors to a line. Include the files to touch, the order of work, and each open decision with your recommendation.
2. Open it:

   ```bash
   bash ~/.claude/skills/review/review.sh <scratchpad-dir> --file <scratchpad-dir>/plan.md
   ```

3. Apply every comment to `plan.md`, then open it again.
4. `[]` means approved: start building.

## 2. Code checkpoint

When the build is done and its tests pass:

1. Run the repo's review skill on the diff first. Tell which repo you are in from its root:
   - `pyproject.toml` (the API): `python-code-review`.
   - `app.config.ts`, `app.config.js` or `app.json` with an `expo` dependency in `package.json` (the frontend): `expo-code-review`.
   - Neither: skip this step and say so.

   Fix every finding, except one that departs from the repo's own convention or needs a product decision: leave those for the user. Rerun the tests. Do this once per build, not again after each round of comments.
2. Open the diff from the repo root. Uncommitted work is `-w`; commits on the branch are `-r <base>..HEAD` (add `-w` for both):

   ```bash
   bash ~/.claude/skills/review/review.sh <repo-root> -w
   ```

   In the line telling the user the review is open, say how many findings you fixed and list the ones you left, each as `path:line` and one sentence.
3. Apply every comment, rerun the tests, then open it again.
4. `[]` means approved: report the work as done.

## Reading the comments

Each comment has `path`, `start_line`, `end_line`, `side` (`new` or `old`) and `content`. A comment with no `path` is about the whole review.

- A change request: make it.
- A question: answer it in your reply, and change nothing for it unless the answer shows a problem.
- A comment you disagree with: say why in your reply and leave that line alone; the user settles it in the next round.

After each round, reply with one line per comment: its `path:line`, and what you did.

## When it doesn't work

| Situation | Action |
|-----------|--------|
| Script exits 2 (not in Rex) | Give the user the command it printed and ask them to paste the review (`y` copies it) |
| The pane closes at once | Run the tuicr command yourself to see its error; an empty diff has nothing to review |
| The user wants their comments on the PR | They run `tuicr pr <number>` and `:submit` themselves; don't post for them |
