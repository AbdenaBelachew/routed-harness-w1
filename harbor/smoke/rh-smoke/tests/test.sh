#!/bin/bash
# LOCAL SMOKE TASK ONLY - not a held-out task; results from it must never go into RESULTS.md.
# Pass = /app contains exactly one entry, hello.txt, whose content is exactly "routed" (one trailing newline allowed).
mkdir -p /logs/verifier
entries="$(ls -A /app 2>/dev/null)"
content="$(cat /app/hello.txt 2>/dev/null)"   # $(...) drops trailing newlines only
if [ "$entries" = "hello.txt" ] && [ "$content" = "routed" ]; then echo 1 > /logs/verifier/reward.txt; else echo 0 > /logs/verifier/reward.txt; echo "entries=[$entries] content=[$content]" > /logs/verifier/why.txt; fi
