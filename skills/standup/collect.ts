/**
 * standup/collect.ts — gather Azure DevOps activity for a standup message.
 *
 * Facts only: prints one JSON object and exits. No prose, no formatting.
 * Run directly with node (type stripping, no build step, no dependencies):
 *
 *   node collect.ts                      # previous working day + today
 *   node collect.ts --date 2026-08-11    # treat that day as "yesterday"
 *   node collect.ts --today 2026-08-12   # pretend "now" is that day (testing)
 *   node collect.ts --project "Drills App" --user someone@example.com
 *
 * Exit codes: 0 ok (warnings may be present), 2 bad usage, 3 not authenticated.
 *
 * See DESIGN.md for why the window is two days and why the reviewer query
 * needs the thread check.
 */

import { execFile, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

/** Enough to hide CLI startup cost, low enough not to trip ADO rate limits. */
const THREAD_CONCURRENCY = 8;

/** `az boards query` truncates here and says nothing, so we check for it. */
const WIQL_ROW_CAP = 1000;

type Cfg = { org: string; project: string; user: string; displayName?: string };

type Run = { ok: boolean; out: string; err: string };

/** Run a command. Never throws — failures are values, so one dead query
 *  degrades the standup instead of killing it. */
function run(cmd: string, args: string[]): Run {
  try {
    const out = execFileSync(cmd, args, {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { ok: true, out, err: "" };
  } catch (e: any) {
    return { ok: false, out: e?.stdout ?? "", err: String(e?.stderr ?? e?.message ?? e) };
  }
}

function azJson(args: string[]): { ok: boolean; data: any; err: string } {
  const r = run("az", [...args, "-o", "json"]);
  if (!r.ok) return { ok: false, data: null, err: r.err.trim() };
  try {
    return { ok: true, data: JSON.parse(r.out || "null"), err: "" };
  } catch (e: any) {
    return { ok: false, data: null, err: `unparseable JSON: ${String(e?.message ?? e)}` };
  }
}

/** Async twin of {@link run}. Every `az` call pays ~2-3s of Python CLI
 *  startup, so overlapping independent calls turns a sum into a max. */
function runAsync(cmd: string, args: string[]): Promise<Run> {
  return new Promise((done) => {
    execFile(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }, (e: any, out, err) => {
      if (e) done({ ok: false, out: out ?? "", err: String(err || e?.message || e) });
      else done({ ok: true, out: out ?? "", err: "" });
    });
  });
}

async function azJsonAsync(args: string[]): Promise<{ ok: boolean; data: any; err: string }> {
  const r = await runAsync("az", [...args, "-o", "json"]);
  if (!r.ok) return { ok: false, data: null, err: r.err.trim() };
  try {
    return { ok: true, data: JSON.parse(r.out || "null"), err: "" };
  } catch (e: any) {
    return { ok: false, data: null, err: `unparseable JSON: ${String(e?.message ?? e)}` };
  }
}

/** Apply `worker` across `items` with at most `limit` calls in flight.
 *  Results keep input order, so output stays deterministic. */
async function mapLimit<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (let i = next++; i < items.length; i = next++) {
      out[i] = await worker(items[i]!, i);
    }
  });
  await Promise.all(workers);
  return out;
}

// ---------------------------------------------------------------- dates

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function addDays(d: Date, n: number): Date {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

/** Previous working day: Monday looks back to Friday, so weekend work is kept. */
function previousWorkingDay(from: Date): Date {
  let d = addDays(from, -1);
  while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, -1);
  return d;
}

function parseDate(s: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) fail(2, `--date must be YYYY-MM-DD, got: ${s}`);
  return new Date(Number(m![1]), Number(m![2]) - 1, Number(m![3]));
}

function fail(code: number, msg: string): never {
  console.error(msg);
  process.exit(code);
}

// ---------------------------------------------------------------- args

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) fail(2, `unexpected argument: ${a}`);
    const key = a.slice(2);
    const val = argv[i + 1];
    if (val === undefined || val.startsWith("--")) fail(2, `--${key} needs a value`);
    out[key] = val;
    i++;
  }
  return out;
}

function loadConfig(): Cfg {
  try {
    return JSON.parse(readFileSync(resolve(HERE, "config.json"), "utf8"));
  } catch {
    return { org: "", project: "", user: "" };
  }
}

// ---------------------------------------------------------------- auth

const PAT_FILE = resolve(homedir(), ".ado_pat_standup");

/** The az devops extension reads AZURE_DEVOPS_EXT_PAT ahead of its cached login,
 *  and the cached login can't resolve identities, which the PR queries need. */
function usePatFile(): void {
  if (process.env.AZURE_DEVOPS_EXT_PAT) return;
  try {
    const pat = readFileSync(PAT_FILE, "utf8").trim();
    if (pat) process.env.AZURE_DEVOPS_EXT_PAT = pat;
  } catch {}
}

const AUTH_HINTS = ["TF400813", "401", "not authorized", "run the login command", "TF400898"];

function looksLikeAuthFailure(err: string): boolean {
  const e = err.toLowerCase();
  return AUTH_HINTS.some((h) => e.includes(h.toLowerCase()));
}

function authInstructions(org: string): string {
  const host = org.replace(/\/+$/, "");
  return [
    "",
    "Not authenticated to Azure DevOps.",
    "",
    "1. Create a Personal Access Token:",
    `     ${host}/_usersSettings/tokens`,
    "",
    "2. Give it ONLY these scopes (read-only — nothing here writes):",
    "     - Work Items        : Read",
    "     - Code              : Read",
    "     - Pull Request Threads : Read",
    "",
    `3. Save it to ${PAT_FILE} (chmod 600). collect.ts reads it from there.`,
    "",
    "Then re-run. PATs expire, so expect to repeat this when yours does.",
    "",
  ].join("\n");
}

function preflight(org: string): void {
  const r = azJson(["devops", "project", "list", "--org", org, "--query", "value[0].name"]);
  if (r.ok) return;
  if (looksLikeAuthFailure(r.err)) {
    console.error(authInstructions(org));
    process.exit(3);
  }
  fail(1, `could not reach Azure DevOps: ${r.err}`);
}

// ---------------------------------------------------------------- urls

const workItemUrl = (org: string, project: string, id: number) =>
  `${org.replace(/\/+$/, "")}/${encodeURIComponent(project)}/_workitems/edit/${id}`;

// ---------------------------------------------------------------- queries

/** Work items the user touched in the window — any state, because
 *  "continued work on X" matters as much as "closed X". */
async function fetchWorkItems(cfg: Cfg, from: string, toExclusive: string, warnings: string[]): Promise<any[]> {
  // Selecting the columns here makes the query return them inline, which is
  // what keeps this to one `az` call instead of one per work item.
  const wiql =
    "SELECT [System.Id],[System.WorkItemType],[System.State],[System.Title],[System.ChangedDate] " +
    "FROM WorkItems " +
    "WHERE [System.ChangedBy] = @Me " +
    `AND [System.ChangedDate] >= '${from} 00:00' ` +
    `AND [System.ChangedDate] < '${toExclusive} 00:00' ` +
    "ORDER BY [System.ChangedDate] ASC";

  const q = await azJsonAsync(["boards", "query", "--org", cfg.org, "--project", cfg.project, "--wiql", wiql]);
  if (!q.ok) {
    warnings.push(`work items query failed — that section may be incomplete: ${q.err}`);
    return [];
  }

  const rows: any[] = Array.isArray(q.data) ? q.data : [];
  if (rows.length >= WIQL_ROW_CAP) {
    warnings.push(
      `work item query returned the ${WIQL_ROW_CAP}-row maximum — the window holds more ` +
        "than that (usually a bulk edit), so this list is truncated and skewed",
    );
  }
  const items: any[] = [];
  for (const row of rows) {
    const f = row?.fields ?? {};
    const id = row?.id ?? f["System.Id"];
    if (!id) continue;
    items.push({
      id,
      type: f["System.WorkItemType"] ?? null,
      state: f["System.State"] ?? null,
      title: f["System.Title"] ?? null,
      changedDate: f["System.ChangedDate"] ?? null,
      url: workItemUrl(cfg.org, cfg.project, id),
    });
  }
  return items;
}

/** Constructed, not read off the payload: `pr list` omits `repository.webUrl`
 *  (only `pr show` returns it), which yielded bare `/pullrequest/<id>` links. */
const prUrl = (cfg: Cfg, repo: string | null, id: number) =>
  `${cfg.org.replace(/\/+$/, "")}/${encodeURIComponent(cfg.project)}/_git/${encodeURIComponent(repo ?? "")}/pullrequest/${id}`;

function inWindow(iso: string | null | undefined, from: Date, toExclusive: Date): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && t >= from.getTime() && t < toExclusive.getTime();
}

async function listPrs(cfg: Cfg, filter: string[], warnings: string[], label: string): Promise<any[]> {
  const r = await azJsonAsync([
    "repos", "pr", "list",
    "--org", cfg.org,
    "--project", cfg.project,
    "--status", "all",
    "--top", "200",
    ...filter,
  ]);
  if (!r.ok) {
    warnings.push(`${label} query failed — that section may be incomplete: ${r.err}`);
    return [];
  }
  return Array.isArray(r.data) ? r.data : [];
}

async function fetchAuthoredPrs(cfg: Cfg, from: Date, toExclusive: Date, warnings: string[]): Promise<any[]> {
  const prs = await listPrs(cfg, ["--creator", cfg.user], warnings, "authored PRs");
  return prs
    .filter((p) => inWindow(p.creationDate, from, toExclusive) || inWindow(p.closedDate, from, toExclusive))
    .map((p) => ({
      id: p.pullRequestId,
      repo: p.repository?.name ?? null,
      title: p.title ?? null,
      status: p.status ?? null,
      createdAt: p.creationDate ?? null,
      closedAt: p.closedDate ?? null,
      url: prUrl(cfg, p.repository?.name ?? null, p.pullRequestId),
    }));
}

/** PRs the user is *currently open on* as an author — the natural "today" list.
 *  Kept separate from the window-filtered authored list. */
async function fetchOpenPrs(cfg: Cfg, warnings: string[]): Promise<any[]> {
  const r = await azJsonAsync([
    "repos", "pr", "list",
    "--org", cfg.org, "--project", cfg.project,
    "--creator", cfg.user, "--status", "active", "--top", "100",
  ]);
  if (!r.ok) {
    warnings.push(`open PR query failed: ${r.err}`);
    return [];
  }
  const prs = Array.isArray(r.data) ? r.data : [];
  return prs.map((p: any) => ({
    id: p.pullRequestId,
    repo: p.repository?.name ?? null,
    title: p.title ?? null,
    createdAt: p.creationDate ?? null,
    url: prUrl(cfg, p.repository?.name ?? null, p.pullRequestId),
  }));
}

/** Review activity. The reviewer list alone proves nothing — the user is a
 *  default reviewer on effectively every PR — so this fetches comment threads
 *  and keeps only comments they actually wrote inside the window. */
async function fetchReviewedPrs(
  cfg: Cfg,
  from: Date,
  toExclusive: Date,
  warnings: string[],
  maxCandidates = 15,
): Promise<any[]> {
  const prs = await listPrs(cfg, ["--reviewer", cfg.user], warnings, "reviewed PRs");

  // Rank by last *plausible activity*, not creation date: a PR opened in June
  // and still open is a live review target, while creation-date ordering would
  // sort it to the bottom and drop it before its threads were ever fetched.
  const activity = (p: any) =>
    new Date(p.closedDate ?? p.creationDate ?? 0).getTime();

  const eligible = prs
    .filter((p) => (p.createdBy?.uniqueName ?? "").toLowerCase() !== cfg.user.toLowerCase())
    .filter((p) => !p.closedDate || new Date(p.closedDate).getTime() >= from.getTime() - 14 * 864e5)
    .sort((a, b) => {
      // Still-open PRs first — they can be commented on at any time.
      const openDiff = Number(Boolean(b.closedDate === null || b.closedDate === undefined)) -
        Number(Boolean(a.closedDate === null || a.closedDate === undefined));
      return openDiff !== 0 ? openDiff : activity(b) - activity(a);
    });

  const candidates = eligible.slice(0, maxCandidates);
  if (eligible.length > candidates.length) {
    warnings.push(
      `review scan capped at ${maxCandidates} of ${eligible.length} candidate PRs — ` +
        "review activity may be missing",
    );
  }

  // There is no batch thread endpoint, so these stay one call per PR — but
  // they are independent, so they run concurrently rather than back to back.
  const fetched = await mapLimit(candidates, THREAD_CONCURRENCY, async (p) => {
    const repo = p.repository?.name;
    if (!repo) return null;
    const r = await azJsonAsync([
      "devops", "invoke",
      "--org", cfg.org,
      "--area", "git",
      "--resource", "pullRequestThreads",
      "--route-parameters",
      `project=${cfg.project}`,
      `repositoryId=${repo}`,
      `pullRequestId=${p.pullRequestId}`,
      "--api-version", "7.1",
    ]);
    return { p, repo, r };
  });

  const out: any[] = [];
  for (const entry of fetched) {
    if (!entry) continue;
    const { p, repo, r } = entry;
    if (!r.ok) {
      warnings.push(`threads for PR !${p.pullRequestId} could not be read: ${r.err}`);
      continue;
    }

    const comments: any[] = [];
    for (const thread of r.data?.value ?? []) {
      for (const c of thread?.comments ?? []) {
        // System-generated comments have null content — guard before touching it.
        if (!c || c.commentType === "system" || typeof c.content !== "string") continue;
        if ((c.author?.uniqueName ?? "").toLowerCase() !== cfg.user.toLowerCase()) continue;
        if (!inWindow(c.publishedDate, from, toExclusive)) continue;
        comments.push({ date: c.publishedDate, text: c.content.trim() });
      }
    }
    if (comments.length === 0) continue;

    out.push({
      id: p.pullRequestId,
      repo,
      title: p.title ?? null,
      author: p.createdBy?.displayName ?? null,
      status: p.status ?? null,
      url: prUrl(cfg, repo, p.pullRequestId),
      comments,
    });
  }
  return out;
}

// ---------------------------------------------------------------- main

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const cfg = loadConfig();

  const org = args.org ?? cfg.org;
  const project = args.project ?? cfg.project;
  const user = args.user ?? cfg.user;

  if (!org || !project || !user) {
    fail(2, "missing org/project/user — set them in config.json or pass --org/--project/--user");
  }

  const today = args.today ? parseDate(args.today) : new Date();
  const yesterday = args.date ? parseDate(args.date) : previousWorkingDay(today);
  const endExclusive = addDays(today, 1);

  const active: Cfg = { org, project, user, displayName: cfg.displayName };
  usePatFile();
  preflight(org);

  // Each section collects into its own warning list so that running the four
  // sections concurrently still emits warnings in a stable order.
  const [wiWarn, authWarn, openWarn, revWarn] = [[], [], [], []] as string[][];

  const [workItems, prsAuthored, prsOpen, prsReviewed] = await Promise.all([
    fetchWorkItems(active, ymd(yesterday), ymd(endExclusive), wiWarn!),
    fetchAuthoredPrs(active, yesterday, endExclusive, authWarn!),
    fetchOpenPrs(active, openWarn!),
    fetchReviewedPrs(active, yesterday, endExclusive, revWarn!),
  ]);

  const payload = {
    yesterday: ymd(yesterday),
    today: ymd(today),
    org,
    project,
    user,
    displayName: cfg.displayName ?? null,
    workItems,
    prsAuthored,
    prsOpen,
    prsReviewed,
    warnings: [...wiWarn!, ...authWarn!, ...openWarn!, ...revWarn!],
  };

  console.log(JSON.stringify(payload, null, 2));
}

main().catch((e) => fail(1, `collect failed: ${String(e?.stack ?? e)}`));
