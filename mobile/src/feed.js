/* 피드 로더: 실시간 feed 브랜치 raw → main raw → 사이트 미러 → 마지막으로 받은 캐시 → 앱에 포함된 feed.json 순서로 사용합니다.
   오늘의쇼핑 feed.json 은 열 기반 경량 형식({ cols, products: [[...]], generatedAtMs })입니다. */
export const FEED_CACHE_KEY = 'oneulshopping.native.feed.v1';

export const isFeedUrl = (url) => /(^|\/)data\/feed\.json(\?|$)/.test(String(url));

/* 1.1.0 — 웹과 앱 모두 실시간 피드(feed 브랜치 raw)를 우선 읽는다.
   수집기는 feed 브랜치에만 커밋하고, main 미러(3시간)와 Vercel 정적 피드는 폴백일 뿐이다. */
export const RAW_FEED_URLS = [
  'https://raw.githubusercontent.com/seongjoocho/oneulshopping/feed/app/data/feed.json',
  'https://raw.githubusercontent.com/seongjoocho/oneulshopping/main/app/data/feed.json',
];

/* 앱(app.js expandFeed)이 기대하는 모양: products 배열이 비어 있으면 안 됩니다. (열 기반·구버전 객체 배열 모두 products) */
export const isFeed = (d) => !!d && Array.isArray(d.products) && d.products.length > 0;
export const updatedAt = (d) => Number(d?.generatedAtMs) || Date.parse(d?.generatedAt) || 0;

/** 형식이 맞는 후보 중 갱신 시각이 가장 최신인 하나를 고릅니다. */
export function pickLatestFeed(candidates) {
  let best = null;
  for (const data of candidates) {
    if (!isFeed(data)) continue;
    if (!best || updatedAt(data) > updatedAt(best)) best = data;
  }
  return best;
}

/** feed raw·main raw 를 함께 받아 최신을 고르고, 둘 다 실패하면 폴백(사이트 미러)을 시도합니다. */
export async function fetchLatestFeed(fetchJson, { fallbackUrls = [], cacheBust = () => Date.now() } = {}) {
  const t = cacheBust();
  const settled = await Promise.allSettled(RAW_FEED_URLS.map((url) => fetchJson(`${url}?t=${t}`)));
  const best = pickLatestFeed(settled.map((r) => (r.status === 'fulfilled' ? r.value : null)));
  if (best) return best;
  for (const url of fallbackUrls) {
    try {
      const data = await fetchJson(url);
      if (isFeed(data)) return data;
    } catch { /* 다음 폴백 */ }
  }
  throw new Error('원격 feed.json 을 받지 못했습니다');
}

/**
 * @param getRemote  () => Promise<feed>   원격 피드
 * @param getBundled () => Promise<feed>   앱에 포함된 피드
 * @param storage    localStorage 호환 객체
 * @param onOffline  (boolean) => void     오프라인 표시 전환
 */
export function createFeedLoader({ getRemote, getBundled, storage, onOffline }) {
  let shown = false;

  const readCache = () => {
    try {
      const data = JSON.parse(storage.getItem(FEED_CACHE_KEY));
      return isFeed(data) ? data : null;
    } catch {
      return null;
    }
  };

  return async function load() {
    try {
      const data = await getRemote();
      if (!isFeed(data)) throw new Error('원격 feed.json 형식 오류');
      try { storage.setItem(FEED_CACHE_KEY, JSON.stringify(data)); } catch { /* 저장 공간 부족은 무시 */ }
      shown = true;
      onOffline(false);
      return data;
    } catch (err) {
      onOffline(true);
      // 이미 화면에 피드가 있으면 실패를 그대로 알려, 앱이 '불러오지 못했어요'를 띄우고 기존 목록을 유지하게 합니다.
      if (shown) throw err;
      const cached = readCache();
      const bundled = await getBundled().catch(() => null);
      const data = updatedAt(bundled) > updatedAt(cached) ? bundled : cached ?? bundled;
      if (!isFeed(data)) throw err;
      shown = true;
      return data;
    }
  };
}
