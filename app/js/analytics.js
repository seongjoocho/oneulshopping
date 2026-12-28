/* ============================================================
   오늘의쇼핑 v1.6.1 — 실시간 방문·클릭 분석기 (무료 · 경량 · 에러 0 · no-op 안전)
   ------------------------------------------------------------
   · GA4 (2026-12-28 활성화 · 측정 ID 'G-8LJZ5KRG9P' · 웹 스트림 1개):
       - ANALYTICS_CONFIG.ga4 에 측정 ID('G-XXXXXXXXXX')를 1줄 넣으면 즉시 켜진다. 비어 있으면 비활성 · 요청 0.
       - 웹(oneulshopping-app.vercel.app)과 앱 웹뷰(Capacitor iOS/Android)에서 같은 gtag.js 를 로드하고, 모든 이벤트에
         platform('web'|'ios'|'android') 파라미터를 붙여 한 스트림에서 구분 집계한다.
   · Vercel Web Analytics: 설정 vercel 은 기본 false(끔 · 요청 0 · 현재 유지 · /_vercel/insights 요청 없음).
         나중에 Vercel 대시보드 → 프로젝트 → Analytics 에서 Enable 한 뒤(그 다음 배포부터 스크립트 200) vercel:'auto' 로 바꾸면 *.vercel.app 웹 도메인에서만 로드한다.
         ※ Enable 전에 스크립트를 넣으면 콘솔에 404 가 찍으므로 미리 태그를 넣지 않는다.
   · 이벤트 이름(모두 익명 · 개인 식별 정보(PII) 전송 금지):
       pageview(page_view) · platform · mall_click · cat_click · brand_click · product_click ·
       sort_click · quick_click · tab_click · save_click · share_click · theme_click
       - GA4: gtag('event', 이름, { ...파라미터, platform })
       - Vercel: va('event', { name, data: { ...파라미터, platform } })  (Vercel 커스텀 이벤트는 Pro 이상 플랜에서 집계)
   · 어떤 실패(스크립트 차단·미지원 브라우저)에도 예외를 밖으로 내보내지 않는다.
   ============================================================ */

/* ── 설정 슬롯 ───────────────────────────────────────────────────────────────
   ga4      : 비어 있으면 비활성(no-op). 예) 'G-XXXXXXXXXX'
   vercel   : false = 끔(현재 · 요청 0) · 'auto' = *.vercel.app 웹 도메인에서만 · true = 모든 웹 도메인
              (Vercel 대시보드 Analytics 에서 Enable → 배포 후 'auto' 로 바꾸면 즉시 작동)
   ---------------------------------------------------------------------------- */
export const ANALYTICS_CONFIG = {
  ga4: 'G-8LJZ5KRG9P',
  vercel: false,
};

const VERCEL_SCRIPT_SRC = '/_vercel/insights/script.js';
const GA4_SCRIPT_ORIGIN = 'https://www.googletagmanager.com';
const EVENT_LOG_MAX = 30;
const EVENT_NAMES = ['pageview', 'platform', 'mall_click', 'cat_click', 'brand_click', 'product_click', 'sort_click', 'quick_click', 'tab_click', 'save_click', 'share_click', 'theme_click'];

const state = {
  inited: false,
  platform: 'web',
  providers: { vercel: false, ga4: false },
  counts: Object.fromEntries(EVENT_NAMES.map((n) => [n, 0])),
  log: [],
};

/** 지금 앱이 도는 플랫폼 — 'web' | 'ios' | 'android' */
export function getPlatform() {
  try {
    if (typeof document === 'undefined') return 'web';
    const cap = typeof window !== 'undefined' ? window.Capacitor : null;
    const p = typeof cap?.getPlatform === 'function' ? cap.getPlatform() : null;
    if (p === 'ios' || p === 'android') return p;
    if (document.documentElement?.classList?.contains('os-app')) {
      const ua = String(navigator?.userAgent || '');
      if (/android/i.test(ua)) return 'android';
      if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
    }
  } catch { /* 무시 */ }
  return 'web';
}

function isVercelHost() {
  try {
    const h = String(location.hostname || '').toLowerCase();
    return h === 'vercel.app' || h.endsWith('.vercel.app');
  } catch { return false; }
}

function isValidGa4Id(id) {
  return /^G-[A-Z0-9]{4,20}$/i.test(String(id || '').trim());
}

function pushLog(name, data) {
  try {
    state.log.push({ name, data, at: Date.now() });
    if (state.log.length > EVENT_LOG_MAX) state.log.shift();
  } catch { /* 무시 */ }
}

/** 이벤트 파라미터 정리 — 문자열은 120자로 자르고, 숫자·불리언만 통과. 이름·연락처·URL 류 키와 값은 버린다(PII 금지) */
function sanitize(params) {
  const out = {};
  if (!params || typeof params !== 'object') return out;
  for (const [k, v] of Object.entries(params)) {
    if (v == null) continue;
    if (/^(name|fullname|email|phone|tel|address|addr|url|href|query|ip)$/i.test(k)) continue;
    if (typeof v === 'string') {
      const s = v.slice(0, 120);
      if (/@|https?:\/\//i.test(s) || /\d{3}[-.\s]?\d{3,4}[-.\s]?\d{4}/.test(s)) continue;
      out[k] = s;
    } else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
  }
  return out;
}

function sendVercel(name, data) {
  try {
    if (!state.providers.vercel) return;
    if (typeof window.va === 'function') window.va('event', { name, data });
  } catch { /* 무시 */ }
}

function sendGa4(name, data) {
  try {
    if (!state.providers.ga4) return;
    if (typeof window.gtag === 'function') window.gtag('event', name, data);
  } catch { /* 무시 */ }
}

function emit(kind, name, params, { gaName = name } = {}) {
  try {
    const data = { ...sanitize(params), platform: state.platform };
    if (kind in state.counts) state.counts[kind] += 1;
    pushLog(name, data);
    sendVercel(name, data);
    sendGa4(gaName, data);
  } catch { /* 어떤 경우에도 밖으로 내보내지 않는다 */ }
}

/* ── 이벤트 래퍼 ─────────────────────────────────────────────────────────── */

/** 화면 보기 — 앱 시작 시 1회 (GA4 표준 page_view) */
export function trackPageview(params = {}) {
  emit('pageview', 'pageview', params, { gaName: 'page_view' });
}

/** 플랫폼 표시 — web / ios / android 구분 (세션 시작 때 1회) */
export function trackPlatform(extra = {}) {
  emit('platform', 'platform', extra);
}

/** 쇼핑몰 필터 클릭 — mall: 쇼핑몰 id('all' 포함) · via: 'sheet' | 'reset' · on: 선택됨 */
export function trackMallClick(mall, extra = {}) {
  emit('mall_click', 'mall_click', { mall: String(mall || 'all'), ...extra });
}

/** 카테고리 칩·소분류·시트 클릭 — via: 'chip' | 'all_chip' | 'subchip' | 'sheet' | 'swipe' */
export function trackCatClick(macro, sub = '', type = '', extra = {}) {
  emit('cat_click', 'cat_click', {
    macro: String(macro || 'all'),
    sub: String(sub || ''),
    type: String(type || ''),
    ...extra,
  });
}

/** 브랜드 필터 클릭 — brand: 정규화 브랜드 키 · via: 'chip' | 'sheet' · on: 선택됨 */
export function trackBrandClick(brand, extra = {}) {
  emit('brand_click', 'brand_click', { brand: String(brand || ''), ...extra });
}

/** 상품 카드 클릭(원문 열기·비교 시트) — 상품명·URL 없이 몰·분류·교차 여부만 */
export function trackProductClick(item, extra = {}) {
  const it = item || {};
  emit('product_click', 'product_click', {
    site: String(it.site || ''),
    macro: String(it._macro || ''),
    sub: String(it._sub || ''),
    cat: String(it.category || ''),
    cross: Number.isFinite(Number(it.crossCount)) ? Number(it.crossCount) : 1,
    ...extra,
  });
}

/** 정렬 탭 클릭 — sort: 'score' | 'popular' | 'discount' | 'rising' */
export function trackSortClick(sort, extra = {}) {
  emit('sort_click', 'sort_click', { sort: String(sort || 'score'), ...extra });
}

/** 빠른 필터 클릭 — filter: 'hot' | 'cross' · on: 켜짐/꺼짐 */
export function trackQuickClick(filter, on, extra = {}) {
  emit('quick_click', 'quick_click', { filter: String(filter || ''), on: !!on, ...extra });
}

/** 하단 독 탭 클릭 — tab: 'rank' | 'category' | 'saved' | 'settings' */
export function trackTabClick(tab, extra = {}) {
  emit('tab_click', 'tab_click', { tab: String(tab || ''), ...extra });
}

/** 저장(북마크) 클릭 — on: 저장/해제 */
export function trackSaveClick(item, on, extra = {}) {
  const it = item || {};
  emit('save_click', 'save_click', { site: String(it.site || ''), on: !!on, ...extra });
}

/** 공유 클릭 */
export function trackShareClick(item, extra = {}) {
  const it = item || {};
  emit('share_click', 'share_click', { site: String(it.site || ''), ...extra });
}

/** 화면 모드 클릭 — theme: 'system' | 'light' | 'dark' */
export function trackThemeClick(theme, extra = {}) {
  emit('theme_click', 'theme_click', { theme: String(theme || 'system'), ...extra });
}

/* ── 초기화 ─────────────────────────────────────────────────────────────── */

/** Vercel Web Analytics 스크립트 로드 — 대시보드에서 Enable 한 뒤(그 다음 배포부터 200) vercel:'auto'|true 로 켠다 */
function loadVercelScript() {
  try {
    if (typeof document === 'undefined') return false;
    // 큐 스텁: 스크립트가 로드되기 전에 보낸 이벤트를 window.vaq 에 쌓아 둔다 (Vercel 공식 스니펫)
    if (typeof window.va !== 'function') {
      window.va = function va() {
        (window.vaq = window.vaq || []).push(arguments);
      };
    }
    if (document.querySelector(`script[src*="${VERCEL_SCRIPT_SRC}"]`)) return true;
    const s = document.createElement('script');
    s.defer = true;
    s.src = VERCEL_SCRIPT_SRC;
    s.dataset.sdkn = '@oneulshopping/web';
    s.onerror = () => { state.providers.vercel = false; };   // 대시보드에서 아직 안 켰거나 차단된 경우 조용히 끔
    document.head.appendChild(s);
    return true;
  } catch { return false; }
}

function loadGa4Script(id) {
  try {
    if (typeof document === 'undefined') return false;
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag() { window.dataLayer.push(arguments); };
    }
    window.gtag('js', new Date());
    window.gtag('config', id, { send_page_view: false });   // 첫 화면 page_view 는 trackPageview 가 직접 보낸다
    if (document.querySelector(`script[src^="${GA4_SCRIPT_ORIGIN}/gtag/js"]`)) return true;
    const s = document.createElement('script');
    s.async = true;
    s.src = `${GA4_SCRIPT_ORIGIN}/gtag/js?id=${encodeURIComponent(id)}`;
    s.onerror = () => { state.providers.ga4 = false; };
    document.head.appendChild(s);
    return true;
  } catch { return false; }
}

/** 앱 시작 때 1회 호출 — 설정이 비어 있으면 아무 요청도 보내지 않는다(no-op) */
export function initAnalytics(config = ANALYTICS_CONFIG) {
  try {
    if (state.inited) return api;
    state.inited = true;
    state.platform = getPlatform();

    const web = state.platform === 'web';
    const wantVercel = web && (config.vercel === true || (config.vercel === 'auto' && isVercelHost()));
    if (wantVercel) state.providers.vercel = loadVercelScript();   // 기본 false → 요청 0

    // GA4 는 웹·앱 웹뷰 모두에서 로드 — 이벤트마다 platform('web'|'ios'|'android') 파라미터로 구분한다
    const gaId = String(config.ga4 || '').trim();
    if (isValidGa4Id(gaId)) state.providers.ga4 = loadGa4Script(gaId);

    try {
      window.__oshoAnalytics = api;
    } catch { /* 무시 */ }
    trackPlatform();
    trackPageview();
    return api;
  } catch {
    return api;
  }
}

export function getAnalyticsState() {
  return {
    inited: state.inited,
    platform: state.platform,
    providers: { ...state.providers },
    counts: { ...state.counts },
    log: state.log.slice(),
  };
}

/** 내부 테스트용 — 설정을 바꿔 다시 초기화할 수 있게 상태만 비운다 */
export function resetAnalyticsForTest() {
  state.inited = false;
  state.providers = { vercel: false, ga4: false };
  state.counts = Object.fromEntries(EVENT_NAMES.map((n) => [n, 0]));
  state.log = [];
}

const api = {
  config: ANALYTICS_CONFIG,
  init: initAnalytics,
  getPlatform,
  getState: getAnalyticsState,
  trackPageview,
  trackPlatform,
  trackMallClick,
  trackCatClick,
  trackBrandClick,
  trackProductClick,
  trackSortClick,
  trackQuickClick,
  trackTabClick,
  trackSaveClick,
  trackShareClick,
  trackThemeClick,
};
