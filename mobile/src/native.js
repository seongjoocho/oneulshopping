/* ============================================================
   오늘의쇼핑 — 앱(iOS) 전용 브리지
   app/ 원본은 그대로 두고, 빌드 때 www/index.html 에만 주입됩니다.
   ============================================================ */
import { Capacitor, CapacitorHttp, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { NATIVE_FEED_ID, NATIVE_SLOT_KEY, showPrivacyOptions, startAds } from './ads.js';
import { createFeedLoader, isFeedUrl } from './feed.js';

const CONFIG = __APP_CONFIG__;
const platform = Capacitor.getPlatform();
const root = document.documentElement;
root.classList.add('os-app');

/* ───────── 피드: 원격 최신본 + 오프라인 폴백 (app.js 의 fetch('./data/feed.json') 를 가로챕니다) ───────── */
const webFetch = window.fetch.bind(window);
const loadFeed = createFeedLoader({
  storage: window.localStorage,
  onOffline: (offline) => root.classList.toggle('os-offline', offline),
  // 네이티브 HTTP 를 쓰므로 CORS 설정에 의존하지 않습니다.
  getRemote: async () => {
    const url = `${CONFIG.siteUrl}/data/feed.json?t=${Date.now()}`;
    if (!Capacitor.isNativePlatform()) {
      // 웹 미리보기: CapacitorHttp 웹 구현이 window.fetch 를 다시 타서 무한 재귀가 나지 않도록 원래 fetch 를 씁니다.
      const res = await webFetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }
    const res = await CapacitorHttp.get({
      url,
      responseType: 'json',
      connectTimeout: 8000,
      readTimeout: 8000,
    });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    return typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  },
  getBundled: async () => (await webFetch('./data/feed.json')).json(),
});

window.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : (input?.url ?? '');
  if (!isFeedUrl(url)) return webFetch(input, init);
  return new Response(JSON.stringify(await loadFeed()), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

/** 원문 링크에서 추적 파라미터(utm_* · ref · fbclid · gclid) 제거 */
function cleanUrl(href) {
  try {
    const url = new URL(href, location.href);
    const drop = [];
    for (const k of [...url.searchParams.keys()]) {
      if (/^(?:utm_.*|ref|ref_?src|fbclid|gclid|igshid|si|mc_cid|mc_eid)$/i.test(k)) drop.push(k);
    }
    for (const k of drop) url.searchParams.delete(k);
    return url;
  } catch {
    return null;
  }
}

/* ───────── 링크 열기: 인앱 브라우저 → 실패 시 기기 기본 브라우저 ───────── */
async function openLink(href) {
  const url = cleanUrl(href);
  if (!url || !['https:', 'http:'].includes(url.protocol)) return;
  if (CONFIG.linkMode === 'inapp') {
    try {
      await Browser.open({ url: url.href, toolbarColor: root.dataset.theme === 'dark' ? '#0B0E16' : '#F5F5F7' });
      return;
    } catch (err) {
      console.warn('[오늘의쇼핑] 인앱 브라우저 실패, 외부 브라우저로 열었어요', err);
    }
  }
  try {
    window.open(url.href, '_blank'); // Capacitor 가 기기 기본 브라우저로 넘깁니다
  } catch (err) {
    console.warn('[오늘의쇼핑] 외부 브라우저 열기 실패', err);
  }
}

/* app.js 의 #feed 클릭 핸들러가 '최근 본 상품'을 기록할 수 있도록 a[data-open] 클릭은 전파를 막지 않습니다. */
document.addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;
  if (target.closest('[data-os-privacy-options]')) {
    e.preventDefault();
    showPrivacyOptions().catch((err) => console.warn('[오늘의쇼핑] 광고 설정 열기 실패', err));
    return;
  }
  const open = target.closest('a[data-open]');
  if (open) {
    e.preventDefault();
    openLink(open.href);
    return;
  }
  const docLink = target.closest('a.link-pill[href]');
  if (docLink) {
    const href = docLink.getAttribute('href') || '';
    if (/(?:^\.?\/)?(?:privacy|terms)\.html(?:[?#]|$)/.test(href)) {
      e.preventDefault();
      try {
        openLink(new URL(href.replace(/^\.\//, ''), `${CONFIG.siteUrl}/`).href);
      } catch { /* 무시 */ }
    }
  }
}, true);

/* ───────── 피드가 다시 그려질 때마다: 네이티브 광고 자리 + 광고 개인정보 설정 링크 ───────── */
let privacyOptions = false;

function mountNativeSlot() {
  if (!root.classList.contains('os-native-ad')) return;
  const list = document.querySelector('#feed #list');
  if (!list || list.querySelector(':scope > .os-ad-slot')) return;
  const items = list.querySelectorAll(':scope > .item');
  if (items.length < 6) return;
  const slot = document.createElement('div');
  slot.className = 'os-ad-slot';
  slot.dataset.adSlot = 'native-feed';
  slot.setAttribute('role', 'complementary');
  slot.setAttribute('aria-label', '광고');
  const el = document.createElement('capacitor-admob-native');
  el.setAttribute('feed-id', NATIVE_FEED_ID);
  el.setAttribute('slot-key', NATIVE_SLOT_KEY);
  slot.appendChild(el);
  items[4].after(slot); // 5위 상품 다음, 6위 앞
}

function decorate() {
  mountNativeSlot();
  if (!privacyOptions) return;
  const row = document.querySelector('#feed .link-row');
  if (row && !row.querySelector('[data-os-privacy-options]')) {
    const a = document.createElement('a');
    a.className = 'link-pill';
    a.href = '#';
    a.dataset.osPrivacyOptions = '';
    a.textContent = '광고 개인정보 설정';
    row.append(a);
  }
}

/* ───────── 상태줄(SystemBars)을 지금 화면 테마에 맞춥니다 (라이트/다크 자동) ───────── */
function syncSystemBars() {
  if (!Capacitor.isNativePlatform()) return;
  const dark = root.dataset.theme === 'dark';
  // SystemBarsStyle.Dark = 어두운 배경 위 밝은 아이콘, Light = 밝은 배경 위 어두운 아이콘
  const style = dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  const apply = () => SystemBars.setStyle({ style }).catch(() => {});
  apply();
  // 1.1.0 — 설정의 초기 style(LIGHT) 이 늦게 적용되거나 테마 전환 직후 레이아웃이 한 프레임 늦을 수 있어
  // 다음 프레임 + 잠시 뒤 한 번 더 맞춘다 (OS 라이트 + 앱 다크에서 상태줄이 묻히지 않게)
  requestAnimationFrame(apply);
  clearTimeout(syncSystemBars._t);
  syncSystemBars._t = setTimeout(apply, 240);
}

/* Android 뒤로가기: 다른 탭 → 랭킹 탭 → 앱 내리기 (iOS 에서는 쓰이지 않음) */
function handleBack() {
  const home = document.querySelector('.tab[data-tab="rank"]');
  if (home && !home.classList.contains('is-active')) home.click();
  else App.minimizeApp();
}

document.addEventListener('DOMContentLoaded', () => {
  const feedEl = document.getElementById('feed');
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; decorate(); });
  };
  if (feedEl) new MutationObserver(schedule).observe(feedEl, { childList: true, subtree: true });
  decorate();

  if (!Capacitor.isNativePlatform()) return;

  syncSystemBars();
  new MutationObserver(syncSystemBars).observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-theme-mode'] });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncSystemBars(); });
  if (platform === 'android') App.addListener('backButton', handleBack);

  const adIds = CONFIG.ads[platform];
  if (!adIds) return; // 이 플랫폼은 아직 AdMob ID 미입력(보류) — 광고 없이 동작
  startAds({
    platform,
    ids: adIds,
    useTestAds: CONFIG.useTestAds,
    onPrivacyOptions: () => {
      privacyOptions = true;
      decorate();
    },
    onNativeAd: decorate,
  }).catch((err) => console.warn('[오늘의쇼핑] 광고 초기화 실패', err));
});
