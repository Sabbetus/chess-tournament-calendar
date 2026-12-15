import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pickBanner, bannerHTML, bannerHref, bannerVariants } from '../src/lib/ncfBanner.ts';

const data = JSON.parse(fs.readFileSync('data/banners.json', 'utf8'));
const BANNERS = data.banners;
const CONFIG = { site: data.site, close: data.close, copy: data.copy, photos: data.photos };

const mk = (id, extra = {}) => ({ id, photos: ['a', 'b', 'c', 'd'], ...extra });
const A = mk('a'), B = mk('b'), C = mk('c');

test('never repeats the last banner when there is a choice', () => {
  for (let i = 0; i < 50; i++) {
    const rand = () => (i % 10) / 10;
    assert.notEqual(pickBanner([A, B, C], { lastId: 'a', rand }).id, 'a');
  }
});

test('a single banner is shown even if it was the last one', () => {
  assert.equal(pickBanner([A], { lastId: 'a' }).id, 'a');
});

test('weights make a banner more likely', () => {
  const heavy = mk('heavy', { weight: 9 });
  assert.equal(pickBanner([A, heavy], { rand: () => 0.5 }).id, 'heavy');
  assert.equal(pickBanner([A, heavy], { rand: () => 0.05 }).id, 'a');
});

test('banners only run between showFrom and showUntil', () => {
  const early = mk('early', { showUntil: '2027-02-28' });
  assert.equal(pickBanner([A, early], { today: '2027-02-28', rand: () => 0.99 }).id, 'early');
  assert.equal(pickBanner([A, early], { today: '2027-03-01', rand: () => 0.99 }).id, 'a');
  const later = mk('later', { showFrom: '2027-03-01' });
  assert.equal(pickBanner([A, later], { today: '2027-02-01', rand: () => 0.99 }).id, 'a');
  assert.equal(pickBanner([early], { today: '2027-03-01' }), null);
});

test('banner markup: link tagged per banner, phone crops for the first two photos', () => {
  const html = bannerHTML(mk('prize', { path: 'prizes/' }), 'en', CONFIG);
  assert.match(html, /utm_content=prize/);
  assert.match(bannerHref(mk('x', { path: 'prizes/' }), 'fi', CONFIG), /^https:\/\/nordicchess\.fi\/fi\/prizes\/\?/);
  assert.equal((html.match(/<picture>/g) || []).length, 2);
  assert.equal((html.match(/class="ncf-face"/g) || []).length, 4);
  assert.match(html, /class="ncf-close"/);
});

test('every real banner has copy in all languages and photos that exist', () => {
  for (const b of BANNERS) {
    for (const l of ['en', 'fi', 'es', 'pt', 'de', 'cs']) {
      for (const k of ['meta', 'tag', 'tagEm', 'cta']) assert.ok((b.copy ?? data.copy)[l]?.[k], `${b.id} ${l}.${k}`);
    }
    assert.equal(b.photos.length, 4, `${b.id} has four photos`);
    for (const p of b.photos) {
      assert.ok(fs.existsSync(`public/ncf-banner/${p}.webp`), `${p}.webp`);
      assert.ok(fs.existsSync(`public/ncf-banner/${p}-m.webp`), `${p}-m.webp`);
    }
  }
});

test('on phones each banner becomes two pairs of photos', () => {
  const v = bannerVariants([mk('x', { photos: ['1', '2', '3', '4'] })], true);
  assert.deepEqual(v.map((b) => [b.id, b.photos]), [['x-1', ['1', '2']], ['x-2', ['3', '4']]]);
  const custom = bannerVariants([mk('y', { photos: ['1', '2', '3', '4'], phone: [['4', '1']] })], true);
  assert.deepEqual(custom.map((b) => [b.id, b.photos]), [['y-1', ['4', '1']]]);
  assert.deepEqual(bannerVariants([A, B], false), [A, B]);
});

test('every photo in the data file is named', () => {
  for (const b of BANNERS) for (const p of b.photos) assert.ok(data.photos[p], `alt text for ${p}`);
});
