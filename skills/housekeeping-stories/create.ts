// Creates a parent User Story in a sprint (or reuses one) and a "Housekeeping:" child story per item.
// Usage: node create.ts [--dry-run] < plan.json
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

type Item = { title: string; description?: string; prs?: number[] };
type Plan = {
  sprint: number;
  parent: { id: number } | { title: string; description?: string; feature?: number };
  tags?: string[];
  items: Item[];
};

const config = JSON.parse(readFileSync(new URL("./config.json", import.meta.url), "utf8"));
const dryRun = process.argv.includes("--dry-run");
const plan: Plan = JSON.parse(readFileSync(0, "utf8"));

function az(args: string[]): any {
  const out = execFileSync("az", [...args, "--org", config.org, "-o", "json"], { encoding: "utf8" });
  return out.trim() ? JSON.parse(out) : null;
}

function sprintPath(n: number): string {
  const root = az(["boards", "iteration", "project", "list", "--project", config.project, "--depth", "1"]);
  const found = (root.children ?? []).filter((c: any) => c.name.startsWith(`Sprint ${n} - `));
  if (found.length !== 1) throw new Error(`expected one "Sprint ${n} - ..." iteration, found ${found.length}`);
  return `${config.project}\\${found[0].name}`;
}

function createStory(title: string, iteration: string, tags: string[], description = "", parent?: number): number {
  if (dryRun) return 0;
  const story = az(["boards", "work-item", "create", "--project", config.project, "--type", "User Story",
    "--title", title, "--iteration", iteration, "--assigned-to", config.user, "--description", description,
    "--fields", `System.Tags=${tags.join("; ")}`]);
  if (parent) az(["boards", "work-item", "relation", "add", "--id", String(story.id), "--relation-type", "parent",
    "--target-id", String(parent)]);
  return story.id;
}

function housekeepingTitle(title: string): string {
  return /^housekeeping:/i.test(title) ? title : `Housekeeping: ${title}`;
}

const iteration = sprintPath(plan.sprint);
const tags = plan.tags ?? [];
let parentId: number;
let parentTitle: string;
if ("id" in plan.parent) {
  parentId = plan.parent.id;
  parentTitle = az(["boards", "work-item", "show", "--id", String(parentId)]).fields["System.Title"];
} else {
  parentTitle = plan.parent.title;
  parentId = createStory(parentTitle, iteration, tags, plan.parent.description, plan.parent.feature);
}

const children = plan.items.map((item) => {
  const title = housekeepingTitle(item.title);
  const id = createStory(title, iteration, ["housekeeping", ...tags], item.description, parentId || undefined);
  for (const pr of item.prs ?? []) {
    if (!dryRun) az(["repos", "pr", "work-item", "add", "--id", String(pr), "--work-items", String(id)]);
  }
  return { id, title, prs: item.prs ?? [] };
});

console.log(JSON.stringify({ dryRun, iteration, parent: { id: parentId, title: parentTitle }, children }, null, 2));
