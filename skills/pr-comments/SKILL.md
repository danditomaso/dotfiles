---
name: pr-comments
description: Use when the user wants to work through the review comments on their open pull requests, one PR at a time, oldest first. Also when they say "pr-comments", "fix my PR comments", "address the review feedback", "go through my PRs with comments" or "start the next PR review". Azure DevOps repos.
---

# Working through PR comments

One PR at a time, oldest first. For each one you draft the plan the story should have had, review what was actually built against it, and turn that review and the open comments into one fix plan the user approves in tuicr. Then you build it, and reply on the threads.

`pr_threads.py` (beside this file) reads and answers the threads through the `az` CLI. Run it with `python3 ~/.claude/skills/pr-comments/pr_threads.py`. It finds the org, project and repo from the repo's `origin`, and "your PRs" means those created by the `az` signed-in account, which can differ from the git email.

## 1. Pick the PR

```bash
python3 pr_threads.py list <repo-root>
```

It prints your active PRs that have open threads, oldest first. Take the first one, unless the user named one. Then:

```bash
python3 pr_threads.py show <repo-root> <pr>
```

It prints the source and target branches and each open thread, with `[last reply is yours]` when you already answered it.

## 2. Check out the branch

Run `git worktree list`. If the source branch is checked out in a worktree, work there; otherwise `git fetch` it and add a worktree beside the repo (`../<repo>-<work item>`). Never switch the branch in the user's main checkout. Run the tests with a virtualenv whose Python matches `pyproject.toml`; the main checkout's may be older.

## 3. Triage each open thread against the current code

The thread's line is from the iteration it was left on, so files may have moved or been renamed since. Read the current code and give each thread one verdict:

| Verdict | Means | Action in the plan |
|---|---|---|
| Already fixed | a later commit covers it | reply with that commit, resolve |
| Answered | `[last reply is yours]` and the reviewer has not come back | resolve, no new reply |
| Valid | still wrong on the branch | a step that fixes it, plus a test that fails without the fix |
| Disagree | the code is right, or it conflicts with `AGENTS.md` | a Decision with your reason; the user settles it |

## 4. Draft the plan the story should have had

Find the work item in the PR title or commits (`#1234`) and fetch it with `az boards work-item show --id <id>`. Load the repo's feature-design skill:

- `pyproject.toml` at the root (the API): `python-feature-design`.
- `app.config.*` or `app.json` with an `expo` dependency: `expo-feature-design`.

Follow its "read before drafting" and plan-format sections, written from the work item alone, as if nothing were built yet. Save it as `story-plan.md` in the scratchpad. The skill's rule that every plan opens in tuicr doesn't apply to this file: it is the yardstick for the next step, not the deliverable. Only `plan.md` opens.

Plan only the slice this PR claims. A work item is often split across PRs ("1 of 2", or other active PRs naming the same `#id`: check `az repos pr list`). Scope the plan to this PR's title and description and put the siblings' part under Not doing, or the review reports their work as missing here.

## 5. Review what was built against it

Load the `code-review` skill with:

- fixed point `origin/<target branch>`, run from the worktree;
- spec: `story-plan.md` together with the work item (it is the PRD for the Spec axis);
- the threads you marked Valid or Disagree, so the reviewers check them too.

The Spec axis now reports where the build departs from the plan: missing steps, steps built differently, behaviour the plan doesn't have. Give its report in chat as the skill says.

## 6. Write the fix plan and open it in tuicr

Write `plan.md` in the scratchpad in the feature-design skill's format, and open it with that skill's review loop (`review.sh`). Its contents:

- **Decisions**: each Disagree thread, each spec departure where the build might be the better choice, and each finding that needs a product call. Recommend an answer for each.
- **Steps**: one per Valid thread (name the thread id) and per finding you recommend fixing, in build order, each with its test.
- **Threads**: one line per open thread: id, verdict, and the exact reply you will post.
- **Not doing**: findings you recommend leaving, one clause why.

Their `[]` (quit with no comments) approves the plan, including pushing and posting the replies as written.

## 7. Build, check, push, reply

1. Build the steps. Watch each new test fail without its fix, then pass.
2. Run the code checkpoint from the `review` skill (repo review skill, then the diff in tuicr).
3. After `[]`, commit and push the branch.
4. Post the replies from the plan:

   ```bash
   python3 pr_threads.py reply <repo-root> <pr> <thread> fixed "Fixed in <sha>: <what changed>."
   python3 pr_threads.py reply <repo-root> <pr> <thread> fixed          # Answered: resolve only
   ```

   Use `wontFix` for a Disagree the user upheld, with the reason as the text.
5. Run `show` again: a push can bring a new bot review. Report any new threads and leave them for the next round.

Report the PR in a few lines: what changed, the tests, the threads closed, anything left for the user. Then ask before starting the next PR.

## Common mistakes

- Taking the thread's file and line at face value. Check the current code; the fix may already be there under a renamed file.
- Replying again on a thread whose last comment is yours. Resolve it instead.
- Skipping the story plan because the PR "already has a design". The review needs something to compare the build with other than the code itself.
- Posting replies or pushing before the fix plan is approved in tuicr.
