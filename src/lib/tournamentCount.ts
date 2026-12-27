import { getTranslations } from '../i18n/index.ts';

// "1 tournament", "13 tournaments"; Czech has a separate form for 2 to 4.
export function tournamentCount(n: number, lang: string): string {
  const t = getTranslations(lang) as Record<string, any>;
  const form = new Intl.PluralRules(lang).select(n);
  const unit = form === 'one' && n === 1 ? t.tournaments_unit_one
    : form === 'few' ? t.tournaments_unit_few : t.tournaments_unit_nom;
  return `${n} ${unit}`;
}
