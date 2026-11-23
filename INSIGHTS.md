# Three level design observations

These observations use the 5 supplied days (February 10–14, 2026); February 14 is partial. For spatial comparisons, divide each minimap into a 4 × 4 grid, with row 1 at the top and column 1 at the left. “Central four” means rows 2–3, columns 2–3. Traffic is the count of human position samples, not unique players or time spent.

## 1. Ambrose Valley encounters concentrate more sharply than movement

The central four cells contain **1,396 of 1,799 recorded kill events (77.6%)**, compared with **19,799 of 35,602 human position samples (55.6%)**. Cell **row 2, column 2** alone has 548 kills (30.5%) and 5,669 traffic samples (15.9%). This is visible by switching Ambrose Valley from Traffic to Kills.

**Why it matters:** A central route appears to be an encounter funnel beyond its share of sampled movement. Review sightlines, cover, approach routes, and exit access in that cell. Test a small cover or alternate path adjustment, then compare kills per 1,000 human movement samples in the cell and the fraction of matches with an encounter there. A lower concentration with similar map use would support a less forced encounter.

## 2. Lockdown has a concentrated storm risk

Lockdown records **17 storm deaths** against **168 other recorded death events**, versus Ambrose Valley's **17 storm deaths** and **488 other deaths**. Storm deaths represent 9.2% of these two death categories on Lockdown, versus 3.4% on Ambrose Valley. On Lockdown, **7 of 17 storm deaths** fall in row 2, column 3. These are small counts and the storm's direction is not explicitly encoded.

**Why it matters:** Inspect escape routes and extraction readability near that sector while replaying the affected matches. Trial clearer route cues or an alternate exit, then track storm deaths per 100 matches, the sector's share of storm deaths, and time remaining at death. The last metric needs additional telemetry; the present data only gives event time.

## 3. This sample shows almost no recorded human-versus-human kills

Across **796 matches**, the source has **3 `Kill` rows** and **2,415 `BotKill` rows**. It has 3 `Killed` rows and 700 `BotKilled` rows. The names follow the supplied schema, but some combat labels also occur on numeric bot IDs, so a telemetry audit is essential before interpreting this as an exact PvP rate.

**Why it matters:** A designer evaluating PvP sightlines from the kill heatmap would mainly be evaluating bot encounters. First confirm event semantics and whether human-versus-human interactions are emitted reliably. Then compare human-versus-human encounter rate per match, human route overlap, and bot encounter distribution by zone. If the instrumentation is correct, test spawn and objective routing that brings human paths together without sacrificing extraction options.

## Reproduction

All totals come from `dist/data/matches/*.json`, grouping `Kill`/`BotKill` as kills, `Killed`/`BotKilled` as other deaths, and `KilledByStorm` separately. The data conversion preserves source event names and actor IDs for rechecking. These are exploratory design leads, not causal conclusions.
