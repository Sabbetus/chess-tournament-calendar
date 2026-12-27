import { lastDay } from './tournamentStatus.js';

// Tournaments that ended more than this many days before the data's last
// refresh no longer get a page. They've been noindex since a few days after
// they ended, so by now they are out of search results; keeping them for longer
// pushes the built site past the 1 GB that GitHub Pages allows. The archive
// still holds every tournament, so raising this brings the pages back on the
// next deploy.
export const PAGE_RETENTION_DAYS = 30;

// English pages stay a little longer: The Chess Herald writes about the previous
// month's tournaments until the 11th and links to their English pages.
export const ENGLISH_RETENTION_DAYS = 45;

// Anchored to the data's own refresh time (meta.json) rather than the wall
// clock, so every module in one build agrees on the cutoff.
export function retentionCutoff(lastUpdatedIso, days = PAGE_RETENTION_DAYS) {
  const d = new Date(lastUpdatedIso);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export function isRetained(tournament, cutoff) {
  return lastDay(tournament) >= cutoff;
}

// The tournaments with an English page: the recent ones, plus every one that an
// article links to (data/linked_tournaments.json, see scraper/update_linked.py),
// for good. A linked address that redirects needs the page it leads to as well.
export function englishRetention(lastUpdatedIso, linked, archive, slugRedirects) {
  const cutoff = retentionCutoff(lastUpdatedIso, ENGLISH_RETENTION_DAYS);
  const mergedInto = new Map(archive.filter((t) => t.mergedInto).map((t) => [t.slug, t.mergedInto]));
  const keep = new Set();
  for (let slug of linked) {
    while (slug && !keep.has(slug)) {
      keep.add(slug);
      slug = mergedInto.get(slug) ?? slugRedirects[slug];
    }
  }
  return (t) => isRetained(t, cutoff) || keep.has(t.slug);
}
