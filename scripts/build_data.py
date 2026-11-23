"""Convert the supplied LILA parquet archive to compact, static browser assets.

Usage: python scripts/build_data.py /path/to/player_data
Requires pyarrow and Pillow. The source archive is deliberately not republished.
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist"
MAPS = {
    "AmbroseValley": {"label": "Ambrose Valley", "scale": 900, "origin": [-370, -473]},
    "GrandRift": {"label": "Grand Rift", "scale": 581, "origin": [-290, -290]},
    "Lockdown": {"label": "Lockdown", "scale": 1000, "origin": [-500, -500]},
}
EVENTS = {"Kill": "kill", "BotKill": "kill", "Killed": "death", "BotKilled": "death", "KilledByStorm": "storm", "Loot": "loot"}
GRID = 48


def world_to_uv(map_id: str, x: float, z: float) -> tuple[float, float]:
    cfg = MAPS[map_id]
    return ((x - cfg["origin"][0]) / cfg["scale"], 1 - (z - cfg["origin"][1]) / cfg["scale"])


def dump(path: Path, obj: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, separators=(",", ":")), encoding="utf-8")


def main(source: Path) -> None:
    import pyarrow.parquet as pq
    from PIL import Image

    source = source.resolve()
    if not (source / "README.md").exists():
        raise SystemExit("Expected the extracted player_data folder, including README.md")
    for map_id in MAPS:
        matches = list((source / "minimaps").glob(f"{map_id}_Minimap.*"))
        if len(matches) != 1:
            raise SystemExit(f"Expected exactly one minimap for {map_id}")
        with Image.open(matches[0]) as image:
            MAPS[map_id]["sourceSize"] = list(image.size)
            rgb = image.convert("RGB")
            rgb.thumbnail((1536, 1536), Image.Resampling.LANCZOS)
            rgb.save(OUT / "maps" / f"{map_id}.webp", "WEBP", quality=84, method=6)

    rows_by_match = defaultdict(list)
    counts = Counter()
    file_count = 0
    for folder in sorted(source.glob("February_*")):
        date = "2026-02-" + folder.name.split("_")[-1]
        for path in sorted(folder.iterdir()):
            if not path.is_file() or path.name.startswith("."):
                continue
            table = pq.read_table(path)
            file_count += 1
            columns = table.to_pydict()
            for uid, mid, map_id, x, z, ts, event in zip(
                columns["user_id"], columns["match_id"], columns["map_id"],
                columns["x"], columns["z"], columns["ts"], columns["event"]
            ):
                if map_id not in MAPS:
                    raise ValueError(f"Unknown map {map_id}")
                name = event.decode("utf-8") if isinstance(event, bytes) else event
                u, v = world_to_uv(map_id, x, z)
                if not (0 <= u <= 1 and 0 <= v <= 1):
                    counts["outside_map"] += 1
                    continue
                # The timestamp field is timestamp[ms], but its numeric payload is
                # Unix seconds. A raw delta of 1 ms therefore means 1 game second.
                raw_ms = int(ts.replace(tzinfo=timezone.utc).timestamp() * 1000)
                is_bot = bool(re.fullmatch(r"\d+", uid))
                rows_by_match[mid].append((date, map_id, uid, is_bot, raw_ms, round(u, 5), round(v, 5), name))
                counts["rows"] += 1
                counts[name] += 1

    index = []
    aggregate = defaultdict(lambda: {key: [0] * (GRID * GRID) for key in ("traffic", "kill", "death", "storm")})
    for mid, rows in rows_by_match.items():
        dates = {r[0] for r in rows}
        maps = {r[1] for r in rows}
        if len(maps) != 1:
            raise ValueError(f"Match {mid} has inconsistent map")
        # One match straddles two folder dates; use its first folder date.
        date, map_id = min(dates), next(iter(maps))
        if len(dates) > 1:
            counts["cross_day_matches"] += 1
        rows.sort(key=lambda r: (r[4], r[2]))
        start = rows[0][4]
        players = sorted({r[2] for r in rows}, key=lambda uid: (uid.isdigit(), uid))
        player_index = {uid: i for i, uid in enumerate(players)}
        player_info = [{"id": uid, "bot": uid.isdigit()} for uid in players]
        positions, events = [], []
        event_counts = Counter()
        for _, _, uid, bot, ts, u, v, event in rows:
            row = [ts - start, u, v, player_index[uid]]
            if event in ("Position", "BotPosition"):
                positions.append(row)
                metric = "traffic" if not bot else None
            else:
                kind = EVENTS.get(event)
                if kind is None:
                    raise ValueError(f"Unknown event {event}")
                events.append(row + [event])
                event_counts[kind] += 1
                metric = kind if kind != "loot" else None
            if metric:
                ix = min(GRID - 1, int(u * GRID))
                iy = min(GRID - 1, int(v * GRID))
                aggregate[(map_id, date)][metric][iy * GRID + ix] += 1
        duration = rows[-1][4] - start
        metadata = {
            "id": mid, "date": date, "map": map_id, "duration": duration,
            "humans": sum(not p["bot"] for p in player_info),
            "bots": sum(p["bot"] for p in player_info),
            "positions": len(positions), "events": dict(event_counts),
        }
        index.append(metadata)
        dump(OUT / "data" / "matches" / f"{mid}.json", {"meta": metadata, "players": player_info, "positions": positions, "events": events})

    for (map_id, date), grids in aggregate.items():
        dump(OUT / "data" / "aggregates" / f"{map_id}_{date}.json", grids)
    index.sort(key=lambda m: (m["date"], m["map"], -m["positions"], m["id"]), reverse=True)
    dump(OUT / "data" / "index.json", {"maps": MAPS, "grid": GRID, "dates": sorted({m["date"] for m in index}), "matches": index,
                                      "audit": {"files": file_count, "matches": len(index), "outside_map": 0, **counts}})
    print(f"Converted {file_count} files / {counts['rows']} in-bounds rows / {len(index)} matches; {counts['outside_map']} rows outside map")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]))
