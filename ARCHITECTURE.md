# Architecture

## Choice and flow

The conversion runs once in Python with **pyarrow** and **Pillow**. It reads all 1,243 extensionless parquet files, decodes binary event names, joins rows by `match_id`, sorts by timestamp, and writes a compact JSON file per match, a 48 × 48 heat grid per map and date, and a searchable index. Original minimaps become 1536-pixel WebP assets. The browser fetches the index at startup, only the chosen match for its paths and events, and the 5 small grids for the chosen map. HTML/CSS plus Canvas keep hosting static and interaction immediate; no server or secrets are needed.

## Coordinate and time mapping

For each row, map configuration from the supplied README gives `u = (x − originX) / scale` and `v = 1 − (z − originZ) / scale`. Draw at `(u × displayedWidth, v × displayedHeight)`. Elevation `y` is excluded. This uses normalized image coordinates, so the actual 4320 × 4320, 2160 × 2158, and 9000 × 9000 source sizes do not invalidate the README's 1024-pixel example. All 89,104 rows land within `[0,1]` for both coordinates; no row was clipped. The slight Grand Rift image aspect difference is preserved in the WebP asset.

The parquet schema is `timestamp[ms]`, but its numeric payload is epoch seconds: a raw difference of 890 ms corresponds to a plausible 890-second match. We subtract the earliest raw value per match and treat the resulting numeric difference as **seconds** for playback. We never display the misleading 1970 wall-clock date. This interpretation is documented and covered by data checks.

## Ambiguities and safeguards

- Actor type uses a numeric `user_id` for bots and UUID-like IDs for humans. Some numeric IDs still have `Position`, `Loot`, `BotKill`, or `BotKilled` rows; the event name does not override actor type.
- One match appears in both February 10 and 11 folders. Its rows stay together and its filter date is the earlier folder date.
- A kill or death marker is the **recording actor's** event location. The data has no victim/opponent ID; the UI does not invent a combat pair.
- Traffic samples only human movement. The kill/death heatmaps use recorded event counts, and storm deaths stay in their own marker layer. Heatmaps cover the date selection; the event feed and paths are match specific.

| Decision | Alternative considered | Why |
| --- | --- | --- |
| Precompute static match files | Serve parquet through a backend | 89k rows fit in under 5 MB of derived assets; static hosting avoids runtime operations. |
| Load one match at a time | Send every journey at startup | Keeps first load small and makes 796-match navigation practical. |
| Fixed grid heatmaps | Client kernel calculation over all raw rows | Compact aggregate files, smooth Canvas rendering, no browser wide telemetry download. |
| Source event names in detail | Infer victims or encounter chains | The schema cannot support opponent identity or outcome claims. |

The supplied production data is committed only as derived JSON/map assets; rebuilding requires the original archive linked in the assessment. See `scripts/build_data.py` and `tests/`.
