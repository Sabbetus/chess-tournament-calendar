import { CONTINENT_MAP } from '../lib/continents';
import { monthSlug } from '../lib/countryMonths.js';
import { getFavorites, FAVORITES_CHANGED_EVENT } from './favorites';
import { durationDays, formatDateRange, formatDuration } from '../lib/dates';

function getContinent(cc: string) {
  return (cc && CONTINENT_MAP[cc]) || 'XX';
}

interface ListConfig {
  dataUrl: string;
  pageSize: number;
  basePath: string;
  tDays: string;
  tDay: string;
  tClassical: string;
  tRapid: string;
  tTrendTooltip: string;
  tMonths: string[];
  dateLocale: string;
  tCountries: Record<string, string>;
  // Localized pages re-render the SSR rows on load so country names etc. match
  // the page language; the English page keeps its server-rendered rows as-is.
  renderOnLoad: boolean;
  // English name -> slug, used to navigate the country dropdown to /country/x/.
  countrySlugs: Record<string, string>;
  // If set, this page is permanently scoped to one country/continent (its own
  // hub page) -- the country dropdown and continent tabs are always
  // navigation controls, never in-place filters, so this constraint can't be
  // removed by the user, only added to by month/duration/tc/search.
  lockedCountry?: string;
  lockedContinent?: string;
  lockedMonth?: string; // '2027-01' on a country's month page
  lockedRegion?: string; // an Indian state's slug on its own page
  monthLinkBase?: string; // month headings link to the pages under this path
  lockedLabel?: string;
}

export function initTournamentList(cfg: ListConfig) {
  const PAGE_SIZE = cfg.pageSize;
  const { basePath, tDays, tDay, tClassical, tRapid, tTrendTooltip, tMonths, dateLocale, tCountries, countrySlugs, lockedCountry, lockedContinent, lockedMonth, lockedRegion, monthLinkBase, lockedLabel } = cfg;
  const prefix = basePath ? `/${basePath}` : '';

  const list = document.getElementById('tournament-list')!;
  const noResults = document.getElementById('no-results')!;
  const noResultsSummary = document.getElementById('no-results-summary');
  const defaultNoResultsText = noResultsSummary?.textContent || '';
  const countEl = document.getElementById('visible-count')!;
  const totalEl = document.getElementById('total-count')!;
  const loadMoreBtn = document.getElementById('load-more') as HTMLButtonElement;

  const fCountry = document.getElementById('f-country') as HTMLSelectElement;

  // Native <select> options can't hold per-item click targets, so favoriting
  // itself only happens from the country page's own star button -- here we
  // just reflect that state: a "★ " marker on favorited options, floated
  // above the rest (keeping each group's original relative order).
  // The state dropdown on the India pages works the same way.
  const fState = document.getElementById('f-state') as HTMLSelectElement | null;
  function markFavorites(select: HTMLSelectElement, slugOf: (value: string) => string | undefined) {
    const favs = new Set(getFavorites());
    const allOption = select.querySelector('option[value=""]') as HTMLOptionElement | null;
    const options = Array.from(select.querySelectorAll('option[value]:not([value=""])')) as HTMLOptionElement[];
    const selectedVal = select.value;
    const isFav = (o: HTMLOptionElement) => favs.has(slugOf(o.value) ?? '');
    for (const opt of options) {
      if (opt.dataset.label === undefined) opt.dataset.label = opt.textContent || '';
      opt.textContent = (isFav(opt) ? '★ ' : '') + opt.dataset.label;
    }
    const original = [...options].sort((a, b) => Number(a.dataset.order ??= String(options.indexOf(a))) - Number(b.dataset.order ??= String(options.indexOf(b))));
    if (allOption) select.appendChild(allOption);
    for (const o of [...original.filter(isFav), ...original.filter((o) => !isFav(o))]) select.appendChild(o);
    select.value = selectedVal;
  }
  function refreshFavorites() {
    markFavorites(fCountry, (v) => countrySlugs[v]);
    if (fState) markFavorites(fState, (v) => `india/${v}`);
  }
  refreshFavorites();
  window.addEventListener(FAVORITES_CHANGED_EVENT, refreshFavorites);

  const fMonth = document.getElementById('f-month')!;
  const fDurationEl = document.getElementById('f-duration');
  const fTcEl = document.getElementById('f-tc');
  const fSearch = document.getElementById('f-search')!;
  const resetBtn = document.getElementById('filter-reset');

  function activeValue(groupEl: HTMLElement | null) {
    return (groupEl?.querySelector('.filter-btn.active') as HTMLElement)?.dataset.value ?? '';
  }

  // Option/tab labels have a "(count)" suffix baked in for the dropdown/tabs
  // themselves -- strip it when reusing the same label in a summary sentence.
  function stripCount(s: string) {
    return s.replace(/\s*\(\d+\)\s*$/, '').trim();
  }

  function activeFiltersSummary(): string {
    const parts: string[] = [];
    if (lockedLabel) parts.push(lockedLabel);
    const monthOpt = (fMonth as HTMLSelectElement).selectedOptions?.[0];
    if (monthOpt?.value) parts.push(stripCount(monthOpt.textContent || ''));
    const durationBtn = fDurationEl?.querySelector('.filter-btn.active[data-value]:not([data-value=""])');
    if (durationBtn) parts.push(durationBtn.textContent?.trim() || '');
    const tcBtn = fTcEl?.querySelector('.filter-btn.active[data-value]:not([data-value=""])');
    if (tcBtn) parts.push(tcBtn.textContent?.trim() || '');
    const search = (fSearch as HTMLInputElement).value.trim();
    if (search) parts.push(`"${search}"`);
    return parts.join(' · ');
  }

  function setupBtnGroup(groupEl: HTMLElement | null) {
    groupEl?.querySelectorAll('.filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        groupEl.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        whenReady(renderFromScratch);
      });
    });
  }
  setupBtnGroup(fDurationEl);
  setupBtnGroup(fTcEl);

  let allData: any[] = [];
  let dataReady = false;
  let pendingFn: (() => void) | null = null;
  let renderedCount = PAGE_SIZE;
  let sortKey = 'date';
  let sortDir = 'asc';
  let lastRenderedMonth = '';

  function whenReady(fn: () => void) {
    if (dataReady) fn();
    else pendingFn = fn;
  }

  function escapeHTML(str: any) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => (({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]));
  }

  function flagUrl(t: any) {
    return t.countryCode ? `/flags/${t.countryCode.toLowerCase()}.png` : null;
  }

  function rowHTML(t: any) {
    const days = durationDays(t.startDate, t.endDate);
    const dateRange = formatDateRange(t.startDate, t.endDate, dateLocale);
    const duration = formatDuration(days, tDay, tDays);
    const detailUrl = t.slug ? `${prefix}/tournament/${t.slug}/` : null;
    const flag = flagUrl(t);
    const name = escapeHTML(t.name);
    const city = escapeHTML(t.city);
    const country = escapeHTML(tCountries[t.country] || t.country);
    // Some tournaments have no city; joining only what exists avoids a leading ", India".
    const place = [city, country].filter(Boolean).join(', ');
    const cityHTML = city ? `<span class="trow-location-city">${city}, </span>` : '';
    const nameInner = detailUrl ? `<a href="${detailUrl}">${name}</a>` : name;
    const flagImg = flag ? `<img src="${flag}" alt="" width="14" height="11" loading="lazy">` : '';
    const hasPlayers = t.playersRegistered !== null && t.playersRegistered !== undefined;
    const trend = typeof t.playersTrend === 'number' && t.playersTrend !== 0 ? t.playersTrend : null;
    const trendClass = trend !== null ? (trend > 0 ? 'trend-up' : 'trend-down') : '';
    const trendHTML = trend !== null
      ? ` <span class="trend ${trendClass}" data-tooltip="${escapeHTML(tTrendTooltip)}">(${trend > 0 ? '+' : '-'}${Math.abs(trend)})</span>`
      : '';
    const playersText = `<span class="players-count">${hasPlayers ? t.playersRegistered : '—'}</span>`;
    const playersMeta = hasPlayers ? `<span>👥 <span class="players-count">${t.playersRegistered}</span>${trendHTML}</span>` : '';
    const tcLabel = t.timeControl === 'Rapid' ? tRapid : tClassical;
    const tcClass = t.timeControl === 'Rapid' ? 'badge-rapid' : 'badge-classical';
    const badge = `<span class="tc-badge ${tcClass}">${tcLabel}</span>`;

    return `<li class="trow">
      <div class="trow-main">
        <span class="trow-name"><span class="trow-name-text">${nameInner}</span></span>
        <span class="trow-tc">${badge}</span>
        <span class="trow-dates">${dateRange}</span>
        <span class="trow-location" data-tooltip="${place}">${flagImg}${place}</span>
        <span class="trow-duration">${duration}</span>
        <span class="trow-players">${playersText}${trendHTML}</span>
      </div>
      <div class="trow-meta">
        <span class="trow-dates">${dateRange}</span>
        <span class="trow-location">${flagImg}${cityHTML}<span class="trow-location-country">${country}</span></span>
        <span class="trow-info"><span>${duration}</span>${badge}${playersMeta}</span>
      </div>
    </li>`;
  }

  function getValue(t: any, key: string) {
    if (key === 'date') return new Date(t.startDate + 'T00:00:00').getTime();
    if (key === 'duration') return durationDays(t.startDate, t.endDate);
    if (key === 'players') return t.playersRegistered ?? -1;
    if (key === 'tc') return t.timeControl === 'Rapid' ? 1 : 0;
    return 0;
  }

  function getFilteredSorted() {
    const month = (fMonth as HTMLSelectElement).value;
    const duration = activeValue(fDurationEl);
    const tc = activeValue(fTcEl);
    const search = (fSearch as HTMLInputElement).value.toLowerCase().trim();

    const result = allData.filter((t: any) => {
      const matchLockedCountry = !lockedCountry || t.country === lockedCountry;
      const matchLockedContinent = !lockedContinent || getContinent(t.countryCode) === lockedContinent;
      const matchLockedMonth = !lockedMonth || t.startDate.startsWith(lockedMonth);
      const matchLockedRegion = !lockedRegion || t.region === lockedRegion;
      const matchMonth = !month || new Date(t.startDate + 'T00:00:00').getMonth() + 1 === parseInt(month);
      const days = durationDays(t.startDate, t.endDate);
      const matchDuration = !duration || (duration === 'long' ? days >= 7 : days < 7);
      const matchTc = !tc || t.timeControl === tc;
      const matchSearch = !search || `${t.name} ${t.city} ${t.country}`.toLowerCase().includes(search);
      return matchLockedCountry && matchLockedContinent && matchLockedMonth && matchLockedRegion && matchMonth && matchDuration && matchTc && matchSearch;
    });

    result.sort((a: any, b: any) => {
      const av = getValue(a, sortKey);
      const bv = getValue(b, sortKey);
      if (sortKey === 'players') {
        if (av === -1 && bv === -1) return 0;
        if (av === -1) return 1;
        if (bv === -1) return -1;
      }
      return sortDir === 'asc' ? av - bv : bv - av;
    });

    return result;
  }

  function monthSeparatorHTML(t: any) {
    const d = new Date(t.startDate + 'T00:00:00');
    const monthIndex = d.getMonth() + 1;
    const year = d.getFullYear();
    const monthName = tMonths[monthIndex] || d.toLocaleDateString(dateLocale, { month: 'long' });
    const label = `${monthName} ${year}`;
    const inner = monthLinkBase ? `<a href="${monthLinkBase}${monthSlug(t.startDate)}/">${label}</a>` : label;
    return `<li class="month-separator"><span class="month-separator-label">${inner}</span></li>`;
  }

  // ── Festival banner inside the list (country and continent pages) ──
  // A long list gets the banner as a break after its 20th row; a short one gets it at the end. The count is
  // of the rows currently matching the filters, so the banner moves as the filters change. The pinned featured
  // row is not counted, and a month heading that follows row 20 stays below the banner.
  const bannerLi = document.getElementById('ncf-list-break');
  const BANNER_AFTER_ROW = 20;
  function placeBanner(matching: number) {
    if (!bannerLi) return;
    const rows = list.querySelectorAll('.trow:not(.trow-featured)');
    if (matching > BANNER_AFTER_ROW && rows.length >= BANNER_AFTER_ROW) {
      rows[BANNER_AFTER_ROW - 1].after(bannerLi);
    } else if (list.lastElementChild !== bannerLi) {
      list.appendChild(bannerLi);
    }
  }
  placeBanner(Number(document.getElementById('total-count')?.textContent) || 0);

  function renderFromScratch() {
    list.querySelectorAll('.trow:not(.trow-featured), .month-separator').forEach((el) => el.remove());
    renderedCount = 0;
    lastRenderedMonth = '';
    renderMore();
    syncUrl();
  }

  function renderMore() {
    const filtered = getFilteredSorted();
    const next = filtered.slice(renderedCount, renderedCount + PAGE_SIZE);
    // Month separators only make sense while the list is in chronological order.
    // When sorting by player count the rows aren't grouped by month, so the
    // separators become noise — suppress them in that view.
    const showSeparators = sortKey !== 'players' && !lockedMonth;
    const html = next
      .map((t: any) => {
        let sep = '';
        if (showSeparators) {
          const d = new Date(t.startDate + 'T00:00:00');
          const monthKey = `${d.getFullYear()}-${d.getMonth()}`;
          if (monthKey !== lastRenderedMonth) {
            sep = monthSeparatorHTML(t);
            lastRenderedMonth = monthKey;
          }
        }
        return sep + rowHTML(t);
      })
      .join('');
    list.insertAdjacentHTML('beforeend', html);
    renderedCount += next.length;

    countEl.textContent = String(Math.min(renderedCount, filtered.length));
    totalEl.textContent = String(filtered.length);
    const unitEl = document.getElementById('count-unit');
    if (unitEl) unitEl.textContent = (filtered.length === 1 ? unitEl.dataset.one : unitEl.dataset.other) || '';
    loadMoreBtn.style.display = renderedCount < filtered.length ? '' : 'none';
    updateMobileFilterUi(filtered.length);
    placeBanner(filtered.length);
    noResults.style.display = filtered.length === 0 ? 'block' : 'none';
    if (filtered.length === 0 && noResultsSummary) {
      const summary = activeFiltersSummary();
      noResultsSummary.textContent = summary ? summary : defaultNoResultsText;
    }
  }

  // ── Phone filter panel ──
  // The toggle's badge counts the active filters; the apply button states how
  // many tournaments the current filters leave, so every change is visible
  // without scrolling past the panel.
  const filtersEl = document.getElementById('filters')!;
  const filtersToggle = document.getElementById('filters-toggle')!;
  const filtersApply = document.getElementById('filters-apply')!;
  const filtersBadge = document.getElementById('ft-badge')!;
  function updateMobileFilterUi(count: number) {
    const mSort = document.getElementById('m-sort') as HTMLSelectElement | null;
    const active = [
      (fMonth as HTMLSelectElement).value,
      activeValue(fTcEl),
      activeValue(fDurationEl),
      (fSearch as HTMLInputElement).value.trim(),
      mSort && mSort.value !== 'date-asc' ? mSort.value : '',
    ].filter(Boolean).length;
    filtersBadge.textContent = String(active);
    filtersBadge.hidden = active === 0;
    filtersApply.textContent = (filtersApply.dataset.template || '').replace('{n}', String(count));
  }
  function setFiltersOpen(open: boolean) {
    filtersEl.classList.toggle('open', open);
    filtersToggle.setAttribute('aria-expanded', String(open));
    // If the panel's last row (Reset / Show results) ends up below the bottom of the screen, scroll just far
    // enough to bring it into view, once. After that nothing moves on its own.
    if (open) {
      requestAnimationFrame(() => {
        const overflow = filtersApply.getBoundingClientRect().bottom - (window.innerHeight - 12);
        if (overflow > 0) window.scrollBy({ top: overflow, behavior: 'smooth' });
      });
    }
  }
  filtersToggle.addEventListener('click', () => setFiltersOpen(!filtersEl.classList.contains('open')));
  filtersApply.addEventListener('click', () => {
    setFiltersOpen(false);
    const target = document.getElementById('continent-tabs');
    if (target) window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - 12, behavior: 'smooth' });
  });

  // ── Continent tabs: fade the edges that have more to scroll to ──
  const tabsEl = document.getElementById('continent-tabs')!;
  function updateTabsFade() {
    const max = tabsEl.scrollWidth - tabsEl.clientWidth;
    tabsEl.classList.toggle('fade-right', tabsEl.scrollLeft < max - 2);
    tabsEl.classList.toggle('fade-left', tabsEl.scrollLeft > 2);
  }
  const activeTab = tabsEl.querySelector('.ctab.active') as HTMLElement | null;
  if (activeTab) {
    tabsEl.scrollLeft = activeTab.offsetLeft - (tabsEl.clientWidth - activeTab.offsetWidth) / 2;
  }
  tabsEl.addEventListener('scroll', updateTabsFade, { passive: true });
  window.addEventListener('resize', updateTabsFade);
  updateTabsFade();

  function arrowFor(key: string, dir: string) {
    if (key === 'players') return dir === 'desc' ? ' ↓' : ' ↑';
    if (key === 'date') return dir === 'asc' ? ' ↓' : ' ↑';
    if (key === 'duration') return dir === 'desc' ? ' ↓' : ' ↑';
    if (key === 'tc') return dir === 'asc' ? ' ↓' : ' ↑';
    return '';
  }

  function updateSortIcons() {
    document.querySelectorAll('.th-sortable').forEach((th) => {
      const icon = th.querySelector('.sort-icon');
      if (!icon) return;
      if ((th as HTMLElement).dataset.sort === sortKey) {
        icon.textContent = arrowFor(sortKey, sortDir);
        th.classList.add('th-sorted');
      } else {
        icon.textContent = '';
        th.classList.remove('th-sorted');
      }
    });
  }

  document.querySelectorAll('.th-sortable').forEach((th) => {
    th.addEventListener('click', () => {
      const key = (th as HTMLElement).dataset.sort!;
      if (sortKey === key) {
        sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        sortKey = key;
        sortDir = key === 'players' || key === 'duration' ? 'desc' : 'asc';
        if (key === 'tc') sortDir = 'asc';
      }
      updateSortIcons();
      whenReady(renderFromScratch);
    });
    th.addEventListener('keydown', (e) => {
      const ke = e as KeyboardEvent;
      if (ke.key === 'Enter' || ke.key === ' ') {
        ke.preventDefault();
        (th as HTMLElement).click();
      }
    });
  });
  updateSortIcons();

  const mSort = document.getElementById('m-sort') as HTMLSelectElement | null;
  mSort?.addEventListener('change', () => {
    const [k, d] = mSort.value.split('-');
    sortKey = k;
    sortDir = d;
    updateSortIcons();
    whenReady(renderFromScratch);
  });

  loadMoreBtn?.addEventListener('click', () => whenReady(renderMore));

  fCountry?.addEventListener('change', () => {
    const val = (fCountry as HTMLSelectElement).value;
    window.location.href = val ? `${prefix}/country/${countrySlugs[val]}/` : `${prefix}/`;
  });
  fState?.addEventListener('change', () => {
    window.location.href = `${prefix}/country/india/${fState.value ? `${fState.value}/` : ''}`;
  });
  fMonth?.addEventListener('change', () => whenReady(renderFromScratch));
  let searchDebounce: ReturnType<typeof setTimeout> | undefined;
  fSearch?.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => whenReady(renderFromScratch), 150);
  });
  function resetAllFilters() {
    // Country dropdown and continent tabs are navigation, not filters -- reset
    // only clears the removable in-place filters, never the current page's
    // own country/continent scope. The sort order goes back to the default too,
    // since on phones it is one of the settings in the panel.
    sortKey = 'date';
    sortDir = 'asc';
    if (mSort) mSort.value = 'date-asc';
    updateSortIcons();
    (fMonth as HTMLSelectElement).value = '';
    (fSearch as HTMLInputElement).value = '';
    [fDurationEl, fTcEl].forEach((groupEl) => {
      groupEl?.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
      groupEl?.querySelector('.filter-btn[data-value=""]')?.classList.add('active');
    });
    whenReady(renderFromScratch);
  }
  resetBtn?.addEventListener('click', resetAllFilters);
  document.getElementById('no-results-reset')?.addEventListener('click', resetAllFilters);

  if (cfg.renderOnLoad) whenReady(renderFromScratch);

  // ── Filters in the URL, and position kept across Back ──
  // The filter state lives in the query string (?month=12&tc=Rapid&dur=short&
  // q=open&sort=players-desc), rewritten in place so it never adds history
  // entries. A filtered view can therefore be shared, and survives Back and
  // reload. How far down the list the visitor was (scroll position and how many
  // rows were loaded) is saved when leaving the page and restored on Back.
  const SORT_RE = /^(date|duration|players|tc)-(asc|desc)$/;

  function setBtnGroup(groupEl: HTMLElement | null, value: string) {
    const target = Array.from(groupEl?.querySelectorAll<HTMLElement>('.filter-btn') ?? [])
      .find((b) => b.dataset.value === value);
    if (!target) return false;
    groupEl!.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('active'));
    target.classList.add('active');
    return true;
  }

  function readStateFromUrl(): boolean {
    const q = new URLSearchParams(location.search);
    let any = false;
    const month = q.get('month');
    if (month && Array.from((fMonth as HTMLSelectElement).options).some((o) => o.value === month)) {
      (fMonth as HTMLSelectElement).value = month;
      any = true;
    }
    const tc = q.get('tc');
    if (tc && setBtnGroup(fTcEl, tc)) any = true;
    const dur = q.get('dur');
    if (dur && setBtnGroup(fDurationEl, dur)) any = true;
    const search = q.get('q');
    if (search) {
      (fSearch as HTMLInputElement).value = search;
      any = true;
    }
    const sort = q.get('sort');
    if (sort && SORT_RE.test(sort)) {
      [sortKey, sortDir] = sort.split('-');
      updateSortIcons();
      if (mSort && Array.from(mSort.options).some((o) => o.value === sort)) mSort.value = sort;
      any = true;
    }
    return any;
  }

  function syncUrl() {
    const p = new URLSearchParams();
    const month = (fMonth as HTMLSelectElement).value;
    if (month) p.set('month', month);
    const tc = activeValue(fTcEl);
    if (tc) p.set('tc', tc);
    const dur = activeValue(fDurationEl);
    if (dur) p.set('dur', dur);
    const q = (fSearch as HTMLInputElement).value.trim();
    if (q) p.set('q', q);
    if (!(sortKey === 'date' && sortDir === 'asc')) p.set('sort', `${sortKey}-${sortDir}`);
    const qs = p.toString();
    history.replaceState(history.state, '', location.pathname + (qs ? `?${qs}` : '') + location.hash);
  }

  function posKey() {
    return 'ctc-list-pos:' + location.pathname + location.search;
  }
  window.addEventListener('pagehide', () => {
    try {
      sessionStorage.setItem(posKey(), JSON.stringify({ y: window.scrollY, n: renderedCount }));
    } catch {
      // storage unavailable -- Back just starts from the top
    }
  });

  function readSavedPosition(): { y: number; n: number } | null {
    try {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      const saved = sessionStorage.getItem(posKey());
      if (nav?.type === 'back_forward' && saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return null;
  }

  const savedPosition = readSavedPosition();
  const hasUrlState = readStateFromUrl();
  if (savedPosition) history.scrollRestoration = 'manual';
  if (hasUrlState || savedPosition) {
    whenReady(() => {
      renderFromScratch();
      if (savedPosition) {
        while (renderedCount < savedPosition.n && loadMoreBtn.style.display !== 'none') renderMore();
        window.scrollTo(0, savedPosition.y);
      }
    });
  }

  function loadData() {
    fetch(cfg.dataUrl)
      .then((r) => r.json())
      .then((data) => {
        allData = data;
        dataReady = true;
        if (lastRenderedMonth === '' && allData[renderedCount - 1]) {
          const d = new Date(allData[renderedCount - 1].startDate + 'T00:00:00');
          lastRenderedMonth = `${d.getFullYear()}-${d.getMonth()}`;
        }
        if (pendingFn) {
          const fn = pendingFn;
          pendingFn = null;
          fn();
        }
      })
      .catch((err) => console.error('Failed to load tournament data', err));
  }

  if (cfg.renderOnLoad || hasUrlState || savedPosition) {
    // Localized pages need this data immediately to re-render the SSR rows
    // (which were rendered in the wrong language) as soon as possible. So does
    // a page opened with filters in the URL, or returning via Back: the rows
    // it should show come from this data, not from the server-rendered list.
    loadData();
  } else {
    // The English page's SSR rows are already final, so this feed is only
    // needed for search/filter/sort/load-more -- none of which happen
    // before the user interacts. Deferring to an idle moment keeps it off
    // the critical path for first paint without meaningfully delaying
    // readiness for whenever the user actually does interact.
    const schedule = window.requestIdleCallback || ((fn: () => void) => setTimeout(fn, 200));
    schedule(loadData);
  }

  // ── Hover tooltip (location column) ──
  const tooltip = document.getElementById('hover-tooltip')!;
  let tooltipTarget: Element | null = null;

  function positionTooltip(e: MouseEvent) {
    const offset = 14;
    let x = e.clientX + offset;
    let y = e.clientY + offset;
    const rect = tooltip.getBoundingClientRect();
    if (x + rect.width > window.innerWidth) x = e.clientX - rect.width - offset;
    if (y + rect.height > window.innerHeight) y = e.clientY - rect.height - offset;
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  }

  document.addEventListener('mouseover', (e) => {
    const target = (e.target as Element).closest('[data-tooltip]');
    if (!target || target === tooltipTarget) return;
    tooltipTarget = target;
    tooltip.textContent = (target as HTMLElement).dataset.tooltip!;
    tooltip.classList.add('visible');
    positionTooltip(e as MouseEvent);
  });

  document.addEventListener('mousemove', (e) => {
    if (tooltipTarget) positionTooltip(e as MouseEvent);
  });
  document.addEventListener('mouseout', (e) => {
    if (tooltipTarget && !(e as MouseEvent).relatedTarget?.closest?.('[data-tooltip]')) {
      tooltipTarget = null;
      tooltip.classList.remove('visible');
    }
  });
}
