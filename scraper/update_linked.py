#!/usr/bin/env python3
"""Refresh data/linked_tournaments.json: the tournaments that articles on The
Chess Herald (our sister site, public repo) link to. Their pages are kept for
good (src/lib/retention.js), so those links never die.

Slugs are only ever added. An article's link has to keep working however old it
is, and a failed or partial fetch must not take pages away."""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parent.parent
LINKED_PATH = ROOT / "data" / "linked_tournaments.json"
REPO = "https://github.com/Sabbetus/chess-news-website"
LINK_RE = re.compile(r"chesstournamentcalendar\.com/tournament/([^/\s\"'<>)?#]+)")


def linked_slugs(texts, known):
    """Slugs linked from the texts, limited to tournaments we actually have."""
    found = {unquote(m) for text in texts for m in LINK_RE.findall(text)}
    return found & known


def known_slugs():
    load = lambda p: json.loads((ROOT / p).read_text(encoding="utf-8"))
    entries = load("public/data/archive.json") + load("public/data/fide_archive.json") + load("data/featured.json")
    return {t["slug"] for t in entries if t.get("slug")} | set(load("public/data/slug_redirects.json"))


def main():
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["git", "clone", "-q", "--depth", "1", REPO, f"{tmp}/repo"], check=True, timeout=300)
        texts = [p.read_text(encoding="utf-8", errors="ignore")
                 for p in Path(tmp, "repo", "src", "content").rglob("*.md*") if p.is_file()]
    if not texts:
        sys.exit(f"[ERROR] No articles found in {REPO}; has its layout changed?")
    old = set(json.loads(LINKED_PATH.read_text(encoding="utf-8"))) if LINKED_PATH.exists() else set()
    new = old | linked_slugs(texts, known_slugs())
    LINKED_PATH.write_text(json.dumps(sorted(new), ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
    print(f"[INFO] {len(new)} linked tournaments ({len(new - old)} new) from {len(texts)} files.")


if __name__ == "__main__":
    main()
