---
name: expo-code-review
description: Expo, React Native and React frontend review. Use when the user asks for a frontend, React, React Native or Expo code review, asks whether a component, hook or screen is well built, asks about unnecessary effects or design token usage, or when another review skill needs frontend rules for a .ts or .tsx diff.
---

Review a diff in a modern Expo app (Expo Router, React 19, the New Architecture) against the rules below and report findings a developer can act on. The rules come from three places: the React team's docs on react.dev, Expo's official agent skills (github.com/expo/skills, MIT), and the app repo's own `AGENTS.md`.

**Precedence:** the app repo's `AGENTS.md` wins on anything specific to the app: where the tokens live, which component library screens are built from, which platforms must work, what its lints enforce. Where it names a design system or token file, that replaces Expo's defaults (`@expo/ui`, inline styles, SF Symbols). The React rules are not up for override: a repo convention that breaks one is a finding.

## Official Expo skills first

Before step 1, load the official Expo plugin's skills with the Skill tool: `expo:expo-overview` always, then each row below that the diff touches. Their guidance is part of the rules for this review: a finding drawn from one cites it, as in `(expo:expo-router)`.

| The diff touches | Load |
|---|---|
| Routes, layouts, navigation, headers, modals, form sheets | `expo:expo-router` |
| Requests, query or mutation hooks, loading, error and empty states | `expo:expo-data-fetching` |
| Tokens, theme, shared components and their variants | `expo:expo-design-system` |
| Platform styling, safe areas, iPad or web layout, native controls | `expo:expo-native-ui` |
| Animation, gestures, haptics | `expo:expo-animation` |
| `@expo/ui` imports | `expo:expo-ui` |

The repo's `AGENTS.md` still wins (see Precedence): where a plugin skill defaults to `@expo/ui`, NativeTabs, SF Symbols or its own theme file and the repo names its own design system, the repo's choice stands and is not a finding. If the Skill tool doesn't list the `expo:` skills, the plugin isn't installed: fetch the same skills from github.com/expo/skills (see Sources) and say so in the report.

## Process

1. **Scope.** Get the diff (`git diff <base>...HEAD`, a PR, or the files named). List every changed `.ts` and `.tsx` file, plus changed `.css` and `.scss`.
2. **Read the repo's rules.** Read `AGENTS.md` at the app repo's root and each doc it points to. Write down, before reviewing: the token source (file and hook), the design system folder and its gallery, the platforms that must work, and the lint commands it names.
3. **Read the config facts.** From `package.json` and `app.config.*`: the Expo SDK, React and React Native versions, whether the React Compiler is on (`reactCompiler: true` or `babel-plugin-react-compiler`), the data library (TanStack Query, SWR), the styling system.
4. **Read for intent.** For each changed component and hook, read its callers and the screen it sits in. An effect judged without knowing what triggers it is a guess.
5. **Walk every lens.** For each changed component, hook, route and style, go through every section under Rules in order. Note only real findings.
6. **Run what the repo gives you.** If the repo has a token lint, a linter or a typecheck script, run it on the changed files and report a failure as a finding with its output.
7. **Check the limit.** Drop a finding whose limit applies.
8. **Report** in the format below.
9. **Hand off.** When the user will act on the findings, don't leave them as a list in chat or in a read-only pane: turn them into a plan with the `expo-feature-design` skill, which opens it in tuicr so they can comment on each line.

## Report format

Group by severity: **Bugs** (wrong behaviour: races, leaks, stale values, a platform that breaks), then **Design** (effects, state, design system and tokens, structure), then **Modernise**, then **Nits**. Each finding:

- `file:line`: what is wrong, in one sentence.
- Fix: the smallest change, with a short sketch when the words aren't enough.
- Rule: the section name here, and the source page when it helps convince.

End with one line: count per severity and the single most important change. No praise, no recap of the diff.

## Rules

### 1. Effects you don't need

From "You Might Not Need an Effect". An effect is for synchronising with something outside React. Flag one that only transforms data for rendering or responds to a user event.

- **Derived state.** Flag `useState` plus an effect that sets it from props or state. Prefer: compute it during render.
- **Expensive calculations.** Flag state filled by an effect from a calculation. Prefer: compute in render; `useMemo` only when it is measurably slow and the compiler is off.
- **Resetting all state on a prop change.** Flag `useEffect(() => setX(initial), [id])`. Prefer: `key={id}` on the component that owns the state.
- **Adjusting some state on a prop change.** Flag an effect that clears a selection when a list changes. Prefer: store the id and derive the selected item; adjusting during render with a `prev` guard is the fallback. Limit: the same component's state only.
- **Event logic in an effect.** Flag an effect watching a flag or a value to show a toast, navigate, or send a request the user triggered. Prefer: do it in the event handler; share a function between handlers. An effect is for what happens because the component was displayed.
- **Submitting through state.** Flag a state variable set in a submit handler with an effect that posts when it changes. Prefer: post in the handler.
- **Chains of effects.** Flag effects that each set state to trigger the next. Prefer: derive what you can, and compute the next state in the one handler. Limit: a chain where each step waits on the network (dependent pickers) is fine.
- **App initialisation.** Flag one-time startup work in a root component's effect with no guard. Prefer: a module-level guard, or module-level code in the root module.
- **Notifying the parent.** Flag a child effect calling `onChange(value)` after its own state changed. Prefer: call it in the same handler as the `setState`, or lift the state and make the component controlled.
- **Passing data up.** Flag a child that fetches and hands data to the parent in an effect. Prefer: the parent fetches and passes it down.
- **Subscribing to an external store.** Flag an effect that adds a listener and calls `setState` (app state, network status, dimensions, a store). Prefer: `useSyncExternalStore` with `subscribe` defined outside the component, or the library's own hook (`useWindowDimensions`, NetInfo's hook).
- **Fetching in an effect.** Flag `fetch(...).then(setState)` in an effect. Prefer: the app's data library (section 5). When an effect is the only option, it needs the `ignore` flag or an abort in its cleanup.

### 2. Effects you do need

From "Synchronizing with Effects", "Separating Events from Effects" and "Removing Effect Dependencies".

- Flag an effect that starts a timer, subscription, listener, connection or animation without returning a cleanup that undoes it. Limit: an idempotent effect needs none.
- Flag a ref guard added to stop Strict Mode's double run (`if (!ref.current)`): it hides the missing cleanup.
- Flag a non-idempotent side effect in an effect (a purchase, a POST the user triggered): it belongs in the handler.
- Flag `eslint-disable` on `react-hooks/exhaustive-deps`, or any dependency list that doesn't match what the effect reads. Prefer: change the code so the dependency goes away. `[]` is right only when the effect reads no reactive value.
- Flag a value in the dependencies whose change should not re-run the effect (a theme read in a "connected" toast, a callback prop). Prefer: `useEffectEvent` (React 19.2 and later) for the non-reactive part. Limit: call an Effect Event only from inside an effect, never pass it to a component or hook, and still pass reactive values to it as arguments.
- Flag an object or function created in the component body and used as a dependency. Prefer: create it inside the effect, move a static one out of the component, or depend on its primitive fields.
- Flag `setItems([...items, x])` in an effect with `items` in the dependencies. Prefer: the updater form.
- Flag one effect synchronising two unrelated things. Prefer: one effect per process.

### 3. State structure

From "Choosing the State Structure".

- Flag two state variables always set together: one object, updated with a spread.
- Flag booleans that can contradict each other (`isSending` beside `isSent`): one `status` with named values; derive the booleans.
- Flag state that can be computed from props or other state: compute it in render.
- Flag a prop mirrored into state (`useState(props.color)`): use the prop. Limit: when ignoring later updates is the point, name the prop `initialColor`.
- Flag a selected object stored in state beside the list it came from: store the id and look it up.
- Flag deeply nested state updated by copying the parent chain: a flat map keyed by id.

### 4. Rules of React and the compiler

- Flag mutation of props, state, a hook's arguments or return value, or a value already passed to JSX. Flag a side effect during render, including reading or writing `ref.current`.
- Flag a hook inside a condition, loop or nested function, after an early return, or called from a plain function. Flag a component called as a function (`Row(props)`) and a hook passed around as a value.
- **Compiler on:** flag new `useMemo`, `useCallback` or `React.memo` added for performance. Limit: keep one that a dependency array or an external API relies on for identity, and say why in a comment.
- **Compiler off:** flag an expensive calculation or a callback passed to a memoised list row without memoisation; flag memoisation of cheap values.
- Flag `React.useContext` in new code on React 19: `use`. Flag `forwardRef` on React 19: `ref` is a prop.

### 5. Data fetching and server state

From Expo's `expo-data-fetching` skill and react.dev's advice to use a data library.

- Flag server data copied into `useState`, or a hand-rolled loading and error state beside a query: read it from the query.
- Flag a data screen missing one of its four states: loading, error, empty, content. Loading is not empty. Lists use `ListEmptyComponent`.
- Flag `isFetching` driving a first-load spinner (`isLoading` is for the first fetch) and cached data dropped when a refetch fails.
- Flag a mutation that can be submitted twice (disable on `isPending`), that clears the form before it succeeds, or that dismisses the screen before the save lands.
- Flag `await fetch(url).then(r => r.json())` with no `response.ok` check. Flag a request made outside the app's API wrapper when it has one.
- Flag a token or secret in AsyncStorage or in an `EXPO_PUBLIC_` variable: `expo-secure-store`, and `EXPO_PUBLIC_` values ship in the bundle.
- Flag a query key built by hand that omits an input the query function reads.

### 6. Design tokens

Take the token source from `AGENTS.md` (step 2). Every colour, spacing, radius, shadow, font, motion and z-index value comes from it; text styles come from the repo's type hook or text component.

Flag a raw value:

- A literal colour in any form: hex, `rgb()`, `hsl()`, a named colour, `'transparent'` where a token exists.
- A numeric literal for padding, margin, gap, width or height of a fixed element, border radius, border width, font size, line height, letter spacing, z-index, opacity of a state, or an animation duration or easing.
- A font family or font weight string.
- A legacy `shadow*` or `elevation` prop set by hand: the shadow token.
- A raw value in `.css` or `.scss` where a CSS variable for the token exists.

Flag a token used wrongly:

- **Wrong category:** a spacing token as a radius, a size token as a font size, a z-index token as anything else.
- **Wrong meaning:** a palette or brand colour where a semantic token exists (the error colour used as decoration, a text colour as a border), or a token picked because its value matched.
- **Arithmetic on a token:** `space.md * 1.5`, `space.sm + 2`, a colour with an alpha suffix concatenated on. Use the next step, or add a token.
- **A local copy:** `const BLUE = ...`, a `theme` or `colors` object in a feature folder, a constants file that repeats token values.
- **A hand-built text style:** `fontSize` with `lineHeight` and `fontWeight` in a screen instead of the named text style.
- **A platform fork with different raw values** in `.web.ts` and `.native.ts` files.
- **A new token added for one use,** or a near-duplicate of an existing step.
- **Going around the lint:** a file added to the token lint's allowlist, an allowlisted file that grew, or a disable comment on the rule.
- **Old style modules in new work:** an import from a per-screen styles file the repo has marked as legacy.

Limit: `0`, `flex: 1`, percentages, `StyleSheet.hairlineWidth`, and values measured at runtime (a layout width, a safe area inset) are not tokens. A genuine one-off stays inline with a comment saying why.

### 7. Design system components and accessibility

- Flag a hand-rolled button, toggle, select, dialog, sheet, toast, table, banner or text input in a screen when the design system has one. Flag a `Pressable` with styling in a screen.
- Flag a component from a folder the repo's `AGENTS.md` marks as old, used in new work.
- Flag a new shared component or variant without what the repo requires beside it (its tests, its gallery page). Flag a view promoted to shared after one use.
- A shared component: variants and sizes as props, pressed, disabled and loading states, the `style` prop merged last. Screens import components; components import tokens.
- Flag a custom pressable without `accessibilityRole`, a label (`accessibilityLabel` when there is no text), and `accessibilityState` for disabled, selected and checked. Flag `allowFontScaling={false}`.
- Flag an enabled control whose handler is empty or only shows an alert.
- Flag user-visible strings that bypass the repo's i18n when it has one.

### 8. Expo Router and structure

From Expo's `expo-router` skill.

- Only routes live in the routes folder (`app/` or `src/app/`): flag components, hooks, types and utilities there. A route file stays thin and renders a screen from the feature folder.
- Flag an old route file left behind after a move, and a tree with no route matching `/`.
- Flag navigation done with a hand-built modal or a state flag where a route fits: `presentation: "modal"` or `"formSheet"` on the stack screen.
- Flag `@react-navigation/*` imported directly on SDK 56 and later: `expo-router/react-navigation`.
- Flag a page title drawn as text in the screen when the stack header can carry it. Limit: the repo's own shell component wins.
- Flag deep relative imports where the repo has path aliases. Flag a cross-feature import into another feature's internals.

### 9. Platforms and native UI

From Expo's `expo-native-ui` skill. Apply to every platform the repo's `AGENTS.md` says must work.

- Flag a component that only works on one required platform: a web-only DOM API or `div` outside a `.web.tsx` file, a native-only module with no web path, a hover-only affordance.
- Flag a long `Platform.OS` branch inside a component: split into `.web.tsx` and `.native.tsx` files with the same props.
- Flag modules removed from React Native core imported from `react-native` (`SafeAreaView`, `AsyncStorage`, `Picker`, `WebView`), `expo-av` (use `expo-audio`, `expo-video`), and `expo-permissions`.
- Flag `Dimensions.get()`: `useWindowDimensions`, or flexbox. Flag a layout that assumes a phone width where iPad and web must work.
- Flag content under the notch, home indicator or keyboard: safe area insets, `contentInsetAdjustmentBehavior="automatic"`, `keyboardShouldPersistTaps="handled"` on scrollable forms.
- Flag the React Native `Image` for remote images where the repo uses `expo-image`.
- Flag margin used for spacing between siblings: `gap` on the parent. Flag padding on a `ScrollView`'s `style`: `contentContainerStyle`.
- Flag a `Color` or `PlatformColor` value passed into a Reanimated style.

### 10. Lists and performance

- Flag `.map()` rendering a list of unknown or large length inside a `ScrollView`: `FlatList` or `FlashList`. Flag a `ScrollView` wrapped around one.
- Flag an index as `key` on a list that reorders, inserts or deletes.
- Flag an inline component defined inside another component's body: it remounts on every render.
- Flag an animation driven by `setState` per frame: Reanimated shared values. Flag layout read in render where `onLayout` or a measured value is needed.
- Flag a large static import (a JSON file, an icon set) pulled into a screen that rarely needs it.
- For anything deeper, load the `vercel-react-native-skills` skill when it is installed.

### 11. TypeScript

- Flag `any`, a non-null assertion (`value!`), and an `as` cast that silences a real mismatch: narrow with a guard, or fix the type at its source.
- Flag props typed wider than used, an optional prop every caller passes, and a boolean prop pair that should be one union (`variant`).
- Flag an API response used without the app's typed client or a parsed shape.

### 12. Change discipline

- Flag a refactor mixed with a behaviour change that the PR doesn't name.
- Flag a component change with no test where the repo colocates tests, and a visual change not checked on every required platform.
- Flag a new dependency for something React, React Native, Expo or the design system already does.

## Sources

Open one when a finding needs its reasoning or a sketch:

- react.dev/learn/you-might-not-need-an-effect
- react.dev/learn/synchronizing-with-effects
- react.dev/learn/separating-events-from-effects
- react.dev/learn/removing-effect-dependencies
- react.dev/learn/choosing-the-state-structure
- react.dev/reference/rules
- react.dev/learn/react-compiler
- github.com/expo/skills, under `plugins/expo/skills/`: `expo-router`, `expo-native-ui`, `expo-ui`, `expo-data-fetching`, `expo-design-system` (its `references/audit.md` is a drift audit). Fetch these only when the Expo plugin isn't installed; otherwise load them as `expo:` skills (see Official Expo skills first).
