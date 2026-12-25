/* ============================================================
   app/ (원본, 읽기 전용) → mobile/www/ 로 복사하고 앱 전용 브리지를 주입합니다.
   app.config.json 의 버전·AdMob 앱 ID 를 네이티브 프로젝트에도 반영합니다.
   ============================================================ */
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { MOBILE_DIR, loadConfig, resolveConfig } from './config.mjs';

const APP_DIR = join(MOBILE_DIR, '..', 'app');
const WWW_DIR = join(MOBILE_DIR, 'www');
const cfg = resolveConfig(loadConfig());

/* 파일 안의 패턴을 바꿉니다. 하나도 못 찾으면 조용히 넘어가지 않고 실패시킵니다. */
function patch(file, replacements) {
  const before = readFileSync(file, 'utf8');
  let after = before;
  for (const [re, to] of replacements) {
    if (after.search(re) === -1) throw new Error(`${file}: ${re} 를 찾지 못했습니다.`);
    after = after.replace(re, to);
  }
  if (after !== before) writeFileSync(file, after);
}

/* 1) 웹 자산 복사 (data/feed.json 은 첫 실행 오프라인 폴백으로 함께 들어갑니다 · app-ads.txt 도 함께 배포) */
rmSync(WWW_DIR, { recursive: true, force: true });
cpSync(APP_DIR, WWW_DIR, { recursive: true });

/* 2) 브리지 번들 */
await build({
  entryPoints: [join(MOBILE_DIR, 'src', 'native.js')],
  outfile: join(WWW_DIR, 'native', 'native.js'),
  bundle: true,
  format: 'iife',
  target: ['es2020', 'safari15'],
  minify: true,
  define: {
    __APP_CONFIG__: JSON.stringify({ siteUrl: cfg.siteUrl, linkMode: cfg.linkMode, useTestAds: cfg.useTestAds, ads: cfg.ads }),
  },
});
cpSync(join(MOBILE_DIR, 'src', 'native.css'), join(WWW_DIR, 'native', 'native.css'));

/* 3) index.html 주입 — app.js(module)보다 먼저 실행되도록 <head> 끝에 일반 스크립트로 넣습니다 */
patch(join(WWW_DIR, 'index.html'), [
  [/<\/head>/, '  <link rel="stylesheet" href="./native/native.css">\n  <script src="./native/native.js"></script>\n</head>'],
]);

/* 4) 네이티브 프로젝트 반영 (Android 버전은 app/build.gradle 이 app.config.json 을 직접 읽고,
      Admob 앱 ID 는 아래 admob.xml 을 갱신합니다)
   ID 가 비어 있는 보류 플랫폼(ads[platform] === null)은 기존 값을 건드리지 않습니다.
   (Android 보류 중에는 admob.xml 의 Google 테스트 앱 ID PLACEHOLDER 가 그대로 남습니다) */
const androidIds = join(MOBILE_DIR, 'android', 'app', 'src', 'main', 'res', 'values', 'admob.xml');
if (existsSync(androidIds) && cfg.ads.android) {
  patch(androidIds, [[/(name="admob_app_id"[^>]*>)[^<]*/, `$1${cfg.ads.android.appId}`]]);
}
const plist = join(MOBILE_DIR, 'ios', 'App', 'App', 'Info.plist');
if (existsSync(plist)) {
  if (cfg.ads.ios) {
    patch(plist, [[/(<key>GADApplicationIdentifier<\/key>\s*<string>)[^<]*/, `$1${cfg.ads.ios.appId}`]]);
  }
  patch(join(MOBILE_DIR, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj'), [
    [/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${cfg.version.name};`],
    [/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${cfg.version.build};`],
  ]);
}

const adMode = cfg.useTestAds ? 'Google 테스트 ID' : `실제 ID${cfg.pending.length ? ` · ${cfg.pending.map((p) => (p === 'ios' ? 'iOS' : 'Android')).join('·')} 미입력(보류)` : ''}`;
console.log(`www 생성 완료 · v${cfg.version.name} (${cfg.version.build}) · 광고: ${adMode}`);
