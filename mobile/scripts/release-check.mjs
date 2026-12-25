/* 스토어 제출 직전에 실행: 테스트 광고 ID 나 미입력 연락처가 남아 있으면 실패합니다.
   오늘의쇼핑은 이번 패키지가 iOS 전용이라 iOS AdMob ID 만 필수로 확인합니다. (Android 는 추후 발급 시 app.config.json 에 입력) */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MOBILE_DIR, loadConfig, resolveConfig } from './config.mjs';

const problems = [];
try {
  const cfg = resolveConfig(loadConfig());
  if (cfg.useTestAds) problems.push('app.config.json: admob.useTestAds 가 true 입니다 (실제 ID 입력 후 false 로 변경).');
  if (!cfg.ads.ios) {
    problems.push('app.config.json: admob.ios ID 가 모두 비어 있습니다 (iOS 앱 ID·배너·네이티브 광고 단위 발급 후 입력).');
  }
  if (cfg.pending.includes('android')) {
    console.log('참고: admob.android ID 는 아직 비어 있습니다 (Android 패키징 전까지 보류).');
  }
} catch (err) {
  problems.push(err.message);
}
for (const page of ['privacy.html', 'terms.html']) {
  if (readFileSync(join(MOBILE_DIR, '..', 'app', page), 'utf8').includes('[문의 이메일 입력]')) {
    problems.push(`app/${page}: [문의 이메일 입력] 을 실제 이메일로 바꿔 주세요.`);
  }
}
if (problems.length) {
  console.error(`출시 전 확인 필요:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('출시 점검 통과');
