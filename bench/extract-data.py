#!/usr/bin/env python3
"""Extract the project catalogue from the Zola hub into one shared JSON dataset.

The dataset is the single source both implementations render, so the benchmark
compares the frameworks, not two different sets of content. Run:

    python3 bench/extract-data.py <hub-root> data/projects.json
"""
import json
import sys
import tomllib
from pathlib import Path


def main() -> int:
    hub = Path(sys.argv[1] if len(sys.argv) > 1 else "../korczis.github.io")
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "data/projects.json")
    src = hub / "data" / "projects.toml"
    with src.open("rb") as fh:
        raw = tomllib.load(fh)

    categories = []
    for key, cat in raw.get("categories", {}).items():
        categories.append(
            {
                "key": key,
                "name": cat.get("name", key),
                "name_cs": cat.get("name_cs", cat.get("name", key)),
                "description": cat.get("description", ""),
                "description_cs": cat.get("description_cs", cat.get("description", "")),
                "icon": cat.get("icon", "square"),
            }
        )

    projects = []
    for p in raw.get("projects", []):
        projects.append(
            {
                "repo": p["repo"],
                "name": p.get("name", p["repo"]),
                "tagline": p.get("tagline", ""),
                "tagline_cs": p.get("tagline_cs", p.get("tagline", "")),
                "summary": " ".join(p.get("summary", "").split()),
                "summary_cs": " ".join(p.get("summary_cs", "").split()),
                "category": p.get("category", "tools"),
                "url": p.get("url"),
                "stack": p.get("stack", []),
                "featured": bool(p.get("featured", False)),
            }
        )

    dataset = {
        "source": "korczis.github.io/data/projects.toml",
        "categories": categories,
        "projects": projects,
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(dataset, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {out}: {len(projects)} projects, {len(categories)} categories")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
