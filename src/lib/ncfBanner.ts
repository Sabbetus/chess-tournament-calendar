// Nordic Chess Festival partner banner: copy per language (from the banner
// package) and the one markup template, used both when a page is rendered at
// build time and by the script that fills the banner slot on tournament pages.
const COPY: Record<string, { href: string; meta: string; tag: string; tagEm: string; cta: string; close: string }> = {
  "en": {
    "close": "Hide for a week",
    "href": "https://nordicchess.fi/?utm_source=chesstournamentcalendar.com&utm_medium=banner&utm_campaign=festival-2027",
    "meta": "9-round open in Finland · June 2027",
    "tag": "Grandmasters, content creators",
    "tagEm": "and you, across the board",
    "cta": "Learn more & register →"
  },
  "fi": {
    "close": "Piilota viikoksi",
    "href": "https://nordicchess.fi/fi/?utm_source=chesstournamentcalendar.com&utm_medium=banner&utm_campaign=festival-2027",
    "meta": "9 kierroksen avoin turnaus · kesäkuu 2027",
    "tag": "Suurmestareita, sisällöntuottajia",
    "tagEm": "ja sinä, laudan toisella puolella",
    "cta": "Lue lisää ja ilmoittaudu →"
  },
  "es": {
    "close": "Ocultar durante una semana",
    "href": "https://nordicchess.fi/?utm_source=chesstournamentcalendar.com&utm_medium=banner&utm_campaign=festival-2027",
    "meta": "Open de 9 rondas en Finlandia · junio 2027",
    "tag": "Grandes maestros, creadores de contenido",
    "tagEm": "y tú, al otro lado del tablero",
    "cta": "Más información e inscripción →"
  },
  "pt": {
    "close": "Ocultar por uma semana",
    "href": "https://nordicchess.fi/?utm_source=chesstournamentcalendar.com&utm_medium=banner&utm_campaign=festival-2027",
    "meta": "Open de 9 rondas na Finlândia · junho de 2027",
    "tag": "Grandes mestres, criadores de conteúdo",
    "tagEm": "e você, do outro lado do tabuleiro",
    "cta": "Saiba mais e inscreva-se →"
  },
  "de": {
    "close": "Eine Woche ausblenden",
    "href": "https://nordicchess.fi/?utm_source=chesstournamentcalendar.com&utm_medium=banner&utm_campaign=festival-2027",
    "meta": "9-Runden-Open in Finnland · Juni 2027",
    "tag": "Großmeister, Content Creator",
    "tagEm": "und du, am anderen Brett",
    "cta": "Mehr erfahren und anmelden →"
  },
  "cs": {
    "close": "Skrýt na týden",
    "href": "https://nordicchess.fi/?utm_source=chesstournamentcalendar.com&utm_medium=banner&utm_campaign=festival-2027",
    "meta": "Open na 9 kol ve Finsku · červen 2027",
    "tag": "Velmistři, tvůrci obsahu",
    "tagEm": "a vy, naproti u šachovnice",
    "cta": "Více informací a registrace →"
  }
};

// [file, name, hasPhoneCrop]. On phones only the first two photos show, larger,
// using their own phone crops (-m files, 480 px wide).
const FACES: [string, string, boolean][] = [
  ['nigel-short', 'Nigel Short', true],
  ['eric-rosen', 'Eric Rosen', true],
  ['bodhana-sivanandan', 'Bodhana Sivanandan', false],
  ['alexandra-prado', 'Alexandra Prado', false],
];

// Hiding the banner is remembered in this browser for a week; see HIDE_KEY in
// NcfBanner.astro and the early check in layouts/Base.astro.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function bannerHTML(lang: string): string {
  const c = COPY[lang] ?? COPY.en;
  const faces = FACES.map(([file, name, phone]) => {
    const img = `<img src="/ncf-banner/${file}.webp" width="320" height="291" alt="${esc(name)}" loading="lazy">`;
    const pic = phone
      ? `<picture><source media="(max-width: 760px)" srcset="/ncf-banner/${file}-m.webp">${img}</picture>`
      : img;
    return `<span class="ncf-face">${pic}</span>`;
  }).join('');
  return `<div class="ncf-wrap"><a class="ncf-banner" href="${esc(c.href)}" lang="${esc(lang)}" target="_blank" rel="noopener">`
    + `<div class="ncf-body">`
    + `<p class="ncf-title">Nordic <em>Chess</em> Festival</p>`
    + `<div class="ncf-meta">${esc(c.meta)}</div>`
    + `<p class="ncf-tag">${esc(c.tag)} <em>${esc(c.tagEm)}</em></p>`
    + `<span class="ncf-cta">${esc(c.cta)}</span></div>`
    + `<div class="ncf-faces">${faces}</div></a>`
    + `<button type="button" class="ncf-close" aria-label="${esc(c.close)}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1L1 9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" fill="none"/></svg></button></div>`;
}
