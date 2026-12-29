"""Tests for the chess-results filters. Run: python3 -m unittest discover tests"""
import sys
import types
import unittest
from pathlib import Path

# The parsers are pure; don't require Playwright just to import the module.
try:
    import playwright.sync_api  # noqa: F401
except ImportError:
    pw = types.ModuleType("playwright"); sync = types.ModuleType("playwright.sync_api")
    sync.sync_playwright = None; pw.sync_api = sync
    sys.modules.update({"playwright": pw, "playwright.sync_api": sync})

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scraper"))
import scrape_chess_results as s  # noqa: E402


class Blitz(unittest.TestCase):
    def test_totals(self):
        self.assertEqual(s.time_control_totals("15 min + 10 sec"), [25])
        self.assertEqual(s.time_control_totals("3+2"), [5])
        self.assertEqual(s.time_control_totals("90 min + 30 sec"), [120])
        self.assertEqual(s.time_control_totals(""), [])

    def test_blitz_dropped(self):
        self.assertTrue(s.is_blitz_only("Friday Blitz", "3+2"))
        self.assertTrue(s.is_blitz_only("Open", "5 min + 3 sec"))

    def test_rapid_and_classical_kept(self):
        self.assertFalse(s.is_blitz_only("Open", "15 min + 10 sec"))
        self.assertFalse(s.is_blitz_only("Open", "90 min + 30 sec"))
        self.assertFalse(s.is_blitz_only("Open", ""))

    def test_mixed_and_named_rapid_kept(self):
        self.assertFalse(s.is_blitz_only("Rapid & Blitz", "5+3 / 15+10"))
        self.assertFalse(s.is_blitz_only("City Rapid Open", "5+3"))

    def test_other_notations_not_misread(self):
        # 15" + 5' is 15 s + 5 min in some countries' notation; must not read as blitz.
        self.assertFalse(s.is_blitz_only("Open", "15\" + 5'"))
        self.assertFalse(s.is_blitz_only("Open", "15 + 10"))


class Online(unittest.TestCase):
    def test_online_locations(self):
        for loc in ["Online", "Zoom", "lichess.org", "Chess.com", "Tornelo", "https://tornelo.com/x"]:
            self.assertTrue(s.is_online_event("Open", loc), loc)

    def test_online_name_without_venue(self):
        self.assertTrue(s.is_online_event("Online Open", ""))
        self.assertTrue(s.is_online_event("Online Open", "https://example.org"))

    def test_real_venues_kept(self):
        self.assertFalse(s.is_online_event("Helsinki Open", "Helsinki"))
        self.assertFalse(s.is_online_event("Hybrid Online Open", "Madrid"))
        self.assertFalse(s.is_online_event("Open (online registration)", ""))


class LinkFeatured(unittest.TestCase):
    FEATURED = [{"id": "nordic", "slug": "nordic", "chessResultsId": "chess-results-1"}]

    def twin(self, **kw):
        t = {"id": "chess-results-1", "slug": "nordic-1", "status": "upcoming", "consecutiveMisses": 0,
             "playersRegistered": 13, "registrationOpen": True}
        t.update(kw)
        return t

    def test_twin_is_merged_and_numbers_returned(self):
        archive = [self.twin()]
        live = s.link_featured(archive, self.FEATURED)
        self.assertEqual(archive[0]["mergedInto"], "nordic")
        self.assertEqual(live["nordic"]["playersRegistered"], 13)
        self.assertTrue(live["nordic"]["registrationOpen"])

    def test_vanished_twin_links_nothing(self):
        for kw in ({"status": "concluded"}, {"consecutiveMisses": s.MAX_CONSECUTIVE_MISSES}):
            archive = [self.twin(**kw)]
            self.assertEqual(s.link_featured(archive, self.FEATURED), {})
            self.assertNotIn("mergedInto", archive[0])

    def test_unlinked_or_missing_is_ignored(self):
        self.assertEqual(s.link_featured([self.twin()], [{"id": "x", "slug": "x"}]), {})
        self.assertEqual(s.link_featured([], self.FEATURED), {})

    def test_merged_twin_leaves_the_live_feed(self):
        archive = [self.twin(country="Finland", startDate="2027-06-12", name="N", timeControl="Classical")]
        s.link_featured(archive, self.FEATURED)
        self.assertEqual(s.build_output(archive), [])


class MergedSections(unittest.TestCase):
    def test_a_started_group_keeps_its_merge(self):
        archive = [{"id": "1", "slug": "a", "status": "concluded", "sections": 2, "mergedName": "A (U10, U12)"},
                   {"id": "2", "slug": "b", "status": "concluded", "mergedInto": "a"}]
        s.mark_merged_sections(archive)
        self.assertEqual(archive[1]["mergedInto"], "a")
        self.assertEqual(archive[0]["sections"], 2)


class TrimFinished(unittest.TestCase):
    def test_only_finished_tournaments_lose_their_history(self):
        h = [{"ts": "2026-12-20T00:00:00Z", "players": 5}]
        def t(start, end):
            return {"startDate": start, "endDate": end, "playerHistory": list(h), "mergedTrend": 3, "playersRegistered": 5}
        over, last_day, upcoming = t("2026-12-20", "2026-12-26"), t("2026-12-20", "2026-12-27"), t("2027-01-20", "2027-01-26")
        s.trim_finished([over, last_day, upcoming], today="2026-12-27")
        self.assertEqual((over["playerHistory"], over["mergedTrend"], over["playersRegistered"]), ([], None, 5))
        self.assertEqual(last_day["playerHistory"], h)
        self.assertEqual(upcoming["playerHistory"], h)


class LinkedTournaments(unittest.TestCase):
    def test_finds_known_slugs_in_article_links(self):
        import update_linked as u
        text = ("[A](https://chesstournamentcalendar.com/tournament/a-1/) and "
                "[B](https://chesstournamentcalendar.com/tournament/41%C2%BA-open-2/), "
                "https://chesstournamentcalendar.com/tournament/unknown-3/ "
                "https://chesstournamentcalendar.com/continent/europe/")
        self.assertEqual(u.linked_slugs([text], {"a-1", "41º-open-2", "c-4"}), {"a-1", "41º-open-2"})


class IndexNow(unittest.TestCase):
    def test_language_list_matches_the_site(self):
        import re, submit_indexnow as i
        js = (Path(__file__).resolve().parent.parent / "src/lib/localLanguage.js").read_text()
        self.assertEqual(dict(re.findall(r"^  (\w\w): '([A-Z ]+)',", js, re.M)), i.LANGUAGE_COUNTRIES)
        self.assertEqual(len(i.tournament_urls({"slug": "a", "countryCode": "AT"})), 2)
        self.assertEqual(len(i.tournament_urls({"slug": "a", "countryCode": "IN"})), 1)


if __name__ == "__main__":
    unittest.main()
