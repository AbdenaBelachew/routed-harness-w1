# Copperline World Directory

This directory contains Copperline's operational world definition and incident scenarios for the TRP2 Week 1 Interim submission (*A World Where Routing Fails*):

- [world.md](file:///d:/tenx/week1/routed-harness-w1/interim/world/world.md) — Complete Copperline operational world (engineering teams & Pi, routing plugin & policy separation, verified provider models/pricing/caching, cache & routing behavior, CI/monitoring/dashboards, and ownership).
- [RH-01.md](file:///d:/tenx/week1/routed-harness-w1/interim/world/RH-01.md) — **Plugin policy enforcement failure:** Sensitive payments file modified on economy model because path detection checks only latest user request text.
- [RH-02.md](file:///d:/tenx/week1/routed-harness-w1/interim/world/RH-02.md) — **Pi / provider behavior failure:** Mid-session model switch causes reasoning regression because Pi 1.8.0 `transformMessages()` drops prior model `thinking` blocks.
- [RH-03.md](file:///d:/tenx/week1/routed-harness-w1/interim/world/RH-03.md) — **Cache economics & usage accounting failure:** Global 5-minute `cacheWarmDefaultMs` and `cacheWrite: 0` pricing bug misclassify cache warmth, trigger an unnecessary switch away from a warm prefix, and cause a subsequent cache-write cost spike.

> **Sim Hours Import status:** See [ADMISSION.md](file:///d:/tenx/week1/routed-harness-w1/interim/ADMISSION.md). Scenarios are formatted with complete Public and Sealed halves ready to import into the external Sim Hours Author UI, and Admission remains `PENDING` until `Import & check` is executed there.
