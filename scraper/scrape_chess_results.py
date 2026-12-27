"""
Scraper for chess-results.com using Playwright (headless browser).

Fetches upcoming tournaments with duration >= 7 days and writes
the result to data/tournaments.json in the repo root.

Result row structure (classes CRg1/CRg2):
  [0] row number
  [1] name (with link tnrNNNNN.aspx)
  [2] country code (3-letter)
  [3] flag div
  [4] "X Days Y Hours" (time since last update)
  [5] start date YYYY/MM/DD
  [6] end date YYYY/MM/DD
  [7] rounds (may be empty)
  [8] organiser
  [9] chief arbiter
  [10] arbiter
  [11] arbiter 2
  [12] city
  [13] time control
  [14] country code again
  [15] ?
  [16] online flag
  [17] players registered
  [18] TNR number
  [19] FIDE event id
"""

import json
import re
import sys
import unicodedata
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urljoin

from playwright.sync_api import sync_playwright

# IndexNow submission is handled by the deploy workflow (.github/workflows/
# deploy.yml), which runs after the site is live so engines don't crawl
# not-yet-deployed URLs.

OUTPUT_PATH = Path(__file__).parent.parent / "public" / "data" / "tournaments.json"
ARCHIVE_PATH = Path(__file__).parent.parent / "public" / "data" / "archive.json"
META_PATH = Path(__file__).parent.parent / "public" / "data" / "meta.json"
FEATURED_PATH = Path(__file__).parent.parent / "data" / "featured.json"
FEATURED_LIVE_PATH = Path(__file__).parent.parent / "public" / "data" / "featured_live.json"
SEARCH_URL = "https://chess-results.com/TurnierSuche.aspx?lan=1"
BASE_URL = "https://chess-results.com/"
MIN_DURATION_DAYS = 1
MAX_DURATION_DAYS = 10

# 3-letter FIDE codes to ISO 2-letter
FIDE_TO_ISO = {
    "ANG": "AO", "BER": "BM", "TOG": "TG", "YEM": "YE",
    "FIN": "FI", "SWE": "SE", "NOR": "NO", "DEN": "DK", "ISL": "IS",
    "GER": "DE", "FRA": "FR", "ESP": "ES", "ITA": "IT", "NED": "NL",
    "BEL": "BE", "AUT": "AT", "SUI": "CH", "POL": "PL", "CZE": "CZ",
    "HUN": "HU", "ROU": "RO", "BUL": "BG", "SRB": "RS", "CRO": "HR",
    "GRE": "GR", "POR": "PT", "ENG": "GB", "SCO": "GB", "WLS": "GB",
    "GBR": "GB", "IRL": "IE", "RUS": "RU", "UKR": "UA", "USA": "US",
    "CAN": "CA", "IND": "IN", "CHN": "CN", "JPN": "JP", "BRA": "BR",
    "ARG": "AR", "AUS": "AU", "TUR": "TR", "ISR": "IL", "ARM": "AM",
    "GEO": "GE", "AZE": "AZ", "KAZ": "KZ", "SVK": "SK", "SLO": "SI",
    "LAT": "LV", "LTU": "LT", "EST": "EE", "BLR": "BY", "MDA": "MD",
    "ALB": "AL", "MKD": "MK", "BIH": "BA", "MNE": "ME", "LUX": "LU",
    "MLT": "MT", "CYP": "CY", "KOR": "KR", "RSA": "ZA", "EGY": "EG",
    "MAR": "MA", "TUN": "TN", "MEX": "MX", "COL": "CO", "PER": "PE",
    "CHI": "CL", "VEN": "VE", "PHI": "PH", "INA": "ID", "MAS": "MY",
    "SGP": "SG", "THA": "TH", "VIE": "VN", "PAK": "PK", "BAN": "BD",
    "TPE": "TW",
    "SRI": "LK", "NPL": "NP", "UZB": "UZ", "KGZ": "KG", "TKM": "TM",
    "MGL": "MN", "UAE": "AE", "QAT": "QA", "KUW": "KW", "KSA": "SA",
    "IRI": "IR", "IRQ": "IQ", "JOR": "JO", "LBN": "LB", "SYR": "SY",
    "AND": "AD", "CAT": "ES", "MDV": "MV", "ALG": "DZ",
    "URU": "UY", "BOT": "BW", "GCI": "GG", "ECU": "EC",
    "CIV": "CI", "CPV": "CV", "CRC": "CR", "CUB": "CU", "DOM": "DO",
    "FAI": "FO", "GUA": "GT", "HKG": "HK", "KEN": "KE", "KOS": "XK",
    "NZL": "NZ", "OMA": "OM", "PAN": "PA", "PUR": "PR", "ZAM": "ZM",
    "BRN": "BH", "HON": "HN", "JAM": "JM", "LCA": "LC", "MNC": "MC",
    "NCA": "NI", "NEP": "NP", "NGR": "NG", "PLE": "PS", "TTO": "TT",
    "UGA": "UG", "ZIM": "ZW",
    "BOL": "BO", "SWZ": "SZ", "PAR": "PY", "MAD": "MG", "ESA": "SV", "MAW": "MW",
    "MOZ": "MZ", "NAM": "NA", "ETH": "ET", "MRI": "MU", "ARU": "AW",
}

FIDE_TO_NAME = {
    "ANG": "Angola", "BER": "Bermuda", "TOG": "Togo", "YEM": "Yemen",
    "FIN": "Finland", "SWE": "Sweden", "NOR": "Norway", "DEN": "Denmark",
    "ISL": "Iceland", "GER": "Germany", "FRA": "France", "ESP": "Spain",
    "ITA": "Italy", "NED": "Netherlands", "BEL": "Belgium", "AUT": "Austria",
    "SUI": "Switzerland", "POL": "Poland", "CZE": "Czech Republic",
    "HUN": "Hungary", "ROU": "Romania", "BUL": "Bulgaria", "SRB": "Serbia",
    "CRO": "Croatia", "GRE": "Greece", "POR": "Portugal", "ENG": "England",
    "SCO": "Scotland", "WLS": "Wales", "GBR": "United Kingdom",
    "IRL": "Ireland", "RUS": "Russia", "UKR": "Ukraine", "USA": "United States",
    "CAN": "Canada", "IND": "India", "CHN": "China", "JPN": "Japan",
    "BRA": "Brazil", "ARG": "Argentina", "AUS": "Australia",
    "TUR": "Türkiye", "ISR": "Israel", "ARM": "Armenia", "GEO": "Georgia",
    "AZE": "Azerbaijan", "KAZ": "Kazakhstan", "SVK": "Slovakia",
    "SLO": "Slovenia", "LAT": "Latvia", "LTU": "Lithuania", "EST": "Estonia",
    "BLR": "Belarus", "MDA": "Moldova", "ALB": "Albania", "MKD": "North Macedonia",
    "BIH": "Bosnia & Herzegovina", "MNE": "Montenegro", "LUX": "Luxembourg",
    "MLT": "Malta", "CYP": "Cyprus", "AND": "Andorra", "CAT": "Catalonia",
    "MAR": "Morocco", "MDV": "Maldives", "RSA": "South Africa",
    "THA": "Thailand", "VIE": "Vietnam", "EGY": "Egypt", "TUN": "Tunisia",
    "ALG": "Algeria", "KOR": "South Korea", "MAS": "Malaysia",
    "PHI": "Philippines", "INA": "Indonesia", "SGP": "Singapore",
    "TPE": "Taiwan",
    "PAK": "Pakistan", "BAN": "Bangladesh", "SRI": "Sri Lanka",
    "NPL": "Nepal", "MGL": "Mongolia", "UZB": "Uzbekistan",
    "KGZ": "Kyrgyzstan", "TKM": "Turkmenistan", "UAE": "United Arab Emirates",
    "QAT": "Qatar", "KUW": "Kuwait", "KSA": "Saudi Arabia",
    "IRI": "Iran", "IRQ": "Iraq", "JOR": "Jordan", "LBN": "Lebanon",
    "SYR": "Syria", "MEX": "Mexico", "COL": "Colombia", "PER": "Peru",
    "CHI": "Chile", "VEN": "Venezuela", "URU": "Uruguay", "ECU": "Ecuador",
    "BOT": "Botswana", "GCI": "Guernsey", "ACC": "ASEAN", "ACF": "Asian Chess Fed.",
    "CIV": "Côte d'Ivoire", "CPV": "Cape Verde", "CRC": "Costa Rica",
    "CUB": "Cuba", "DOM": "Dominican Republic", "FAI": "Faroe Islands",
    "GUA": "Guatemala", "HKG": "Hong Kong", "KEN": "Kenya", "KOS": "Kosovo",
    "NZL": "New Zealand", "OMA": "Oman", "PAN": "Panama",
    "PUR": "Puerto Rico", "ZAM": "Zambia",
    "BRN": "Bahrain", "JAM": "Jamaica", "LCA": "Saint Lucia",
    "MNC": "Monaco", "NCA": "Nicaragua", "NEP": "Nepal",
    "NGR": "Nigeria", "PLE": "Palestine", "UGA": "Uganda",
    "HON": "Honduras", "TTO": "Trinidad and Tobago", "ZIM": "Zimbabwe",
    "BOL": "Bolivia", "SWZ": "Eswatini", "PAR": "Paraguay",
    "MAD": "Madagascar", "ESA": "El Salvador", "MAW": "Malawi",
    "MOZ": "Mozambique", "NAM": "Namibia", "ETH": "Ethiopia",
    "MRI": "Mauritius", "ARU": "Aruba",
    "ZZZ": "Unknown",
}


def parse_date(raw):
    raw = raw.strip()
    for fmt in ("%Y/%m/%d", "%d.%m.%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            pass
    return None


def duration_days(start, end):
    return (end - start).days + 1


def is_latin_name(name):
    """Keep a tournament if its name is predominantly Latin-script *letters*.

    We only inspect letters — digits, punctuation, whitespace, and symbols/emoji
    (e.g. ♚ ♛ ⚡ wrapped around an otherwise plain-Latin title) are ignored, so a
    few decorative characters can't disqualify an entry. Names that are mostly
    non-Latin script (Cyrillic, Greek, CJK, Arabic, …) are still excluded.
    """
    latin = non_latin = 0
    for c in name:
        if not c.isalpha():
            continue
        try:
            if "LATIN" in unicodedata.name(c):
                latin += 1
            else:
                non_latin += 1
        except ValueError:
            non_latin += 1
    if latin + non_latin == 0:
        return True  # no letters at all (numbers/symbols only) — don't exclude
    return latin >= non_latin



def slugify(name, tnr_id):
    slug = name.lower()
    slug = re.sub(r"[^\w\s-]", "", slug)
    slug = re.sub(r"[\s_]+", "-", slug).strip("-")
    slug = re.sub(r"-+", "-", slug)
    tnr_num = tnr_id.replace("chess-results-", "").replace("cr-", "")
    return f"{slug}-{tnr_num}"


# The site lists over-the-board classical and rapid tournaments. chess-results
# has its own Blitz category (which we never search), but the category is
# whatever the organizer picked, so blitz and online events regularly turn up
# filed under Standard or Rapid. The free-text time control and the location are
# the only reliable signals left.
_TC_WORD = r"(?:min\w*\.?|mn|perc\w*|m(?!\w))"
_TC_QUOTE = r"(?:''|``|[\"'`’′″])"
# Around a "+" any unit or quote mark counts: "15\" + 5'" and "3'+2\"" both
# read base then increment, whichever way the organizer wrote the marks.
_TC_PLUS = re.compile(rf"(\d{{1,3}})\s*(?:{_TC_WORD}|{_TC_QUOTE})?\s*\+\s*(\d{{1,3}})", re.I)
# A lone number only counts as minutes when it is written with a word unit.
_TC_BASE = re.compile(rf"(\d{{1,3}})\s*{_TC_WORD}", re.I)
_TC_INC = re.compile(r"(\d{1,3})\s*(?:sec\w*|seg\w*|sek\w*|spm|mp(?!\w)|másodperc\w*|s(?!\w)|''|``|[\"'`’′″])", re.I)
_RAPID_HINT = re.compile(r"rapid|classical|standard|schnell|rápid|rapide|semirapid", re.I)


def time_control_totals(raw):
    """Every time control in a free-text field as base minutes plus the
    increment in seconds counted as minutes (FIDE's 60-move convention), e.g.
    "15 min + 10 sec" -> 25 and "8 minutes with 3 seconds increment" -> 11."""
    if not raw:
        return []
    totals, spans = [], []
    for m in _TC_PLUS.finditer(raw):
        totals.append(int(m.group(1)) + int(m.group(2)))
        spans.append(m.span())
    for m in _TC_BASE.finditer(raw):
        if any(a <= m.start() < b for a, b in spans):
            continue
        inc = _TC_INC.search(raw[m.end():m.end() + 60])
        totals.append(int(m.group(1)) + (int(inc.group(1)) if inc else 0))
    return totals


def is_blitz_only(name, raw_tc):
    """True when every time control listed totals under 10 minutes (FIDE's
    blitz definition). Events with a larger control alongside ("5+3 / 15+10")
    are mixed events and stay, as do any whose own name claims rapid or
    classical -- hiding a real tournament costs more than showing a borderline
    one."""
    totals = time_control_totals(raw_tc)
    return bool(totals) and all(t < 10 for t in totals) and not _RAPID_HINT.search(name or "")


_ONLINE_LOCATION = re.compile(
    r"^\s*(online|on-line|zoom|lichess|chess\.com|tornelo|internet|virtual)\b"
    r"|lichess\.org|chess\.com|tornelo\.com|zoom\.us", re.I)
_ONLINE_NAME = re.compile(r"\b(online|on-line)\b", re.I)
_ONLINE_REGISTRATION = re.compile(r"online\s*(registration|entry|entries|payment|booking|enrol)", re.I)


def is_online_event(name, city):
    """True when the location is an online venue, or the name says online and
    there is no physical location (empty, or just a website). A name that only
    mentions online registration, or an online event with a real venue
    (hybrid), is kept."""
    location = (city or "").strip()
    if _ONLINE_LOCATION.search(location):
        return True
    if _ONLINE_NAME.search(name or "") and not _ONLINE_REGISTRATION.search(name or ""):
        return not location or location.lower().startswith(("http://", "https://", "www."))
    return False


def parse_int(s):
    if not s:
        return None
    cleaned = re.sub(r"[^\d]", "", str(s))
    return int(cleaned) if cleaned else None


def parse_rows(page, time_control="1"):
    # chess-results' own search bucket is the source of truth for the time
    # control: window "2" is Rapid, everything else (we only query "1") is
    # Standard/Classical. This is far more reliable than regex-parsing the
    # freeform time-control string (e.g. "10 min + 5 sec", which chess-results
    # classes as Rapid but a naive parser reads as Blitz).
    tc_label = "Rapid" if time_control == "2" else "Classical"
    today = date.today()
    tournaments = []
    seen_ids = set()
    skipped_blitz = skipped_online = 0

    rows = page.query_selector_all("tr.CRg1, tr.CRg2")
    print(f"[INFO] Found {len(rows)} result rows.")

    for row in rows:
        cells = row.query_selector_all("td")
        if len(cells) < 7:
            continue

        texts = [c.inner_text().strip() for c in cells]

        # Dates at index 5 and 6
        start_date = parse_date(texts[5]) if len(texts) > 5 else None
        end_date   = parse_date(texts[6]) if len(texts) > 6 else None

        if not start_date or not end_date:
            continue
        if start_date <= today:
            continue
        if start_date > end_date:
            continue

        days = duration_days(start_date, end_date)
        if days < MIN_DURATION_DAYS or days > MAX_DURATION_DAYS:
            continue

        # Name and link
        link_el = row.query_selector("a[href*='tnr']")
        name = link_el.inner_text().strip() if link_el else texts[1]
        href = link_el.get_attribute("href") if link_el else None
        detail_url = urljoin(BASE_URL, href) if href else None

        tnr_match = re.search(r"tnr(\d+)", detail_url or "")
        tid = f"chess-results-{tnr_match.group(1)}" if tnr_match else f"cr-{abs(hash(name + str(start_date))) % 10**8}"
        slug = slugify(name, tid)

        if not is_latin_name(name):
            continue

        if tid in seen_ids:
            continue
        seen_ids.add(tid)

        # Country: 3-letter FIDE code at index 2
        fide_code = texts[2] if len(texts) > 2 else ""
        if fide_code in ("XXX", "FID"):
            # XXX = no federation selected; FID = chess-results' generic
            # placeholder for "FIDE" itself, used when an organizer hasn't set
            # a real national federation. Neither reliably identifies an
            # actual country, so treat both as blank rather than guessing.
            fide_code = ""
        country_name = FIDE_TO_NAME.get(fide_code, fide_code) if fide_code else ""
        iso_code = FIDE_TO_ISO.get(fide_code)

        # City at index 12 — may contain ", Country Name" suffix for team events
        city = texts[12] if len(texts) > 12 else ""
        all_country_names = set(FIDE_TO_NAME.values())
        for known_country in sorted(all_country_names, key=len, reverse=True):
            suffix = f", {known_country}"
            if city.endswith(suffix):
                city = city[: -len(suffix)].strip()
                # Override country only if current mapping looks wrong
                fide_for_city = next(
                    (k for k, v in FIDE_TO_NAME.items() if v == known_country), None
                )
                if fide_for_city and known_country != country_name:
                    country_name = known_country
                    iso_code = FIDE_TO_ISO.get(fide_for_city, iso_code)
                break

        # Rounds at index 7 (may be empty or like "7")
        rounds = parse_int(texts[7]) if len(texts) > 7 else None
        if rounds and not (3 <= rounds <= 30):
            rounds = None

        # Players at index 17
        players = parse_int(texts[17]) if len(texts) > 17 else None

        # Organiser at index 8 (may be empty)
        organizer = texts[8].strip() if len(texts) > 8 and texts[8].strip() else None

        raw_tc = texts[13] if len(texts) > 13 else None
        if is_blitz_only(name, raw_tc):
            skipped_blitz += 1
            continue
        if is_online_event(name, city):
            skipped_online += 1
            continue
        tournaments.append({
            "id": tid,
            "slug": slug,
            "name": name,
            "startDate": start_date.isoformat(),
            "endDate": end_date.isoformat(),
            "city": city,
            "country": country_name,
            "countryCode": iso_code,
            "rounds": rounds,
            "timeControl": tc_label,
            "timeControlRaw": raw_tc if raw_tc else None,
            "playersRegistered": players,
            "prizePool": None,
            "currency": None,
            "ratingRequirement": None,
            "open": True,
            "registrationOpen": True,
            "registrationUrl": detail_url,
            "websiteUrl": detail_url,
            "description": None,
            "organizer": organizer,
            "source": "chess-results",
        })

    if skipped_blitz or skipped_online:
        print(f"[INFO] Skipped {skipped_blitz} blitz-only and {skipped_online} online events.")
    tournaments.sort(key=lambda t: t["startDate"])
    return tournaments


def search_windows(today: date):
    """Return search windows as (date_from, date_to, time_control) tuples.

    Four consecutive, non-overlapping ranges per time control rather than one
    "next month" + one "rest of the year":

    1. Next 3 weeks -- the near-term Rapid search alone was already coming in
       at ~1980 of chess-results' 2000-row page cap on an ordinary day,
       leaving almost no headroom before it starts silently truncating the
       tournaments users care about most (the soonest ones). A full month in
       one query was cutting that margin too close.
    2. The following 5 weeks -- keeps the "next 2 months" coverage a user
       would expect, without recombining back into a single near-cap query.
    3 & 4. The remaining ~10 months, split unevenly (a shorter, denser near
       stretch and a longer, sparser tail) rather than an even midpoint --
       tournaments are announced closer to their date, so the front of this
       range carries most of the volume. chess-results' search also appears
       to cap how many rows a single query can return, sorted by when a
       tournament's own record was last updated rather than by its date -- so
       a too-wide range doesn't fail by dropping tournaments from one end, it
       silently drops a scattered, date-independent chunk regardless of
       range. Matching the split to the real density keeps each piece's
       count well clear of that cap instead of an arbitrary even split.
    """
    bounds = [
        today,
        today + timedelta(days=21),   # + 3 weeks
        today + timedelta(days=56),   # + 5 more weeks (~2 months out)
        today + timedelta(days=120),  # + ~9 more weeks (~4 months out)
        today + timedelta(days=365),  # + the rest of the year
    ]
    windows = []
    for tc in ("1", "2"):  # Standard, Rapid
        for lo, hi in zip(bounds, bounds[1:]):
            date_from = lo if lo == today else lo + timedelta(days=1)
            windows.append((date_from, hi, tc))
    return windows


def remove_cookie_banner(page):
    """Strip the Cookiebot consent overlay. It otherwise sits on top of the
    search form and can swallow the first submit, making a whole search window
    come back empty (see the retry in scrape())."""
    page.evaluate("document.querySelectorAll('[id*=\"Cookiebot\"],[id*=\"cookiebot\"]').forEach(e => e.remove());")


def search_window(page, date_from: str, date_to: str, time_control: str = "1"):
    page.fill('input[name="ctl00$P1$txt_von_tag"]', date_from)
    page.fill('input[name="ctl00$P1$txt_bis_tag"]', date_to)
    page.select_option('select[name="ctl00$P1$combo_bedenkzeit"]', time_control)
    page.select_option('select[name="ctl00$P1$combo_art"]', "0")  # Swiss-System only
    page.select_option('select[name="ctl00$P1$combo_anzahl_zeilen"]', "5")  # 2000 rows
    tc_label = {"0": "All", "1": "Standard", "2": "Rapid"}.get(time_control, time_control)
    print(f"[INFO] Searching {date_from} → {date_to} ({tc_label}, Swiss-System)…")
    page.click('input[name="ctl00$P1$cb_suchen"]', force=True)
    page.wait_for_load_state("domcontentloaded", timeout=60000)
    page.wait_for_timeout(1500)
    remove_cookie_banner(page)


def expected_window_count(archive, win_from: date, win_to: date, time_control: str):
    """Rough baseline for how many tournaments a window should return, based on
    what the archive already knows is upcoming in that date range. Used to spot
    a window that returns a suspiciously low (but nonzero) row count — e.g. a
    table that was still mid-render when we read it.

    Must mirror parse_rows()'s own start_date > today requirement: archive
    entries that were upcoming yesterday but start today (or earlier) are
    correctly dropped by parse_rows, so counting them here would make every
    day's real, filtered result look like an anomaly against an inflated
    baseline.
    """
    today = date.today()
    tc_label = "Rapid" if time_control == "2" else "Classical"
    count = 0
    for t in archive:
        if t.get("timeControl") != tc_label:
            continue
        start = parse_date(t.get("startDate", ""))
        if start and start > today and win_from <= start <= win_to:
            count += 1
    return count


def scrape(archive):
    today = date.today()

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            user_agent=(
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/120.0.0.0 Safari/537.36"
            )
        )
        context.add_cookies([{
            "name": "CookieConsent",
            "value": "{stamp:%27-1%27%2Cnecessary:true%2Cpreferences:true%2Cstatistics:true%2Cmarketing:true%2Cmethod:%27implied%27%2Cver:1%2Cutc:1718496000000%2Cregion:%27fi%27}",
            "domain": ".chess-results.com",
            "path": "/",
        }])

        page = context.new_page()
        print(f"[INFO] Loading {SEARCH_URL}")
        page.goto(SEARCH_URL, wait_until="domcontentloaded", timeout=60000)
        # Clear the consent overlay up front so the very first search isn't
        # swallowed by it (this previously dropped the entire near-term Standard
        # window in CI, silently losing all upcoming classical tournaments).
        page.wait_for_timeout(1000)
        remove_cookie_banner(page)

        all_tournaments = {}  # id → tournament, deduped across windows
        for win_from, win_to, time_control in search_windows(today):
            # None of our searches should ever return 0 rows; if one does it's a
            # transient failure (overlay, slow load), so retry before trusting it.
            # We also guard against a *nonzero but implausibly low* row count,
            # which happens when the result table is still mid-render at the
            # moment we read it — a slow CI runner can produce a partial page
            # that looks like a valid (if small) result instead of an empty one.
            # Aggregate run-to-run totals vary by only 0-3%, but that hides
            # substantial per-tournament churn: chess-results' own search
            # genuinely omits ~25% of individually-expected tournaments on any
            # given day (confirmed by ID, not just count -- largely Round
            # Robin leakage and other search inconsistency on their end, see
            # MAX_CONSECUTIVE_MISSES), and those swap in and out run to run
            # rather than being a stable subset. An 80% floor was inside that
            # normal noise band and false-triggered on an ordinary run. 60%
            # stays clear of the ~75% normal case while still catching the
            # one real incident so far (a partial-render failure at 52.6%).
            expected = expected_window_count(archive, win_from, win_to, time_control)
            min_acceptable = int(expected * 0.6) if expected >= 20 else 0

            batch = []
            for attempt in range(1, 4):
                search_window(page, win_from.strftime("%Y-%m-%d"), win_to.strftime("%Y-%m-%d"), time_control)
                batch = parse_rows(page, time_control)
                if len(batch) >= min_acceptable and batch:
                    break
                if not batch:
                    print(f"[WARN] Window returned 0 rows (attempt {attempt}/3); retrying…")
                else:
                    print(f"[WARN] Window returned only {len(batch)} rows, expected ~{expected} (attempt {attempt}/3); retrying…")
                page.wait_for_timeout(2000)
            if not batch:
                # A genuine 0-row result for a window that should have entries
                # is the one case worth refusing outright -- publishing it would
                # wipe every tournament in this window instead of just letting
                # the missing ones accumulate misses like an ordinary search gap.
                print(f"[ERROR] Window still returning 0 rows after 3 attempts — aborting to avoid wiping this window.")
                browser.close()
                sys.exit(1)
            if len(batch) < min_acceptable:
                # Below the floor but nonzero: publish it anyway. The archive's
                # per-tournament miss-counting (MAX_CONSECUTIVE_MISSES) already
                # exists precisely to absorb chess-results' own search
                # inconsistency -- tournaments this window misses just pick up
                # a miss and get retried next run, rather than the whole scrape
                # being thrown away over one degraded window. A partial update
                # beats no update.
                print(f"[WARN] Window still low ({len(batch)} rows, expected ~{expected}) after 3 attempts — publishing anyway; missing tournaments will accumulate misses instead of being wiped.")
            for t in batch:
                all_tournaments[t["id"]] = t

        browser.close()

    tournaments = sorted(all_tournaments.values(), key=lambda t: t["startDate"])
    return tournaments


MIN_ABSOLUTE_TOURNAMENTS = 200


def previous_tournament_count():
    """How many of *this* scraper's tournaments the last run published.

    tournaments.json is a combined feed — scrape_fide_ratings.py adds its own
    entries to it after this script runs — so it must be filtered by source
    before being used as the safety-floor baseline. Counting the whole file
    would measure this scraper against another source's size: harmless while
    FIDE is small, but once a second source grows past this one the floor
    (half the combined total) exceeds anything this scraper can produce and
    every run fails permanently. Entries with no source predate the field and
    were all chess-results."""
    if not OUTPUT_PATH.exists():
        return None
    try:
        with open(OUTPUT_PATH, "r", encoding="utf-8") as f:
            existing = json.load(f)
    except (json.JSONDecodeError, OSError):
        return None
    return sum(1 for t in existing if t.get("source", "chess-results") == "chess-results")


def load_archive():
    if ARCHIVE_PATH.exists():
        try:
            with open(ARCHIVE_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except (json.JSONDecodeError, OSError):
            pass
    # Seed from tournaments.json on first run
    if OUTPUT_PATH.exists():
        try:
            with open(OUTPUT_PATH, "r", encoding="utf-8") as f:
                existing = json.load(f)
            print(f"[INFO] Seeding archive from {OUTPUT_PATH} ({len(existing)} entries).")
            return existing
        except (json.JSONDecodeError, OSError):
            pass
    return []


MAX_CONSECUTIVE_MISSES = 8  # ~2 days at the current 6h cadence — chess-results'
# own search is unreliable enough that a real, upcoming tournament can be
# absent from results for several consecutive runs even though it's neither
# cancelled nor mis-scraped (verified: some tournaments simply aren't
# returned by their search for a given date range/type/time-control
# combination despite matching all criteria on their own detail page).


# Player-count history is kept only to compute a short trend arrow (see
# _players_trend), not as a full audit log, so it's trimmed well past the
# trend window to tolerate scrape gaps without needing to be exact.
PLAYER_HISTORY_WINDOW_DAYS = 5
PLAYER_TREND_HOURS = 48


def _record_player_snapshot(entry, now, players):
    if players is None:
        return
    history = entry.setdefault("playerHistory", [])
    history.append({"ts": now.isoformat() + "Z", "players": players})
    cutoff = now - timedelta(days=PLAYER_HISTORY_WINDOW_DAYS)
    entry["playerHistory"] = [
        h for h in history
        if datetime.fromisoformat(h["ts"].rstrip("Z")) >= cutoff
    ]


def trim_finished(archive, today=None):
    """Drop the player-count history of tournaments that are over.

    It only feeds the 48h trend, which means nothing once play has ended, yet
    across the finished tournaments it was half of archive.json, which GitHub
    refuses to accept above 100 MB."""
    today = today or date.today().isoformat()
    for t in archive:
        if max(t["startDate"], t.get("endDate") or "") < today:
            if t.get("playerHistory"):
                t["playerHistory"] = []
            if t.get("mergedTrend") is not None:
                t["mergedTrend"] = None
    return archive


def merge_into_archive(scraped, archive):
    today = date.today().isoformat()
    now = datetime.utcnow()
    by_id = {t["id"]: t for t in archive}
    scraped_ids = {t["id"] for t in scraped}

    for t in scraped:
        existing = by_id.get(t["id"])
        if existing:
            # "slug" is deliberately absent here: it is set once, when the
            # tournament is first seen, and never updated afterwards.
            #
            # Organisers rename tournaments on chess-results constantly —
            # around 4 per scrape, ~95 over six days — to fix typos, add a
            # sponsor, or reword a title. Re-deriving the slug from the new
            # name changed the tournament's URL, so the old one 404'd with no
            # redirect, and the sitemap silently swapped one for the other.
            # deploy.yml submits new slugs to IndexNow as soon as they appear,
            # so those URLs have usually been announced to search engines
            # before they break.
            #
            # The slug is an identifier, not a label: it already carries the
            # chess-results id, and the display name (title, heading,
            # structured data) still follows the rename. A tournament first
            # seen as "sub08" therefore keeps that in its URL even after being
            # renamed, which is the intended trade — a stale URL keyword costs
            # far less than a dead URL.
            existing.update({
                "name": t["name"],
                "startDate": t["startDate"],
                "endDate": t["endDate"],
                "city": t["city"],
                "country": t["country"],
                "countryCode": t["countryCode"],
                "rounds": t["rounds"],
                "timeControl": t["timeControl"],
                "timeControlRaw": t["timeControlRaw"],
                "playersRegistered": t["playersRegistered"],
                "registrationUrl": t["registrationUrl"],
                "websiteUrl": t["websiteUrl"],
                "organizer": t["organizer"],
                "lastSeen": today,
                "consecutiveMisses": 0,
            })
            _record_player_snapshot(existing, now, t["playersRegistered"])
        else:
            # Skip tournaments that are starting within 3 days of first discovery:
            # they have no SEO value (won't be indexed before they end) and offer
            # no practical value to users who can't register or travel in time.
            days_until_start = (date.fromisoformat(t["startDate"]) - date.today()).days
            if days_until_start < 3:
                continue
            t["firstSeen"] = today
            t["lastSeen"] = today
            t["consecutiveMisses"] = 0
            t["playerHistory"] = []
            _record_player_snapshot(t, now, t["playersRegistered"])
            by_id[t["id"]] = t

    for tid, t in by_id.items():
        if tid not in scraped_ids and t["startDate"] > today:
            # Still upcoming by date but absent from this run — either a
            # transient scrape gap or a genuine cancellation/removal. We don't
            # know which yet, so count it and only treat it as gone once it's
            # missed several runs in a row (see build_output).
            t["consecutiveMisses"] = t.get("consecutiveMisses", 0) + 1

    for t in by_id.values():
        t["status"] = "concluded" if t["startDate"] <= today else "upcoming"
        # Ensure slug exists on entries seeded from old data
        if "slug" not in t:
            t["slug"] = slugify(t["name"], t["id"])
        # Ensure new fields exist on old entries
        if "timeControlRaw" not in t:
            t["timeControlRaw"] = None
        if "organizer" not in t:
            t["organizer"] = None
        if "firstSeen" not in t:
            t["firstSeen"] = today
        if "lastSeen" not in t:
            t["lastSeen"] = today
        if "consecutiveMisses" not in t:
            t["consecutiveMisses"] = 0
        if "playerHistory" not in t:
            t["playerHistory"] = []

    return sorted(by_id.values(), key=lambda t: t["startDate"])


def _players_trend(entry):
    """Change in playersRegistered vs. ~PLAYER_TREND_HOURS ago, or None if
    there's no snapshot old enough yet to compare against (e.g. a tournament
    that was only discovered within the trend window)."""
    current = entry.get("playersRegistered")
    history = entry.get("playerHistory") or []
    if current is None or not history:
        return None
    target = datetime.utcnow() - timedelta(hours=PLAYER_TREND_HOURS)
    # History is appended chronologically each run, so the last entry at or
    # before the target is the closest available snapshot to "N hours ago".
    baseline = None
    for h in history:
        if datetime.fromisoformat(h["ts"].rstrip("Z")) <= target:
            baseline = h["players"]
        else:
            break
    if baseline is None:
        return None
    return current - baseline


OUTPUT_FIELDS = [
    "id", "slug", "name", "startDate", "endDate", "city", "country",
    "countryCode", "rounds", "timeControl", "timeControlRaw",
    "playersRegistered", "prizePool", "currency", "ratingRequirement",
    "open", "registrationOpen", "registrationUrl", "websiteUrl",
    "description", "organizer", "source", "sections", "ageGroups",
]


# Organisers of large multi-section events register each section separately, so
# one event arrives as many rows that are identical in everything we can see —
# a Colombian youth championship currently contributes 20 consecutive "sub08"
# rows, an ASEAN age-group event 18. Around 10% of the feed sits in such groups.
#
# The threshold is high on purpose. chess-results' search truncates names at 50
# characters (46% of rows sit exactly at that cap), so whatever distinguishes
# two sections — "Category A"/"Category B", "Under 08"/"Under 10" — is often
# cut off before we ever see it. Identical names therefore do NOT reliably mean
# "same event": the Kapadokya Open contributes 4 rows whose full names are only
# 48 characters and still identical, so something real separates them that we
# have no field for. Merging on weak evidence would silently hide a section a
# player was looking for.
#
# At 8+ identical rows it stops being plausible that they are distinct events —
# the largest genuine multi-event festivals (the Rilton Cup runs 4 main
# tournaments plus 3 side events) stay comfortably under this, and their
# sections carry different names anyway. Groups of 3-7 are left alone.
SECTION_MERGE_MIN = 8

# The stronger signal: names that differ *only* by an age bracket are the same
# event split by age ("… CHAMPIONSHIPS 2026 U10" / "… U12" / "… U13"). That is
# positive evidence of one event, unlike the rule above which infers it from
# the absence of any difference, so these merge at any group size — even a
# pair. Anything else that distinguishes sections stays visible and keeps them
# apart: "Youth Arab … Open U16" and "Youth Arab … Girls U14" remain two
# listings, as do rating classes.
#
# The lower bound matters more than it looks. chess-results truncates names at
# 50 characters, which turns the rating class "Under 1600" into "Under 1" —
# indistinguishable from an age token unless implausible ages are rejected.
# Observed age brackets in the feed run 6-20 with nothing below 6, so a floor
# of 6 discards exactly the truncation artefacts and no real bracket.
AGE_MIN, AGE_MAX = 6, 23
AGE_TOKEN_RE = re.compile(r"\b(?:u|under|sub)\s*[-.]?\s*0*(\d{1,2})\b(?!\d)", re.I)


def _age_token(name):
    """The age bracket in a name as an int, or None if there isn't a plausible
    one. Only the first is considered: a few names list two brackets ("Copa U08
    e U10"), and those group by their whole pattern anyway."""
    for m in AGE_TOKEN_RE.finditer(name or ""):
        n = int(m.group(1))
        if AGE_MIN <= n <= AGE_MAX:
            return n
    return None


def _strip_age(name):
    """The name with its age bracket removed, tidied up. This is what groups
    sections together, and (with the brackets appended) what the merged entry
    is displayed as."""
    out = AGE_TOKEN_RE.sub(
        lambda m: "" if AGE_MIN <= int(m.group(1)) <= AGE_MAX else m.group(0),
        name or "",
    )
    out = re.sub(r"\s+", " ", out)
    out = re.sub(r"\s+([,:;)\]])", r"\1", out)      # space left before punctuation
    out = re.sub(r"([(\[])\s+", r"\1", out)         # or after an opening bracket
    out = re.sub(r"[\s\-–—_,:;/]*[(\[]\s*[)\]]", "", out)   # emptied brackets
    # "…Championship (Under - 16" is truncated mid-parenthesis, so removing the
    # bracket leaves a dangling opener.
    out = re.sub(r"[\s\-–—_,:;/]*[(\[]\s*$", "", out)
    return re.sub(r"^[\s\-–—_,:;/]+|[\s\-–—_,:;/]+$", "", out)


def _merge_key(t):
    # Time control is part of the key so a rapid side event can never be
    # absorbed into a classical group that happens to share a truncated name.
    return (
        _strip_age(t.get("name") or "").strip().lower(),
        (t.get("city") or "").strip().lower(),
        t.get("startDate"),
        t.get("timeControl"),
    )


def mark_merged_sections(archive):
    """Collapse very large groups of indistinguishable sections to one entry.

    Marks absorbed entries with "mergedInto" (the surviving entry's slug) and
    records "sections" on the survivor. Nothing is deleted: every section keeps
    its archive entry and its own miss counter, and its page still builds — it
    redirects to the survivor instead of appearing in listings.

    Only live entries are grouped, so a section that chess-results has deleted
    ages out through the normal miss counter rather than being kept alive by
    its group. The survivor is chosen from entries currently being seen
    (consecutiveMisses == 0), lowest id first, so the merged row never links to
    a tournament page that has already been removed, and the choice stays
    stable from run to run."""
    today = date.today().isoformat()
    groups = {}
    for t in archive:
        # Only entries that would otherwise be published are candidates.
        if t.get("status") != "upcoming":
            continue
        if t.get("consecutiveMisses", 0) >= MAX_CONSECUTIVE_MISSES:
            continue
        if not t.get("country") or t.get("country") == "Unknown":
            continue
        groups.setdefault(_merge_key(t), []).append(t)

    for t in archive:
        # Once under way a group keeps its last merge: its pages stay in search
        # results while it is played, and the absorbed URLs keep redirecting.
        if t.get("status") == "concluded":
            continue
        for field in ("mergedInto", "sections", "ageGroups", "mergedName",
                      "mergedPlayers", "mergedTrend"):
            t.pop(field, None)

    by_age = by_size = 0
    for members in groups.values():
        if len(members) < 2:
            continue
        ages = sorted({a for a in (_age_token(t.get("name")) for t in members) if a is not None})
        if len(ages) > 1:
            by_age += 1
        elif len(members) >= SECTION_MERGE_MIN:
            by_size += 1
        else:
            continue

        live = [t for t in members if t.get("consecutiveMisses", 0) == 0] or members
        survivor = min(live, key=lambda t: t["id"])
        survivor["sections"] = len(members)

        # The merged row stands for the whole event, so it must report the
        # whole event's entrants — the survivor's own section is a small
        # fraction of them (one 18-section event shows 23 players against 607
        # actual). Player count drives sorting and filtering, so leaving it at
        # the survivor's value would rank large events as tiny ones.
        counts = [t.get("playersRegistered") for t in members]
        known = [c for c in counts if c is not None]
        survivor["mergedPlayers"] = sum(known) if known else None

        # Summed from each section's own trend rather than from the difference
        # of the summed totals: a section appearing mid-week has no baseline of
        # its own, and diffing totals would report its entire entry list as a
        # sudden surge in the merged event.
        trends = [x for x in (_players_trend(t) for t in members) if x is not None]
        survivor["mergedTrend"] = sum(trends) if trends else None
        if len(ages) > 1:
            # The survivor's own name names only its own bracket, so displaying
            # it unchanged would claim the merged row is just the U15 section.
            # Show the shared name plus every bracket it now covers — strictly
            # more than any single row carried before. Held separately from
            # "name" so the archive keeps the raw value: re-deriving the group
            # from an already-rewritten name would not match its siblings on
            # the next run.
            survivor["ageGroups"] = [f"U{a}" for a in ages]
            base = _strip_age(survivor["name"])
            survivor["mergedName"] = f"{base} ({', '.join(survivor['ageGroups'])})" if base else survivor["name"]
        for t in members:
            if t is not survivor:
                t["mergedInto"] = survivor["slug"]

    merged = sum(1 for t in archive if t.get("mergedInto"))
    if merged:
        print(f"[INFO] Merged {merged} section rows into {by_age + by_size} entries "
              f"({by_age} by age bracket, {by_size} by {SECTION_MERGE_MIN}+ identical rows).")
    return archive


def link_featured(archive, featured=None):
    """Fold a chess-results entry into the hand-curated featured tournament it
    belongs to.

    A featured entry (data/featured.json) can name its chess-results twin with
    "chessResultsId". That twin is then marked "mergedInto" the featured slug,
    like an absorbed section: it leaves the listings and its own page redirects
    to the featured page, so the event shows once. The twin's live numbers
    (entrants, trend, registration state) are returned keyed by featured id for
    the site to overlay on the featured entry, which keeps its own curated name,
    dates, place and links. A twin that has dropped out of the feed links
    nothing, and the featured entry falls back to its curated values.

    Runs after mark_merged_sections, which clears every "mergedInto" first."""
    if featured is None:
        featured = json.loads(FEATURED_PATH.read_text(encoding="utf-8")) if FEATURED_PATH.exists() else []
    by_id = {t["id"]: t for t in archive}
    live = {}
    for f in featured:
        twin = by_id.get(f.get("chessResultsId") or "")
        if (not twin or twin.get("status") != "upcoming"
                or twin.get("consecutiveMisses", 0) >= MAX_CONSECUTIVE_MISSES
                or twin.get("sections")):
            continue
        twin["mergedInto"] = f["slug"]
        live[f["id"]] = {
            "playersRegistered": twin.get("playersRegistered"),
            "playersTrend": _players_trend(twin),
            "registrationOpen": twin.get("registrationOpen"),
        }
    return live


def build_output(archive):
    """The live front-end feed: every archived tournament that's still
    upcoming and hasn't been silently missing for multiple consecutive runs.
    Deriving this from the archive (rather than from a single scrape's raw
    results) means one transient bad scrape can no longer wipe tournaments off
    the live site — it just adds a miss, which clears the moment the
    tournament is seen again."""
    upcoming = [
        t for t in archive
        if t["status"] == "upcoming"
        and t.get("consecutiveMisses", 0) < MAX_CONSECUTIVE_MISSES
        # Tournaments with no real country (blank federation, or chess-results'
        # "Unknown" placeholder) can't be browsed/filtered by country and add
        # no value sitting in the list — hide them without deleting the
        # archive entry, in case the federation gets corrected later.
        and t.get("country") and t.get("country") != "Unknown"
        # Sections absorbed into another entry (see mark_merged_sections) stay
        # in the archive and keep their page, but are not listed.
        and not t.get("mergedInto")
    ]
    rows = []
    for t in upcoming:
        row = {k: t.get(k) for k in OUTPUT_FIELDS}
        # Merged entries are listed under the shared name plus their brackets,
        # and report the whole event's entrants rather than one section's.
        if t.get("mergedName"):
            row["name"] = t["mergedName"]
        if t.get("sections"):
            row["playersRegistered"] = t.get("mergedPlayers")
            row["playersTrend"] = t.get("mergedTrend")
        else:
            row["playersTrend"] = _players_trend(t)
        rows.append(row)
    return sorted(rows, key=lambda t: t["startDate"])


def main():
    archive = load_archive()

    tournaments = scrape(archive)
    print(f"[INFO] {len(tournaments)} tournaments pass the {MIN_DURATION_DAYS}-{MAX_DURATION_DAYS} day filter.")

    previous_count = previous_tournament_count()
    floor = max(MIN_ABSOLUTE_TOURNAMENTS, (previous_count or 0) // 2)
    if len(tournaments) < floor:
        print(
            f"[ERROR] Only {len(tournaments)} tournaments found, which is below the "
            f"safety floor of {floor} (previous run had {previous_count}). "
            f"This looks like a partial scrape failure (e.g. a search window "
            f"returned 0 results unexpectedly). Refusing to overwrite "
            f"{OUTPUT_PATH} and {META_PATH}."
        )
        sys.exit(1)

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)

    # Merge this run's results into the archive (the durable, per-tournament
    # state — firstSeen/lastSeen/status/consecutiveMisses).
    merged = merge_into_archive(tournaments, archive)
    # Recomputed every run from current status/miss state, so a section that
    # disappears (or a group that shrinks below the threshold) un-merges again.
    mark_merged_sections(merged)
    featured_live = link_featured(merged)
    trim_finished(merged)
    with open(ARCHIVE_PATH, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)
    print(f"[INFO] Archive updated: {len(merged)} total entries ({sum(1 for t in merged if t['status'] == 'upcoming')} upcoming, {sum(1 for t in merged if t['status'] == 'concluded')} concluded). Written to {ARCHIVE_PATH}")

    # The live front-end feed is derived from the archive, not from this run's
    # raw results — so a single bad scrape (e.g. a partial table read) can no
    # longer drop real upcoming tournaments off the site. See build_output().
    output = build_output(merged)
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)
    print(f"[INFO] Written to {OUTPUT_PATH} ({len(output)} tournaments)")

    with open(FEATURED_LIVE_PATH, "w", encoding="utf-8") as f:
        json.dump(featured_live, f, ensure_ascii=False, indent=2)

    with open(META_PATH, "w", encoding="utf-8") as f:
        json.dump({"lastUpdated": datetime.utcnow().isoformat() + "Z"}, f, indent=2)
    print(f"[INFO] Written to {META_PATH}")


if __name__ == "__main__":
    main()
