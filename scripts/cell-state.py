"""Classify one held-out cell directory for the queue driver: prints ran | infra | none.
ran   = a trial exists and the agent started executing (result is final, whatever the outcome)
infra = trial(s) exist but the agent never started (environment build/start failure; retry allowed by HELDOUT.md amendment)
none  = no trial result at all
"""
import json, os, sys

base = os.path.join(sys.argv[1], "harbor-jobs")
seen = ran = 0
if os.path.isdir(base):
    for job in os.listdir(base):
        jd = os.path.join(base, job)
        if not os.path.isdir(jd):
            continue
        for t in os.listdir(jd):
            f = os.path.join(jd, t, "result.json")
            if os.path.isfile(f):
                seen += 1
                with open(f, encoding="utf8") as fh:
                    if (json.load(fh).get("agent_execution") or {}).get("started_at"):
                        ran += 1
print("ran" if ran else "infra" if seen else "none")
