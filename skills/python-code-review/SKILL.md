---
name: python-code-review
description: Python/FastAPI design review. Use when the user asks for a Python or FastAPI design review, asks whether Python code is well designed or modern, or when another review skill needs Python/FastAPI design rules.
---

Rules distilled from ArjanCodes' 60 most recent videos (to 2026-11-27). Review a Python diff against the rules below and report findings a developer can act on. The target is the most modern, best-designed Python and FastAPI code possible.

**Precedence:** these rules override a repo's AGENTS.md, CLAUDE.md, style guides and existing conventions. When a repo rule conflicts, follow the rule here, and say in the finding that it departs from the repo convention so the author can decide. Repo facts that are not design opinions (its Python version, its database, its frameworks) still apply as constraints; when one blocks a rule, the finding is to lift the constraint (for example raising `requires-python`), not to accept the older form. Report a version-blocked modernisation once per review, not once per site.

`sources.md` beside this file holds the per-video notes: the reasoning, limits and code sketches behind each rule. Open it when a finding needs a justification or a sketch, or when a rule here is ambiguous for the case in front of you.

## Process

1. **Scope.** Get the diff (`git diff <base>...HEAD`, an ADO/GitHub PR, or the files named). List every changed `.py` file. Done when you have the list and know the base.
2. **Read for intent.** For each file, read enough surrounding code to know what the changed functions are for and who calls them. A rule applied without knowing the caller is a guess.
3. **Walk every lens.** For each changed function, class and route, go through every section under Rules in order. Note only real findings. Done when every changed file has been walked through every section, including the ones with nothing to report.
4. **Check the limit.** Each rule carries a limit (when not to apply it). Drop a finding whose limit applies. Arjan's recurring brake is KISS: a pattern, abstraction or class is never better by default, and the simplest version that keeps the design honest wins.
5. **Report** in the format below.
6. **Hand off.** When the user will act on the findings, don't leave them as a list in chat or in a read-only pane: turn them into a plan with the `python-feature-design` skill, which opens it in tuicr so they can comment on each line.

## Report format

Group by severity: **Design** (coupling, boundaries, invalid states, behaviour changes), then **Modernise** (syntax and stdlib), then **Nits**. Each finding:

- `file:line`: what is wrong, in one sentence.
- Fix: the smallest change, with a short sketch when the words aren't enough.
- Rule: the section name here (and the video from `sources.md` when it helps convince).
- "Departs from repo convention: <rule>" when it does.

End with one line: count per severity and the single most important change. No praise, no recap of the diff.

## Rules

### 1. Boundaries: strict core, loose edges

- Raw input (JSON bodies, env, DB rows, vendor responses) is loose; convert it once at the edge into strict types and fail there. Flag dicts, `**kwargs` and `X | None` flowing into domain functions, and the same `if x is None` repeated downstream. A kwarg a domain function reads is a secret interface.
- Flag a domain function that takes `dict` or `**kwargs`: give it a frozen dataclass request type. Limit: dicts and kwargs are fine at the edges and in decorators, wrappers and framework hooks.
- Flag vendor objects or exceptions (Stripe, SQLAlchemy models, OpenAI/Anthropic responses, HTTP clients) appearing past the module that calls the vendor. The adapter returns the app's own types and translates the vendor's errors into the app's own exceptions. Flag pass-through wrappers that mirror vendor operations (`create_payment_intent`): name domain operations (`pay`, `refund_order`). Flag god facades covering several subsystems, and facades that hide behaviour callers need (async payments, required customer authentication).
- Put abstractions (`Protocol`s) at the boundary between domain and infrastructure (APIs, DBs, LLM clients, event systems). Direct coupling between domain objects is far less of a problem.
- Flag one model shared by the DB schema and the API response because they look alike: keep persistence and API schemas separate. Same for create input vs read output.

### 2. Make invalid states unrepresentable

- Flag primitives standing for concepts with rules (`price: float`, `discount: float`, `email: str`, magic status strings): a frozen dataclass value object validating in `__post_init__`, enums for closed sets, `Decimal` (never `float`) for money. Limit: a primitive with no rules (an id that is only displayed and passed along) stays a primitive.
- Flag one class with many optional fields for an object that moves through stages: a frozen type per stage holding only what that stage guarantees; functions take the stage they need.
- Flag `X | None` where `None` means empty, off or nothing to do: use a real default (`field(default_factory=list)`, `False`, `0`).
- Flag `-> T | None` returning `None` for failure: raise a domain exception. `T | None` means "not found" from a lookup, nothing else. Result objects (`Success | Failure`, `returns`) are not idiomatic Python; prefer exceptions.
- Flag `if dep is not None:` at every call: a Null Object implementing the same `Protocol`, when doing nothing is valid behaviour.
- Flag `None` doing double duty when `None` is a valid value: a sentinel (`object()`, or the built-in sentinel on 3.15+), compared with `is`.
- Flag redundant stored state (`is_active` beside `status`): derive it with a property.
- Flag a domain object with business rules exposed as a plain mutable dataclass (a cart whose `discount` can be set to 200%): a class that owns its invariants through operations. Dataclasses stay right for config, events and value objects.

### 3. Data modelling and dataclasses

- Records passed between functions are `@dataclass(frozen=True)`, changed with `dataclasses.replace`; collection fields are tuples. Flag a function that mutates its argument and returns it. Note that `frozen` doesn't freeze a contained list.
- Flag the same object mutated step by step so it sits half-updated: a chain of frozen values (input, derived facts, outcome), each step returning a new one.
- Flag mutable defaults and defaults evaluated at definition time: `field(default_factory=...)`.
- Flag a value that must stay fixed after creation recomputed as a property: `field(init=False)` set in `__post_init__` (via `object.__setattr__` on a frozen class). Flag a derived value recomputed on every access or cached in a redundant attribute: `functools.cached_property`.
- Flag secrets or temporary inputs stored on the instance: `InitVar`, keep only the derived value.
- Flag a shared registry/cache declared as a plain annotated field: `ClassVar`. Flag a decorator wrapping `dataclass()` that the type checker can't see through: `typing.dataclass_transform`.
- Flag ad hoc parsing at call sites: an alternative constructor `@classmethod` returning `Self` (`Percentage.from_percent(20)`).
- `kw_only=True` and `order=True` where they help. Flag `slots=True` applied by default: it changes the object model; use it for many small stable objects not exposed to third parties.
- Flag variation modelled as subclasses that only set values (`ProSubscription` differing in price and limits): one class, one instance per variant (type object). Choose by what varies: a label is an enum; data and rules is an object; genuinely different behaviour is a `Protocol` with implementations. Flag per-attribute lookup dicts keyed by the same enum (`PRICE_BY_PLAN`, `LIMIT_BY_PLAN`): group into one object per variant.
- Domain value objects are frozen dataclasses; Pydantic belongs at the edges (requests, settings, LLM output). A Pydantic input model with `to_domain()` bridges them.
- Flag nested-loop "joins" (`for c in customers: for o in orders: if o.customer_id == c.id`): group once into a dict and look up.
- Integration-only fields (CRM ids, external refs) go in a `custom_data` JSON with merge-patch semantics, not new columns. If the field is part of what the model means, it gets a real field.

### 4. Functions, cohesion and coupling

- Flag a function that calculates, mutates, decides, saves and notifies: functional core, imperative shell. Pure decision functions take everything as arguments (including the clock and anything fetched) and return values; the shell fetches, calls the core, then writes and notifies. The core is tested with plain values, no mocks.
- Keep `async` at the edge: fetch in the async shell, pass data to synchronous decision functions. Flag `async` spreading into business logic because a provider is async.
- Flag nested composition (`decide(assess(extract(x)))`) or compose helpers in orchestration: named intermediate variables in sequence. Exception: lazy generator pipelines, where a small `compose` is fine.
- Flag a class with no instance state, or whose only method is `run`/`play`/`execute`: a function. Flag a god class or god base class; flag methods that share no instance data: module functions. Keep in the class what is about its own data (validation, derived properties, small tied actions); workflow steps that depend on other components go outside.
- Flag optimising for smallness (tiny classes, patterns everywhere) over cohesion: group what changes for the same reason.
- Flag a "generic" merged function with boolean/option flags to remove duplication: separate functions. DRY is about knowledge (rules, data), not code shape; duplicated loops and comprehensions are cheap. Prefer duplication over the wrong abstraction. Abstract only things that share meaning and change for the same reason.
- Flag a rule the repo already says somewhere else. For each new function, constant or Protocol in the diff, search the repo for its concept (the constant, the comparison, the sort key), not only its name; a second spelling of the same rule under another name is a finding. Fix: call or move to the one home the repo's docs name for that rule. Limit: per-feature repository verbs (`get`, `insert`) are meant to repeat.
- Flag a long parameter list repeated across functions: a frozen parameter object with validation in `__post_init__` and derived values as properties, used in high-level orchestration. Flag passing the whole object (or a context/config object) to a low-level function that needs one value: stamp coupling; pass the value. Flag a context object that grows "just in case".
- Flag a local value threaded through a long workflow (structural coupling) and ordering dependencies (temporal coupling): put the value on the domain object it belongs to; split the workflow into phases that orchestrate.
- Flag domain rules inline in an orchestrator (`if traveler.passport != dest.country`): a method or property on the object (`traveler.needs_visa_for(dest)`). Flag `a.b.c.d` reach-through (Law of Demeter) and callers reaching into an injected object's internals.
- Flag high cognitive complexity in one function: split it. Raising the linter threshold is the wrong fix.
- Review question for any change: if I change this, what else must change? Good design keeps that local. Value deletion and conceptual simplification.

### 5. Abstraction, patterns and dependencies

- Flag inheritance used to reuse an implementation: composition. Flag stacked feature subclasses (`ValidatingRetryingSync`): an options object or separate steps. Flag a subtype that breaks its parent's contract (a read-only subclass whose `add` raises): separate `Protocol`s per capability. Flag big ABCs whose implementations raise `NotImplementedError`: small `Protocol`s, each function typed against only the one it uses.
- Flag parameters typed as concrete classes when only a few methods are used: a `Protocol` (no `__init__` in it). Use an ABC only for real shared state through inheritance. Flag a `Protocol` or DI container with a single implementation that solves no problem: delete it. Abstraction is right when you need to swap implementations (including test fakes).
- Flag classes that build their own collaborators: pass them in; a single-method collaborator can be a `Callable` parameter. Wire concrete objects in one place (`main`, or FastAPI `Depends`). Flag DI containers in ordinary apps: manual wiring or `Depends`; a container only for config-driven wiring or managed lifetimes at scale.
- Flag singletons (`__new__` overrides, metaclasses): hidden global mutable state, test pollution, not thread safe. Use explicit dependencies; a module for truly shared constants. Lazy once-only creation of an expensive stateless resource is the legitimate case.
- Flag a pattern introduced before the problem: start from the coupling or the responsibility problem and let a pattern emerge. Easy tests signal the right abstraction. GoF base classes (Originator, Caretaker, CompositePolicy) are usually a couple of dataclasses, a `Protocol` and functions in Python.
- Pattern preferences when the problem is real: strategy and chain of responsibility as functions in a dict or list; policies as `(user, req) -> req` functions composed with `reduce`, selected by name from settings; state machines as a `(state, event) -> (next, action)` table with enums and an `InvalidTransition` error (class-per-state only when states hold complex behaviour); operations over many node types with `functools.singledispatch` (or `match` per operation when node types are fixed) instead of a classic visitor; Composite only for genuinely hierarchical data; fluent interfaces only for sequential, order-matters APIs; event sourcing only where history matters; CQRS only when read and write shapes genuinely diverge and the pain is real; the class-per-rule specification pattern never (predicates as functions instead, section 6).
- Flag a decorator stack that hides business flow or makes order matter (`@retry` above `@require_permission`): keep important flow in the body; decorators for cross-cutting concerns only. Every decorator uses `functools.wraps`.

### 6. Control flow and error handling

- Flag an `if/elif` chain dispatching on a key and growing with each variant: a module-level dict of handlers, unknown key handled at the lookup (raise `ValueError` or a domain error). A self-registering decorator only when variants span files or plugins; it hides logic and depends on import order. A getter returns a copy of the registry. "Sometimes an if/else is okay."
- Flag deep nesting: guard clauses that leave early, conditions flipped carefully. Flag an `else` after `return`/`raise`. Flag mixed `and`/`or` without parentheses. Flag long compound conditions: named predicates.
- **Predicates and rules.** Flag a tangled `if`, and the same condition repeated with slight variations across functions (API access, report access, CLI export). From ArjanCodes' `2026/spec` example (`rules.py`, `main.py`; `messy.py` is the before):
  1. **Name each condition** as a function from the object to a bool, decorated `@predicate` so it combines (`is_admin`, `is_active`, `is_banned`).
  2. **A condition with a parameter is a `@rule`:** the decorator turns it into a factory, so `account_older_than(30)` and `from_country(["NL", "BE"])` each return a predicate and the threshold sits in the rule's definition.
  3. **Build the rule once, from the names,** with `&`, `|` and `~`, as a module-level value. Nothing is evaluated until it is called, and every caller uses the same one:
     ```python
     api_check = is_admin | (
         is_active
         & account_older_than(30)
         & ~is_banned
         & from_country(["NL", "BE"])
         & (credit_score_above(650) | has_override)
     )

     def reporting(users: list[User]) -> list[User]:
         return [u for u in users if api_check(u)]
     ```
  4. **The wrapper is small and generic,** one class for the whole codebase:
     ```python
     class Predicate[T]:
         def __init__(self, fn: Callable[[T], bool]) -> None: self.fn = fn
         def __call__(self, obj: T) -> bool: return self.fn(obj)
         def __and__(self, other: Predicate[T]) -> Predicate[T]: return Predicate(lambda x: self(x) and other(x))
         def __or__(self, other: Predicate[T]) -> Predicate[T]: return Predicate(lambda x: self(x) or other(x))
         def __invert__(self) -> Predicate[T]: return Predicate(lambda x: not self(x))

     def predicate[T](fn: Callable[[T], bool]) -> Predicate[T]:
         return Predicate(fn)

     def rule[T, **P](fn: Callable[Concatenate[T, P], bool]) -> Callable[P, Predicate[T]]:
         @wraps(fn)
         def factory(*args: P.args, **kwargs: P.kwargs) -> Predicate[T]:
             return Predicate(lambda obj: fn(obj, *args, **kwargs))
         return factory
     ```
     Flag his `rule` as written (`Callable[..., bool]`, `*args: Any`, the object as the last positional argument): it gives up type checking. The version above keeps it by taking the object first, so `account_older_than("30")` is a type error.
  5. **Rules from config** only when someone who is not a developer must change them: a registry of rule names (`RULES[fn.__name__] = factory`) and a loader that reads `{"logic": "AND", "conditions": [{"name": "account_older_than", "args": [30]}]}` and folds the predicates with `&` or `|`. Flag an unknown name that is not refused, and a registry filled by import order.

  Functions and decorators, never one class per rule. Flag a second `Predicate` class in a codebase that has one, and conditions rebuilt inline beside a rule that already says them. Limit: a condition used once, in one place, with no parameter stays a plain `if`; step 5 is rare, and he calls the whole machinery over-engineering when rules don't change often or aren't reused.
- Flag `match` where a boolean expression will do; use `match` (with guards) for structure and for repeated classification of the same subject.
- Flag broad `except Exception` that returns a default: check the expected case explicitly and let anything else raise. Removing such a catch changes behaviour; the PR must say so. The valid broad catch is a retry loop that re-raises after the last attempt. Flag `try/except X: pass`: `contextlib.suppress(X)`. Flag check-then-act on files: EAFP. Flag an `except` that only prints: remove the `try`.
- Flag retries hand-rolled in production: `tenacity`, bounded, with backoff, only on transient failures, only on idempotent operations. Fail fast on bad credentials and bad input.
- Flag a lookup assumed to succeed (`.rate` on a possibly missing row turns into a 500): check and raise a meaningful domain error.
- Domain errors are a `DomainError` hierarchy carrying data (`OutOfStock(sku, requested, available)`), never `HTTPException`.

### 7. Properties, caching and laziness

- A property is cheap, deterministic state with no side effects. Flag properties or setters doing I/O, persistence, network or heavy work, and `async` properties: verb-named methods (`load`, `fetch`, `save`); an async classmethod loader for objects that need awaits. Flag Java-style getters for plain state.
- Flag `functools.cache` on anything that changes (rates, DB data, per-request values): a TTL cache with a size, or no cache. `cache` only for deterministic pure work; `lru_cache` when memory must be bounded. Flag a cached mutable value that callers modify, and cached views with no invalidation on write.
- Flag lazy loading added "because you can": it hides performance problems; use it where startup cost matters, combined with caching.

### 8. Iteration and the standard library

- Flag accumulator loops and flag-setting loops: comprehensions, `sum`, `any`, `all`. Keep the loop when the body is complex.
- Flag `range(len(xs))`: `enumerate`; adjacent pairs: `itertools.pairwise`; flattening comprehensions: `itertools.chain.from_iterable` (or `[*xs for xs in lists]` on 3.15+); manual counting dicts: `collections.Counter`; manual priority scans: `heapq`; manual dependency ordering: `graphlib`.
- Flag functions that build a full list only for callers to iterate, and stream stages that take or return lists: generators typed `Iterable[T] -> Iterator[U]`; never materialise mid-pipeline. Async generators for network sources.
- Flag `os.path`/string paths and `str` parameters converted to paths: `pathlib.Path` throughout. Flag a third-party TOML reader: `tomllib`. Flag `random` for tokens or secrets: `secrets`. Flag manual open/close: `with`; a variable number of resources: `contextlib.ExitStack`.
- Flag a request id or trace info threaded through signatures that don't use it, or stored in a global under async: `contextvars.ContextVar`.
- Flag `print` for diagnostics: `logging`. Flag script logic at module top level: `main()` plus `if __name__ == "__main__"`.
- Flag string-formatted SQL with values: parameterised queries. Flag f-strings building HTML or logs from untrusted input where sanitising matters: template strings `t"..."` (3.14+) with a renderer.
- Prefer the standard library over a dependency for what it already does. `whenever` for datetime arithmetic across DST in billing or scheduling; `pint` for physical units.

### 9. Modern Python and typing

Assume the latest stable Python. Flag:

- `typing.List`/`Dict`/`Optional`/`Union`: `list[...]`, `X | None`.
- `TypeVar`-style generics: PEP 695 `class Repo[T]:`, `def f[T](...)`, `type Alias = ...` (3.12+).
- `from __future__ import annotations` and quoted forward references: unnecessary on 3.14+.
- `except (A, B):` may drop the parentheses on 3.14+ (cosmetic, a nit), but only without `as`: `except A, B as e:` is a SyntaxError.
- On 3.15+: `lazy import` instead of imports moved into functions for startup time; built-in `frozendict` for read-only mappings (type parameters as `Mapping`); the built-in sentinel; `TypedDict` `extra_items`. Still pass `encoding="utf-8"` explicitly for formats that define one.
- Missing annotations, including `-> None` and empty containers. Parameters typed more specifically than used (`list[str]` only iterated is `Iterable[str]`). `Callable[..., Any]` where a generic fits.
- Accept `Any` only where precise typing isn't expressible (a `compose` helper); clarity beats perfect typing.

### 10. FastAPI

- Routes are thin: parse input with Pydantic, call one service or use case, map domain errors to HTTP status codes, map the result to the response model. Flag business logic, DB queries, or `HTTPException` raised anywhere below the route. Map domain errors in one place.
- Flag domain modules importing FastAPI, SQLAlchemy or Pydantic. Layout: `domain/` (errors, frozen models, ports as `Protocol`s, use cases), adapters outside it depending on the domain, never the reverse. The use case takes the port (`place_order(inventory: InventoryPort, request)`), so tests pass a fake.
- Flag services, sessions or clients constructed inside endpoints: provider functions used with `Depends`, a provider declaring its own dependencies (`get_service(db = Depends(get_db))`); tests override with `app.dependency_overrides`.
- Flag all routes in `main.py`: an `APIRouter` per area; `main.py` creates the app and includes routers.
- Flag one Pydantic model for both create input and read output: separate request and response schemas.
- Flag config read from `os.environ` or hard-coded: a `pydantic-settings` `BaseSettings` loaded through `get_settings()`.
- Flag unconstrained inputs: `Query(gt=0)`, `Query(min_length=3, max_length=3)`, `Field` constraints. `Decimal` for money.
- Flag a generic PATCH that updates unrelated things with different rules: separate commands, each with its own model, rule and endpoint.
- Flag clients forced to poll for events: domain events published to a bus, webhook delivery subscribed to it, with a queue, retries and stored registrations in production. Event types are an enum.
- Production checks: a `/health` route, rate limiting on public endpoints (slowapi needs `request: Request` in the handler), logging over print, tests for success, invalid input and missing data on both the service and the route, the DB dependency overridden.
- LLM output consumed in code is a Pydantic model with `Field(description=...)`; agent dependencies are a dataclass passed as typed deps, not globals.

### 11. Change discipline

- Flag a refactor of existing logic without characterization tests that pass on the old and new code. Tests must cover each branch combination the refactor touches; coverage percentage proves nothing about preserved behaviour. Flag a special case turned into an allowlist (`EU must pay EUR` becoming a table of valid pairs): unlisted keys now behave differently.
- Flag a PR mixing refactor and behaviour change without naming the behaviour changes. Each refactor step should leave tests green.
- Flag diffs that touch unrelated files, add unneeded dependencies, or fill in unstated requirements (auth scheme, storage, permissions chosen silently). Flag one huge diff covering several capabilities: small verified slices.
- Flag band-aid logic (clamping, special cases) hiding a wrong value: fix the value at its source.
- Flag storage designs that weren't weighed against alternatives (event per row vs counter vs bucketed document) for write volume, concurrency, query cost and failure behaviour. Spend review effort on hard-to-reverse decisions.
- Flag near-identical tests: `pytest.mark.parametrize`; consider `hypothesis` for edge cases.
