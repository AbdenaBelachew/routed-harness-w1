#!/bin/bash
# LOCAL SMOKE TASK ONLY - not a held-out task; results from it must never go into RESULTS.md.
mkdir -p /logs/verifier
if [ "$(cat /app/hello.txt 2>/dev/null | tr -d "[:space:]")" = "routed" ]; then echo 1 > /logs/verifier/reward.txt; else echo 0 > /logs/verifier/reward.txt; fi
