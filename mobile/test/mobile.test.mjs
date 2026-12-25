import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TEST_ADS, loadConfig, resolveConfig } from '../scripts/config.mjs';
import { FEED_CACHE_KEY, createFeedLoader, isFeedUrl } from '../src/feed.js';

/* 오늘의쇼핑 feed.json 은 { cols, products: [[...]], generatedAtMs } 열 기반 형식입니다. */
const feed = (updatedAt) => ({ generatedAtMs: Date.parse(updatedAt), products: [['a']] });
const OLD = feed('2026-01-01T00:00:00Z');
const NEW = feed('2026-01-02T00:00:00Z');

function setup({ remote, bundled = OLD, cached }) {
  const store = new Map(cached ? [[FEED_CACHE_KEY, JSON.stringify(cached)]] : []);
  const state = { remote, offline: null };
  const load = createFeedLoader({
    getRemote: async () => { if (!state.remote) throw new Error('offline'); return state.remote; },
    getBundled: async () => { if (!bundled) throw new Error('none'); return bundled; },
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    onOffline: (v) => { state.offline = v; },
  });
  return { load, state, store };
}

test('온라인: 원격 피드를 쓰고 캐시에 저장', async () => {
  const { load, state, store } = setup({ remote: NEW });
  assert.deepEqual(await load(), NEW);
  assert.equal(state.offline, false);
  assert.deepEqual(JSON.parse(store.get(FEED_CACHE_KEY)), NEW);
});

test('첫 실행 오프라인: 캐시와 번들 중 더 최신 것을 사용', async () => {
  assert.deepEqual(await setup({ cached: NEW, bundled: OLD }).load(), NEW);
  assert.deepEqual(await setup({ cached: OLD, bundled: NEW }).load(), NEW);
  assert.deepEqual(await setup({ bundled: OLD }).load(), OLD);
  assert.deepEqual(await setup({ cached: OLD, bundled: null }).load(), OLD);
});

test('이미 표시된 뒤 새로고침 실패는 오류로 알리고, 복구되면 다시 정상', async () => {
  const { load, state } = setup({ remote: OLD });
  await load();
  state.remote = null;
  await assert.rejects(load);
  assert.equal(state.offline, true);
  state.remote = NEW;
  assert.deepEqual(await load(), NEW);
  assert.equal(state.offline, false);
});

test('빈 원격 피드는 폴백 처리', async () => {
  assert.deepEqual(await setup({ remote: { products: [] } }).load(), OLD);
});

test('피드 주소만 가로챔', () => {
  assert.ok(isFeedUrl('./data/feed.json?t=1'));
  assert.ok(isFeedUrl('https://oneulshopping-app.vercel.app/data/feed.json?t=123'));
  assert.ok(!isFeedUrl('./manifest.json'));
  assert.ok(!isFeedUrl('https://oneulshopping-app.vercel.app/'));
});

test('현재 app.config.json 은 유효함 (iOS 실제 ID · Android 보류)', () => {
  const cfg = resolveConfig(loadConfig());
  assert.equal(cfg.useTestAds, false);
  assert.equal(cfg.ads.ios.appId, 'ca-app-pub-6790577552144462~3677375067');
  assert.equal(cfg.ads.ios.bannerId, 'ca-app-pub-6790577552144462/7118247425');
  assert.equal(cfg.ads.ios.nativeId, 'ca-app-pub-6790577552144462/9915480352');
  assert.equal(cfg.ads.android, null);
  assert.deepEqual(cfg.pending, ['android']);
});

test('테스트 광고 모드는 Google 데모 ID 사용', () => {
  const raw = loadConfig();
  raw.admob.useTestAds = true;
  const cfg = resolveConfig(raw);
  assert.deepEqual(cfg.ads, TEST_ADS);
  assert.deepEqual(cfg.pending, []);
});

test('실제 광고 모드: 통째로 빈 플랫폼은 보류(pending)로 두고, 부분 입력·테스트 ID·형식 오류는 거부', () => {
  const raw = loadConfig();
  const ids = { appId: 'ca-app-pub-1234567890123456~1234567890', bannerId: 'ca-app-pub-1234567890123456/1234567890', nativeId: 'ca-app-pub-1234567890123456/1234567891' };

  // 한쪽 플랫폼만 완전히 비면 오류가 아니라 보류
  raw.admob = { useTestAds: false, android: ids, ios: {} };
  const one = resolveConfig(raw);
  assert.deepEqual(one.ads, { android: ids, ios: null });
  assert.deepEqual(one.pending, ['ios']);

  // 둘 다 비어 있어도 보류 2개로 통과
  raw.admob = { useTestAds: false, android: {}, ios: {} };
  assert.deepEqual(resolveConfig(raw).pending, ['android', 'ios']);

  // 일부만 입력한 플랫폼은 오류
  raw.admob = { useTestAds: false, android: { appId: ids.appId }, ios: {} };
  assert.throws(() => resolveConfig(raw), /android\.bannerId[\s\S]*android\.nativeId/);

  // 테스트 ID 가 실제 모드에 남아 있으면 오류
  raw.admob = { useTestAds: false, android: TEST_ADS.android, ios: {} };
  assert.throws(() => resolveConfig(raw), /android\.appId[\s\S]*테스트 ID/);

  // 둘 다 올바른 실제 ID 면 pending 없음
  raw.admob = { useTestAds: false, android: ids, ios: ids };
  const both = resolveConfig(raw);
  assert.deepEqual(both.ads, { android: ids, ios: ids });
  assert.deepEqual(both.pending, []);
});
