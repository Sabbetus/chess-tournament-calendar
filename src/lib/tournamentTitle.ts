// The <title> of a tournament page: name, place and dates, which is what people
// search for and what tells two similarly named events apart. The name is never
// cut. The site's name is left out: Google shows it above the result anyway.
const TARGET_LENGTH = 70;

// "City" is a free-text venue field at the source: often a full street address,
// a building or "Various". Only something that reads as a town is used.
function townName(city: string | null | undefined): string {
  const c = (city || '').trim();
  if (!c || c.length > 24 || /^(various|online|unknown|tba|tbd)$/i.test(c)) return '';
  if (/^[^,\d]+, [A-Z]{2}$/.test(c)) return c; // "Charlotte, NC"
  return /^\p{Lu}[\p{L}\p{M}.' -]*\p{Ll}[\p{L}\p{M}.' -]*$/u.test(c) ? c : '';
}

export function shortDates(start: string, end: string, locale: string): string {
  const f = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const s = new Date(`${start}T00:00:00Z`);
  if (end <= start) return f.format(s);
  // "20–23 Mar 2027" within a month (no spaces around the dash), "28 Feb – 2 Mar 2027" across months.
  return f.formatRange(s, new Date(`${end}T00:00:00Z`))
    .replace(/[\u2009\u202f\u00a0]/g, ' ')
    .replace(/(?<!\d)(\d{1,2}\.?) ?– ?(?=\d)/, '$1–');
}

export function tournamentTitle(
  t: { name: string; city?: string | null; startDate: string; endDate: string },
  country: string | null | undefined,
  locale: string,
): string {
  const land = country && country !== 'Unknown' ? country : '';
  const town = townName(t.city);
  const known = t.name.toLowerCase();
  const useTown = town && !known.includes(town.split(',')[0].toLowerCase()) ? town : '';
  const build = (...place: string[]) =>
    `${t.name} – ${[...place, shortDates(t.startDate, t.endDate, locale)].filter(Boolean).join(', ')}`;
  const full = build(useTown, land);
  if (full.length <= TARGET_LENGTH || !useTown) return full;
  return build(useTown).length <= TARGET_LENGTH ? build(useTown) : build(land);
}
