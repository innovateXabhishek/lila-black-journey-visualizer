# Fieldwork — LILA BLACK player journey explorer

A browser tool for level designers to inspect match paths and event locations on the three supplied minimaps. **Deployment:** Render URL to be added after the public data review.

## What to try

1. Pick a map and date. The match list narrows to the selection; search an ID if needed.
2. Select a match. Human journeys use solid lime routes; bots use dashed pale routes. Event markers distinguish kills, deaths, storm deaths, and loot.
3. Play or scrub the timeline, select a player to isolate a route, and click an event to jump to its moment.
4. Switch between paths and traffic/kill/death heatmaps. Heatmaps cover the selected map and date across all matches; paths and markers show the selected match.

See [WALKTHROUGH.md](WALKTHROUGH.md) for a short feature tour, [ARCHITECTURE.md](ARCHITECTURE.md) for the implementation, and [INSIGHTS.md](INSIGHTS.md) for three observed patterns.

## Stack and setup

Static HTML, CSS, and JavaScript with Canvas rendering. A Python/pyarrow/Pillow conversion script prepares compact JSON and WebP assets. No frontend build, server, API key, database, or runtime environment variables are required.

```bash
python3 -m pip install -r requirements.txt
# Extract the supplied player_data.zip somewhere outside the repository.
python3 scripts/build_data.py /absolute/path/to/player_data
python3 -m http.server 8000 --directory dist
# Open http://localhost:8000
```

The checked-in `dist/` includes derived assets for immediate use and deployment. The original parquet archive is available through the assignment's linked Drive file and is not republished here. Deploy `dist/` as the static output directory. The image conversion is part of the same script; the generated WebP minimaps preserve the original composition at a browser friendly size.

## Validation

```bash
python3 -m unittest discover -s tests -v
python3 tests/smoke_browser.py  # needs Playwright Chromium and a running local server
```

The index exposes source row and event counts for auditability. The conversion fails on unknown map or event names and rejects inconsistent map IDs within a match. It records the one match spanning two folder dates under its first folder date.

## Scope and interpretation

- `Kill` and `BotKill` share the kill layer; `Killed` and `BotKilled` share the death layer. `KilledByStorm` is separate. Labels remain available in event detail.
- Human/bot identity comes from UUID versus numeric user ID, because a few numeric IDs carry `Position`, `Loot`, or combat labels.
- Traffic counts human position samples, not unique visits or dwell time. It is useful for locating sampled movement, but sampling frequency can affect intensity.
- The ZIP README describes 1024-pixel images, while the supplied images have different native dimensions. UV coordinates map to the entire displayed image regardless of resolution.
- This data does not include extraction outcomes, objectives, loot value, or opponent IDs. The tool does not infer those.

All information in the viewer is drawn from the supplied assignment dataset. The project is an independent assessment implementation and is not an official LILA Games product.
