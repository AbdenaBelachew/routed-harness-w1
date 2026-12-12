#!/usr/bin/env bash
# Sequential driver for every held-out cell (run from WSL/Linux): 5 tasks x arms A, B, Best.
# - Waits for any `harbor run` already in progress (never two at once; 4 GB RAM per task).
# - One attempt per cell, except environment-start failures where the agent never ran (HELDOUT.md amendment):
#   those are filed under runs/_infra-failures/ and retried, at most 2 retries. A run in which the agent executed is final.
# Usage: bash scripts/run-heldout-queue.sh >> runs/queue.log 2>&1
set -uo pipefail
export PATH="$HOME/.local/bin:$PATH"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"
mapfile -t IDS < <(grep -oP '^\d+\.\s+`\K[^`]+' HELDOUT.md)
while pgrep -f "harbor run" >/dev/null; do sleep 30; done
for task in "${IDS[@]}"; do
  for arm in A B Best; do
    cell="runs/$arm/$task"
    if [ -d "$cell/harbor-jobs" ]; then echo "$(date -u +%FT%TZ) skip $arm $task (already attempted)"; continue; fi
    for attempt in 1 2 3; do
      echo "$(date -u +%FT%TZ) start $arm $task attempt $attempt"
      bash scripts/run-heldout.sh "$arm" "$task"
      state=$(python3 scripts/cell-state.py "$cell")
      echo "$(date -u +%FT%TZ) end   $arm $task state=$state"
      [ "$state" = "infra" ] || [ "$state" = "none" ] || break
      mkdir -p runs/_infra-failures
      mv "$cell" "runs/_infra-failures/${arm}__${task}__attempt${attempt}"
      sleep 60
    done
    if [ "$arm" = "Best" ]; then
      mkdir -p traces
      for f in runs/Best/"$task"/traces/*.jsonl; do [ -e "$f" ] && cp "$f" "traces/heldout-Best-$task.jsonl"; done
    fi
  done
done
echo "$(date -u +%FT%TZ) queue complete"
