import { townName } from './townName.ts';

// The <title> of a tournament page: name, place and dates, which is what people
// search for and what tells two similarly named events apart. The name is never
// cut. The site's name is left out: Google shows it above the result anyway.
const TARGET_LENGTH = 70;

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
