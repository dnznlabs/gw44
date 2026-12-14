#!/usr/bin/env bash
# Reduces one audit transcript to what the leg read, ran and wrote, for committing (#66).
#
#   scripts/audit-redact.sh claude|codex|text <in> <out>
#
# claude: only the assistant and user records, each cut to its type, timestamp, parent tool call and
#         message. The harness's init, hook and result records, session and request ids, and the
#         duplicated tool output go: they hold local paths, installed plugins, cost and sign-in dates.
# codex:  the header's working directory and session id lines go.
# text:   the rollup prompt, which needs only the path rewrite below.
#
# Every kind then has home directories rewritten to `~` and the OS user's name to `user`, since a
# leg's own commands (`ls -l`, `id`, `which node`) print both. REDACT_USERS overrides the names, as
# space-separated words; it defaults to the user running this.
set -euo pipefail

kind=${1:?kind: claude, codex or text}
in=${2:?input file}
out=${3:?output file}
users=${REDACT_USERS:-$(id -un)}

paths() {
  local expr='s#/home/[A-Za-z0-9._-]+#~#g; s#/Users/[A-Za-z0-9._-]+#~#g'
  local name
  for name in $users; do
    expr+="; s#\\b${name}\\b#user#g"
  done
  sed -E "$expr"
}

case "$kind" in
  claude)
    jq -c 'select(.type == "assistant" or .type == "user")
           | {type, timestamp, parent_tool_use_id, message}' "$in" | paths > "$out"
    ;;
  codex)
    sed -E '/^(workdir|session id): /d' "$in" | paths > "$out"
    ;;
  text)
    paths < "$in" > "$out"
    ;;
  *)
    echo "audit-redact: unknown kind '$kind'; expected claude, codex or text" >&2
    exit 1
    ;;
esac
