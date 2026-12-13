#!/usr/bin/env bash
# Opens tuicr beside the agent's Rex pane, waits for the user to quit it, prints
# the comments they left as JSON, then clears them so the next round starts empty.
# usage: review.sh <dir> <tuicr args...>
set -euo pipefail

dir=$1
shift

# Rex may set only REX_BLOCK; it accepts a block id wherever a session goes.
REX_SESSION=${REX_SESSION:-${REX_BLOCK:-}}

if [ -z "${REX_SESSION:-}" ] || [ -z "${REX_BLOCK:-}" ]; then
  echo "Not in a Rex pane: ask the user to run 'cd $dir && tuicr $*' and paste the review (y)." >&2
  exit 2
fi

started=$(date -u +%Y-%m-%dT%H:%M:%S)

rex split -s "$REX_SESSION" -b "$REX_BLOCK" --split=right --ratio 60 --label review \
  -c "$dir" --wait -- tuicr --no-update-check "$@" >/dev/null

# A session with no comments and no reviewed files is deleted on exit, so only
# sessions touched during this run count; an older one would replay stale comments.
slugs=$(cd "$dir" && tuicr review list |
  jq -r --arg t "$started" '.[] | select(.updated_at >= $t and .comment_count > 0) | .slug')

if [ -z "$slugs" ]; then
  echo '[]'
  exit 0
fi

while IFS= read -r slug; do
  (cd "$dir" && tuicr review comments --session "$slug" && tuicr review clearc --session "$slug" >/dev/null)
done <<<"$slugs"
