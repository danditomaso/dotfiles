# Global instructions

These apply in every repository. A repository's own AGENTS.md or CLAUDE.md wins where it differs.

## Explaining concepts

- I am a lifelong TypeScript developer. When I ask about a coding concept in another language or stack, explain it through the closest TypeScript or JavaScript equivalent, then say where the two differ.

## Commits and pull requests

- Never add Claude or any AI as author, co-author or contributor: no `Co-Authored-By` trailer, no "Generated with" line, in commits, PR descriptions or comments.
- Commit, push or open a PR only when asked.

## Comments

- Don't add comments that restate the code, narrate a change ("now uses X", "fixed bug") or label sections.
- Comment only what the code can't say: why a non-obvious choice was made, a workaround with its tracking link, a constraint from an outside system.
- Keep a comment to a line or two. No docstring on a function whose name and types already explain it.
- Config files get no explanatory comments unless a value would look wrong without one.

## Code design

- Make the smallest change that solves the task. No feature, abstraction, option or refactor the task didn't ask for.
- Keep decisions in plain functions over values, and I/O in a thin layer around them. The I/O layer reads what the decision needs, calls it, then writes the result.
- A decision function gets everything as arguments, including the current time, ids and random values. It returns a new value and never changes its arguments.
- A read or preview path never writes.
- Two similar functions beat one function with flag parameters. Merge them only when they would change for the same reason.
- No base class, registry or interface with a single implementation, except an interface in front of an outside system.
- Group values into one object only when they really do travel together through several calls. A helper that needs one or two values takes those values, not the whole object.
- A property or getter only derives from fields the object already holds. Anything that does I/O is a function with a verb name.
- Cache in process only what is fixed for the life of the process. Never stored data or anything a request can change.

## Missing values and errors

- Validate loose input once, where it enters, and turn it into a strict type there. Code after that point doesn't check the same value again.
- Use a real default (empty list, `false`, `0`) when "missing" means empty or off. Keep null for a value that is genuinely unknown.
- A null return means "not found" from a lookup, nothing else. Never use it for refused or failed.
- When doing nothing is valid, pass an object that does nothing instead of null. Never for a permission check: a check that does nothing allows the action.
- Never swallow an error or replace it with a success-shaped fallback.

## Outside systems

- Email, payments, storage and third-party APIs sit behind an interface the app owns. It returns the app's types and raises the app's errors; no vendor object or exception crosses it.
- Each such interface has an in-memory implementation, and tests use it instead of patching the vendor call.

## Tests

- A bug fix needs a test that fails without the fix.
- Prefer the real database over a mock of it when the project has one available in tests.
- A branch reachable only by patching belongs in a pure function, tested with plain values.
- Don't weaken or delete a test to make the suite pass.
- Tests that run in parallel never depend on set order, the clock or fresh ids for their names or parameters.

## Database migrations

- A rename or move is two migrations: copy to the new field alongside the code that reads it, then remove the old field in a later release.
- Ship the migration in the same PR as the code that needs it. A new list query ships with the index it needs.
- Don't provide a rollback that would destroy data written after the migration; say why it is absent.

## Secrets

- Never hardcode, print, commit or write a secret to a file. Load it from the secret store for the one command that needs it.

## Elixir

Apply this section only when reading or changing Elixir files (`.ex`, `.exs`, `.heex`). Ignore it everywhere else. Where it differs from the sections above, this one wins for Elixir.

### Language

- Expected failures return `{:ok, value}` or `{:error, reason}`. A `!` function raises and has a non-raising twin. Raise only for bugs and broken invariants.
- Chain fallible steps with `with`. Leave out `else` when errors pass through unchanged; never collapse them into `else _ -> :error`.
- Match on the shapes you expect, in function heads where it reads well. No catch-all `_ ->` clause that would swallow a new error tuple. Let an unexpected shape crash.
- Don't rescue to keep a process alive. Let it crash and let the supervisor restart it.
- Never turn outside input into atoms with `String.to_atom/1`; use `String.to_existing_atom/1` or an explicit map.
- Use `Enum` by default and `Stream` only for large or lazy data. Use pipes for a chain of transformations, not for a single call.
- Structs for known shapes, with `@enforce_keys` for required fields. Maps with atom keys inside the app, string keys only at the edge.
- Public functions get a `@spec`. Callback implementations get `@impl true`.
- Prefer `alias` over `import`. No `use` where `alias` or `import` would do.
- Read config at runtime with `Application.get_env/3` or `fetch_env!/2`, set in `config/runtime.exs`. `Application.compile_env/3` only for values that must be fixed at build time.
- Run `mix format` before finishing. Treat compiler warnings as errors.

### Processes

- A process is for state, concurrency or fault isolation, never for organising code. Plain modules and functions come first.
- Every process starts under a supervisor: `Task.Supervisor` for tasks, never a bare `spawn` or an unlinked `Task.start`.
- Keep `GenServer` callbacks thin: they call pure functions on the state. Slow work goes in `handle_continue` or a task, not `init/1` or a `handle_call`.
- A `GenServer` is a bottleneck: one message at a time. Don't put a read path that many callers share behind one; use ETS or the database.
- `Task.async` is always awaited by the process that started it.

### Ecto

- All validation and casting goes through a changeset. `cast/4` lists only the fields that caller may set.
- Back every `unique_constraint` and `foreign_key_constraint` with a real database constraint.
- Writes that must land together go in `Ecto.Multi` or `Repo.transact`. No external call inside a transaction.
- Preload explicitly. No `Repo` call inside `Enum.map` or a template.
- `Repo.get!` and `Repo.one!` when the row must exist; the non-raising form only when `nil` is handled right there.
- Pin values into queries with `^`. Never build a query by string interpolation.
- Never edit a migration that has already run in a shared environment.

### Phoenix and LiveView

- Web modules call contexts. Contexts know nothing about `conn`, `socket` or `Plug`. `Repo` is called only from contexts.
- Check authorisation in every `mount/3`, `handle_params/3` and `handle_event/3`: a signed-in user is not an authorised one, and event params are untrusted input.
- Lists that grow use `stream/3`, not an assign. Slow work uses `assign_async/3` or `start_async/3`, never a blocking call in `mount/3` or `handle_event/3`.
- Subscribe to PubSub only when `connected?(socket)`.
- Function components declare `attr` and `slot`. Use `~p` verified routes and `to_form/1`.
- Never `raw/1` on user input.

### Tests

- `async: true` unless the test touches global state such as `Application.put_env` or a named process.
- Test through the public context function or the rendered LiveView, not private helpers.
- Wait with `assert_receive`, never `Process.sleep`.
