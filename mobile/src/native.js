/* ============================================================
   오늘의쇼핑 — 앱(iOS) 전용 브리지
   app/ 원본은 그대로 두고, 빌드 때 www/index.html 에만 주입됩니다.
   ============================================================ */
import { Capacitor, CapacitorHttp, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { NATIVE_FEED_ID, NATIVE_SLOT_KEY, showPrivacyOptions, startAds } from './ads.js';
import { FEED_CACHE_KEY, createFeedLoader, fetchLatestFeed, isFeed, isFeedUrl } from './feed.js';

const CONFIG = __APP_CONFIG__;
const platform = Capacitor.getPlatform();
const root = document.documentElement;
root.classList.add('os-app');
/* v1.7.2 — 앱스토어 리뷰 안내를 iOS 에서만 보여 주기 위한 플랫폼 표식(Android 앱은 CSS 로 숨김) */
if (platform === 'ios' || platform === 'android') root.classList.add(`os-platform-${platform}`);

/* ───────── 피드: 원격 최신본 + 오프라인 폴백 (app.js 의 fetch('./data/feed.json') 를 가로챕니다) ───────── */
const webFetch = window.fetch.bind(window);
const loadFeed = createFeedLoader({
  storage: window.localStorage,
  onOffline: (offline) => {
    root.classList.toggle('os-offline', offline);
    /* v1.6.0 — 웹의 오프라인 배너(app.js)와 동기화 */
    try { window.dispatchEvent(new CustomEvent('oneulshopping-offline', { detail: offline })); } catch { /* 무시 */ }
  },
  // 네이티브 HTTP 를 쓰므로 CORS 설정에 의존하지 않습니다.
  // 1.1.0 — 실시간 feed 브랜치 raw(feed·main 중 최신)를 먼저 읽고, 실패하면 siteUrl 미러로 폴백합니다.
  getRemote: async () => {
    const t = Date.now();
    const fetchJson = async (url) => {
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
    };
    return fetchLatestFeed(fetchJson, {
      cacheBust: () => t,
      fallbackUrls: [`${CONFIG.siteUrl}/data/feed.json?t=${t}`],
    });
  },
  getBundled: async () => (await webFetch('./data/feed.json')).json(),
});

window.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : (input?.url ?? '');
  if (!isFeedUrl(url)) return webFetch(input, init);
  return new Response(JSON.stringify(await loadFeed()), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

/* v1.6.0 — 콜드스타트 선렌더용 스냅샷: 마지막 캐시 → 앱에 포함된 번들 순서로 즉시 돌려준다 (원격 6초 대기 없음) */
window.__appFeedSnapshot = async () => {
  try {
    const cached = JSON.parse(window.localStorage.getItem(FEED_CACHE_KEY) || 'null');
    if (isFeed(cached)) return cached;
  } catch { /* 무시 */ }
  try {
    const res = await webFetch('./data/feed.json');
    const bundled = await res.json();
    return isFeed(bundled) ? bundled : null;
  } catch {
    return null;
  }
};

/* v1.6.0 — Capacitor Haptics 브리지: selection(칩·탭) · impact(버튼) · success(저장·완료) · 35ms 연타 쓰로틀 · reduced-motion 존중
   웹 미리보기에서는 navigator.vibrate 로 폴백합니다. */
const HAPTIC_THROTTLE_MS = 35;
let lastHapticAt = -Infinity;
window.__appHaptic = (kind = 'impact') => {
  try {
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return false;
    const now = performance.now();
    if (now >= lastHapticAt && now - lastHapticAt < HAPTIC_THROTTLE_MS) return false;
    lastHapticAt = now;
    if (!Capacitor.isNativePlatform()) {
      const pattern = kind === 'success' ? [12, 30, 16] : kind === 'selection' ? 8 : 10;
      try { navigator.vibrate?.(pattern); } catch { /* 미지원 무시 */ }
      return true;
    }
    if (kind === 'selection') Haptics.selectionChanged().catch(() => {});
    else if (kind === 'success') Haptics.notification({ type: NotificationType.Success }).catch(() => {});
    else if (kind === 'warning') Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
    else if (platform === 'android') Haptics.vibrate({ duration: 12 }).catch(() => Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}));
    else Haptics.impact({ style: ImpactStyle.Light }).catch(() => Haptics.vibrate({ duration: 12 }).catch(() => {}));
    return true;
  } catch {
    return false;
  }
};

/* v1.7.4 — Capacitor Share 브리지: app.js 의 shareProduct 가 window.__appShare 를 먼저 부른다.
   iOS·Android 모두 시스템 공유 시트를 연다(Android WebView 는 navigator.share 미지원).
   웹 미리보기·미지원 환경에서는 false 를 돌려 app.js 가 Web Share API → 클립보드 순서로 넘어가게 한다. */
window.__appShare = async ({ title = '오늘의쇼핑', text = '', url = '', dialogTitle = '오늘의쇼핑 공유' } = {}) => {
  try {
    if (!Capacitor.isNativePlatform()) {
      if (navigator.share) { await navigator.share({ title, text, url }); return true; }
      return false;
    }
    await Share.share({ title, text, url, dialogTitle });
    return true;
  } catch (err) {
    if (err && (err.name === 'AbortError' || /cancel/i.test(String(err.message || '')))) return true; // 사용자가 닫음 — 클립보드 폴백 안 함
    console.warn('[오늘의쇼핑] 공유 실패', err);
    return false;
  }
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

/* ───────── v1.7 교차 프로모(오늘의탑) — 앱에서는 iOS 만 App Store 상품 페이지로 ─────────
   · iOS: href 를 apps.apple.com 상품 페이지로 바꾸고, 탭하면 window.open('_blank') →
     Capacitor iOS 가 UIApplication.shared.open 으로 넘겨 시스템이 App Store 앱(「열기/받기」)을 바로 연다
   · Android: 오늘의탑 Android 버전은 아직 스토어 출시 전이라 웹으로 연다 (openLink)
   · 웹: href 그대로 (oneultop.vercel.app · ?utm_source=oneulshopping&utm_medium=cross_ribbon) */
const CROSS_STORE_URL = 'https://apps.apple.com/kr/app/id6851751349';
function initCrossRibbon() {
  if (platform !== 'ios') return;
  const ribbon = document.getElementById('crossRibbon');
  if (ribbon) ribbon.href = CROSS_STORE_URL;
}
function openCrossLink(href) {
  if (platform === 'ios') {
    try {
      window.open(href, '_blank'); // Capacitor iOS: createWebViewWith → UIApplication.shared.open → App Store 앱
      return;
    } catch (err) { console.warn('[오늘의쇼핑] App Store 열기 실패, 링크로 폴백', err); }
  }
  openLink(href);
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
  /* v1.7.2 — 앱스토어 리뷰(쓰기 화면) 직행: iOS 앱에서는 시스템이 App Store 앱을 연다 */
  const review = target.closest('a[data-review-link]');
  if (review) {
    e.preventDefault();
    const url = review.href || 'https://apps.apple.com/kr/app/id6851916770?action=write-review';
    try {
      window.open(url, '_blank');
    } catch (err) {
      console.warn('[오늘의쇼핑] App Store 리뷰 열기 실패', err);
      window.location.href = url;
    }
    return;
  }
  const cross = target.closest('a[data-cross-link]');
  if (cross) {
    e.preventDefault();
    openCrossLink(cross.href);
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

/* Android 뒤로가기: 열린 시트 → 빠른 비교 트레이/활성 필터 → 다른 탭 → 랭킹 탭 → 앱 내리기 (iOS 에서는 쓰이지 않음)
   v1.6.0 — 웹의 window.__appBack() 이 한 단계라도 처리하면 true 를 돌려주므로 그때는 앱을 내리지 않는다.
   닫힘 애니메이션(260ms) 중 연타로 앱이 내려가지 않도록 320ms 중복 호출 플래그를 둔다. */
let backLockUntil = 0;
function handleBack() {
  const now = performance.now();
  if (now < backLockUntil) return;
  let handled = false;
  try { handled = typeof window.__appBack === 'function' && window.__appBack() === true; } catch (err) { console.warn('[오늘의쇼핑] 뒤로가기 처리 실패', err); }
  if (handled) { backLockUntil = now + 320; return; }
  const home = document.querySelector('.tab[data-tab="rank"]');
  if (home && !home.classList.contains('is-active')) home.click();
  else App.minimizeApp();
}

document.addEventListener('DOMContentLoaded', () => {
  initCrossRibbon();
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
