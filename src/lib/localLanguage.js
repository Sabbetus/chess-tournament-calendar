// The site language spoken where a tournament is played, if we have it. Search
// engines get each tournament page in English and in that language: people add
// words like "Schach" or "ajedrez" to a tournament's name, and only the
// translated page has them. In all languages at once, Google picked one almost
// at random (a Finnish page for a tournament in India).
// Mirrored in scraper/submit_indexnow.py.
const LANGUAGE_COUNTRIES = {
  es: 'ES AR BO CL CO CR CU DO EC GT HN MX NI PA PE PR PY SV UY VE',
  pt: 'PT BR AO CV MZ',
  de: 'DE AT CH LI LU',
  cs: 'CZ SK',
  fi: 'FI',
};
const BY_COUNTRY = new Map(Object.entries(LANGUAGE_COUNTRIES).flatMap(([lang, codes]) => codes.split(' ').map((c) => [c, lang])));

export const localLanguage = (countryCode) => BY_COUNTRY.get(countryCode) ?? null;

// The languages a tournament's page is offered to search engines in.
export const indexedLanguages = (countryCode) => ['en', localLanguage(countryCode)].filter(Boolean);
