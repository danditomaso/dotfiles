# Stacks

Every plan, handoff and review follows the repo's rules. Load them before you write anything.

## Where the rules come from

Use this order of precedence, the same one `expo-feature-design` and `python-feature-design` use:

1. The repo's `AGENTS.md`, and every doc it points to for the areas the work touches. If there is no `AGENTS.md`, use `CLAUDE.md`. In a monorepo, also read the `AGENTS.md` nearest each file a task touches.
2. The review skill for the stack (see below).
3. Where neither covers a case, the nearest existing code of the same shape. Name the file you followed.

If the review skill disagrees with `AGENTS.md`, follow `AGENTS.md` and list the disagreement under Decisions in the plan, so the user settles it. Never resolve it silently.

The user's global `~/.claude/CLAUDE.md` applies on top of every stack: decisions in pure functions with I/O around them, no single-implementation interfaces, no swallowed errors, a failing test for every bug fix, and so on.

## Detecting the stack

Decide per task, by the files it touches, not once for the whole repo.

| Signal | Stack | Review skill | Also load |
| --- | --- | --- | --- |
| `package.json` depends on `expo` or `react-native`, or the files are React components | Expo / React | `expo-code-review` | The `expo:` plugin skills the task touches (`expo:expo-router`, `expo:expo-data-fetching`, `expo:expo-design-system`...), when they are installed |
| `pyproject.toml`, `requirements*.txt` or `.py` files | Python / FastAPI | `python-code-review` (its `sources.md` when a rule is ambiguous) | |
| `tsconfig.json` without Expo, or `.ts` files outside the app | TypeScript | None. Use `AGENTS.md`, the global `CLAUDE.md` and any TypeScript rules in Claude's memory for the project (for example: no `as` casts except `as const`, `switch` over `if` chains, log in every `catch`) | |
| Anything else | Other | None | `AGENTS.md` and the nearest code only |

## What changes per stack

**Plan.** Each task shows its design in code, not prose:

- Expo: route path and params, props types, query keys, mutation invalidations, state types, named predicates, the design system components for loading, error, empty and content.
- Python: signatures, frozen dataclasses or models, the core function's inputs and outputs, the query and its index, the migration.
- TypeScript: types and function signatures, with the pure decision function separate from the I/O around it.

**Handoff rules block.** Paste this into every handoff file, filled in:

```markdown
## Rules
- Stack: <Expo | Python | TypeScript | Other>
- Read first: <AGENTS.md paths>, <docs they point to for this area>
- Review skill: load <expo-code-review | python-code-review> and follow it. Where it disagrees
  with AGENTS.md, follow AGENTS.md and say so in your report.
- Follow the shape of: <nearest existing file>
- Verify with: <test, typecheck and lint commands from AGENTS.md or package.json / pyproject.toml>
- Review level: <full | spot-check | checks>
- Do not commit, stage or push. Leave all changes unstaged.
```

**Reviews.** The Simplification and Adversarial review prompts also go through the stack's review skill rules and the `AGENTS.md` rules. Every finding names the rule it breaks, such as `(AGENTS.md: UI)` or `(expo-code-review: 1. Derived state)`.
