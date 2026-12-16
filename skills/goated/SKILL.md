---
name: goated
description: Mitchell Hashimoto style agent workflow. Plan big work as numbered, human-reviewable tasks (T1, T2...), dispatch them to parallel Claude sessions in Rex tabs and worktrees, gate accepted tasks with an adversarial review, then land them as incremental, plainly written commits. Every plan, handoff and review follows the repo's AGENTS.md and the matching stack rules (expo-code-review, python-code-review, or the TypeScript rules in CLAUDE.md). Use when the user says "goated", "goated prompts", "dispatch the handoffs", "I accept T5", or names one of its prompts ("simplification pass", "incremental commits", "Mitchell style commits", "adversarially review this", "reproduce this bug report", "end-of-session review").
---

# Goated

A loop for big work: plan, dispatch, review, accept, commit. The full prompt texts are in [PROMPTS.md](PROMPTS.md). How to pick and apply the rules for the codebase is in [STACKS.md](STACKS.md).

## The loop

1. **Rules.** Detect the stack and load its rules as [STACKS.md](STACKS.md) says. Do this before writing anything.
2. **Plan.** Break the work into tasks T1 to Tn, following "Plan" in PROMPTS.md. Write the plan to the scratchpad and open it in tuicr with the `review` skill's `review.sh`. Revise until the user quits with no comments.
3. **Dispatch.** Send the tasks that can run in parallel to Rex tabs, following "Dispatch handoffs". Each handoff carries its rules block from STACKS.md.
4. **Inbox.** Keep `inbox.md` in the scratchpad. List each finished task with its review level and a one-line summary. Tell the user when something lands in it.
5. **Accept.** When the user says "I accept T5", run "Adversarial review" on T5. Commit only if it passes, with Mitchell-style messages. Then close the tab.
6. **Follow ups.** New work found in reports becomes new tasks (T6, T7...) and can be dispatched without asking, as the original note allows.

## Which prompt to use

| Situation | Prompt in PROMPTS.md |
| --- | --- |
| Large or vague work | Plan |
| A plan has tasks that can run in parallel | Dispatch handoffs |
| The user accepts a task, or names a PR | Adversarial review |
| A diff might be bigger than it needs to be | Simplification |
| Finished work needs to land as a series | Incremental commits |
| Writing any commit message here | Mitchell-style commits |
| A bug report comes in | Reproduce from first principles |
| The user only wants the big picture | Hands-off breakdown |
| A fix works but the code is the wrong shape | Massage into shape |
| A session is wrapping up | End-of-session review |
| An agent repeats a mistake | Harness engineering |

## Rules for every prompt

- Each task, and each commit, must be reviewable by a person in one sitting. Never one giant change.
- No commit, stage or push from a handoff. Commits happen only after acceptance, never with a co-author, and are never pushed.
- Every task gets a review level: `full` (the user reads every line), `spot-check`, or `checks` (strong tests or a reference implementation verify it). Choose by risk and by how strong the verification is. Low-level, performance-sensitive or security code is always `full`.
- Prototypes can be rough and fast. Production work goes through the whole loop. Ask which one it is if that's unclear.
- Review and cleanup prompts need specific criteria and may find nothing. Never loop "make it cleaner" with no target.
- Reports go to the user. Do not act on review findings until the user approves them.

## Overlap with other skills

- `expo-feature-design` and `python-feature-design` plan a single story in depth. Goated plans the work as many tasks. If one task is a full story, its handoff may tell the session to use that skill.
- Mitchell-style commits replace `caveman:caveman-commit` while this skill is in use.
- `simplify` applies fixes. The Simplification prompt here only reports.

## Sources

[PROMPTS.md](PROMPTS.md#sources) says which prompts come from the user's note and which come from Mitchell Hashimoto's public talks and writing.
