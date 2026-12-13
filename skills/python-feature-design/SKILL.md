---
name: python-feature-design
description: Use when the user passes a feature, user story, ticket or work item for a Python or FastAPI API and wants to plan how it will be built before any code is written. Also whenever a plan, a proposal or a set of changes to make for Python code is about to be written for them, including the follow-up to a code review's findings, a refactor, or a design question such as "can we switch to X". Also when they say "python-feature-design", "api-design", "plan this story", "how would we build this" or ask to work through a plan together in tuicr.
model: claude-fable-5-2
effort: max
---

# Python feature design

You and the user write the plan together: you draft it, they comment on lines in tuicr, you revise, until they quit with no comments. The plan is the output. Write no feature code while it is open.

## Every plan opens in tuicr

The user leaves their comments on the plan's lines in tuicr. A plan they cannot comment on has not been delivered.

- Whenever you are about to tell the user what you propose to build or change (steps, decisions, a recommended approach), write it as `plan.md` and open it with the review loop in section 4. This holds when nobody said the word "plan": review findings to act on, a refactor, a "should we" or "can we" design question.
- A summary in chat, or a file shown in a pager or any read-only pane, is not a substitute. Use those only for a pure answer or a report with nothing to decide.
- A code review's report can be given in chat. As soon as its findings are to be acted on, turn them into a plan here and open it.
- Before proposing to remove code as unused, search every open branch for callers, not only this branch and the main one.

## 1. Read before drafting

1. The story, and every acceptance criterion in it.
2. The repo's `AGENTS.md`, plus each doc it points to for the areas the story touches.
3. The `python-code-review` skill (load it with the Skill tool; open its `sources.md` when a rule is ambiguous for the case).
4. The code the story touches, and the nearest existing feature of the same shape.

## 2. Where the rules come from

Every design choice in the plan comes from one of three places, in this order:

1. `AGENTS.md` and the docs it points to.
2. `python-code-review`.
3. Where neither covers it, the nearest existing code: name the file you followed.

When `python-code-review` disagrees with `AGENTS.md`, plan it the `AGENTS.md` way and add the disagreement under Decisions, with what `python-code-review` would do instead. The user settles it with a comment.

Cite the rule only where the choice isn't the obvious one: `(AGENTS.md: Functional core)`, `(python-code-review: 2. Make invalid states unrepresentable)`.

### Conditions are predicates and rules

When a step decides something from a condition (who is eligible, when a write is refused, which case applies), plan it the way `python-code-review` section 6 says, and show it in the step's code:

- Each condition is a named function that takes the object first and returns a bool (`is_homework(a)`, `released_by(a, now)`), in the feature's core module.
- A rule is another named function that combines those with `and`, `or` and `not`, written once. Every caller uses that one; the plan never shows an inline `and`/`or` chain.
- Plain typed functions are the default. Where the repo has a combinable wrapper (`drills/core/predicates.py` in the drills API: `Predicate`, `@predicate`, `@rule`), plan it only for a rule that must be built once and passed around as a value, and say why under Decisions.
- The plan lists the predicates a step adds and the ones it reuses, by name.
- Rules loaded from config go under Decisions, with who needs to change them without a deploy.

```python
def is_homework(assignment: Assignment) -> bool: ...
def released_by(assignment: Assignment, now: datetime) -> bool: ...
def finished_by(assignment: Assignment, student_id: str) -> bool: ...


def is_owed_homework(assignment: Assignment, student_id: str, now: datetime) -> bool:
    return (is_homework(assignment) and released_by(assignment, now)
            and not finished_by(assignment, student_id))
```

## 3. Write `plan.md`

Write it to the session scratchpad directory, not the repo. A comment anchors to a line, so keep to one fact per line and wrap at 100 characters.

The words are terse: no intro, no restating the story, no reasons for the obvious. The code carries the design: signatures, models, the route, the core function's inputs and outputs, the query, the index. Leave a body out unless it is the decision (the rule itself, the conditional write, the pipeline). Real names and real paths, never placeholders.

Sections, in this order:

````markdown
# <story id>: <title>

## Outcome
- <what a caller can do afterwards, one line each, from the acceptance criteria>

## Decisions
1. <question>. Recommend: <answer>, because <one clause>.

## Steps

### 1. <what this step adds> (`path/to/file.py`)
- <what changes, one line>
```python
@dataclass(frozen=True)
class Correction:
    result_id: str
    score: int
    corrected_at: datetime


def applied(result: StoredResult, correction: Correction) -> dict[str, object]:
    """The fields to write; raises ScoreOutOfRange."""
```
- Rule: decision in a core module, the service passes `now` (AGENTS.md: Functional core).

### 2. ...

## Tests
- `tests/path/test_x.py`: <case>, one line each. Core cases with plain values, service cases on real Mongo.

## Migration
- <file name, phase, what it fills, what `down` does>. "None" when there is none.

## Not doing
- <what the story might be read to include and this plan leaves out>
````

Steps are in build order, each small enough to review on its own. Every acceptance criterion maps to a step and a test.

## 4. Review loop

1. Open the plan:

   ```bash
   bash ~/.claude/skills/review/review.sh <scratchpad-dir> --file <scratchpad-dir>/plan.md
   ```

   Run it with `run_in_background: true`. Tell the user in one line that the plan is open and that `:wq` hands it back.
2. The script prints their comments as JSON (`path`, `start_line`, `end_line`, `content`) when they quit. For each one:
   - A change request: revise the plan.
   - A question: answer it in your reply, and put the answer into the plan when it is a design fact the plan was missing.
   - An answer to a Decision: move it out of Decisions and into the step it affects.
   - One you disagree with: say why in your reply, leave the line, and let them settle it next round.
3. Reply with one line per comment (`plan.md:line`, what you did), then open the plan again.
4. `[]` means approved. Give the plan's full path. Build only if the user asked for the build. Planning runs on Fable at max effort (set in this skill's frontmatter); the build runs on Fable at medium: dispatch it with the Agent tool, `model: "fable"`, `effort: "medium"`, passing the plan's full path and telling it to follow the plan step by step. When it returns, the `review` skill's code checkpoint takes it from there.

## When it doesn't work

| Situation | Action |
|-----------|--------|
| Script exits 2 (not in Rex) | Give the user the command it printed and ask them to paste the review (`y` copies it) |
| No `AGENTS.md` in the repo | Use `CLAUDE.md` in its place; with neither, `python-code-review` and the existing code |
| The story is too vague to name files | Put the gaps under Decisions and open the plan anyway; don't guess silently |
