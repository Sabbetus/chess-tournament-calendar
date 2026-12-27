import { countryName, getTranslations } from '../i18n/index.ts';
import { townName } from './townName.ts';

const SITE = 'https://chesstournamentcalendar.com';

function postalAddress(t: any) {
  const [town, region] = townName(t.city).split(', ');
  return {
    '@type': 'PostalAddress',
    streetAddress: t.city && !town ? t.city : undefined,
    addressLocality: town || undefined,
    addressRegion: region,
    addressCountry: t.countryCode || undefined,
  };
}

// "Schnellschachturnier", "Torneo de ajedrez clásico": written out per language
// because the order and endings differ.
export function eventKind(t: any, lang: string): string {
  const tr = getTranslations(lang);
  return t.timeControl === 'Rapid' ? tr.meta_event_rapid : tr.meta_event_classical;
}

// schema.org Event for one tournament. `url` is our own page for it; the
// source's or organizer's page is the same event elsewhere, so it is `sameAs`.
export function eventSchema(t: any, lang: string, description?: string) {
  const place = [t.city, countryName(t.country, t.countryCode, lang)].filter(Boolean).join(', ');
  return {
    '@type': 'Event',
    name: t.name,
    startDate: t.startDate,
    endDate: t.endDate,
    description: t.description || description || `${t.name}: ${eventKind(t, lang)}${place ? `, ${place}` : ''}.`,
    image: `${SITE}/og-image.png`,
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    location: { '@type': 'Place', name: t.city || t.country, address: postalAddress(t) },
    url: `${SITE}${lang === 'en' ? '' : `/${lang}`}/tournament/${encodeURIComponent(t.slug)}/`,
    sameAs: t.websiteUrl || t.registrationUrl || undefined,
    organizer: t.organizer ? { '@type': 'Organization', name: t.organizer } : undefined,
  };
}
