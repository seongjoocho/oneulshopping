import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { MOBILE_DIR, TEST_ADS, loadConfig, resolveConfig } from '../scripts/config.mjs';
import { FEED_CACHE_KEY, RAW_FEED_URLS, createFeedLoader, fetchLatestFeed, isFeedUrl, pickLatestFeed } from '../src/feed.js';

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

test('앱(1.1.0)은 실시간 feed 브랜치 raw 를 먼저 읽는다', () => {
  assert.equal(RAW_FEED_URLS[0], 'https://raw.githubusercontent.com/seongjoocho/oneulshopping/feed/app/data/feed.json');
  assert.equal(RAW_FEED_URLS[1], 'https://raw.githubusercontent.com/seongjoocho/oneulshopping/main/app/data/feed.json');
});

test('feed·main raw 중 더 최신 피드를 고르고 깨진 응답은 버린다', async () => {
  const calls = [];
  const fetchJson = async (url) => {
    calls.push(url);
    if (url.startsWith(RAW_FEED_URLS[0])) return { products: [] };       // 형식 오류
    if (url.startsWith(RAW_FEED_URLS[1])) return NEW;
    throw new Error('HTTP 503');
  };
  assert.deepEqual(await fetchLatestFeed(fetchJson, { fallbackUrls: ['https://oneulshopping-app.vercel.app/data/feed.json'] }), NEW);
  assert.equal(calls.length, 2);
  assert.deepEqual(pickLatestFeed([OLD, NEW, { products: [] }]), NEW);
  assert.equal(pickLatestFeed([null, { products: [] }]), null);
});

test('feed raw 둘 다 실패하면 사이트 폴백 피드를 사용한다', async () => {
  const fetchJson = async (url) => {
    if (url.startsWith('https://oneulshopping-app.vercel.app/')) return NEW;
    throw new Error('offline');
  };
  assert.deepEqual(await fetchLatestFeed(fetchJson, { fallbackUrls: ['https://oneulshopping-app.vercel.app/data/feed.json'] }), NEW);
});

test('현재 app.config.json 은 유효함 (iOS · Android 모두 실제 ID)', () => {
  const cfg = resolveConfig(loadConfig());
  assert.equal(cfg.useTestAds, false);
  assert.equal(cfg.ads.ios.appId, 'ca-app-pub-6790577552144462~3677375067');
  assert.equal(cfg.ads.ios.bannerId, 'ca-app-pub-6790577552144462/7118247425');
  assert.equal(cfg.ads.ios.nativeId, 'ca-app-pub-6790577552144462/9915480352');
  assert.equal(cfg.ads.android.appId, 'ca-app-pub-6790577552144462~6590925975');
  assert.equal(cfg.ads.android.bannerId, 'ca-app-pub-6790577552144462/6169263300');
  assert.equal(cfg.ads.android.nativeId, 'ca-app-pub-6790577552144462/7510265130');
  assert.deepEqual(cfg.pending, []);
});

test('테스트 광고 모드는 Google 데모 ID 사용', () => {
  const raw = loadConfig();
  raw.admob.useTestAds = true;
  const cfg = resolveConfig(raw);
  assert.deepEqual(cfg.ads, TEST_ADS);
  assert.deepEqual(cfg.pending, []);
});

/* ── Android 패키징 (com.oneulshopping.app) ───────────────────── */
function androidFiles(dir = join(MOBILE_DIR, 'android'), out = []) {
  const skip = new Set(['build', '.gradle', 'node_modules', 'capacitor-cordova-android-plugins']);
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) androidFiles(p, out);
    else if (/\.(xml|gradle|properties|java|json|txt|md|example)$/.test(name) || name === '.gitignore') out.push(p);
  }
  return out;
}

test('Android 프로젝트: 패키지명·버전( app.config.json )·AdMob 메타데이터 연결', () => {
  const gradle = readFileSync(join(MOBILE_DIR, 'android', 'app', 'build.gradle'), 'utf8');
  assert.match(gradle, /namespace = "com\.oneulshopping\.app"/);
  assert.match(gradle, /applicationId "com\.oneulshopping\.app"/);
  assert.match(gradle, /appConfig\.version\.build/);
  assert.match(gradle, /appConfig\.version\.name/);
  assert.match(gradle, /keystore\.properties/);

  const manifest = readFileSync(join(MOBILE_DIR, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /com\.google\.android\.gms\.ads\.APPLICATION_ID/);
  assert.match(manifest, /@string\/admob_app_id/);
  assert.match(manifest, /android:usesCleartextTraffic="false"/);

  const strings = readFileSync(join(MOBILE_DIR, 'android', 'app', 'src', 'main', 'res', 'values', 'strings.xml'), 'utf8');
  assert.match(strings, /<string name="app_name">오늘의쇼핑<\/string>/);
  assert.match(strings, /<string name="package_name">com\.oneulshopping\.app<\/string>/);
});

test('Android AdMob 자리: 실제 Android 앱 ID 반영, Google 테스트 ID · iOS ID 가 Android 에 새어 나가지 않음', () => {
  const admobXml = readFileSync(join(MOBILE_DIR, 'android', 'app', 'src', 'main', 'res', 'values', 'admob.xml'), 'utf8');
  const cfg = resolveConfig(loadConfig());
  assert.ok(cfg.ads.android, 'admob.android 실제 ID 가 채워져 있어야 합니다');
  assert.ok(admobXml.includes(cfg.ads.android.appId), 'admob.xml 에 Android 실제 앱 ID 가 들어 있어야 합니다');
  assert.ok(!admobXml.includes(TEST_ADS.android.appId), 'admob.xml 에 Google 테스트 앱 ID 가 남아 있으면 안 됩니다');

  // Google 테스트 ID 와 iOS AdMob ID 3개는 Android 소스 어디에도 들어가면 안 된다
  const ios = loadConfig().admob.ios;
  for (const f of androidFiles()) {
    const text = readFileSync(f, 'utf8');
    for (const id of [ios.appId, ios.bannerId, ios.nativeId, TEST_ADS.android.appId, TEST_ADS.android.bannerId, TEST_ADS.android.nativeId]) {
      assert.ok(!text.includes(id), `${f} 에 들어가면 안 되는 AdMob ID 가 있습니다: ${id}`);
    }
  }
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
