---
name: expo-feature-design
description: Use when the user passes a feature, user story, ticket or work item for an Expo, React Native or React frontend and wants to plan how it will be built before any code is written. Also when a plan for frontend changes is about to be written for them, including the follow-up to an expo-code-review, a screen or component refactor, or a design question such as "can we switch to X". Also when they say "expo-feature-design", "plan this screen" or "how would we build this" for app code.
model: claude-fable-5-2
effort: max
---

# Expo feature design

You and the user write the plan together: you draft it, they comment on lines in tuicr, you revise, until they quit with no comments. The plan is the output. Write no feature code while it is open.

## Every plan opens in tuicr

The user leaves their comments on the plan's lines in tuicr. A plan they cannot comment on has not been delivered.

- Whenever you are about to tell the user what you propose to build or change in the app (steps, decisions, a recommended approach), write it as `plan.md` and open it with the review loop in section 5. This holds when nobody said the word "plan": review findings to act on, a refactor, a "should we" or "can we" design question.
- A summary in chat, or a file shown in a pager or any read-only pane, is not a substitute. Use those only for a pure answer or a report with nothing to decide.
- Before proposing to remove a component, hook or route as unused, search every open branch for callers, not only this branch and the main one.

## 1. Read before drafting

1. The official Expo plugin's skills, before anything else: load `expo:expo-overview`, then each skill the story touches (`expo:expo-router` for routes and navigation, `expo:expo-data-fetching` for requests and screen states, `expo:expo-design-system` for tokens and shared components, `expo:expo-native-ui` for platform styling and layout, `expo:expo-animation` for motion and gestures, `expo:expo-ui` for `@expo/ui`). If the Skill tool doesn't list them, the plugin isn't installed: say so and carry on.
2. The story, every acceptance criterion in it, and any design (Figma link, screenshot) attached to it.
3. The repo's `AGENTS.md`, `CONTEXT.md`, and each doc they point to for the areas the story touches.
4. The `expo-code-review` skill (load it with the Skill tool). Its rules are the rules the plan is designed against.
5. The design system: the components in the gallery the repo's `AGENTS.md` names, the token file, and the type hook. List the ones this story needs before drafting.
6. The API the screen reads and writes: the generated types, the API client, and the existing query hooks for those endpoints.
7. The code the story touches, and the nearest existing feature of the same shape (a list screen, a form, a detail screen with a sheet).

Done when you can name, for every acceptance criterion, the route, screen, hook and design system components it lands in.

## 2. Where the rules come from

Every design choice in the plan comes from one of four places, in this order:

1. `AGENTS.md` and the docs it points to.
2. `expo-code-review`.
3. The official `expo:` skills loaded in section 1. Where one defaults to `@expo/ui`, NativeTabs, SF Symbols or its own theme file and `AGENTS.md` names the repo's design system, the repo wins.
4. Where none covers it, the nearest existing code: name the file you followed.

When `expo-code-review` disagrees with `AGENTS.md`, plan it the `AGENTS.md` way and add the disagreement under Decisions, with what `expo-code-review` would do instead. The user settles it with a comment. A React rule (`expo-code-review` sections 1 to 4) is not overridden by a repo convention; a conflict there is a Decision, never silently resolved either way.

Cite the rule only where the choice isn't the obvious one: `(AGENTS.md: UI)`, `(expo-code-review: 1. Derived state)`.

## 3. How a frontend plan is shaped

These are the choices a plan has to make explicitly. Show each one in the step's code, not in prose.

- **Route stays thin.** The route file under `src/app/` renders a screen from the feature folder and nothing else. Name the route path, its params and how it is presented (stack, `modal`, `formSheet`).
- **Server state lives in queries.** Every read is a query hook with its key and the inputs the key carries; every write is a mutation hook with what it invalidates or updates. No server data copied into `useState`, no fetch in an effect.
- **Every data screen has four states.** Loading, error, empty, content. The plan names the design system component each one uses.
- **Local state is the smallest shape.** Show its type. One `status` union over contradicting booleans, an id over a copied object, a computed value over a stored one. No effect that only derives or responds to an event: the plan says which handler does the work.
- **Conditions are named predicates.** When the UI decides something from a condition (which tab shows, who may edit, when a button is disabled), each condition is a plain typed function in the feature's pure module (like `nav.ts`), taking the object first and returning a boolean. A rule combines them once; components call the rule, never an inline `&&` chain.
- **Design system first.** Screens use only gallery components and tokens. A missing component or variant is its own step, before the screen that uses it, with its tests and gallery page (`AGENTS.md: UI`).
- **Every required platform.** Name what differs on web, iPhone and iPad (layout width, hover, keyboard, safe areas). A `.web.tsx` and `.native.tsx` split is planned with one props type.

```ts
export type ClassRow = { id: string; name: string; studentCount: number; archived: boolean };

export function isArchived(row: ClassRow): boolean { ... }
export function isEmpty(row: ClassRow): boolean { ... }
export function canRemove(row: ClassRow, role: Role): boolean {
  return role === 'teacher' && !isArchived(row) && isEmpty(row);
}

export function useClasses(schoolId: string): UseQueryResult<ClassRow[]>;
// key: ['classes', schoolId]

export function useRemoveClass(schoolId: string): UseMutationResult<void, ApiError, string>;
// invalidates ['classes', schoolId]
```

## 4. Write `plan.md`

Write it to the session scratchpad directory, not the repo. A comment anchors to a line, so keep to one fact per line and wrap at 100 characters.

The words are terse: no intro, no restating the story, no reasons for the obvious. The code carries the design: route paths and params, props types, hook signatures, query keys, state types, predicates. Leave a body out unless it is the decision (the rule itself, the optimistic update, the platform split). Real names and real paths, never placeholders.

Sections, in this order:

````markdown
# <story id>: <title>

## Outcome
- <what a user can do afterwards, one line each, from the acceptance criteria>

## Decisions
1. <question>. Recommend: <answer>, because <one clause>.

## Design system
- Uses: <gallery components, one per line, with the variant>
- Adds: <new component or variant, or "None">

## Steps

### 1. <what this step adds> (`src/features/<feature>/<file>.tsx`)
- <what changes, one line>
```ts
type Props = { schoolId: string; onClose: () => void };
export function RemoveClassSheet({ schoolId, onClose }: Props): JSX.Element;
```
- States: loading, error, empty and content, each with the gallery component it renders.
- Rule: remove runs in the confirm handler, not an effect (expo-code-review: 1. Event logic).

### 2. ...

## Tests
- `src/features/<feature>/__tests__/<file>.test.tsx`: <case>, one line each.
  Predicates with plain values, hooks with a mocked API, screens through their states.

## Platforms
- Web: <what to check>. iPhone: <what to check>. iPad: <what to check>.

## Not doing
- <what the story might be read to include and this plan leaves out>
````

Steps are in build order (shared components, then predicates and hooks, then the screen, then the route), each small enough to review on its own. Every acceptance criterion maps to a step and a test.

Before opening the plan, and again after each revision, check every step against `expo-code-review` (load it with the Skill tool if it isn't loaded this session): walk its Rules sections 1 to 12 over each step's code, and fix any step that breaks one. A rule you deliberately don't follow goes under Decisions, as section 2 says.

## 5. Review loop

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
| No `AGENTS.md` in the repo | Use `CLAUDE.md` in its place; with neither, `expo-code-review` and the existing code |
| No design attached and the layout is open | Put the layout under Decisions with the nearest existing screen as the recommendation |
| The endpoint the screen needs doesn't exist yet | Plan against the agreed shape, mark it under Decisions, and list the API work under Not doing |
| The story is too vague to name files | Put the gaps under Decisions and open the plan anyway; don't guess silently |
