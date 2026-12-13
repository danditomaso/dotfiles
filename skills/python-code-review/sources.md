# Source notes: ArjanCodes, 60 most recent videos (to 2026-11-27)

Per-video rules distilled from the transcripts, in "Flag -> Prefer. Limit" form. SKILL.md is the condensed version; read here for the reasoning, the limits and the code sketches behind a rule.


## How to Stay in Control When AI Writes Your Code (https://youtu.be/xoBm-KUZwHs)

Mostly process advice; reviewer-applicable parts:

- Flag: a feature implemented with no visible decision about what the data must answer (e.g. "track clicks" built without deciding whether totals, per-day counts, bot filtering or dedup are needed) -> Prefer: ask what the behavior, information and constraints actually are before judging the data model. Limit: none stated.
- Flag: a storage design that picks one extreme without weighing alternatives. His example for click tracking: one document per event (flexible analytics, but millions of records and storage/query cost), a single counter (simple, needs atomic increments under concurrency, no history), a list of timestamps in one document (unbounded field growth, not every database supports it) -> Prefer: compare alternatives; he chose one document per campaign per day holding a counter (keeps daily analytics, bounded document count). Limit: no option is perfect; each trades flexibility against volume.
- Flag: a design whose consequences were not considered: write volume under load spikes, concurrency, analytics query cost, need for caching, behavior when the database or network is unavailable -> Prefer: review these explicitly. Limit: spend review effort on decisions that are hard to reverse (database choice, hosting, architecture); cheap-to-change decisions need less scrutiny.

## Functional Programming Will Make You a Better Python Developer (https://youtu.be/bcdZlYPn3BA)

- Flag: one function that calculates, mutates its input (sets a risk score, flags it), decides, saves to the database and sends an alert -> Prefer: pull the pure calculations out first (ask "what here is just a calculation?"), e.g. `country_risk(tx, customer) -> float`, `amount_risk(...) -> float`, `calculate_risk(...)` summing them. Limit: none; this is the first, simplest step.
- Flag: a calculation that quietly fetches what it needs from elsewhere -> Prefer: pure function with dependencies passed as arguments; same input, same output, changes nothing outside itself. Easy to test without mocking a database or notifier. Limit: an application cannot be fully pure; the goal is to be clear where side effects are, not to remove them.
- Flag: the same object mutated step by step (gets a normalized amount, then a risk score, ...), so readers must know what already happened to it and it can sit in an invalid intermediate state -> Prefer: a series of transformations, each step taking a value and returning a new frozen dataclass (Transaction -> Features -> RiskAssessment -> Decision). Use `tuple` not `list` for collection fields of frozen dataclasses.
  ```python
  @dataclass(frozen=True)
  class RiskAssessment:
      score: float
      reasons: tuple[str, ...]

  def analyze(tx, customer) -> Decision:
      features = extract_features(tx, customer)
      assessment = assess_risk(features)
      return make_decision(tx.id, assessment)
  ```
  Limit: Python is not designed around immutability everywhere; do not copy huge data structures just to stay pure. Use immutability where it makes the flow easier to reason about.
- Flag: nested composition (`make_decision` calling `assess_risk` calling `extract_features`) or a custom compose operator -> Prefer: a sequence of calls with named intermediate variables in the orchestrating function; easier to read and debug in Python. Limit: none stated.
- Flag: model loading, database, feature store, caching, logging, retries or API calls mixed into decision logic -> Prefer: functional core, imperative shell: pure decision functions take data (including e.g. a model prediction) as arguments; an outer service fetches inputs, calls the core, persists and alerts. Core tested with plain values; only the shell needs integration tests. Fits ports and adapters. Limit: the shell is imperative and that is fine.

## 7 Things AI Coding Agents Get Wrong (Because You Let Them) (https://youtu.be/oFtTodDCbkE)

- Flag: outdated typing syntax: `from typing import List, Optional`, `Optional[X]`, old-style `TypeVar` generics -> Prefer: built-in `list[...]` (3.9+), `X | None` (3.10+), PEP 695 generic syntax `class Repo[T]:` / `def f[T](...)` (3.12+). Enforce with Ruff where possible. Limit: when the project must support an older Python, older syntax is fine. He notes AI still regularly emits old-style generics even when told the Python version.
- Flag: a change that fills in unstated requirements (e.g. "add authentication" picking sessions vs tokens, OAuth vs passwords, credential storage, permissions on its own) -> Prefer: requirements written down (prompt or PRD) and checked against. Limit: no PRD for a few-line change.
- Flag: a diff touching unrelated files or assets (his example: favicon rewritten during a landing-page text change), dependencies, routing or branding -> Prefer: minimal change scoped to the task. Limit: none.
- Flag: one huge diff covering several capabilities (subscriptions + payments + notifications + reporting) -> Prefer: small slices, each verified (domain logic, persistence, API, tests) before the next. Limit: slower, accepted for quality.
- Flag: an `if/elif` chain on a format/type key that grows with each new variant (CSV, JSON, PDF, then Excel appended as another branch) -> Prefer: a function per variant plus a dict mapping key to a callable type; adding a variant adds an entry, not a branch.
  ```python
  ReportGenerator = Callable[[Data], bytes]
  GENERATORS: dict[str, ReportGenerator] = {"csv": to_csv, "json": to_json, "pdf": to_pdf}
  def generate_report(fmt: str, data: Data) -> bytes:
      return GENERATORS[fmt](data)
  ```
  Limit: KISS; patterns and abstraction are not automatically better. Compare options (Protocol, mapping of functions, keeping the conditional) and their trade-offs.
- Flag: plausible code with untested edge cases; tests that only cover the cases the code was written for -> Prefer: pytest, Ruff, Pyright as guardrails; tests derived from the specified behavior, not the implementation. Limit: passing checks does not prove the design or UX is good.
- Flag: "it works" changes that duplicate logic, add unnecessary dependencies or increase coupling -> Prefer: ask in review: what complexity did this introduce, what was duplicated, is there a simpler design. Limit: none.

## The Visitor Pattern in Python (And Better Alternatives) (https://youtu.be/45MgUX_ih0s)

Frames the problem as a matrix of node types x operations.

- Flag: methods for every operation on every node class (`to_html`, `accessibility_issues`, `collect_assets` on each) when new operations keep being added -> nodes become "a catalog of unrelated things". Limit: methods on the model are right when behavior belongs to the model, or when new node types are common but new operations are not.
- Option: plain frozen dataclass nodes plus one function per operation with a `match` on node type. Groups each operation in one place; good when node types are static. Trade-off: a new node type needs a new case in every function.
- Option: classic visitor (a `Protocol` with `visit_paragraph`, `visit_image`, ...; nodes have `accept`), generic over the return type with modern syntax (`DocumentVisitor[str]`). Fits a stable model with frequently new operations. He prefers the function-plus-match version in modern Python as shorter and more Pythonic. Trade-off: new node type means every visitor needs a new method.
- Option: dict keyed by `(node_type, operation)` to handler, plus a defaults dict for missing combinations (no-op handlers). Limit: he concedes it gets messy with several dicts.
- Prefer (his favorite when node types and operations vary independently): `functools.singledispatch` per operation, base implementation raising `TypeError` or returning a default, `@op.register` per node type; supports recursion over children, no visitor objects or dicts.
  ```python
  @singledispatch
  def render_html(node) -> str:
      raise TypeError(f"cannot render {type(node).__name__}")

  @render_html.register
  def _(node: Paragraph) -> str: ...
  ```

## 7 Python Features That Make Your Code Worse (https://youtu.be/RHCyTWaRZSk)

- Flag: a `@property` that does expensive or remote work (opens a DB connection, fetches data, validates a VAT id, then computes) -> Prefer: a regular method, named with a verb like `get_...`, `async` if latency is involved. Limit: properties are right for cheap, unsurprising computed attributes from data already held (`full_name`, cart total for a normal-sized cart).
- Flag: a domain object with business rules modeled as a plain `@dataclass` with public mutable fields (a cart whose `discount` can be set to 200%) -> Prefer: a regular class owning its invariants through operations (`add_item` rejects non-positive prices, `apply_discount` only in 0..1). Limit: dataclasses remain great for configuration, events, value objects; just do not make every domain object one.
- Flag: `match` used where a simple boolean check suffices (matching a user structure just to read `is_admin`) -> Prefer: the direct expression. Limit: pattern matching shines for matching structure; may be justified if the logic is expected to combine several fields soon.
- Flag: `functools.cache` on data that changes (exchange rates); cache never expires, giving stale data -> Prefer: explicit lifetime and size, e.g. `cachetools.TTLCache(maxsize=..., ttl=...)` with `@cached(cache)`. Limit: caching is fine when you are clear about its limits.
- Flag: a stack of decorators (`@audit @retry @transactional @require_permission`) hiding business flow; ordering is unclear (retry before permission check is pointless; should auditing happen on refusal?), and retrying a create risks duplicates -> Prefer: put important flow in the body; decorators for genuinely cross-cutting concerns such as logging or profiling. Limit: decorators are fine for cross-cutting behavior.
- Flag: `async` spreading into business logic because a provider is async -> Prefer: keep async at the edge: fetch data in the async shell and pass it into a synchronous decision function (`decide_checkout(order, profile)`), which may also remove the need for a policy class. Alternative: a blocking adapter wrapping the async API with `asyncio.run`, but it fails if already inside an event loop. Limit: async is an infrastructure concern, not a business logic one.
- Flag: `slots=True` applied by default -> it changes the object model (no `__dict__`, no setting new attributes) and can surprise users of the class. Prefer: use slots only for many small, stable objects in a protected part of the app, not in classes third parties use. Also flag dynamically assigning new attributes to instances in general: it loses type information.

## The Memento Pattern: Saving State Without Breaking Encapsulation (https://youtu.be/ZXAt8AP3DnY)

- Flag: undo implemented by hand-writing a reverse operation for every mutation -> Prefer: the object that owns the state creates and restores an immutable snapshot (frozen dataclass, tuples instead of lists). Limit: reverse operations / command pattern are better when snapshots would be large, individual changes are small, or the operations are meaningful domain concepts or part of an audit trail. Combining (commands plus occasional checkpoints) is valid.
- Prefer: the history/caretaker depends only on a capability, expressed as a generic `Protocol`, not on the concrete class; the originator satisfies it structurally without inheriting.
  ```python
  class Snapshotable[T](Protocol):
      def snapshot(self) -> T: ...
      def restore(self, snapshot: T) -> None: ...

  class History[T]:
      def __init__(self) -> None:
          self._snapshots: list[T] = []
      def save(self, obj: Snapshotable[T]) -> None:
          self._snapshots.append(obj.snapshot())
      def undo(self, obj: Snapshotable[T]) -> bool:
          if not self._snapshots:
              return False
          obj.restore(self._snapshots.pop())
          return True
  ```
- Flag: a snapshot that serializes every attribute -> Prefer: capture only the state relevant to the restore's purpose (undoing a rename should not rewind `last_run_at` or execution counts); exclude connections, locks, file handles, caches. The snapshot documents the state boundary.
- Flag: restore used as if it undoes side effects -> it cannot unsend an email, reverse an API call or refund money; external effects need transactions or compensating actions.
- Flag: Originator/Memento/Caretaker base classes added because the GoF book names them -> Prefer: a couple of frozen dataclasses, a Protocol and a small generic class. Also do not add memento for a tiny object you can simply copy; watch memory with large states and many snapshots.

## Python 3.15 Is a Bigger Update Than I Expected (https://youtu.be/bgeqL4Btou0)

All features below are Python 3.15+.

- Flag: imports moved inside functions to save startup time (scatters dependency declarations) -> Prefer (3.15+): `lazy import pandas` at module top. Limit: import errors and import side effects then surface at first use, not at startup; he would not make lazy importing the default.
- Prefer (3.15+): built-in `frozendict` for read-only mappings; hashable when keys and values are, so usable as a cache or dict key. It is not a `dict` subclass: type parameters that only need mapping behavior as `collections.abc.Mapping`.
- Flag: `_MISSING = object()` sentinel -> Prefer (3.15+): the built-in sentinel type (useful repr, preserves identity when copied, picklable at module scope, usable in type expressions). Always compare sentinels with `is`, never `==`.
- Prefer (3.15+): unpacking in comprehensions to flatten: `[*xs for xs in lists]`, and the dict equivalent with `**`.
- Note (3.15): UTF-8 is the default text I/O encoding regardless of locale. Limit: still pass `encoding="utf-8"` explicitly for file formats that define an encoding ("explicit is better than implicit").
- Prefer (3.15+): `TypedDict` with `extra_items=` to type additional keys. `TypeForm` is mainly for library authors.
- Tooling: `profiling.sampling` (Tachyon) for low-overhead sampling profiles, can attach to a running process; needs elevated OS permissions. Do not read JIT improvements as a fixed speedup.

## A personal update: Life, AI, and ArjanCodes (https://youtu.be/kAsvDoM9WJw)

No code content. One code-relevant remark: good design is about simplifying and removing code, which runs against generative AI producing massive pull requests; a reviewer should value deletion and conceptual simplification.

## This Design Pattern Replaces an Entire Class Hierarchy (https://youtu.be/IdwdqdywNOM)

- Flag: subclasses that only set different data values in `__init__` (FreeSubscription, ProSubscription, BusinessSubscription differing only in price, limits, features) -> a class hierarchy storing business configuration. Prefer: the type object pattern: one `SubscriptionPlan` class, one instance per plan (free, pro, business) holding its settings, and a `Subscription` that has a plan (not "is a" pro subscription). Limit: with three stable plans he "wouldn't lose sleep" over subclasses.
- Flag: per-attribute lookup dicts keyed by plan enum (`PRICE_BY_PLAN`, `MAX_PROJECTS_BY_PLAN`, `FEATURES_BY_PLAN`) -> knowledge about one plan is scattered, and forgetting an entry for one plan crashes at runtime. Prefer: group it into a plan object. Limit: fine when there are only a few settings.
- Decision rule: variation is just a label or category (status: active, past due, canceled) -> an enum. Variation carries data and rules -> make it an object (type object). Variation is fundamentally different behavior (fixed vs usage-based pricing) -> polymorphism via classes or a `Protocol`. Ask what actually varies: a value, domain data, rules or behavior.
- Composition: a plan object holding a `PricingModel` Protocol implementation (`FixedPricing`, `UsageBasedPricing`) combines both.
- Where plans live: fixed plans that change only on deploy -> immutable objects in a `plans.py`. Plans editable without deploy -> load from the database (subscription stores a plan id). Limit: copying a plan's features onto each customer record leads to inconsistencies when the product changes; more combinations to test; reading config from the DB on every use can be slow.

## How to Stop Third-Party APIs From Ruining Your Code (https://youtu.be/vskwNNdnqMc)

- Flag: business logic calling a vendor SDK directly (Stripe customers, payment intents, metadata conventions, vendor error classes) in every place that needs it -> Prefer: a facade so the domain does not know the vendor's model.
- Flag: a facade whose methods still return vendor objects (`PaymentIntent`) or let vendor exceptions (`stripe.CardError`) escape -> coupling remains. Prefer: the facade is a boundary: define a `Protocol` in domain terms returning your own result type; the vendor implementation catches vendor errors and maps them to that result.
  ```python
  class Payments(Protocol):
      def pay(self, order: Order, method: PaymentMethod) -> PaymentResult: ...

  class StripePayments:  # satisfies Payments
      def pay(self, order, method) -> PaymentResult:
          try: ...  # customer lookup/create, PaymentIntent, confirm
          except stripe.CardError as e:
              return PaymentResult(ok=False, reason=...)
  ```
- Same rule for other systems: do not let weather API responses, Pygame vectors, SQLAlchemy models or OpenAI/Anthropic response objects spread through the business layer; extract what you need into your own objects at one place.
- Testing: a proper facade lets tests swap in a fake implementing the same Protocol.
- Flag: pass-through wrapper mirroring vendor operations (`create_payment_intent`, `confirm_payment_intent`) -> Prefer: domain operations (`pay`, `refund_order`).
- Flag: a "god facade" covering payments, invoices, subscriptions, customers, coupons -> Prefer: cohesive separate services.
- Flag: a facade hiding behavior callers need (pretending payments are always synchronous, hiding that customer authentication is required) -> expose the concept.
- Terminology: adapter converts one interface to another (often so it can be swapped); facade simplifies access to a complex subsystem. Different goals.


## You Think This Is Good OOP... It's Not (https://youtu.be/RqcEK7sWesQ)

- Flag: a class inheriting from classes it is not ("is-a" fails), e.g. `DailySalesReport(DatabaseService, Logger)` to reuse one method from each -> Prefer: composition; take the collaborators in `__init__`, store them, call them. Lets tests pass replacements. Rule: "if you inherit because you need some implementation detail, you probably wanted composition."
- Flag: subclasses that only change values (`GermanCheckout`, `ReliableGermanCheckout` overriding tax rate / retry count) -> Prefer: model the variation as data, a `@dataclass(frozen=True) CheckoutConfig` held by one `Checkout`, plus factory functions (`create_reliable_german_checkout()`) if names are wanted. Types should represent different behaviour, constraints or meaning, not every combination of settings. Limit: avoid callers reaching through `checkout.config.tax_rate` (Law of Demeter); expose methods/properties on `Checkout` instead.
- Flag: independent, combinable features stacked as a subclass chain (`ValidatingRetryingProductCatalogSynchronizer`) -> Prefer: an options object (`SyncOptions(validate, max_attempts)`) passed to a plain function `sync_catalog(api, products, options) -> SyncResult`. Limit: an option flag now couples behaviour into the function; he suggests considering pulling validation out entirely so the function takes already-validated products.
- Flag: a god base class every implementation must fill (`BaseStoreIntegration` with image upload, webhooks, return labels...), implementations raising `NotImplementedError`, and functions typed with the whole base when they use one method (stamp coupling) -> Prefer: small `Protocol`s per capability (`Authenticated`, `InventorySource`) and have each function take only the protocol it uses; the concrete class needs no inheritance. This is interface segregation in Python form.
- Flag: a subtype that breaks the parent's contract (`ReadOnlyOrderQueue(OrderQueue)` whose `add` raises) -> Prefer: separate contracts (`OrderReader`, `OrderWriter` protocols) and separate classes; then passing the read-only history to a writer function is a type error in the IDE (Liskov).
- Flag: a base class abstracting code that only looks similar (`BaseImporter` with `load/validate/transform` returning `object`, losing the real types) -> Prefer: two specific functions (`import_customers_from_csv`, `import_paid_orders_from_api`) returning their concrete types. Some local, visible duplication is fine. Abstract only when things share meaning and will change for the same reason.
- General: classes are for protecting invariants and combining state with behaviour; use composition when things vary independently, protocols for interfaces, plain functions when there is no meaningful state or identity. Inheritance and ABCs are not bad in themselves.

## 15 Python Libraries That Deserve More Attention (https://youtu.be/ssLO99uwPWI)

- Flag: reading settings by hand from `os.environ` as untyped strings -> Prefer: `pydantic-settings` `BaseSettings` (env file, `env_prefix`, nested models via `__` delimiter). Configuration is an application boundary: treat it as a typed interface, not a dict of strings.
- Flag: Pydantic used only for fast encode/decode -> Consider: `msgspec` `Struct` (he cites 2-5x faster than Pydantic v2 for JSON, field-level errors). Limit: for anything beyond basic encoding/decoding he still picks Pydantic.
- Note: `dacite` maps already-validated dicts to nested dataclasses (with type converters such as Decimal); it is explicitly not a validation library.
- Flag: a growing factory/if-chain of implementations -> Consider: a decorator-based registry. Limit: "don't abuse it"; with two or three implementations a plain dict is better.
- Flag: workflow state tracked with scattered boolean flags (e.g. payments) -> Consider: an explicit state machine (`python-statemachine`) with states, transitions and before/after hooks.
- Note: `dishka` for DI with explicit scopes/lifetimes instead of globals.
- Flag: stdlib datetime arithmetic across DST (adding 8 hours is not always 8 hours later) in booking/billing/scheduling code -> Consider: `whenever`, which distinguishes local, UTC and zoned times explicitly.
- Note: `pint` for physical units (rejects adding km to hours); `schedule`-style in-process scheduler instead of Celery for internal tools; `Faker` with locales for test data.
- Flag: very high cognitive complexity in one function (his example scored 23) -> Prefer: split into small functions; `complexipy` can measure it. Limit: don't optimise for the score; raising the max threshold to make it pass is the easy, wrong fix.

## This Design Pattern Simplifies Everything (Composite) (https://youtu.be/ss6je4-nDx8)

- Flag: client code that distinguishes single items from groups in a genuinely hierarchical structure -> Prefer: Composite: one `Protocol` (`update`, `render`, `tree`) implemented by leaves and by a `@dataclass` composite holding `children: list[GameObject] = field(default_factory=list)` that delegates recursively. The top level then deals with one root object.
- Note: recursive search helpers typed with Python's modern generic syntax (`def find_all[T](root, cls: type[T]) -> list[T]`) return the precise type to callers; he calls this modern Python making the pattern cleaner (version not stated; this syntax is 3.12+).
- Limits he states: recursion costs performance and can overflow on very large trees; composite only solves hierarchy, not communication between objects (watch for coupling there); large trees are hard to debug without visualisation. Don't use it if the data isn't hierarchical, don't build trees just because you know the pattern, and don't force unrelated objects behind one interface: if half the interface's methods end up empty, the abstraction is wrong.

## Better Python Code: Ditch the Dictionaries (https://youtu.be/lM7zWJRrRtg)

- Flag: domain functions taking `dict` data plus `**kwargs` (`create_booking(data, **kwargs)` with `kwargs.get("seat")`) -> Prefer: a `@dataclass(frozen=True)` request type with every field the function needs, including the one hidden in kwargs. A kwarg a domain function reads is a "secret interface". Limit: dicts and `**kwargs` are fine at the edges (JSON, config, API payloads) and in decorators, wrappers, framework hooks and option forwarding.
- Flag: one flat request mixing concepts -> Prefer: split out domain concepts (`Passenger`, `Flight`, `BookingRequest`).
- Flag: magic strings for closed sets (`status == "cancelled"`, seat `"xl"`) -> Prefer: `Enum`s (`FlightStatus`, `SeatType`) so invalid values are rejected instead of flowing through.
- Flag: a bare `Decimal`/number for a value with rules -> Prefer: a frozen value object (`Money`) validating in `__post_init__` (raise `ValueError` if negative) and owning related behaviour (`discounted(pct) -> Money`, `__str__`).
- Flag: rule checks about an object inline in a workflow (`if flight.status == ...: raise`) -> Prefer: a method on the object (`flight.ensure_bookable()`) so the workflow stays short.
- Flag: rich domain types forcing callers at the API boundary to build everything by hand -> Prefer: a Pydantic input model at the boundary that validates and has a `to_domain()` returning the strict domain object.
- Limit: not every primitive needs a type. He keeps `flight_number: str` because it is only displayed and passed along with no rules; add guarantees only where they help.

## Your Codebase Is Too Fragile (https://youtu.be/UEqk0njCuQo)

- Flag: one large workflow function (reserve, save, visa check, invoice, email, analytics) where a local value (e.g. `hotel_reference`) is threaded into many downstream calls (structural coupling), plus ordering dependencies (temporal coupling) -> Prefer: split into phases/helper functions; put the value on the domain object it belongs to (`Booking`) and have email/analytics depend on `Booking`, not on loose locals. The workflow should mainly orchestrate. Limit: some ordering is unavoidable.
- Flag: domain rules inline in the orchestrator (passport country vs destination visa check) -> Prefer: methods on domain objects (`traveler.needs_visa_for(dest)`, `itinerary.requires_visa()`); the workflow asks, the domain answers.
- Flag: reaching through several levels (`itinerary.traveler.passport_country`, `itinerary.destination.country`) -> Prefer: properties on the outer object (`itinerary.destination_country`) so internal structure can change locally (Law of Demeter). Splitting up a function is not enough; look at how data dependencies are modelled.
- Flag: workflow depending on concrete API classes even if injected -> Prefer: inject `Protocol` interfaces (`FlightApi`, `HotelApi`) so implementations and test fakes swap. Limit: put abstractions at the boundary between domain/use case and infrastructure (APIs, DBs, event systems, logging); direct coupling among domain objects is much less of a problem.
- Review question (connascence): "if I change this, what else must change?" Good design keeps changes local.

## Stop Checking for None Everywhere (https://youtu.be/h8ZwhU3PpVw)

- Flag: `Optional` fields where `None` means empty/disabled/nothing to do (`avoid_zones: list[Geofence] | None`) -> Prefer: a real default (`field(default_factory=list)`, `False`, `0`) and drop the checks.
- Flag: raw external data with optional fields passed into core logic, which then repeats `if x is None` everywhere -> Prefer: validate at the edge into a strict type: `prepare_drone(telemetry) -> ReadyDrone` raises `ValueError` if a field is missing; core functions take `ReadyDrone` (fail fast). None is fine in raw external data, not in the domain core.
- Flag: `-> Route | None` returning `None` for failure -> Prefer: raise a domain exception (`RouteRejected`) and drop caller checks. Missing data from an external source should raise where that object is created.
- Flag: one class with many optional fields for an object that moves through states -> Prefer: a type per state (`OfflineDrone`, `ConnectedDrone`, `ReadyDrone`), frozen, each holding only what that state guarantees; functions accept the state they need. Make invalid states hard to represent. Limit: Python won't enforce it as strongly as other languages.
- Flag: `diagnostics: X | None` with `if diagnostics is not None:` at every call -> Prefer: Null Object (`NullDiagnostics` with no-op `record`) behind a `Protocol`. Limit: only when doing nothing is valid behaviour.
- Flag: `None` doing double duty when `None` is itself a valid value -> Prefer: a module-level sentinel (`MISSING = object()`) for "not provided".
- Limit: result objects (`Route | RouteFailed`, the `returns` package) are a valid idea from Haskell/Rust but he would not typically use them in Python: exceptions are what Python developers expect; prefer exceptions for invalid input.

## AI Writes Code Faster Than You. Now What? (https://youtu.be/0sbLM_rBgww)

Mostly career/skills; review-relevant points only:
- AI produces plausible code, not necessarily well-designed code; reviewers must judge coupling, cohesion, testing and trade-offs, plus correctness, security, maintainability and fit with the system.
- Flag: over-generic solutions users don't need (his example: users writing Python to generate analytics) -> Prefer: the simpler approach that meets the actual need. Question requirements; some features turn out unnecessary.
- Systems thinking: invest in error reporting/observability with actionable details around integrations that fail.

## Too Many Parameters? Use This Pattern (https://youtu.be/43sDzyanzR0)

- Flag: a long parameter list, especially the same cluster repeated across several functions (`search_videos`, `validate_search`, `get_cache_key`, `build_search_query`) -> Prefer: a parameter object: `@dataclass(frozen=True) VideoSearchQuery`. Keyword arguments improve call readability but don't fix the design: every new option still touches every function.
- Once the concept exists, move behaviour onto it: validation into `__post_init__` (a constructed query is known valid), derived values as properties (`query.cache_key`). New fields then change one place.
- Limit: don't pass the whole object to low-level functions that need one value (`normalize_region(query)` instead of `normalize_region(region)`): that is stamp coupling and hurts reuse. Use the parameter object in higher-level orchestration that uses the whole concept. Sometimes the fix is splitting responsibilities so functions do less, not a new object.
- Note: structural pattern matching (`match query: case VideoSearchQuery(region="NL", include_shorts=False): ...`) pairs well with parameter objects for branching (he prefers it to if chains but calls it taste). Don't introduce a parameter object just to use `match`.

## You Don't Need That Design Pattern (https://youtu.be/xns3InDkAiA)

- Flag: Strategy ABC + subclasses + factory class to pick one of a few string builders -> Prefer: plain functions in a dict keyed by style (`PROMPTS: dict[str, PromptBuilder]` with `PromptBuilder = Callable[[str], str]`), optionally turning `KeyError` into `ValueError`. Every abstraction has a cost. Limit: fine if you know you'll have many variants.
- Flag: a workflow function knowing provider/SDK details (vendor call, magic token limit, response format) -> Prefer: a `Protocol` (`LLMClient` with `generate() -> LLMResponse`, `count_tokens`, `max_context_window`) injected into the function; each provider is an adapter class with no inheritance, translating into the app's own response type. Tests then pass a fake client.
- Process: start from the problem (coupling, a function doing too much, what is expected to change), refactor, and let a pattern emerge; don't start from "which pattern". Easy-to-write tests are a signal the abstraction is right.

## Nested Loops Aren't the Problem. This Is. (https://youtu.be/095HrcWwHLI)

- Flag: `for customer in customers: for order in orders: if order.customer_id == customer.id` (a manual join) -> Prefer: the right data structure: group once into `dict[int, list[Order]]` (or a DB join) and look up with `.get(id, [])`.
- Flag: low-level calculations inside a high-level function (summing item price x quantity inside report code) -> Prefer: a property on the object (`Order.total` via `sum(..., start=Decimal(0))`). Heuristic: behaviour that only needs the object's own data belongs on the object.
- Flag: one function with many reasons to change (filtering, totals, discounts, output) -> Prefer: small named functions (`paid(orders)`, `apply_discount(customer, total)`, `build_customer_summary(customer, orders)`); aim for one main reason to change each. Limit: "you don't always have to go all the way".
- Also flag: working on primitives instead of domain objects; avoiding structure (dicts, classes, tuples) out of fear; incremental growth of nesting; not using comprehensions/`sum`.
- Limit: nested loops are a signal, not the enemy; iteration can remain inside the extracted functions.


## Your REST API Needs Webhooks (https://youtu.be/yc-gp3PFHEI)

- Flag: clients expected to poll an endpoint to learn that something happened -> Prefer: webhooks, the API pushes the event to subscribed URLs (fewer requests, real time, simpler integrations). Limit: a direct "send to webhooks" call is fine "if you just want to get started".
- Flag: domain endpoints (link create, redirect) that build webhook payloads and call `send_webhooks(...)` directly -> Prefer: endpoints publish a domain fact (`LinkClicked`, `LinkCreated`) to an event bus; the webhook module subscribes to the bus. Links know nothing about webhooks and webhooks nothing about links. Limit: he calls the direct version acceptable for a first cut; the coupling cost grows with every new place that has to know about webhooks.
- Flag: event types as bare strings scattered through handlers -> Prefer: an enum of event types (`link.created`, `link.clicked`) and a typed event model; webhooks register for a list of event types.
- Flag: publishing an event that synchronously fires HTTP requests to webhooks inside the request path -> Prefer: put a queue between bus and delivery; production also needs retries, async processing, delivery tracking, authentication, payload encryption and rate limiting. The bus is the place to add these without touching endpoints.
- Flag: webhook registrations held in process memory -> Prefer: store them in a database in production.
- Flag: payload timestamps built ad hoc -> Prefer (as in his code): `datetime.now(UTC).isoformat()`.

```python
class EventBus:
    def __init__(self) -> None:
        self.listeners: dict[EventType, list[Listener]] = {}

    def subscribe(self, event_type: EventType, listener: Listener) -> None:
        self.listeners.setdefault(event_type, []).append(listener)

    def publish(self, event_type: EventType, data: dict) -> None:
        event = Event(type=event_type, data=data)
        for listener in self.listeners.get(event_type, []):
            listener(event)
```

Note: his demo injects the bus through a module-level `configure()` that sets a global; he calls it a "global dirty variable" himself, so do not take it as the recommended wiring.

## I'm done with the AI hype (https://youtu.be/H9KeR9i3iMk)

Mostly opinion. Review-relevant points only:

- Flag: AI-written code merged without the author understanding it -> Prefer: the developer stays responsible for what ships; review against design fundamentals (cohesion, coupling, abstraction), not just "it works". Limit: speed matters for an MVP; in regulated or large systems the priority is minimising risk (exposed secrets, customer data, destructive deletes).
- Flag: work that will "have to be done again next sprint" -> Prefer: designs that are secure by default and simple enough to last.

## Let's Fix Bloated Python Classes Once and For All (https://youtu.be/F5Av5yDGSQs)

- Flag: a "god object": a class that holds config plus load, clean, feature prep, split, train, evaluate, save, print, with a `run` that both orchestrates and validates -> Prefer: a small frozen dataclass for the data, plain functions for each workflow step, one orchestrating function. Limit: "this is not a classes are bad video"; keep a class where it holds data and guarantees.
- Flag: validation of settings inside a workflow method (`run` checks the path exists, is `.csv`, test size in range) -> Prefer: validate in `__post_init__` of a frozen config dataclass, so every instance is known valid and callers never re-check.
- Flag: paths typed as `str` -> Prefer: `pathlib.Path` fields.
- Flag: one method doing two jobs (`load_data` that reads and cleans) -> Prefer: `load_data(path) -> DataFrame` and `clean_data(df) -> DataFrame` as separate steps.
- Flag: methods whose only link is living on the same class and which share no instance data -> Prefer: module functions that take what they need as arguments.
- Rule of thumb for "does this belong in the class": behaviour about the data itself (validating it, deriving values via properties such as `model_path`, small closely tied actions like `make_output_dir`) stays in the class; behaviour that is part of a broader workflow or depends on other components (pandas, the model library) goes outside.
- After splitting, moving functions into modules is easy; he says you probably should split the single file.

```python
@dataclass(frozen=True)
class TrainingConfig:
    data_path: Path
    output_dir: Path
    test_size: float = 0.2
    random_state: int = 42

    def __post_init__(self) -> None:
        if not self.data_path.exists() or self.data_path.suffix != ".csv":
            raise ValueError(...)
        if not 0 < self.test_size < 1:
            raise ValueError(...)

    @property
    def model_path(self) -> Path:
        return self.output_dir / "model.pkl"
```

## DRY Often Makes Your Code Worse (https://youtu.be/GmlZBdKhl9Y)

- Flag: a "generic" function created to remove duplication that takes a pile of boolean/option flags (`strip_whitespace`, `lowercase`, `require_at`, `min_length`, ...) -> Prefer: keep separate functions; flags interacting in non-obvious ways and needing a new parameter per requirement is "a red flag". Limit: DRY is not wrong, it is about not duplicating knowledge (data, rules, business logic), not code shape.
- Flag: a function that filters, loops and normalises at once -> Prefer: split by responsibility: `is_valid_email(address) -> bool`, `normalize_email(address) -> str`, then a one-line list comprehension `[normalize_email(a) for a in addresses if is_valid_email(a)]`.
- Flag: abstracting duplicated loops/comprehensions -> Prefer: leave them; they are cheap and readable. Remove duplicated rules instead (each validation or normalisation rule in one place). A "filter and process" helper is possible but he would not bother.
- Flag: one model shared between DB schema and API output (e.g. SQLModel) because they look alike -> Prefer: separate persistence and API schemas; that duplication protects the boundary and lets each evolve independently.
- Prefer duplication over the wrong abstraction. Abstraction is a consequence of writing code and noticing duplicated rules, not the starting point; with an AI agent, let it write, then understand and abstract.

## Your API Can't Handle Real-World Integrations (https://youtu.be/rZpwFN_n2-g)

- Flag: one-off integration fields (CRM id, warehouse ref, legacy id) added to the core schema per client request -> Prefer: a Stripe-style `custom_data`/metadata JSON object on every resource. Limit: only for external ids, integration references, small optional flags/tags, context. Not for business logic or data you constantly query or search. Rule: "if the field is part of the meaning of the model, make it a real column."
- Flag: a JSON field where PATCH replaces the whole object (client must resend everything) -> Prefer: merge semantics: key with value sets it, key with `null` removes it, `{}` clears all.
- Flag: copy-pasting the custom-data column and patch logic into every model or route -> Prefer: put it on the SQLAlchemy declarative base (inheritance is fine here because SQLAlchemy is built around it, even though he generally prefers composition), non-nullable JSON column; Pydantic schemas get it via a shared `CustomDataSchema` mixin for create and read models.
- Watch for the bug he hit: pass the field's value, not the whole patch body, into the merge helper (it nested `custom_data` inside `custom_data`).

```python
def patch_custom_data(self, patch: dict) -> None:
    if patch == {}:
        self.custom_data = {}
        return
    current = dict(self.custom_data or {})
    for key, value in patch.items():
        if value is None:
            current.pop(key, None)
        else:
            current[key] = value
    self.custom_data = current
```

## Don't Use Boolean Flags in Python, Use Policies Instead (https://youtu.be/wYeDGkdMi3g)

- Flag: one function with flags and a growing chain of `if`s that checks active user, MFA, roles, writes audit, grants access -> Prefer: policies: one rule, one responsibility each, applied in sequence. Easy to test individually, reuse, and extend. Limit: more code and more upfront thinking; "you wouldn't use this for a simple throwaway script", it pays off in larger production systems.
- Flag: a Protocol plus one class per policy plus a `CompositePolicy` class -> Prefer in Python: plain functions `(user, request) -> request`, composed with a loop or `functools.reduce`. The class version doubled the line count (82 vs 45).
- Flag: policies that mutate the request -> Prefer: return a new one with `dataclasses.replace`, so policies chain.
- Flag: `if settings.enable_x:` toggles inside logic -> Prefer: a registry dict of name -> policy function and a Pydantic `BaseSettings` listing enabled policy names (from env / `.env`); build the pipeline from it. Gives explicit, configurable order and feature flags without conditionals.
- Distinction: strategy picks one algorithm; policy composes several rules.

```python
PolicyFn = Callable[[User, Request], Request]

def apply_policies(user: User, request: Request, policies: list[PolicyFn]) -> Request:
    return reduce(lambda current, policy: policy(user, current), policies, request)

POLICY_REGISTRY: dict[str, PolicyFn] = {"active_user": active_user, "mfa": mfa, ...}

class Settings(BaseSettings):
    enabled_policies: list[str] = ["active_user", "mfa", "role_required", "audit", "grant_access"]
```

## What Most Python Developers Miss About Generators (https://youtu.be/5VN-3rIUPZ8)

- Flag: building full intermediate lists when processing streams -> Prefer: generator stages; work happens only when the consumer pulls, low memory, natural back pressure (the consumer sets the pace).
- Flag: raw strings flowing through a pipeline -> Prefer: parse once into a typed record, `@dataclass(slots=True, frozen=True)` with a `StrEnum` level.
- Flag: a stage that takes a list or returns a list -> Prefer: every stage takes an `Iterable[T]` and returns a `Generator[U, None, None]`, so stages compose regardless of source. Converting to a list mid-pipeline breaks laziness and back pressure.
- Flag: nested calls `normalize(filter(parse(read())))` -> Prefer: a small `compose(*stages)` built with `functools.reduce`, so the pipeline reads as a data flow. Limit: typing a compose function precisely is not really expressible; he uses `Any` there: "clarity often wins over perfect typing".
- `generator.send()` enables two-way communication (e.g. changing a filter threshold mid-stream); must prime with `next()` first. Limit: low level, "in practice you will almost never use it", usually overkill with a simpler alternative.
- A generator can `return` a value (third type param of `Generator`), delivered via `StopIteration.value`; a `for` loop hides it. Not an everyday tool.
- For network/API sources use async generators (`AsyncGenerator[T, None]`, `async for`, `await` inside). Async generators have no return value (`StopAsyncIteration` carries none), so the type has only yield and send params. All downstream stages become async too.

## The State Pattern Done the Pythonic Way (https://youtu.be/OeirQdzYdnc)

- Flag: state logic via scattered boolean flags, illegal transitions slipping through, behaviour spread across modules -> Prefer: an explicit state machine.
- Flag: classic class-per-state pattern with many duplicated `raise RuntimeError` methods and transitions spread across classes -> Prefer: treat the machine as data: a dict `(state, event) -> (next_state, action)` in a small generic `StateMachine[S, E, C]` dataclass, states and events as `Enum`s, actions as plain functions taking the context. Unknown pair raises a dedicated `InvalidTransition`. Limit: keep the class-based pattern when each state has complex internal behaviour relying on state-held data, or state-specific methods with significant business logic.
- Flag: long runs of `machine.add_transition(...)` calls -> Prefer: a `@machine.transition(from_state, event, to_state)` decorator on each action; accept an iterable of from-states for shared transitions. The decorators read like a spec; a new transition is a new function (open-closed).
- Keep the current state on the entity (`Payment.state`), not in the machine, so one machine serves many payments.
- Use generic type parameters with bounds (state and event bound to `Enum`) and `field(default_factory=dict/list)` for mutable defaults.

```python
@dataclass
class StateMachine(Generic[S, E, C]):
    transitions: dict[tuple[S, E], tuple[S, Action[C]]] = field(default_factory=dict)

    def transition(self, from_state: S | Iterable[S], event: E, to_state: S):
        def decorator(fn: Action[C]) -> Action[C]:
            states = from_state if isinstance(from_state, Iterable) else (from_state,)
            for s in states:
                self.transitions[(s, event)] = (to_state, fn)
            return fn
        return decorator

    def handle(self, context: C, state: S, event: E) -> S:
        next_state, action = self.next_transition(state, event)
        action(context)
        return next_state
```

## Python Has Serious Problems, But I Use It Anyway (https://youtu.be/KDnP_zbp-9Q)

Mostly opinion, no code examples. Review-relevant points only:

- Type annotations are not enforced by the interpreter; you have to do the work to get their benefit.
- Callable annotations are hard to read; generics with `TypeVar` before Python 3.12 are "not great" (implying the 3.12 generic syntax is the improvement).
- Class vs instance variables are easy to mix up; dataclasses declare instance fields with class-variable syntax, a known source of confusion.
- Use modern tooling (uv) over the older venv/pip/requirements mix.
- Flag: performance micro-arguments in glue code (APIs, DB, external services) -> the bottleneck is usually network, database or the external API, not Python.

## Why "Clean Code" Often Creates Worse Designs (https://youtu.be/U4sPMwAiXco)

- Flag: abstractions that solve no problem: a DI "container" that hardcodes settings and just builds one service, a Protocol with a single implementation, a service class with a single `run` method -> Prefer: construct directly in `main`, delete the Protocol, turn the one-method class into a function. Limit: "I love abstraction", it makes sense when you need to swap implementations.
- Flag: optimising for smallness (tiny classes, short methods, patterns everywhere) instead of cohesion -> Prefer: group what changes for the same reason; separate only where it clarifies behaviour.
- Flag: many loose settings passed as arguments and stored on a service -> Prefer: a frozen `ReportConfig` dataclass with sensible defaults (delimiter, encoding), created in `main`.
- Flag: one `run` that loads, validates/filters/aggregates and exports, branching on a target string -> Prefer: explicit pipeline functions `load_data`, `summarize`, `export_stdout`/`export_file`/`export_json`, called from `main`. Also avoids loading or summarising twice.
- Flag: `if target == ...: ... else: ...` inside a function to pick an output -> Prefer: separate export functions; the caller picks.
- Flag: functions taking `str` then converting to `Path` -> Prefer: take `Path` directly.
- Flag: passing the whole config to a function that needs one setting -> Prefer: a single parameter with a default (`encoding: str = "utf-8"`); decouples it from the config.
- Flag: formatting logic outside the data it formats -> Prefer: `Summary.to_text()` / `to_json()` methods on the summary dataclass (include all data the summary needs, e.g. country). `asdict` works, an explicit `to_json` gives control over fields and names (trade-off).
- Flag: filtering conditions inline in an accumulating loop -> Prefer: an `is_valid(row) -> bool` predicate plus comprehensions (`valid = [r for r in data if is_valid(r)]`, `sum(..., 0)`).
- Use type aliases for loose shapes (`Data = dict[str, str]`, a `JSON` alias), acknowledging they are approximate.
- Rename functions to what they now do (`run` -> `summarize`); delete comments that no longer add information.


## The Hidden Mechanism Behind Clean Python APIs (Descriptor Deep Dive)
https://youtu.be/7SUzTOkUVLY

- Flag: a hand-written descriptor whose `__get__` computes a value even when `instance is None` (class-level access) -> Prefer: `if instance is None: return self` as the first line. Frameworks rely on class access returning the descriptor for introspection, and there is no value without an instance.
- Flag: validation copy-pasted as properties or stuffed into `__init__` across many classes -> Prefer: a reusable validated-field descriptor that learns its attribute name via `__set_name__`, casts, then runs a tuple of small validator functions (higher-order functions like `min_value(18)` returning a validator). Limit: he presents this as a "cool design"; it is the mechanism behind framework field logic, not something every codebase needs.
  ```python
  class ValidatedField(Generic[T]):
      def __set_name__(self, owner, name): self.storage_name = f"_{name}"
      def __get__(self, instance, owner):
          if instance is None: return self
          return getattr(instance, self.storage_name)
      def __set__(self, instance, value):
          value = self.cast(value)
          for v in self.validators: v(self.storage_name, value)
          setattr(instance, self.storage_name, value)
  ```
- Flag: code assigning into `obj.__dict__` (or relying on instance attributes) to override a descriptor-backed attribute -> Note: only works for non-data descriptors (`__get__` only). A data descriptor (defines `__set__`) takes precedence over the instance dict, so the assignment is silently ignored.
- Flag: hand-rolled property or lazy/cached property descriptors -> Prefer: the built-in `property` / `functools.cached_property`; he rebuilds them only to show the mechanism ("that's not the point").

## Make Invalid States Impossible in Python
https://youtu.be/CWYwz3iV1g0

- Flag: domain concepts passed as primitives (`price: float`, `discount: float`, `email: str`) with the same range checks repeated in each function ("primitive obsession"; is 0.2 20% or 0.2%? cents or units?) -> Prefer: a value object: `@dataclass(frozen=True)` that validates its invariant in `__post_init__` and raises `ValueError`. Validate once at creation, trust it everywhere; the signature (`apply_discount(price: Price, discount: Percentage)`) documents intent.
  ```python
  @dataclass(frozen=True)
  class Price:
      value: float
      def __post_init__(self) -> None:
          if self.value < 0:
              raise ValueError("Price must be non-negative")
  ```
- Flag: behaviour on the data scattered in helpers (e.g. extracting an email's domain) -> Prefer: put it on the value object (a `domain` property on `EmailAddress`).
- Flag: awkward unit conversions at call sites -> Prefer: alternative constructors as classmethods (`Percentage.from_percent(20)`).
- Option: subclass an immutable builtin (`class Price(float)` with validation in `__new__`) so it behaves like a number without `.value`. Limit: he calls this possibly "hacky"; the dataclass version (optionally with arithmetic dunders) is the alternative.
- Limit (Pydantic): you can build value objects with Pydantic, but for pure domain concepts he prefers frozen dataclasses or plain classes: simpler, one less dependency.
- Limit (Enum): an enum answers "which option is this"; it does not enforce invariants, so it supports but does not replace a value object.

## Refactor a Messy FastAPI App Into Clean Architecture
https://youtu.be/FXwBWS4qDAA

- Flag: business logic that raises `HTTPException`, takes a DB connection/session, or returns a dict shaped like the API response -> Prefer: ports and adapters. The domain raises its own errors, takes a port, returns domain dataclasses; the endpoint translates.
- Flag: domain modules importing FastAPI, SQLAlchemy or Pydantic -> Prefer: a `domain/` package with only domain imports: `errors.py` (a `DomainError(Exception)` base plus specific subclasses carrying data such as `OutOfStock(sku, requested, available)` with a message passed to `super().__init__`), `models.py` (frozen dataclasses like `OrderRequest`, `OrderPlaced`), `ports.py` (a `Protocol` or ABC), `use_cases.py`.
- Flag: unit tests needing mocking/patching of the DB to test business rules -> Prefer: the use case takes the port (`place_order(inventory: InventoryPort, request: OrderRequest) -> OrderPlaced`), so tests pass a fake adapter.
- Rule: the domain defines the port; infrastructure depends on the domain, never the reverse. The adapter (`SqlAlchemyInventoryAdapter`, a dataclass holding the connection) lives outside `domain/` and only knows the database. Explicitly subclassing the Protocol is optional but documents the relationship.
- Rule: an endpoint does exactly three things: parse input (Pydantic), call the use case with the adapter, map domain errors to HTTP responses in `try/except` and map the result to the response model.
  ```python
  try:
      result = place_order(SqlAlchemyInventoryAdapter(conn), OrderRequest(**payload.model_dump()))
  except InvalidQuantity as e: raise HTTPException(400, str(e))
  except UnknownSku as e: raise HTTPException(404, str(e))
  except OutOfStock as e: raise HTTPException(409, str(e))
  return PlaceOrderOut(sku=result.sku, quantity=result.quantity, remaining_stock=result.remaining_stock)
  ```
- Note: making the reservation atomic is an adapter improvement; the domain stays untouched. A check duplicated in the Pydantic model and the domain is acceptable; you may drop one.
- AI angle: coupling frameworks into business logic enlarges the context an AI agent must hold and degrades its output, so decoupling still matters with agents writing code.

## You've Been Underusing Dataclasses (These Tricks Are Wild)
https://youtu.be/Y9_h7ehjhO4

- Flag: a shared cache/registry declared as an annotated dataclass attribute (becomes a per-instance field) -> Prefer: annotate it `ClassVar[dict[...]]`.
- Pattern: per-key singleton-like factory via a classmethod (`Config.for_env(env, debug=False)`) consulting a `ClassVar` cache, not `__init__` (which gives no control). Limit: duplicates parameters and defaults; he offers it as an alternative to globals or injecting config everywhere and asks viewers which they prefer (not a firm recommendation).
- Flag: a custom decorator that wraps `dataclass()` and the type checker no longer sees fields ("expected 0 positional arguments") -> Prefer: `@typing.dataclass_transform()` on the decorator. Useful for self-registering event/plugin/handler classes.
- Flag: a value computed from fields re-derived on every property access (e.g. `urlparse(self.url)` in several properties), or cached by setting a redundant attribute in `__post_init__` -> Prefer: `functools.cached_property` (works on a frozen dataclass; keeps the instance immutable and avoids redundant stored state). Good for parsed configs, URLs, ids, timestamps.
- Flag: secrets/temporary inputs stored on the instance (e.g. raw password) -> Prefer: `InitVar[str]` passed to `__post_init__`, which stores only the derived value (hash). Not in repr, not an attribute.
- Flag: SQL built by string formatting from values -> Prefer: parameterized queries. Generating a schema (DDL) from `dataclasses.fields()` + `field(metadata=...)` is fine; never build queries with user-supplied values that way.
- Pattern: a dataclass as a context manager (`__enter__` returns self) keeps a resource and its metadata together.
- Limit: rolling your own mini-Pydantic validation (decorator + introspection in `__post_init__`) or dataclass-driven CLI parser is shown as possible to avoid a dependency; for the CLI he says "or you can use Typer".

## Stop Using Python Properties Like This
https://youtu.be/wHLZ_uTrCYA

- Rule: a property communicates state: cheap, deterministic, no side effects, safe to read repeatedly. A method communicates work: may be slow, may fail, may do IO.
- Flag: Java-style getter methods (`get_username()`) for plain state -> Prefer: attribute or property.
- Flag: redundant stored flags that duplicate state (`is_active` stored alongside `status`) -> Prefer: a derived property (`return self.status == AccountStatus.ACTIVE`), which always reflects the current state.
- Flag: a property setter that performs persistence/IO (saves to DB, sends over network) -> Prefer: keep the setter local; call an explicit `save()`. Also allows batching several updates into one commit. Limit: validation in a setter is fine.
- Flag: `async` properties (`await obj.username`) -> Prefer: an async classmethod loader (`await UserAccount.load(repo, id)`, using `asyncio.gather` for concurrent fetches) and an async `save()`, with synchronous plain fields/properties in between. "If something needs an await, that's a strong signal you should use a method."
- Protocols: declare a read-only member as `@property def username(self) -> str: ...`; a read-write member can simply be `is_active: bool` instead of property + setter.
- Note: write-only properties are not possible.

## CQRS in Python: Clean Reads, Clean Writes
https://youtu.be/Spp-uzXzzdE

- Flag: a list/read endpoint that fetches full documents and computes derived display fields (previews, `has_note`) on every request -> Prefer (when it hurts): a read model/projection that stores precomputed fields, so the list endpoint fetches only what it shows and can filter on derived fields cheaply.
- Flag: reshaping the write model just to make reads easier (adding display fields to the write document) -> Prefer: separate command and query sides; they need not share a shape.
- Flag: one generic PATCH model that updates several unrelated things with different rules -> Prefer: separate commands, each with its own model and rule (`UpdateStatus` refuses reopening a closed ticket; `AddAgentNote` less restrictive), each with its own endpoint.
- Flag: command/business functions raising `HTTPException` -> Prefer: commands know nothing of the API; raise `ValueError` (or domain errors) and let routing translate.
- Notes: commands write only to the write model, queries read only from the read model; reuse the same id across collections; project on every write. The read side is eventually consistent; in real systems projection runs async and needs retry/replay on failure. Aggregates/dashboards run on the read side without touching writes.
- Limit: not for a small CRUD app where reads and writes look alike. Start simple; refactor toward CQRS only "when the pain is real". CQRS does not imply microservices or event sourcing.

## Stop Building Ugly APIs: Use the Fluent Interface Pattern
https://youtu.be/f1Nb_JV_s8Y

- Flag: callers mutating parallel lists that must stay in sync (`anim.steps.append(...)`, `anim.durations.append(...)`) -> Prefer: one method on the owning class (`add(step, duration)`) so one place keeps the invariant.
- Flag: a sequential, order-matters API that reads as low-level object construction -> Prefer: methods that return `self` with domain verbs (`.rotate(60).move(200, 0).fade_to(...)`) and sensible defaults to drop noise. Good for animations, pipelines, config flows, validation chains, query builders.
- Rule: keep definition independent of use: the consumer (`play_scene`) only reads steps/durations and does not care how they were built.
- Limit: not for one-off operations (just call a function), non-sequential domains, out-of-order steps, very long chains, or when you need immutability at each step (this version mutates). "Once they start reducing readability, they're the wrong tool."
- Distinction: Builder is about constructing a complex object in a controlled way; fluent interface is about reading like a sequence of actions.

## 10 Python Features You're Not Using (But Really Should)
https://youtu.be/cXl-AUXHHZY

- Flag: repeated expensive deterministic work (file parsing, config loading, calculations) -> Prefer: `functools.cache`. Limit: deterministic functions only.
- Flag: a parameter typed as a concrete class (`fetcher: StaticRateFetcher`) -> Prefer: a `typing.Protocol` with the needed methods; any structurally matching object (DB/API fetcher, test fake) is accepted and type checkers verify it.
- Flag: a function that mutates its argument and returns it -> Prefer: `@dataclass(frozen=True)` + `dataclasses.replace(sale, converted=sale.amount * rate)`.
- Flag: index loops over adjacent pairs (`for i in range(len(xs) - 1)`) -> Prefer: `[b - a for a, b in itertools.pairwise(xs)]` (Python 3.10+). Removes off-by-one errors.
- Flag: a read duplicated before and inside a `while` loop -> Prefer: walrus `while chunk := f.read(n):`. Limit: he uses it rarely, only where it removes repetition.
- Flag: `os.listdir` + `os.path.join` + string paths -> Prefer: `pathlib.Path` (`.glob("*.json")`, `.read_text()`, `.stem`, `.unlink()`); accept `Path` parameters.
- Flag: `try: ... except X: pass` -> Prefer: `with contextlib.suppress(X):`, which states the intent explicitly. For teardown, optional files, graceful fallbacks.
- Flag: a request id (or trace/session info) threaded through many function signatures that do not use it, or stored in a module global under async concurrency -> Prefer: `contextvars.ContextVar("request_id", default=...)`, `token = var.set(...)` at the top layer, `var.reset(token)` after, `var.get()` where needed. A global breaks under concurrent tasks.
- Flag: `if/elif` chains repeating the same subject for classification -> Prefer: `match` with guards (`case x if x < 0:`), Python 3.10+. His opinion: easier to manage as cases grow.
- Flag: manual open/close of a variable number of resources -> Prefer: `contextlib.ExitStack` with `stack.enter_context(...)`; for unknown-in-advance, optional or plugin resources.

## This Design Pattern Scares Me To Death (Specification pattern)
https://youtu.be/KqfMiuL3cx4
Code: https://github.com/ArjanCodes/examples/tree/main/2026/spec (`rules.py`, `main.py`, `messy.py`, `rule_config.json`).

- From the code: `Predicate[T]` wraps `fn: Callable[[T], bool]` with `__call__`, `__and__`, `__or__`, `__invert__`. `@predicate` wraps a one-argument condition. `@rule` wraps a condition whose LAST positional argument is the object (`def account_older_than(days: int, u: User) -> bool`), returns a factory (`account_older_than(30)` is a `Predicate`), and registers it in a module-level `RULES` dict by function name. In `main.py` every condition uses `@rule`, so parameterless ones are called too (`is_admin()`).
- `load_rule_from_config(path)` reads `{"logic": "AND"|other, "conditions": [{"name", "args"}]}`, raises `ValueError` for an unknown name, and folds the predicates left to right with `&` for AND and `|` otherwise. No nesting and no NOT in the config form.
- Typing cost in his version: `type RuleDef = Callable[..., bool]`, `*args: Any`, `PredicateFactory[Any]`. A `ParamSpec` with `Concatenate[T, P]` keeps the types but needs the object as the FIRST argument.

- Flag: convoluted access/eligibility conditions duplicated with slight variations across functions (API, report, CLI access) -> Prefer: named predicate functions (`is_admin(user) -> bool`) composed into rules; a small `Predicate` wrapper overloading `&`, `|`, `~` lets you define a rule without evaluating it, then call it later.
  ```python
  class Predicate(Generic[T]):
      def __init__(self, fn: Callable[[T], bool]) -> None: self.fn = fn
      def __call__(self, obj: T) -> bool: return self.fn(obj)
      def __and__(self, other: "Predicate[T]") -> "Predicate[T]":
          return Predicate(lambda o: self(o) and other(o))
  rule = is_admin | (is_active & account_older_than(30))
  ```
- Note: in Python prefer functions/decorators over the classic one-class-per-rule OOP version; generics make it domain-agnostic; a registry allows loading rules from JSON/config so non-developers can tweak thresholds.
- Limit (strong): he calls the full version "extreme overengineering" and "very unlikely that you will actually use this". The parameterized-rule decorator loses type checking (positional-last-arg assumption, `*args: Any`). As a review rule: flag this machinery unless business rules really change often and are reused in many places; plain predicate functions or guard clauses are the first step.

## 7 Things You Didn't Know Dataclasses Could Do
https://youtu.be/YTsJQ4ixq88

- Flag: mutable defaults (`tags: list[str] = []`) -> Prefer: `field(default_factory=list[str])` (typed factory for precision).
- Flag: a value that should be fixed at creation (e.g. a URL slug) recomputed as a property, or passed in by callers -> Prefer: `field(init=False)` set in `__post_init__`. Use a property when it should track current state; init=False when it must stay stable.
- Flag: `__post_init__` assigning on a `frozen=True` dataclass (raises) -> Prefer: compute into locals, then `object.__setattr__(self, "slug", slug)`.
- Flag: assuming `frozen=True` makes contents immutable -> Note: a frozen dataclass holding a `list` can still be mutated; freezing applies only to attribute assignment (use immutable types like tuples if needed).
- Options worth using: `order=True` (comparisons/sorting), `slots=True` (less memory, faster attribute access; no dynamic attributes), `kw_only=True` (clearer construction, order-independent). Python 3.10+ for `slots`/`kw_only`.
- Flag: ad-hoc parsing before construction at call sites -> Prefer: alternative constructors as `@classmethod` returning `Self` (`User.from_email(...)`); he does this "all the time".
- Dataclasses may hold methods and properties next to their data. Limit: "don't turn this into a god class".
- `asdict` / `astuple` for logging, tests, JSON prep.
- Dataclass + `ABC` with `@property @abstractmethod` works, subclasses add fields. Limit: avoid deep inheritance; inheritance is one of the strongest forms of coupling.


## The Right Way to Use AI for Writing Maintainable Code (https://youtu.be/8Pi6vGRlp1c)

Applies to any diff, AI-written or not; the video is a log of design corrections he made to generated code.

- Flag: one method per action on a class plus a long `if` chain in `run()` that dispatches on step type -> Prefer: each step as its own small class (command style) behind a shared abstraction, looped over with a single `apply`. Or use a registry. Limit: none stated.
- Flag: functions defined at module level and then monkey-patched onto a class -> Prefer: plain methods on the class. Limit: none stated.
- Flag: a circular dependency (Animator holds steps, each step takes the Animator) -> Prefer: make the lower-level piece independent, so steps act directly on what they change (shape, color). Limit: none stated.
- Flag: a class with several responsibilities (sets up the canvas, draws, updates, plays animations, has fade helpers) -> Prefer: split rendering, playing and domain objects apart. Limit: none stated.
- Flag: relationships between concepts that don't match the domain (an animation creating its own animator) -> Prefer: model how the concepts actually relate (an animation is played on a shape). AI often gets these wrong, so a reviewer has to check them. Limit: none stated.
- Flag: a cross-cutting attribute (duration) on only one variant, which forces special-case helpers elsewhere -> Prefer: move it to where it applies to every variant (later he moved it again, from each step to the animation). Limit: none stated.
- Flag: two near-identical methods (`draw` and `update`) repeating the same preprocessing -> Prefer: one `render` that branches only on what really differs. Limit: none stated.
- Flag: `typing.List`, `Dict`, `Tuple` -> Prefer: built-in generics `list[...]`, `dict[...]`, `tuple[...]`. Flag missing type annotations as well. Limit: none.
- Flag: a low-level layer that knows about high-level domain objects (a renderer taking `Shape`) -> Prefer: the low-level layer takes primitives (id, points, color) and a higher layer sits on top. Limit: none stated.
- Flag: a nested list comprehension that flattens a list -> Prefer: `itertools.chain.from_iterable`. Limit: he rejected a one-off utility function and a cleverer form that "makes things a lot worse".
- Flag: a class that only holds a dependency and has a single `play` method -> Prefer: a plain function that takes the dependency as an argument. Limit: none stated.
- Flag: removing `frozen=True` from a value that is rebuilt on every change -> Prefer: keep it frozen, since it is immutable by design. He changed his mind on this himself, so check whether the object is really replaced rather than mutated.
- Flag: a `Protocol` used as a base class to share a field through inheritance -> Prefer: an ABC when there is real inheritance of shared state; Protocols suit structural typing. Limit: none stated.
- Flag: clamping or other band-aid logic added to hide a wrong value -> Prefer: fix the data or values at the source. Limit: none stated.
- Flag: transformations applied cumulatively to mutable state, plus duplicated "animate, then apply the final state" code -> Prefer: decide what the ground truth is; snapshot the baseline, compute from local time per step, and write the end state once. Limit: none stated.

## I Made a Classic Refactoring Mistake (https://youtu.be/b6RnBKvQ40o)

- Flag: a refactor that moves a check out of its branch (an admin override lifted above the premium check, a negative-price check that applied only outside the EU now applied everywhere, a discount rejection that the original skipped for small bulk orders) -> Prefer: characterization tests that cover each branch combination before restructuring, and treat any behavior change as deliberate and called out. Limit: a refactor always involves some interpretation, so say which changes were intended.
- Flag: coverage cited as proof a refactor is safe -> Prefer: tests that target the specific branch logic. Adding three tests that caught real bugs left coverage at 86%. Coverage says what ran, not whether the tests are correct.
- Flag: mixed `and`/`or` conditions without parentheses -> Prefer: parentheses to make precedence explicit, or split into separate named functions. Limit: none.
- Flag: `dict[tuple, bool]` used only to test membership -> Prefer: a `set` of tuples and `in`. Limit: none.
- Flag: string outcomes like `"approved"`/`"rejected"` -> Prefer: `bool`, or an Enum when there are several outcomes. Limit: keep the old return type during a pure refactor so the same tests still run; change it afterwards if there are only a few callers.
- Flag: a reviewer suggesting a list of lambdas be replaced by plain boolean expressions -> Note: lambdas run lazily, so evaluation stops at the first hit, and they keep the specification of the rules separate from running them, which lets the rule list be passed around and reused. Limit: the performance gain is minor in small cases, so it is not a reason on its own.

## How to Tell If Your Code Is Actually Production-Ready (https://youtu.be/GMBiCMsEsq8)

FastAPI-specific.

- Flag: `float` for money amounts or rates -> Prefer: `decimal.Decimal`. Fix the types before adding validation. Limit: none.
- Flag: unconstrained query parameters -> Prefer: `Query(min_length=3, max_length=3)` for currency codes and `Query(gt=0)` for amounts, so Pydantic rejects bad input. Limit: none.
- Flag: business logic inside the endpoint -> Prefer: a service class or module that returns domain values (not a JSON dict), injected with `Depends`; the endpoint shapes the response. Limit: none.
- Flag: a service that needs a DB session, constructed directly -> Prefer: a provider function (`def get_exchange_rate_service(db = Depends(get_db))`) used as the dependency.
- Flag: every route in `main.py` -> Prefer: an `APIRouter` per area, with `main.py` only creating the app and calling `include_router`.
- Flag: `HTTPException` raised inside the service -> Prefer: a custom domain exception in the service, caught in the API layer and mapped to `HTTPException`, so the service does not depend on FastAPI. (He took the shortcut on screen and said so.)
- Flag: assuming a lookup succeeded (`rate_entry.rate` with no `None` check), which turns into a 500 -> Prefer: check and raise a meaningful 404 or domain error, and validate the value (for example that a rate is positive).
- Flag: hard-coded DB URLs and other config -> Prefer: a pydantic-settings `Settings` class loaded from env or a `.env` file through a `get_settings()` function, so local, staging and prod differ by configuration only.
- Flag: a public endpoint with no rate limit -> Prefer: slowapi `Limiter(key_func=get_remote_address)` and `@limiter.limit("5/minute")`. The handler must take `request: Request` or the limiter won't work.
- Flag: no health route -> Prefer: a simple `/health` endpoint for orchestrators.
- Flag: `print` in service code -> Prefer: the `logging` module, which can later be structured and shipped to a service.
- Flag: tests that hit the real DB -> Prefer: an in-memory test DB, the DB dependency overridden in a fixture, and tests for success, invalid input and missing data on both the service and the routes. Limit: how far to go depends on how much robustness matters.

## Retry Pattern: The Secret to Resilient Python Code (https://youtu.be/43vH_lnM7x0)

- Flag: a direct call to a flaky external service (an API or LLM) with no handling of transient failure -> Prefer: retry with exponential backoff (`delay * backoff ** (attempt - 1)`). Limit: see the "avoid" list below.
- Flag: a hand-rolled retry helper or decorator in production code -> Prefer: `tenacity`, which covers backoff, selective retries and logging. "Don't build this yourself."
- Flag: a retry helper typed `Callable[..., Any]` -> Prefer: a generic `def retry(op: Callable[[], T], ...) -> T`.
- Flag: a decorator without `functools.wraps` -> Prefer: `@functools.wraps(func)` on the wrapper so the function keeps its name and introspection works.
- Flag: a broad `except Exception` -> Note: acceptable in a retry loop that re-raises after the last attempt, which he calls one of the rare valid cases.
- Flag: a retry decorator that takes a special `backup=` function -> Prefer: when you need control over the order of attempts and fallbacks, a plain function over a list of same-shaped operations, such as `retry([fetch] * 3 + [fetch_backup])`. Limit: a decorator is fine for simple reuse on existing functions; it treats the backup differently and is inflexible.
- Flag: parsing LLM output as JSON with no retry -> Prefer: retry, and optionally repair or validate against a schema between attempts.
- Flag: retrying permanent failures (bad credentials, invalid user input) -> Prefer: fail fast; use a fallback when the service is fully down.
- Flag: retrying an operation with side effects (DB writes) -> Prefer: retry only idempotent operations, to avoid duplicates.
- Flag: unbounded or aggressive retries -> Prefer: bounded attempts with backoff, to avoid retry storms. Circuit breaker is mentioned as a related pattern.

## From Spaghetti Code to Clean Python (https://youtu.be/mH7e7fs9gaE)

- Flag: refactoring complex logic with no tests -> Prefer: characterization tests that lock in current behavior first (they are not correctness tests). If the code can't be tested, do only the minimal restructuring needed to test it.
- Flag: deeply nested if/else -> Prefer: guard clauses that return early for special cases, with conditions flipped where needed. Run the tests after each step.
- Flag: one big `try/except Exception` that returns a default (`"rejected"`) -> Prefer: check expected cases explicitly (`if order.amount is None`), and otherwise don't catch, so the program fails ("let it burn"). Limit: removing the catch changes behavior, so do it knowingly.
- Flag: long inline compound conditions -> Prefer: named predicate functions (`is_eligible_amount(order, user) -> bool`, `has_valid_currency(...)`) so the code documents itself.
- Flag: a `for` loop that only sets a flag -> Prefer: `any(item.price < 0 for item in order.items)`. Limit: keep an explicit loop when its body is complex.
- Flag: many branches returning the same outcome -> Prefer: group the conditions in a data structure, such as `rejection_rules = [lambda: ..., ...]` with `if any(rule() for rule in rejection_rules)`. Limit: not one huge merged `if`, which is hard to read.
- Flag: hard-coded special cases in branching (only EU and EUR) -> Prefer: move stable rules into data, such as a mapping or set of valid `(region, currency)` pairs. (In the follow-up video he says a set is simpler.)

## The Lazy Loading Pattern: How to Make Python Programs Feel Instant (https://youtu.be/ENnDxEOAKKc)

- Flag: expensive loads at startup that the first interaction doesn't need -> Prefer: defer the load to the point of use. Limit: on its own this reloads on every use, so combine it with caching.
- Flag: repeated expensive pure loads -> Prefer: `functools.cache` on the loader.
- Flag: `@cache` on a function that depends on external, changing state (exchange-rate APIs) -> Prefer: a TTL cache, or no cache. His hand-rolled TTL decorator was explicitly not thread-safe.
- Flag: building a full list when callers may consume only part of it -> Prefer: a generator (`yield` rows, typed `Iterator[...]` or `Generator[...]`) and stop early.
- Flag: a cached mutable list or dict that is changed later -> Risk: inconsistent results.
- Flag: a property access that quietly triggers a big query or file load -> Risk: lazy loading hides performance problems.
- Background preloading with threads is possible, but adds unpredictability and thread-safety concerns.
- Limit: lazy loading adds complexity. Use it only where the performance gain really matters, "not just because you can".

## Stop Hardcoding Everything: Use Dependency Injection (https://youtu.be/Xhzn1eAxoXk)

- Flag: a class that creates or hard-codes its own collaborators (loader, transformer, exporter as methods or as instances it builds itself) -> Prefer: pass them in. For single-method collaborators a function parameter is enough (`loader: Callable[[], Data]`); for richer ones, inject objects through `__init__`.
- Flag: injected parameters typed as concrete classes -> Prefer: `Protocol` types (`Loader.load`, `Transformer.transform`, `Exporter.export`). Don't put `__init__` in the Protocol: constructors differ between implementations, so only the called methods form the contract.
- Flag: a class whose only method is `run` -> Prefer: a function. He would usually write the pipeline as one.
- Flag: wiring scattered through the code -> Prefer: build the concrete objects and wire them in `main` ("in 99% of cases").
- Flag: a custom DI container, or a container library such as `inject`, in ordinary code -> Prefer: manual wiring. A container only pays off when wiring comes from config or instance lifetimes need managing.
- Flag: services or DB sessions constructed inside FastAPI endpoints -> Prefer: `Depends(provider)`, which makes mocking easy through overrides.
- Limit: a small script doesn't need DI; "sometimes just calling a function is enough". Use it for testable business logic and swappable implementations.

## Stop Overwriting State And Use Event Sourcing Instead (https://youtu.be/t-LC1dWLpNs)

- Flag: overwriting state where history matters (audit, transactions, debugging) -> Prefer: append immutable events and derive the state by replaying them. Limit: overkill for simple CRUD, temporary code, strict performance needs, or anywhere history isn't needed.
- Flag: a mutable event class -> Prefer: `@dataclass(frozen=True)` with a `StrEnum` type and `timestamp: datetime = field(default_factory=datetime.now)`.
- Flag: a getter that returns an internal list -> Prefer: return a copy (`list(self._events)`) so callers can't mutate the store.
- Flag: manual `dict` counting -> Prefer: `collections.Counter`.
- Flag: a cached derived view with no invalidation -> Prefer: `cache_clear()` on every write path.
- Flag: duplicating the store per payload type -> Prefer: `Event[T]` and `EventStore[T]` generics (shown with a default type parameter).
- Flag: read models mixed into the core write logic -> Prefer: projections as separate functions that read events and never change state.
- Cost to watch: an evolving event schema means migrating old events, and queries are harder.

## Learning Python Feels Easy. Until It Isn't. (https://youtu.be/8_Pf4y5yqCE)

- Flag: script logic at module top level -> Prefer: `def main() -> None` plus `if __name__ == "__main__": main()`, so names don't leak into the global namespace.
- Flag: a loop that builds a dict, list or set -> Prefer: a comprehension (`{w: len(w) for w in words if len(w) > 4}`). Limit: use a loop when the conditions are complex.
- Flag: `for i in range(len(xs))` -> Prefer: `enumerate`.
- Flag: a `list[str]` parameter that is only iterated -> Prefer: `Iterable[str]`, the least specific type that works.
- Flag: a parameter typed as a concrete class -> Prefer: a `Protocol` so any implementation fits. Use duck typing; don't write Java-style hierarchies.
- Flag: dependencies created inside a function -> Prefer: pass them in, wire them in `main`, and pass mocks in tests.
- Flag: repeated near-identical tests -> Prefer: `pytest.mark.parametrize`, and consider `hypothesis` for edge cases. Prefer pytest over `unittest`.
- Flag: a third-party dependency for something the standard library does -> Prefer: `itertools`, `collections`, `functools`, `pathlib`, `textwrap`.
- Remember that Python passes references: changes to a passed-in mutable value are visible to the caller.

## How to Write Python That Feels Like Python (https://youtu.be/bsU7AFjh4m8)

- Flag: a class with no instance state and only methods -> Prefer: module-level functions. Start with functions and add a class only when it adds value.
- Flag: manual `open()`/`close()` -> Prefer: `with open(...) as f:`.
- Flag: missing annotations, including the return type (`-> None`), and untyped empty containers -> Prefer: full annotations, `str | None` for optional values, and `food: list[int] = []`.
- Flag: check-then-act on a file (`os.path.exists` before `open`) -> Prefer: EAFP, `try` / `except FileNotFoundError`. Limit: if the `except` only prints, consider removing the `try` entirely and letting the error surface.
- Flag: the same group of fields passed around separately, and duplicated functions that differ only by a file name -> Prefer: a `@dataclass` (such as `Entry`) and one generic function that takes the path as a parameter.
- Flag: a default computed at definition time (`date: str = today()`) -> Prefer: `field(default_factory=today)`. A plain default is evaluated once.
- Flag: magic file-name strings inline -> Prefer: module-level constants as `pathlib.Path` objects (`open` accepts a `Path`).
- Flag: functions that build and return a list just so callers can iterate -> Prefer: a generator returning `Iterator[Entry]`.
- Flag: accumulator loops -> Prefer: `sum(e.calories for e in food if e.date == date)`.
- Flag: `print` for diagnostics -> Prefer: `logging` with `basicConfig`. Limit: keep `print` for the program's real output.
- Flag: no entry point -> Prefer: `main()` plus `if __name__ == "__main__"`.


## Too Many Function Arguments? Use This Pattern (https://youtu.be/UG5jbLReDiM)

- Flag: the same group of values (user id, db session, logger, API key, config) passed separately through several layers of calls -> Prefer: a context object (a dataclass such as `AppContext`) that groups them, passed to high-level functions. Keep the thing the function acts on (e.g. `article_id`) as its own argument so it is clear what it operates on. Limit: group only values that are conceptually related (app config, runtime info, dependencies). Don't make a singleton for this.
- Flag: a context object passed into low-level/utility functions (e.g. `send_to_external_service(html, ctx)` that only uses `ctx.api_key`) -> Prefer: pass exactly what the function needs (`html: str, api_key: str`). Passing the context there "doesn't solve any design problem, it just introduces more coupling": every function can see everything in it, and any change to the context can break them. Limit: he finds 2-3 explicit args "still acceptable"; a low-level function taking a db and a logger does not need the context.
- Flag: a context object that keeps growing "just in case" -> it becomes a god object and encourages lazy design. Prefer: keep it to the top layer (e.g. `publish_article(article_id, ctx)`), and split lower functions into focused ones (`retrieve_article(article_id, db, logger)`, `render_article(article, logger)`).
- Flag: low-level functions typed against concrete dependency classes (`Session`, `logging.Logger`) -> Prefer: small `Protocol`s (`DatabaseProtocol` with `query`, `LoggerProtocol` with `info`/`error`) so the function is decoupled and easy to mock in tests.
- Alternative he mentions: module-level objects like a logger, defined once at the top of the module, instead of passing them around.

```python
@dataclass
class AppContext:
    user_id: int
    db: Session
    logger: Logger
    config: dict[str, Any]

def publish_article(article_id: int, ctx: AppContext) -> str:  # high level: takes ctx
    article = retrieve_article(article_id, ctx.db, ctx.logger)    # low level: explicit args
    html = render_article(article, ctx.logger)
    send_to_external_service(html, ctx.config["api_key"])
```

## The Best Way to Share Code Between Python Apps (https://youtu.be/N_ypJwV8Q8I)

- Flag: a function (and its dependencies) copied between two apps in one repo (CLI and FastAPI app) -> Prefer: a uv workspace with an internal package (`packages/core/src/core/...`, its own `pyproject.toml`) that both apps depend on, declared with `[tool.uv.sources] core = { workspace = true }` and `[tool.uv.workspace] members = ["packages/*"]`. One `.venv`, one lock file at the root.
- Flag: per-app dependency lists duplicated, or deps at the root that only one member uses -> Prefer: shared deps at workspace root; deps used by one package (e.g. `fastapi`, `uvicorn` for the API only) in that package's `pyproject.toml`. Set `requires-python` once at the root.
- Flag: publishing an internal package to PyPI, or one big package with `__init__.py` everywhere, just to share code locally -> workspace instead.
- Limit: not worth it for a single script/app, for a package you release to PyPI independently, or for a repo of unrelated apps (split those into separate repos).

## I Hate Long If-Elif Chains: This Design Pattern Solved It Once and For All (https://youtu.be/g7EGMWvJ1fI)

- Flag: an `if/elif` chain that picks a function by a key (`if fmt == "pdf": export_pdf(...) elif fmt == "csv": ...`) and grows with every new variant -> Prefer: a registry, a `dict[str, Exporter]` mapping key to function (key can be a str or an enum), look up, and raise `ValueError` for an unknown key. Adding a variant no longer touches the dispatch function.
- Optional next step: a decorator (`@register_exporter("pdf")`) so each function registers itself where it is defined, which allows splitting variants over files or loading a plugin directory with `importlib.import_module`. He prefers functions + dict/decorator over classes and inheritance for this.
- Flag: a registry getter that returns the mutable registry itself -> Prefer: return a copy so callers can't accidentally modify it.
- Type the registry value: `Exporter = Callable[[dict], None]`.
- Limits he states: implicit registration hides logic (hard to see what got registered); import order matters (a module that isn't imported doesn't register); "not everything needs a registry, sometimes an if/else is okay". You can use just the dict part without decorators or dynamic loading.

```python
Exporter = Callable[[dict], None]
EXPORTERS: dict[str, Exporter] = {}

def register_exporter(fmt: str):
    def decorator(func: Exporter) -> Exporter:
        EXPORTERS[fmt] = func
        return func
    return decorator

def export_data(data: dict, fmt: str) -> None:
    exporter = EXPORTERS.get(fmt)
    if exporter is None:
        raise ValueError(f"No exporter for {fmt}")
    exporter(data)
```

## My 4 Favorite Python 3.14 Features (https://youtu.be/S_shhw4VV68)

- Flag (3.14+ target): `except (ValueError, KeyError):` -> may be written `except ValueError, KeyError:` without parentheses (PEP 758). Quality-of-life only.
- Flag (3.14+ target): `from __future__ import annotations` or quoted `"Node"` for self/forward references -> no longer needed; annotations are deferred by default. `annotationlib.get_annotations(obj)` inspects annotations without evaluating them (matters most for libraries like Pydantic/FastAPI that introspect types).
- Template strings `t"..."` (3.14, `string.templatelib`: `Template`, `Interpolation`): return a template object instead of an interpolated str, so a function can process the interpolations, e.g. escape values for safe HTML or filter passwords out of logs. Flag: building HTML or log text from untrusted input with f-strings where a sanitizing renderer is needed. Limit: he expects them mostly inside libraries, not everyday code.
- `compression.zstd` is in the stdlib (3.14): much smaller output than gzip at similar or better speed, far faster than bz2. Consider for caches/log files where size and speed both matter. Limit: his benchmark was informal.

## Anatomy of a Scalable Python Project (FastAPI) (https://youtu.be/Af6Zr0tNNdE)

- Layout he uses: `app/api/v1/<resource>.py` (routers), `app/core/` (config, logging: cross-cutting), `app/db/` (SQLAlchemy schema/engine/session), `app/models/` (Pydantic request/response schemas), `app/services/` (business logic), `app/main.py` (create app, register routers); `tests/` at top level, outside `app/`, mirroring the app's folder structure.
- Flag: business logic or DB queries inside a route handler -> Prefer: thin routes that take the HTTP request, call a service, return the response. The service (per resource, e.g. `UserService(session)`) holds the logic, so it can be tested without HTTP and persistence can be swapped without touching routes.
- Flag: one Pydantic model used for both create input and read output -> Prefer: separate request and response schemas (`UserCreate` with `name`, `UserRead` with `id`, `name`); validation goes there.
- Flag: settings read ad hoc from `os.environ` -> Prefer: a `pydantic-settings` class that loads from env / `.env`; non-sensitive defaults can live in the class. `.env` stays out of git; the cloud sets real env vars.
- Flag: reaching for a DI container (e.g. `inject`) -> Prefer: FastAPI `Depends` (session injected into service, service injected into route). Limit: a container only when the app is large with many cross-cutting dependencies; it adds boilerplate and a mental model and is overkill for small/medium services.
- Tests: in-memory SQLite and `app.dependency_overrides[get_user_service] = override_get_user_service` with FastAPI's `TestClient`, so tests never touch the production DB. Start with happy paths, then add validation errors and 404s. Mock external services in unit tests; put integration tests separately.
- Tooling: set pytest `pythonpath` in `pyproject.toml` so test imports match app imports (`from app.models.user import ...`); uv in the Dockerfile (`uv sync`); a slim base image; docker compose so local matches the cloud. Start with logging basics, move to structured JSON logging when observability needs it.

## I Tried SOLID Principles in Python... Here's What Happened (https://youtu.be/uxwjXLjJOoM)

- Flag: one method that reads input, filters, computes every metric, builds and writes the report -> too many responsibilities, hard to test and extend, tightly coupled. Refactor step by step, starting with the part that is easiest to extract (the metrics, which only touch the DataFrame).
- Flag: a list of computations hard-coded inline -> Prefer: each metric behind a small interface (a `Protocol` with `compute(df) -> dict[str, Any]`, or in the functional version a `MetricFunction = Callable[[DataFrame], dict[str, Any]]`), injected as a list; adding a metric doesn't change the generator (open/closed).
- Flag: file reading/writing details inside business logic -> Prefer: inject a reader and a writer (`SalesReader` / `ReportWriter` protocols, CSV/JSON implementations) so the format can change without touching the generator and tests can pass mocks.
- Object creation should end up in one place (main), where everything is wired; "a good sign".
- Flag: callers reaching into an injected object's internals (generator reading `filter.start_date`) -> he calls this a design smell to rethink.
- Python preference: a functional version (metric functions, a `ReportConfig` dataclass grouping inputs, plain functions for read/filter/generate/write) is shorter and still modular and testable; "in Python this is typically the approach I would follow." Classes are still useful for grouping config. Interface segregation: small protocols, not huge ABCs. Liskov in the functional version: every function of the `MetricFunction` type must use the DataFrame the same way.
- Limit: don't follow SOLID as commandments; use it to think about responsibilities, dependencies and isolation, not classes and inheritance.

## The Real Reason the Singleton Pattern Exists (https://youtu.be/p_UQ7tzUFLo)

- Flag: a singleton via `__new__` override or a `Singleton` metaclass for config/DB/logger -> hidden global mutable state; invisible coupling (callers think they made a local instance); test pollution and order-dependent tests. Prefer: if you only need shared values, a module (`config.py`) imported where needed; better still, remove the global state and pass explicit dependencies via constructors/parameters, creating objects in one place (main) and injecting them.
- Flag: a hand-rolled singleton in multithreaded code -> not thread safe; multiple instances get created under concurrency. Fixing it needs per-class locks in the metaclass, which adds complexity and slows things down. Advice: avoid global state in multithreaded code unless you're sure you need it.
- Note: Python can't enforce a singleton (`__new__` + `__init__` bypass it), so the metaclass gives no real guarantee.
- The legitimate aspect: controlled, lazy, once-only instantiation of an expensive stateless resource (e.g. loading a large model on first use rather than at startup). Limit: only where there is no mutable state. Object pool is the generalization.

## Avoid Messy Code: Design Patterns for AI Agents in Python (https://youtu.be/8_liatgLkLc)

- Flag: one large function or prompt doing every step -> Prefer: chain of responsibility as a list of functions with an identical signature (`(user_input, deps, ctx) -> None`), run in a loop; each step reads/fills a shared context. Adding a step is defining a function and inserting it into the list; the structure lives apart from the steps. He uses functions, not classes. Limit: add error handling to stop the chain on failure; use a graph only when needed.
- Flag: logging/timing code scattered through calls -> Prefer: observer: an `AgentObserver` `Protocol` with `notify(...)`, observers passed in a list to a wrapper (`run_with_observers(agent, prompt, deps, observers)`), so the core isn't coupled to a specific logging implementation.
- Flag: behaviour variants hard-coded with conditionals -> Prefer: strategy as functions that build a configured object (`Callable[[], Agent]`) passed to the runner; the runner knows nothing about which variant it got, and creation is deferred until used.
- His stance: take liberty with GoF patterns; use functions and protocols where they're simpler than classes and inheritance.

## 10 Powerful Python Modules You're Probably Not Using (https://youtu.be/eZ9RqnkJxsk)

- `dataclasses`: use `frozen=True` for read-only objects. Limit: in production he often uses Pydantic or whatever the framework ships instead; dataclasses for quick modelling.
- Flag: `os.path` string handling -> Prefer `pathlib.Path` (`/` operator, `.exists()`, `.mkdir(parents=True)`, `.write_text()`); cross-platform.
- `functools.cache` for repeated CPU-heavy pure computations; `lru_cache` when memory must be bounded; `partial` to pre-apply arguments; `reduce`.
- Flag: a third-party TOML parser for reading -> `tomllib` is stdlib since 3.11.
- Flag: hand-written dependency ordering -> `graphlib.TopologicalSorter` (`add`, `static_order`).
- Flag: re-sorting or scanning a list to find the next priority item -> `heapq` (`heapify`, `heappush`, `heappop`).
- Flag: `random` for tokens, passwords, keys, recovery answers -> `secrets` (`token_hex`, `token_urlsafe`, `choice`); `random.choice` is predictable.
- `shutil` for copy/move/archive/delete; `textwrap` (`fill`, `indent`, `shorten`) for CLI/log/report text.
- `itertools` (`combinations`, `count`, `cycle`, `groupby`) for lazy, memory-efficient iteration instead of manual index/wraparound logic. Note `groupby` only groups consecutive equal elements.

## Build Production-Ready AI Agents in Python with Pydantic AI (https://youtu.be/-WB0T0XmDrY)

- Flag: LLM output consumed as free text in production code -> Prefer: a Pydantic `BaseModel` output type with `Field(description=...)` per field (e.g. `response_text: str`, `escalate: bool`, `urgency: int` 1-10), so the result is validated and structured.
- Agent dependencies as a dataclass (`TriageDependencies(patient_id, db)`) given as `deps_type`; dynamic system prompts and tools take `RunContext[Deps]` and read from `ctx.deps`, rather than globals.
- Limit: Pydantic AI's graphs only when they add something (its own docs say so); prefer a single agent, an agent calling another as a tool, or app code chaining agents.

