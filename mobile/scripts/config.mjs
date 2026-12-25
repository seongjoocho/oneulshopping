/* app.config.json 을 읽어 검증하고, 플랫폼별 실제 사용 값으로 풀어 줍니다. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MOBILE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

/* Google 공식 데모 ID — https://developers.google.com/admob/android/test-ads , /ios/test-ads */
const TEST_PUBLISHER = '3940256099942544';
export const TEST_ADS = {
  android: {
    appId: 'ca-app-pub-3940256099942544~3347511713',
    bannerId: 'ca-app-pub-3940256099942544/9214589741',
    nativeId: 'ca-app-pub-3940256099942544/2247696110',
  },
  ios: {
    appId: 'ca-app-pub-3940256099942544~1458002511',
    bannerId: 'ca-app-pub-3940256099942544/2435281174',
    nativeId: 'ca-app-pub-3940256099942544/3986624511',
  },
};

const ID_KEYS = [['appId', '~'], ['bannerId', '/'], ['nativeId', '/']];

export function loadConfig(file = join(MOBILE_DIR, 'app.config.json')) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

export function resolveConfig(raw) {
  const errors = [];
  const { version, siteUrl, linkMode, admob } = raw;

  if (!/^\d+\.\d+\.\d+$/.test(version?.name ?? '')) errors.push('version.name 은 1.0.0 형식이어야 합니다.');
  if (!Number.isInteger(version?.build) || version.build < 1) errors.push('version.build 는 1 이상의 정수여야 합니다.');
  if (!/^https:\/\/[^/]+$/.test(siteUrl ?? '')) errors.push('siteUrl 은 https:// 로 시작하고 끝에 / 가 없어야 합니다.');
  if (!['inapp', 'external'].includes(linkMode)) errors.push('linkMode 는 "inapp" 또는 "external" 이어야 합니다.');
  if (typeof admob?.useTestAds !== 'boolean') errors.push('admob.useTestAds 는 true 또는 false 여야 합니다.');

  const ads = {};
  /* 실제 광고 모드에서 한 플랫폼의 세 ID 가 모두 비어 있으면 "아직 그 플랫폼 앱을 등록하지 않음(보류)"으로 본다.
     (예: Android 만 출시 준비 완료 · iOS 는 추후 등록) 보류 플랫폼은 ads[platform] = null 로 두고 pending 에 기록한다.
     하나라도 입력했는데 비었거나 형식이 틀리면 오류다. */
  const pending = [];
  for (const platform of ['android', 'ios']) {
    if (admob?.useTestAds !== false) {
      ads[platform] = TEST_ADS[platform];
      continue;
    }
    const ids = admob[platform] ?? {};
    if (ID_KEYS.every(([key]) => !String(ids[key] ?? '').trim())) {
      ads[platform] = null;
      pending.push(platform);
      continue;
    }
    for (const [key, sep] of ID_KEYS) {
      const id = ids[key] ?? '';
      if (!new RegExp(`^ca-app-pub-\\d{16}${sep}\\d{10}$`).test(id)) {
        errors.push(`admob.${platform}.${key} 형식이 올바르지 않습니다 (ca-app-pub-숫자16자리${sep}숫자10자리).`);
      } else if (id.includes(TEST_PUBLISHER)) {
        errors.push(`admob.${platform}.${key} 에 테스트 ID가 들어 있습니다.`);
      }
    }
    ads[platform] = ids;
  }

  if (errors.length) throw new Error(`app.config.json 오류:\n- ${errors.join('\n- ')}`);
  return { version, siteUrl, linkMode, useTestAds: admob.useTestAds, ads, pending };
}
