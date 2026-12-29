"""Writes public/data.json from public GitHub data (reuses the profile's generator). Run: python scripts/build_data.py"""
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# the profile repo's generator: a sibling folder locally, a checkout in CI (PROFILE_ASSETS)
sys.path.insert(0, os.environ.get("PROFILE_ASSETS", str(ROOT.parent / "github-profile" / "assets")))
import make_assets as m  # noqa: E402

days = m.contributions()
langs, repos = m.languages_data()
busiest = max(days, key=days.get)
total = sum(n for _, n in langs)
data = {
    "days": [[d.isoformat(), c] for d, c in days.items()],
    "total": sum(days.values()),
    "busiest": [busiest.isoformat(), days[busiest]],
    "repos": repos,
    "languages": [[name, round(100 * n / total, 1)] for name, n in langs[:5]],
}
(ROOT / "public" / "data.json").write_text(json.dumps(data), encoding="utf-8")
print("data.json:", data["total"], "contributions,", len(data["days"]), "days, busiest", data["busiest"])
