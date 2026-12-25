# 오늘의쇼핑 모바일 앱 (Capacitor 8 · iOS)

`app/` 원본을 수정하지 않고 `mobile/www/`로 복사한 뒤, 앱 전용 기능(`src/`)만 주입해 iOS 앱으로 묶습니다.
최신 상품 목록은 `https://oneulshopping-app.vercel.app/data/feed.json`에서 받고, 실패하면 마지막으로 받은 목록이나 앱에 포함된 목록을 표시합니다.

Capacitor 9는 iOS 16 이상을 요구하므로, iOS 15를 지원하는 8 버전을 사용합니다.
이번 패키지는 **iOS 전용**입니다(Android AdMob ID 는 아직 미발급 → `app.config.json` 의 `admob.android` 가 비어 있으면 보류로 동작).

## 명령

Node 22 이상이 필요합니다. iOS 빌드에는 Mac과 Xcode 26 이상이 필요합니다.

```bash
cd mobile
npm ci
npm run sync:ios        # app/ 복사 + 브리지 주입 + iOS 프로젝트 반영 (cap sync ios)
npm run open:ios        # Xcode 열기 (Mac)
npm test
npm run check:release   # 테스트 광고 ID·미입력 이메일이 남아 있으면 실패
```

`app/`이나 `app.config.json`을 바꾼 뒤에는 항상 `npm run sync:ios`를 다시 실행합니다.
`app/`의 화면 코드 변경은 앱에 자동 반영되지 않으므로 새 버전을 스토어에 올려야 합니다. 상품 목록은 앱 업데이트 없이 갱신됩니다.

## 설정: `app.config.json` 한 곳

| 항목 | 값 / 설명 |
|---|---|
| `appId` / `appName` | `com.oneulshopping.app` / `오늘의쇼핑` (capacitor.config.json 과 같은 값 — 참고용) |
| `version.name` / `version.build` | `1.0.0` / `1` — 새로 올릴 때마다 `build`를 1씩 올립니다. |
| `siteUrl` | `https://oneulshopping-app.vercel.app` (끝에 `/` 없음) |
| `linkMode` | `inapp` = 인앱 브라우저(SFSafariViewController), `external` = 기기 기본 브라우저 |
| `admob.useTestAds` | `false` (실제 ID) |
| `admob.ios` | 앱 ID `ca-app-pub-6790577552144462~3677375067` · 배너 `/7118247425` · 네이티브 `/9915480352` |
| `admob.android` | `{}` (미발급 → 보류. 발급되면 같은 형식으로 입력) |

### 광고 동작 (`src/ads.js` · `src/native.js`)

- 앱 시작 시 UMP 동의 정보 확인 → iOS ATT(추적 허용) 요청 → 하단 **배너**(플로팅 독 바로 위) + 피드 5위 다음 **네이티브**(소형 템플릿) 광고.
- **동의 정보를 확인하지 못하면 실제 광고를 요청하지 않습니다.**
- `NSUserTrackingUsageDescription` · `GADApplicationIdentifier` · `SKAdNetworkItems`(50개) 는 `ios/App/App/Info.plist` 에 들어 있습니다.
- 화면 모드가 다크면 상태줄(SystemBars) 아이콘과 광고 카드 색을 다크로 맞춥니다(광고 카드 색은 광고를 처음 불러올 때의 테마로 고정).
- `app/app-ads.txt` (`google.com, pub-6790577552144462, DIRECT, f08c47fec0942fa0`) 가 `www/app-ads.txt` 로 함께 복사되고, Vercel 이 `https://oneulshopping-app.vercel.app/app-ads.txt` 로 제공합니다.

출시 전 개발 중에는 실제 광고를 직접 누르지 않습니다. 무효 트래픽으로 계정이 제한될 수 있습니다.

## iOS 올리기

### 1) GitHub Actions 로 업로드 (권장 · `downloads/oneulshopping-ios-release.yml`)

`.github/workflows/ios-release.yml` 로 저장소에 한 번 추가한 뒤, Actions → "오늘의쇼핑 iOS App Store 업로드" → Run workflow 를 누르면
GitHub Secrets(`ASC_ISSUER_ID`, `ASC_KEY_ID`, `ASC_KEY_P8`, `APPLE_TEAM_ID` — 오늘의탑과 같은 값)로 자동 서명 `.ipa` 를 만들어 App Store Connect 로 업로드합니다.
(Pickle GitHub 연결은 workflows 파일을 쓸 수 없어 이 파일은 저장소에 직접 커밋하지 않았습니다 — GitHub 웹에서 1회 추가.)

### 2) Xcode 로 직접 올리기

Xcode에서 App 타깃 → Signing & Capabilities → Team 선택 → Product → Archive → Distribute App.

## CI

비공개 저장소에서 macOS 러너를 쓰면 Linux보다 Actions 사용 시간이 빠르게 소진됩니다. 업로드는 필요할 때만 수동 실행합니다.

## 알려진 제한

- 네이티브 광고는 웹 화면 위에 겹쳐 그려지므로 빠르게 스크롤하면 위치가 약간 늦게 따라올 수 있습니다.
- iOS에서는 네이티브 광고 위에서 시작한 스크롤 동작이 목록에 전달되지 않을 수 있습니다.
