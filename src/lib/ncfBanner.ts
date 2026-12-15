// Nordic Chess Festival partner banners. The content lives in data/banners.json
// (loaded by ncfBannerData.ts); this file turns one entry into markup and
// chooses which entry a page shows.
// Used by the script in components/NcfBanner.astro, which fills every page's
// banner slot in the browser (the pages themselves are static, so the choice
// has to be made there for each page view).
export interface BannerCopy { meta: string; tag: string; tagEm: string; cta: string }
export interface Banner {
  id: string;
  weight?: number;
  path?: string;
  photos: string[];
  phone?: string[][]; // photo pairs for phones; default: photos 1-2 and photos 3-4
  showFrom?: string;
  showUntil?: string;
  copy?: Record<string, BannerCopy>; // only if it differs from the shared copy
}

// The shared parts of data/banners.json.
export interface BannerConfig {
  site: Record<string, string>;   // festival site address per language
  close: Record<string, string>;  // "hide" button label per language
  copy: Record<string, BannerCopy>; // the text every banner uses unless it has its own
  photos: Record<string, string>; // photo file -> alt text
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// Phones show two photos at a time, so there each banner is offered as two
// banners (photos 1-2 and 3-4, or the pairs it lists), which gives phones more
// variety. Desktop shows the banners as they are.
export function bannerVariants(banners: Banner[], phone: boolean): Banner[] {
  if (!phone) return banners;
  return banners.flatMap((b) => {
    const pairs = b.phone ?? [b.photos.slice(0, 2), b.photos.slice(2, 4)].filter((p) => p.length);
    return pairs.map((photos, i) => ({ ...b, id: `${b.id}-${i + 1}`, photos }));
  });
}

// Which banner to show: one that is running today, not the one shown last (so
// the banner changes from page to page), at random by weight.
export function pickBanner(
  banners: Banner[],
  { lastId = '', today = new Date().toISOString().slice(0, 10), rand = Math.random }: { lastId?: string; today?: string; rand?: () => number } = {},
): Banner | null {
  const running = banners.filter((b) => (!b.showFrom || b.showFrom <= today) && (!b.showUntil || today <= b.showUntil));
  const pool = running.length > 1 ? running.filter((b) => b.id !== lastId) : running;
  if (!pool.length) return null;
  const total = pool.reduce((n, b) => n + (b.weight ?? 1), 0);
  let r = rand() * total;
  for (const b of pool) {
    r -= b.weight ?? 1;
    if (r < 0) return b;
  }
  return pool[pool.length - 1];
}

export function bannerHref(banner: Banner, lang: string, config: BannerConfig): string {
  const base = config.site[lang] ?? config.site.en;
  return `${base}${banner.path ?? ''}?utm_source=chesstournamentcalendar.com&utm_medium=banner&utm_campaign=festival-2027&utm_content=${banner.id}`;
}

export function bannerHTML(banner: Banner, lang: string, config: BannerConfig): string {
  const c = banner.copy?.[lang] ?? config.copy[lang] ?? config.copy.en;
  const faces = banner.photos.map((file, i) => {
    const img = `<img src="/ncf-banner/${file}.webp" width="320" height="291" alt="${esc(config.photos[file] ?? '')}" loading="lazy">`;
    // Phones show the first two photos, larger, from their own crops.
    const pic = i < 2
      ? `<picture><source media="(max-width: 760px)" srcset="/ncf-banner/${file}-m.webp">${img}</picture>`
      : img;
    return `<span class="ncf-face">${pic}</span>`;
  }).join('');
  return `<div class="ncf-wrap"><a class="ncf-banner" href="${esc(bannerHref(banner, lang, config))}" lang="${esc(lang)}" target="_blank" rel="noopener">`
    + `<div class="ncf-body">`
    + `<p class="ncf-title">Nordic <em>Chess</em> Festival</p>`
    + `<div class="ncf-meta">${esc(c.meta)}</div>`
    + `<p class="ncf-tag">${esc(c.tag)} <em>${esc(c.tagEm)}</em></p>`
    + `<span class="ncf-cta">${esc(c.cta)}</span></div>`
    + `<div class="ncf-faces">${faces}</div></a>`
    + `<button type="button" class="ncf-close" aria-label="${esc(config.close[lang] ?? config.close.en)}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1L1 9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" fill="none"/></svg></button></div>`;
}
