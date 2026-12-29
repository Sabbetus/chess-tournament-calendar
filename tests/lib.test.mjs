// Unit tests for the small shared helpers. Run with `npm test` (Node 22.18+,
// which runs .ts files directly; no test framework needed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { durationDays, formatDateRange, formatDuration } from '../src/lib/dates.ts';
import { retentionCutoff, isRetained, englishRetention, PAGE_RETENTION_DAYS } from '../src/lib/retention.js';
import { isDelisted, MAX_CONSECUTIVE_MISSES } from '../src/lib/tournamentStatus.js';

test('durationDays is inclusive and never below 1', () => {
  assert.equal(durationDays('2026-11-17', '2026-11-17'), 1);
  assert.equal(durationDays('2026-11-17', '2026-11-22'), 6);
  // A source listing an end date before the start must not give 0 or negative.
  assert.equal(durationDays('2026-11-22', '2026-10-05'), 1);
});

test('formatDateRange shows a single date for one-day or impossible ranges', () => {
  assert.equal(formatDateRange('2026-11-17', '2026-11-17', 'en-GB'), '17 Nov 2026');
  assert.equal(formatDateRange('2026-11-22', '2026-10-05', 'en-GB'), '22 Nov 2026');
  assert.equal(formatDateRange('2026-11-17', '2026-11-22', 'en-GB'), '17 Nov – 22 Nov 2026');
});

test('formatDuration pluralises', () => {
  assert.equal(formatDuration(1, 'day', 'days'), '1 day');
  assert.equal(formatDuration(6, 'day', 'days'), '6 days');
});

test('retention cutoff is PAGE_RETENTION_DAYS before the data refresh', () => {
  assert.equal(PAGE_RETENTION_DAYS, 30);
  assert.equal(retentionCutoff('2026-11-16T10:00:00Z'), '2026-10-17');
  assert.equal(isRetained({ startDate: '2026-10-17' }, '2026-10-17'), true);
  assert.equal(isRetained({ startDate: '2026-10-16' }, '2026-10-17'), false);
  // Counted from the last day, so a long event keeps its page after a long run.
  assert.equal(isRetained({ startDate: '2026-09-01', endDate: '2026-10-17' }, '2026-10-17'), true);
  assert.equal(isRetained({ startDate: '2026-09-01', endDate: '2026-10-16' }, '2026-10-17'), false);
  // An end date before the start is a source error: go by the start.
  assert.equal(isRetained({ startDate: '2026-10-20', endDate: '2026-10-01' }, '2026-10-17'), true);
});

test('isDelisted needs an upcoming tournament that missed enough scrapes', () => {
  const up = (n) => ({ status: 'upcoming', consecutiveMisses: n });
  assert.equal(isDelisted(up(MAX_CONSECUTIVE_MISSES - 1)), false);
  assert.equal(isDelisted(up(MAX_CONSECUTIVE_MISSES)), true);
  assert.equal(isDelisted({ status: 'upcoming' }), false);
  assert.equal(isDelisted({ status: 'concluded', consecutiveMisses: 99 }), false);
});

import { countrySummary, monthSummary } from '../src/lib/countrySummary.ts';

test('country summary reads as a sentence in every language', () => {
  assert.equal(countrySummary('en', 'Finland', 4, 2), 'Finland has 6 upcoming chess tournaments: 4 classical and 2 rapid.');
  assert.equal(countrySummary('en', 'Fiji', 0, 1), 'Fiji has 1 upcoming chess tournament, and it is rapid.');
  assert.equal(countrySummary('en', 'Peru', 3, 0), 'Peru has 3 upcoming chess tournaments, all classical.');
  assert.equal(countrySummary('fi', 'Suomi', 4, 2), 'Maassa Suomi on tulossa 6 shakkiturnausta: 4 klassista ja 2 nopeaa.');
  assert.equal(countrySummary('fi', 'Suomi', 1, 1), 'Maassa Suomi on tulossa 2 shakkiturnausta: 1 klassinen ja 1 nopea.');
  assert.equal(countrySummary('es', 'España', 1, 5), 'En España hay 6 torneos de ajedrez próximos: 1 clásico y 5 rápidos.');
  assert.equal(countrySummary('de', 'Deutschland', 22, 4), 'In Deutschland stehen 26 Schachturniere an, davon 22 mit klassischer und 4 mit Schnellschach-Bedenkzeit.');
  for (const l of ['en', 'es', 'pt', 'de', 'cs', 'fi']) {
    assert.equal(countrySummary(l, 'X', 0, 0), '');
    assert.match(countrySummary(l, 'X', 2, 0), /X/);
    assert.match(countrySummary(l, 'X', 0, 1), /X/);
  }
});

import { isExpired, isRunning, INDEX_GRACE_DAYS } from '../src/lib/tournamentStatus.js';
import { tournamentTitle } from '../src/lib/tournamentTitle.ts';

test('a started tournament stays searchable until a few days after its last day', () => {
  const t = { status: 'concluded', startDate: '2026-12-26', endDate: '2026-12-30', consecutiveMisses: 0 };
  assert.equal(INDEX_GRACE_DAYS, 3);
  assert.equal(isRunning(t, '2026-12-30'), true);
  assert.equal(isRunning(t, '2026-12-31'), false);
  assert.equal(isExpired(t, '2027-01-02'), false);
  assert.equal(isExpired(t, '2027-01-03'), true);
  assert.equal(isExpired({ ...t, status: 'upcoming' }, '2027-02-01'), false);
  // An impossible end date counts as a one-day event; a cancelled one never runs.
  assert.equal(isRunning({ ...t, endDate: '2026-10-05' }, '2026-12-27'), false);
  assert.equal(isRunning({ ...t, consecutiveMisses: 9 }, '2026-12-27'), false);
  assert.equal(isExpired({ ...t, consecutiveMisses: 9 }, '2026-12-27'), true);
});

test('tournament titles carry place and dates, and never cut the name', () => {
  const t = (name, city, startDate, endDate) => ({ name, city, startDate, endDate });
  assert.equal(tournamentTitle(t('Midtjylland Open 2027', 'Herning', '2027-03-20', '2027-03-23'), 'Denmark', 'en-GB'), 'Midtjylland Open 2027 – Herning, Denmark, 20–23 Mar 2027');
  assert.equal(tournamentTitle(t('Reykjavik Open 2027', 'Reykjavik', '2027-03-17', '2027-03-17'), 'Iceland', 'en-GB'), 'Reykjavik Open 2027 – Iceland, 17 Mar 2027');
  assert.equal(tournamentTitle(t('SSS - Laax 2027', 'Hotel Laaxerhof, Via Murschetg 35, 7032 Laax', '2027-06-14', '2027-06-20'), 'Switzerland', 'en-GB'), 'SSS - Laax 2027 – Switzerland, 14–20 Jun 2027');
  const long = 'x'.repeat(50);
  assert.ok(tournamentTitle(t(long, 'Oslo', '2027-01-01', '2027-01-01'), 'Norway', 'en-GB').startsWith(long + ' – '));
});

import { monthPages, goneMonths, monthsOf } from '../src/lib/countryMonths.js';

test('month summary reads as a sentence', () => {
  assert.equal(monthSummary('en', 'Norway', 'January', '2027', 4, 2), '6 chess tournaments start in Norway in January 2027: 4 classical and 2 rapid.');
  assert.equal(monthSummary('en', 'Norway', 'January', '2027', 0, 1), '1 rapid chess tournament starts in Norway in January 2027.');
  assert.equal(monthSummary('fi', 'Norja', 'Tammikuu', '2027', 4, 1), 'Tammikuussa 2027 maassa Norja alkaa 5 shakkiturnausta: 4 klassista ja 1 nopea.');
  assert.equal(monthSummary('es', 'Noruega', 'Enero', '2027', 1, 0), 'En enero de 2027 empieza en Noruega 1 torneo de ajedrez clásico.');
  for (const l of ['en', 'es', 'pt', 'de', 'cs', 'fi']) assert.equal(monthSummary(l, 'X', 'M', '2027', 0, 0), '');
});

test('month pages: one per country and month, indexable only when useful', () => {
  const t = (country, startDate, countryCode = 'NO') => ({ country, countryCode, startDate });
  const items = [t('Norway', '2027-02-01'), t('Norway', '2027-01-05'), t('Norway', '2027-01-09'), t('Peru', '2027-01-09', 'PE'), t('Peru', '2027-01-10', 'PE'), t('ASEAN', '2027-01-10', null)];
  assert.deepEqual(monthsOf(items.slice(0, 3)).map((m) => [m.slug, m.count]), [['january-2027', 2], ['february-2027', 1]]);
  const pages = monthPages(items);
  assert.deepEqual([...pages], [['norway/january-2027', true], ['norway/february-2027', false], ['peru/january-2027', false]]);
  const archive = [...items, t('Norway', '2026-12-30'), t('Norway', '2026-11-30')];
  // November 2026 is from before month pages existed.
  assert.deepEqual(goneMonths(archive, pages, '2027-01-02'), [['norway/december-2026', 'norway']]);
  assert.deepEqual(goneMonths(archive, pages, '2028-06-02'), []);
});

test('English pages last 45 days, linked ones and their redirect targets for good', () => {
  const old = (slug, extra = {}) => ({ slug, startDate: '2026-01-01', endDate: '2026-01-02', ...extra });
  const archive = [old('linked'), old('section', { mergedInto: 'whole' }), old('whole'), old('renamed'), old('other')];
  const keep = englishRetention('2026-12-27T10:00:00Z', ['linked', 'section', 'before-rename'], archive, { 'before-rename': 'renamed' });
  assert.deepEqual(archive.filter(keep).map((t) => t.slug), ['linked', 'section', 'whole', 'renamed']);
  assert.equal(keep({ slug: 'x', startDate: '2026-11-10', endDate: '2026-11-12' }), true);
  assert.equal(keep({ slug: 'x', startDate: '2026-11-10', endDate: '2026-11-11' }), false);
});

import { townName } from '../src/lib/townName.ts';

test('only a town is used as a town', () => {
  assert.equal(townName('Bratislava'), 'Bratislava');
  assert.equal(townName('Charlotte, NC'), 'Charlotte, NC');
  assert.equal(townName('Pekná cesta 4/A, Bratislava'), '');
  assert.equal(townName('Various'), '');
  assert.equal(townName(null), '');
});

import { indianState, statesWithPages } from '../src/lib/indiaStates.js';
import { titleYear } from '../src/lib/titleYear.js';

test('Indian state is read from the venue, then the name and organizer', () => {
  const at = (city, name = 'Open', organizer = null) => indianState({ countryCode: 'IN', city, name, organizer });
  assert.equal(at('Kakade Palace Mangal karyalay,Pune'), 'Maharashtra');
  assert.equal(at('Some Hall, Main Road 560012'), 'Karnataka');
  assert.equal(at('St Anthonys Delhi Public School, Trichy road'), 'Tamil Nadu');
  assert.equal(at('Arya Samaj Bhawan Rajinder Nagar, New Delhi'), 'Delhi');
  assert.equal(at('HCL Tech, Sector 126, Noida', 'Delhi State Chess Tournament'), 'Uttar Pradesh');
  assert.equal(at('', 'Nagpur District Under-09 Girls'), 'Maharashtra');
  assert.equal(at('School Hall', 'Open', 'Coimbatore Chess Club'), 'Tamil Nadu');
  assert.equal(at('https://maps.app.goo.gl/x', 'Prize Money Chess'), null);
  assert.equal(indianState({ countryCode: 'LK', city: 'Salem', name: 'x' }), null);
  assert.deepEqual(statesWithPages(Array(8).fill({ countryCode: 'IN', city: 'Pune' }).concat({ countryCode: 'IN', city: 'Goa' })), ['Maharashtra']);
});

test('title year covers both years at the end of the year', () => {
  assert.equal(titleYear('2026-12-29T00:00:00Z'), '2026/2027');
  assert.equal(titleYear('2027-01-01T00:00:00Z'), '2027');
});

import { indexedLanguages } from '../src/lib/localLanguage.js';

test('a tournament is indexed in English and the language of its country', () => {
  assert.deepEqual(indexedLanguages('AT'), ['en', 'de']);
  assert.deepEqual(indexedLanguages('MX'), ['en', 'es']);
  assert.deepEqual(indexedLanguages('IN'), ['en']);
  assert.deepEqual(indexedLanguages(null), ['en']);
});
