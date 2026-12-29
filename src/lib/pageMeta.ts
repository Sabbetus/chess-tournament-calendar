import metaData from '../../public/data/meta.json';
import { getTranslations } from '../i18n/index.ts';
import { countrySummary } from './countrySummary.ts';
import { titleYear } from './titleYear.js';

export const YEAR = titleYear(metaData.lastUpdated);

// "Chess tournaments in Norway 2027 — Chess Tournament Calendar": people search
// with the year. The site name goes first when the title gets too long.
export function placeTitle(prefix: string, place: string, lang: string): string {
  const title = `${prefix} ${place} ${YEAR}`;
  const full = `${title} — ${getTranslations(lang).site_title}`;
  return full.length <= 70 ? full : title;
}

// The source cuts names at 50 characters, often inside a word: drop that word.
function tidyName(name: string): string {
  const n = name.trim();
  return (n.length < 49 ? n : n.replace(/\s+\S*$/, '')).replace(/[\s,;:.\-–(|[]+$/, '');
}

// Search result text for a country: how many there are and which ones come next
// by name, so it shows there is something worth clicking for.
export function countryDescription(lang: string, place: string, items: any[]): string {
  const t = getTranslations(lang);
  const rapid = items.filter((i) => i.timeControl === 'Rapid').length;
  // Sections of one event have nearly the same name: name an event once.
  const seen = new Set<string>();
  const next = [...items].sort((a, b) => a.startDate.localeCompare(b.startDate))
    .filter((i) => { const k = i.name.toLowerCase().slice(0, 16); return !seen.has(k) && seen.add(k); }).slice(0, 2)
    .map((i) => `${tidyName(i.name)} (${new Date(`${i.startDate}T00:00:00Z`).toLocaleDateString(t.date_locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })})`);
  const start = countrySummary(lang, place, items.length - rapid, rapid) || `${t.location_desc_prefix} ${place}.`;
  return [start, next.length ? `${t.meta_next_event} ${next.join(', ')}.` : '', t.footer_updated].filter(Boolean).join(' ');
}
