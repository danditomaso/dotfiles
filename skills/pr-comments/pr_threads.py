"""Open review threads on your Azure DevOps pull requests, read through the az CLI.

python3 pr_threads.py list <repo-root>        your active PRs with open threads, oldest first
python3 pr_threads.py show <repo-root> <pr>   one PR: branches, then each open thread with its comments
python3 pr_threads.py reply <repo-root> <pr> <thread> <fixed|wontFix|closed> [text]
                                              posts the text (if any) and sets the thread's status
"""

import json
import re
import subprocess
import sys
import tempfile
from urllib.parse import unquote


def az(*args: str) -> object:
    out = subprocess.run(["az", *args, "-o", "json"], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def remote(repo_root: str) -> tuple[str, str, str]:
    url = subprocess.run(["git", "-C", repo_root, "remote", "get-url", "origin"],
                         capture_output=True, text=True, check=True).stdout.strip()
    match = re.search(r"dev\.azure\.com/([^/]+)/([^/]+)/_git/([^/]+)", url) or \
        re.search(r"ssh\.dev\.azure\.com:v3/([^/]+)/([^/]+)/([^/]+)", url)
    if not match:
        sys.exit(f"origin is not an Azure DevOps repo: {url}")
    org, project, repo = (unquote(part) for part in match.groups())
    return f"https://dev.azure.com/{org}", project, repo


def threads(org: str, project: str, repo: str, pr: int) -> list[dict]:
    result = az("devops", "invoke", "--org", org, "--area", "git", "--resource", "pullRequestThreads",
                "--route-parameters", f"project={project}", f"repositoryId={repo}", f"pullRequestId={pr}",
                "--api-version", "7.1")
    # System threads (votes, pushes, status) carry no text comment.
    return [t for t in result["value"]
            if not t.get("isDeleted") and t.get("status") in ("active", "pending")
            and any(c.get("commentType") == "text" and not c.get("isDeleted") for c in t["comments"])]


def invoke(org: str, project: str, repo: str, resource: str, method: str, body: dict, **route: object) -> None:
    with tempfile.NamedTemporaryFile("w", suffix=".json") as f:
        json.dump(body, f)
        f.flush()
        az("devops", "invoke", "--org", org, "--area", "git", "--resource", resource, "--http-method", method,
           "--in-file", f.name, "--api-version", "7.1", "--route-parameters", f"project={project}",
           f"repositoryId={repo}", *(f"{k}={v}" for k, v in route.items()))


def reply(repo_root: str, pr: int, thread: int, status: str, text: str | None) -> None:
    org, project, repo = remote(repo_root)
    if text:
        invoke(org, project, repo, "pullRequestThreadComments", "POST", {"content": text, "commentType": 1},
               pullRequestId=pr, threadId=thread)
    invoke(org, project, repo, "pullRequestThreads", "PATCH", {"status": status}, pullRequestId=pr, threadId=thread)
    print(f"thread {thread}: {status}")


def readable(text: str) -> str:
    """Drops CodeRabbit's hidden markup and its fix-prompt block, which repeats the finding."""
    text = re.sub(r"<details>\s*<summary>Prompt to fix.*?</details>", "", text, flags=re.S)
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def list_prs(repo_root: str) -> None:
    org, project, repo = remote(repo_root)
    me = az("account", "show")["user"]["name"]
    prs = az("repos", "pr", "list", "--org", org, "--project", project, "--repository", repo,
             "--creator", me, "--status", "active", "--top", "200")
    for pr in sorted(prs, key=lambda p: p["creationDate"]):
        open_threads = threads(org, project, repo, pr["pullRequestId"])
        if open_threads:
            print(f"!{pr['pullRequestId']}  {pr['creationDate'][:10]}  {len(open_threads)} open  {pr['title']}")


def show_pr(repo_root: str, pr_id: int) -> None:
    org, project, repo = remote(repo_root)
    pr = az("repos", "pr", "show", "--org", org, "--id", str(pr_id))
    me = pr["createdBy"]["uniqueName"].lower()
    print(f"!{pr_id} {pr['title']}")
    print(f"source {pr['sourceRefName'].removeprefix('refs/heads/')}  "
          f"target {pr['targetRefName'].removeprefix('refs/heads/')}")
    for t in threads(org, project, repo, pr_id):
        ctx = t.get("threadContext") or {}
        line = (ctx.get("rightFileStart") or ctx.get("leftFileStart") or {}).get("line")
        where = f"{ctx['filePath'].lstrip('/')}:{line}" if ctx.get("filePath") else "(whole PR)"
        comments = [c for c in t["comments"] if c.get("commentType") == "text" and not c.get("isDeleted")]
        answered = comments[-1]["author"]["uniqueName"].lower() == me
        print(f"\n=== thread {t['id']}  {where}{'  [last reply is yours]' if answered else ''}")
        for c in comments:
            print(f"--- {c['author']['displayName']}:\n{readable(c['content'])}")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "list":
        list_prs(sys.argv[2])
    elif len(sys.argv) == 4 and sys.argv[1] == "show":
        show_pr(sys.argv[2], int(sys.argv[3]))
    elif len(sys.argv) in (6, 7) and sys.argv[1] == "reply":
        reply(sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6] if len(sys.argv) == 7 else None)
    else:
        sys.exit(__doc__)
