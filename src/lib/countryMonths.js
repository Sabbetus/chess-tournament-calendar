import { slugifyLocation } from './locationSlug.ts';

// Month pages: /country/<country>/<month>-<year>/, one for every country and
// month with at least one upcoming tournament. Month names in the URL are
// English in every language, like the country slugs.
const MONTH_SLUGS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

// The first month that could have had a page, and how long the address of a
// page that is gone keeps redirecting to its country page.
const FIRST_MONTH = '2026-12';
const REDIRECT_MONTHS = 12;

// '2027-01-09' or '2027-01' -> 'january-2027'
export function monthSlug(date) {
  return `${MONTH_SLUGS[Number(date.slice(5, 7)) - 1]}-${date.slice(0, 4)}`;
}

// '2027-01' + the locale's month names -> 'January 2027'
export function monthLabel(month, months) {
  return `${months[Number(month.slice(5, 7))]} ${month.slice(0, 4)}`;
}

// A country's months in order: [{ month: '2027-01', slug, count }]
export function monthsOf(items) {
  const counts = new Map();
  for (const t of items) {
    const m = t.startDate.slice(0, 7);
    counts.set(m, (counts.get(m) || 0) + 1);
  }
  return [...counts].sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, count]) => ({ month, slug: monthSlug(month), count }));
}

// Search engines get a month page only when it adds something: a single
// tournament has its own page, and a country's only month repeats the country
// page. Both still exist, so no month in a country's list lacks a link.
export function isIndexableMonth(count, monthsInCountry) {
  return count >= 2 && monthsInCountry >= 2;
}

function byCountry(items) {
  const map = new Map();
  for (const t of items) {
    if (!t.country || !t.countryCode) continue;
    const slug = slugifyLocation(t.country);
    if (!slug) continue;
    if (!map.has(slug)) map.set(slug, []);
    map.get(slug).push(t);
  }
  return map;
}

// Every month page of the site as 'norway/january-2027' -> indexable or not.
export function monthPages(liveItems) {
  const pages = new Map();
  for (const [country, items] of byCountry(liveItems)) {
    const months = monthsOf(items);
    for (const m of months) pages.set(`${country}/${m.slug}`, isIndexableMonth(m.count, months.length));
  }
  return pages;
}

// Month pages that no longer exist (the month is over, or its tournaments were
// cancelled) as ['norway/december-2026', 'norway'], to redirect to the country.
export function goneMonths(archiveItems, livePages, today) {
  const from = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  from.setUTCMonth(from.getUTCMonth() - REDIRECT_MONTHS);
  const oldest = [FIRST_MONTH, from.toISOString().slice(0, 7)].sort()[1];
  const gone = [];
  for (const [country, items] of byCountry(archiveItems)) {
    for (const m of monthsOf(items)) {
      const key = `${country}/${m.slug}`;
      if (m.month >= oldest && !livePages.has(key)) gone.push([key, country]);
    }
  }
  return gone;
}
