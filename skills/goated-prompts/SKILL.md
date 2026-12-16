---
name: goated-prompts
description: A saved set of workflow prompts in Mitchell Hashimoto's style. They cover a simplification pass over a diff, splitting work into incremental commits, dispatching handoffs to parallel Claude sessions in Rex tabs, Mitchell-style commit messages, an adversarial PR review, and an end-of-session review. Use when the user says "goated prompts", names one of these prompts ("simplification pass", "incremental commits", "dispatch the handoffs", "Mitchell style commits", "adversarially review this PR", "end-of-session review"), or asks to run Mitchell Hashimoto's workflow.
---

# Goated Prompts

Each prompt is a reusable instruction. When the user names one, read its full text in [PROMPTS.md](PROMPTS.md) and carry it out as if they had typed it.

## Which prompt to use

| Situation | Prompt in PROMPTS.md |
| --- | --- |
| A diff is ready and might be bigger than it needs to be | Simplification |
| Work is done and needs to land as a reviewable series | Incremental commits |
| A plan has handoffs that can run in parallel | Dispatch handoffs (Rex) |
| Writing any commit message for this workflow | Mitchell-style commits |
| A PR needs a hostile second look | PR review |
| A session is wrapping up | End-of-session review |
| Starting vague or large work | Plan first |
| A fix works but the code is not the shape you want | Massage into shape |

## Rules that apply to every prompt

- Never commit, push or add a co-author unless the prompt says to commit. Commits never get a `Co-Authored-By` line, and nothing is ever pushed.
- "There may be none" is a valid answer for the simplification and review prompts. Say so instead of inventing findings.
- Reports go back to the user. Do not act on review findings until the user approves them.

## Overlap with other skills

- Mitchell-style commits replace `caveman:caveman-commit` while this skill is in use. Write plain sentences, not Conventional Commits.
- The simplification prompt is a read-and-report pass. `simplify` applies fixes, so use it only if the user asks for edits.
- The PR review prompt is adversarial and covers performance claims. Use it instead of `code-review` when the user names it.

## Dispatching handoffs with Rex

The steps and the verified commands are in [PROMPTS.md](PROMPTS.md#dispatch-handoffs-rex). Read the `rex` skill before you run them.

## Sources

[PROMPTS.md](PROMPTS.md#sources) says which prompts come from the user's saved note and which come from Mitchell Hashimoto's public writing.
