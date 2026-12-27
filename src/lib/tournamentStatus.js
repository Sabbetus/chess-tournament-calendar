// How many scrapes in a row an upcoming tournament may be missing from its
// source before it stops being listed. Mirrors MAX_CONSECUTIVE_MISSES in the
// scrapers (scraper/scrape_chess_results.py, scraper/scrape_fide_ratings.py).
export const MAX_CONSECUTIVE_MISSES = 8;

// A tournament that is still in the future by date but has dropped out of the
// live feed because its source stopped listing it (cancelled or removed). Its
// page still exists for old links, but is noindex, out of the sitemap, and
// says so, rather than presenting it as a confirmed upcoming event.
export function isDelisted(tournament) {
  return tournament.status === 'upcoming'
    && (tournament.consecutiveMisses ?? 0) >= MAX_CONSECUTIVE_MISSES;
}

// The archive's "concluded" means the start date has arrived, not that play is
// over. People look a tournament up most while it is being played, so its page
// stays in search results until this many days after the last day.
export const INDEX_GRACE_DAYS = 3;

// The end date, or the start date when the source lists an impossible end.
export const lastDay = (t) => (t.endDate && t.endDate > t.startDate ? t.endDate : t.startDate);

// Being played on `today` (YYYY-MM-DD, the data's own refresh date). Misses stop
// counting on the start date, so a high count means it was cancelled before it.
export function isRunning(tournament, today) {
  return tournament.status === 'concluded'
    && (tournament.consecutiveMisses ?? 0) < MAX_CONSECUTIVE_MISSES
    && today <= lastDay(tournament);
}

// Started, and no longer worth a place in search results: noindex and out of the sitemap.
export function isExpired(tournament, today) {
  if (tournament.status !== 'concluded') return false;
  if ((tournament.consecutiveMisses ?? 0) >= MAX_CONSECUTIVE_MISSES) return true;
  const d = new Date(`${lastDay(tournament)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + INDEX_GRACE_DAYS);
  return today > d.toISOString().slice(0, 10);
}
