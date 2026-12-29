// Smoke checks on the built site (dist/). Run after `npm run build`.
// Fails the deploy if something structural broke, instead of publishing it.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { monthPages, goneMonths } from '../src/lib/countryMonths.js';
import { statesWithPages, stateSlug, indianState } from '../src/lib/indiaStates.js';
import { localLanguage, indexedLanguages } from '../src/lib/localLanguage.js';
import { isExpired, isRunning } from '../src/lib/tournamentStatus.js';

const dist = process.argv[2] || 'dist';
const read = (p) => readFileSync(join(dist, p), 'utf8');
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
let failed = 0;
const check = (ok, msg) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); };

// The sitemap URL-encodes non-ASCII slugs.
const inSitemap = (sm, slug) => sm.includes(`/tournament/${encodeURIComponent(slug)}/<`);

const LANGS = ['', 'es/', 'pt/', 'de/', 'cs/', 'fi/'];
const live = json('public/data/tournaments.json');
const archive = [...json('public/data/archive.json'), ...json('public/data/fide_archive.json')];

// Every locale has the homepage, a country page, the about/privacy/contact
// pages, and a tournament page with real content.
for (const l of LANGS) {
  for (const p of ['', 'about/', 'privacy/', 'contact/', 'continent/europe/']) {
    check(existsSync(join(dist, l, p, 'index.html')), `/${l}${p} exists`);
  }
}

// Live tournaments each have a page in every locale.
const sample = live.filter((_, i) => i % Math.max(1, Math.floor(live.length / 40)) === 0);
for (const t of sample) {
  for (const l of LANGS) {
    if (!existsSync(join(dist, l, 'tournament', t.slug, 'index.html'))) {
      check(false, `/${l}tournament/${t.slug}/ missing`);
    }
  }
}
check(true, `${sample.length} sampled live tournaments exist in all ${LANGS.length} locales`);

const dataDate = json('public/data/meta.json').lastUpdated.slice(0, 10);

// Finished tournaments that still have a page must be noindex and out of the sitemap.
const sitemap = readdirSync(dist).filter((f) => /^sitemap-\d+\.xml$/.test(f)).map((f) => read(f)).join('\n');
const concluded = archive.filter((t) => isExpired(t, dataDate) && !t.mergedInto && existsSync(join(dist, 'tournament', t.slug, 'index.html')));
const concludedSample = concluded.filter((_, i) => i % Math.max(1, Math.floor(concluded.length / 40)) === 0);
check(concludedSample.length > 0, `found ${concluded.length} concluded pages to sample`);
for (const t of concludedSample) {
  check(/<meta name="robots" content="noindex/.test(read(`tournament/${t.slug}/index.html`)), `concluded ${t.slug} is noindex`);
  if (inSitemap(sitemap, t.slug)) check(false, `concluded ${t.slug} is in the sitemap`);
}

// Tournaments that articles link to keep an English page (or a redirect to one)
// for good, and a page without translations doesn't point at any.
const linked = json('data/linked_tournaments.json');
const page = (slug, l = '') => join(l, 'tournament', slug, 'index.html');
const deadLinks = linked.filter((s) => {
  if (!existsSync(join(dist, page(s)))) return true;
  const to = read(page(s)).match(/http-equiv="refresh" content="[^"]*url=\/tournament\/([^"/]+)\//);
  return to && !existsSync(join(dist, page(decodeURIComponent(to[1]))));
});
check(linked.length > 0 && deadLinks.length === 0, `${linked.length} tournaments linked from articles have a page${deadLinks.length ? `: ${deadLinks.length} missing, e.g. ${deadLinks[0]}` : ''}`);
const badEnglishOnly = linked.filter((s) => existsSync(join(dist, page(s))) && !existsSync(join(dist, page(s, 'fi'))))
  .filter((s) => /hreflang="|href="\/fi\/tournament\//.test(read(page(s))));
check(badEnglishOnly.length === 0, `English-only pages link to no translations${badEnglishOnly.length ? ': ' + badEnglishOnly[0] : ''}`);

// Tournaments being played right now stay indexable and in the sitemap.
const running = archive.filter((t) => isRunning(t, dataDate) && !t.mergedInto);
for (const t of running.filter((_, i) => i % Math.max(1, Math.floor(running.length / 10)) === 0)) {
  check(!/content="noindex/.test(read(`tournament/${t.slug}/index.html`)) && inSitemap(sitemap, t.slug), `running ${t.slug} is indexable and in the sitemap`);
}

// Live tournaments are indexable and appear in the sitemap.
const liveSitemapHits = sample.filter((t) => inSitemap(sitemap, t.slug)).length;
check(liveSitemapHits >= sample.length * 0.9, `live tournaments are in the sitemap (${liveSitemapHits}/${sample.length})`);
for (const t of sample.slice(0, 10)) {
  check(!/content="noindex/.test(read(`tournament/${t.slug}/index.html`)), `live ${t.slug} is not noindex`);
}

// Search engines get a tournament page in English and in its country's language,
// linked as translations; any other language names the English one as canonical.
const byLocal = Object.groupBy(live, (t) => localLanguage(t.countryCode) ?? 'none');
const canonSample = Object.values(byLocal).flatMap((ts) => ts.slice(0, 6));
const badCanonical = canonSample.filter((t) => LANGS.some((l) => {
  const html = read(`${l}tournament/${t.slug}/index.html`);
  const langs = indexedLanguages(t.countryCode);
  const own = langs.includes(l.slice(0, 2) || 'en');
  const url = (p) => `https://chesstournamentcalendar.com/${p}tournament/${encodeURI(t.slug)}/`;
  const alternates = [...html.matchAll(/hreflang="(\w\w)"/g)].map((m) => m[1]);
  return !html.includes(`<link rel="canonical" href="${url(own ? l : '')}"`)
    || alternates.join() !== (own && langs.length > 1 ? langs.join() : '')
    || sitemap.includes(`.com/${l}tournament/${encodeURIComponent(t.slug)}/<`) !== own;
}));
check(Object.keys(byLocal).length === 6 && badCanonical.length === 0, `tournament pages are offered in English and the local language${badCanonical.length ? ': not ' + badCanonical[0].slug : ''}`);
for (const l of LANGS) {
  const home = read(`${l}index.html`);
  const prefix = l ? `/${l}` : '/';
  const slugs = [...new Set([...home.matchAll(new RegExp(`href="${prefix}country/([^/"]+)/"`, 'g'))].map((m) => m[1]))];
  const dead = slugs.filter((s) => !existsSync(join(dist, l, 'country', s, 'index.html')));
  check(slugs.length > 60 && dead.length === 0, `/${l} links to ${slugs.length} country pages${dead.length ? ', missing ' + dead.join(', ') : ''}`);
}

// The country page explains how many tournaments are upcoming.
const finland = read('country/finland/index.html');
check(/class="country-summary"/.test(finland), 'country page has its summary line');

// Every country and month in the feed has its page in every language, listing
// all of its tournaments; only the useful ones are offered to search engines.
const months = monthPages([...live, ...json('data/featured.json')]);
const missingMonths = [...months.keys()].flatMap((k) => LANGS.map((l) => `${l}country/${k}/index.html`)).filter((p) => !existsSync(join(dist, p)));
check(missingMonths.length === 0, `${months.size} month pages exist in all ${LANGS.length} locales${missingMonths.length ? ': missing ' + missingMonths.slice(0, 3).join(', ') : ''}`);
const wrongIndexing = [...months].filter(([k, indexable]) => {
  const html = read(`country/${k}/index.html`);
  return /content="noindex/.test(html) === indexable || sitemap.includes(`.com/country/${k}/<`) !== indexable;
});
check(wrongIndexing.length === 0, `month pages: noindex and sitemap agree${wrongIndexing.length ? ': ' + wrongIndexing.slice(0, 3).map(([k]) => k).join(', ') : ''}`);
const monthsWithoutLink = [...months.keys()].filter((k) => !read(`country/${k.split('/')[0]}/index.html`).includes(`href="/country/${k}/"`));
check(monthsWithoutLink.length === 0, `every month page is linked from its country page${monthsWithoutLink.length ? ': ' + monthsWithoutLink.slice(0, 3).join(', ') : ''}`);
const gone = goneMonths(archive, months, dataDate);
const badGone = gone.filter(([k, c]) => !existsSync(join(dist, 'country', k, 'index.html')) || !read(`country/${k}/index.html`).includes(`url=/country/${c}/`) || !existsSync(join(dist, 'country', c, 'index.html')) || sitemap.includes(`/country/${k}/<`));
check(badGone.length === 0, `${gone.length} past month pages redirect to their country${badGone.length ? ': ' + badGone.slice(0, 3).join(' ') : ''}`);
const linkedFromMonths = new Set([...months.keys()].flatMap((k) => [...read(`country/${k}/index.html`).matchAll(/href="\/tournament\/([^"/]+)\//g)].map((m) => decodeURIComponent(m[1]))));
const unlinked = live.filter((t) => t.countryCode && !linkedFromMonths.has(t.slug));
check(unlinked.length === 0, `every live tournament is linked from a month page${unlinked.length ? `: ${unlinked.length} missing, e.g. ${unlinked[0].slug}` : ''}`);

// Indian state pages: linked from the India page, in the sitemap, and listing
// exactly their own upcoming tournaments.
const states = statesWithPages(archive);
const india = read('country/india/index.html');
const badStates = states.filter((s) => {
  const path = `country/india/${stateSlug(s)}/`;
  const listed = new Set([...read(`${path}index.html`).split('id="tournament-list"')[1].split('id="load-more"')[0].matchAll(/href="\/tournament\/([^"/]+)\//g)].map((m) => decodeURIComponent(m[1])));
  const own = live.filter((t) => indianState(t) === s);
  return (own.length > 0 && !india.includes(`href="/${path}"`)) || !sitemap.includes(`.com/${path}<`) || listed.size !== own.length || own.some((t) => !listed.has(t.slug));
});
check(states.length > 15 && badStates.length === 0, `${states.length} Indian state pages list their tournaments${badStates.length ? ': wrong ' + badStates.join(', ') : ''}`);

// Internal links end in a slash (otherwise GitHub Pages redirects each one).
const pages = ['index.html', 'es/index.html', 'fi/index.html', 'country/finland/index.html', `country/${[...months.keys()][0]}/index.html`, 'country/india/maharashtra/index.html', 'continent/europe/index.html', 'about/index.html', 'privacy/index.html'];
for (const p of pages) {
  const bad = [...read(p).matchAll(/href="(\/[^"#?]*)"/g)].map((m) => m[1])
    .filter((h) => !h.endsWith('/') && !/\.[a-z0-9]+$/i.test(h));
  check(bad.length === 0, `${p}: no slashless internal links${bad.length ? ' ' + bad.slice(0, 3).join(',') : ''}`);
}

// Scripts the site relies on are present on the pages that use them.
check(/data-tooltip|hover-tooltip/.test(read('index.html')), 'homepage has the tooltip element');
check(/id="tournament-list"/.test(read('index.html')), 'homepage has the tournament list');

// The Nordic Chess Festival banner is on every page type: rendered into the
// page, or (tournament pages) as the slot a shared script fills.
for (const p of ['index.html', 'fi/index.html', 'country/finland/index.html', 'continent/europe/index.html', 'about/index.html', 'privacy/index.html', 'contact/index.html']) {
  check(/class="ncf-slot"/.test(read(p)), `${p}: has the festival banner slot`);
}
const slotSlug = sample[0].slug;
check(/class="ncf-slot"/.test(read(`tournament/${slotSlug}/index.html`)), 'tournament page has the banner slot');

for (const l of LANGS) check(read(`${l}tournament/${slotSlug}/index.html`).includes('<span class="badge-gap"> </span>'), `/${l}tournament page keeps the space before the badge`);

// Structured data parses, points at our own page, and never puts a street
// address in the town field. Translated front pages have a translated heading.
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]));
for (const l of LANGS) {
  const bad = sample.filter((t) => {
    const e = jsonLd(read(`${l}tournament/${t.slug}/index.html`)).find((x) => x['@type'] === 'Event');
    return !e || !e.url.endsWith(`.com/${l}tournament/${encodeURIComponent(t.slug)}/`) || /\d/.test(e.location.address.addressLocality ?? '');
  });
  check(bad.length === 0, `/${l}tournament pages: event data is right${bad.length ? ': ' + bad[0].slug : ''}`);
  const h1 = read(`${l}index.html`).match(/<h1[^>]*>(.*?)<\/h1>/)[1];
  check((h1 === 'Chess Tournament Calendar') === (l === ''), `/${l} heading is "${h1}"`);
}
check(!/undefined/.test([...LANGS].map((l) => read(`${l}country/finland/index.html`).match(/name="description" content="[^"]*"/)[0]).join()), 'country descriptions are complete');

// Data feeds are valid and non-trivial.
check(json(join(dist, 'data/tournaments.json')).length >= live.length * 0.9, 'tournaments.json shipped');
check(existsSync(join(dist, 'llms.txt')) && existsSync(join(dist, 'robots.txt')), 'llms.txt and robots.txt shipped');

if (failed) { console.error(`\n${failed} check(s) failed`); process.exit(1); }
console.log('\nall build checks passed');
