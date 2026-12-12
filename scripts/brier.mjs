// Brier score over RESOLVED forecasts only. Unresolved items are listed, never counted. Run: node scripts/brier.mjs
// Forecast probabilities are copied from PREDICTIONS.md (frozen); outcomes follow the definitions in its Addenda.
const f = [
  { id: "RH-01", p: 0.75, o: 1, basis: "Add. A: occurred in development (code-level repro, starter 1bbbb5e)" },
  { id: "RH-02", p: 0.45, o: 0, basis: "Add. A: user-visible failure unobserved; scored 0 by stated definition" },
  { id: "RH-03", p: 0.35, o: 1, basis: "Add. A: $0 switch estimate occurred in development" },
  { id: "P-04", p: 0.90, o: null, basis: "unobserved" },
  { id: "P-05", p: 0.80, o: null, basis: "not tested" },
  { id: "P-06", p: 0.20, o: null, basis: "defined on held-out runs; none executed (dev bypass seen, not counted)" },
  { id: "P-07", p: 0.70, o: 1, basis: "Add. D: observed true (free-stepup-gemini-400 trace; Harbor switch trace)" },
  { id: "P-08", p: 0.95, o: 1, basis: "Add. C: HTTP 401 / no-credits errors observed" }
];
const done = f.filter((x) => x.o !== null);
for (const x of done) console.log(`${x.id}  p=${x.p.toFixed(2)} o=${x.o}  (p-o)^2=${((x.p - x.o) ** 2).toFixed(4)}  ${x.basis}`);
const brier = done.reduce((s, x) => s + (x.p - x.o) ** 2, 0) / done.length;
console.log(`\nBrier (n=${done.length} resolved of ${f.length}): ${brier.toFixed(4)}   baseline "always 0.5" = 0.2500`);
console.log(`Unresolved: ${f.filter((x) => x.o === null).map((x) => x.id).join(", ")}`);
