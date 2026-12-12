#!/usr/bin/env bash
# Run ONE configuration on ONE held-out task through Harbor (run from WSL/Linux).
#   scripts/run-heldout.sh <A|B|Best> <task-id>
# Task ids must appear in HELDOUT.md. Keys come from .env (never printed). Output: runs/<arm>/<task-id>/
# A    = stock Pi pinned to the strongest pool model (google/gemini-3.5-flash-lite), no plugin
# B    = stock Pi pinned to the cheapest pool model (nvidia/nemotron-3.5-lightning-30b-a3b), no plugin
# Best = Pi + routed-harness plugin, policy/policy.free.json, rules engine
set -euo pipefail
export PATH="$HOME/.local/bin:$PATH"
command -v harbor >/dev/null || { echo "harbor not found" >&2; exit 3; }
ARM="${1:?arm A|B|Best}"; TASK="${2:?task id}"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
grep -q "\`$TASK\`" "$REPO/HELDOUT.md" || { echo "task $TASK is not in HELDOUT.md" >&2; exit 2; }
set -a; . <(tr -d '\r' < "$REPO/.env"); set +a
OUT="$REPO/runs/$ARM/$TASK"
[ -d "$OUT/harbor-jobs" ] && { echo "already attempted: $OUT (one attempt per cell; refusing to re-run)"; exit 0; }
mkdir -p "$OUT"
DATASET="swe-rebench/swe-rebench-leaderboard"
case "$ARM" in
  A)    MODEL="google/gemini-3.5-flash-lite" ;;
  B)    MODEL="nvidia/nvidia/nemotron-3.5-lightning-30b-a3b" ;;
  Best) MODEL="google/gemini-3.5-flash-lite" ;;
  *) echo "bad arm" >&2; exit 2 ;;
esac
ARGS=(run -d "$DATASET" -i "swe-rebench/$TASK" -m "$MODEL" -o "$OUT/harbor-jobs" -n 1 --ak version=1.8.0
  --ae 'GEMINI_API_KEY=${GEMINI_API_KEY}' --ae 'NVIDIA_API_KEY=${NVIDIA_API_KEY}')
if [ "$ARM" = "Best" ]; then
  export PYTHONPATH="$REPO/harbor${PYTHONPATH:+:$PYTHONPATH}"
  mkdir -p "$REPO/traces/Best" "$OUT/receipts"
  ARGS+=(-a routed_pi:RoutedPi
    --ae ROUTER_POLICY=policy/policy.free.json --ae ROUTER_TRACE_OUT=/out --ae "ROUTER_TRACE_LABEL=heldout-Best" --ae "ROUTER_TASK_ID=$TASK"
    --mounts-json "[{\"type\":\"bind\",\"source\":\"$REPO/src\",\"target\":\"/opt/routed-harness/src\",\"read_only\":true},{\"type\":\"bind\",\"source\":\"$REPO/policy\",\"target\":\"/opt/routed-harness/policy\",\"read_only\":true},{\"type\":\"bind\",\"source\":\"$REPO/package.json\",\"target\":\"/opt/routed-harness/package.json\",\"read_only\":true},{\"type\":\"bind\",\"source\":\"$OUT/traces\",\"target\":\"/out/traces\"},{\"type\":\"bind\",\"source\":\"$OUT/receipts\",\"target\":\"/out/runs\"}]")
  mkdir -p "$OUT/traces"
else
  ARGS+=(-a pi)
fi
{ date -u +"started %FT%TZ"; harbor --version; git -C "$REPO" rev-parse HEAD; } > "$OUT/meta.txt"
harbor "${ARGS[@]}" > "$OUT/harbor.log" 2>&1 || echo "harbor exited non-zero (see harbor.log)" >> "$OUT/meta.txt"
date -u +"finished %FT%TZ" >> "$OUT/meta.txt"
