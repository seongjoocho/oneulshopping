# 오늘의쇼핑 모바일 앱 (Capacitor 8 · iOS / Android)

`app/` 원본을 수정하지 않고 `mobile/www/`로 복사한 뒤, 앱 전용 기능(`src/`)만 주입해 iOS · Android 앱으로 묶습니다.
최신 상품 목록은 실시간 `feed` 브랜치 raw(`https://raw.githubusercontent.com/seongjoocho/oneulshopping/feed/app/data/feed.json`)와 `main` raw 중 더 최신 것을 먼저 읽고(1.1.0), 둘 다 실패하면 `https://oneulshopping-app.vercel.app/data/feed.json` 미러를 시도합니다. 그래도 실패하면 마지막으로 받은 목록이나 앱에 포함된 목록을 표시합니다.

Capacitor 9는 iOS 16 이상을 요구하므로, iOS 15를 지원하는 8 버전을 사용합니다.
Android 패키지(`com.oneulshopping.app`)는 준비가 끝났고, **Android AdMob 실제 ID 3개가 반영**되어 있습니다.

## 명령

Node 22 이상이 필요합니다. iOS 빌드에는 Mac과 Xcode 26 이상, Android 빌드에는 Android Studio(JDK 21) 또는 GitHub Actions 가 필요합니다.

```bash
cd mobile
npm ci
npm run sync:ios        # app/ 복사 + 브리지 주입 + iOS 프로젝트 반영 (cap sync ios)
npm run sync:android    # app/ 복사 + 브리지 주입 + Android 프로젝트 반영 (cap sync android)
npm run open:ios        # Xcode 열기 (Mac)
npm run open:android    # Android Studio 열기
npm test
npm run check:release   # 테스트 광고 ID·미입력 ID·미입력 이메일이 남아 있으면 실패
```

`app/`이나 `app.config.json`을 바꾼 뒤에는 항상 `npm run sync:ios` / `npm run sync:android`를 다시 실행합니다.
`app/`의 화면 코드 변경은 앱에 자동 반영되지 않으므로 새 버전을 스토어에 올려야 합니다. 상품 목록은 앱 업데이트 없이 갱신됩니다.

## 설정: `app.config.json` 한 곳

| 항목 | 값 / 설명 |
|---|---|
| `appId` / `appName` | `com.oneulshopping.app` / `오늘의쇼핑` (capacitor.config.json 과 같은 값 — 참고용) |
| `version.name` / `version.build` | `1.1.0` / `2` — 새로 올릴 때마다 `build`를 1씩 올립니다. (1.0.0 / 1 은 스토어 심사 중인 제출본 · 1.1.0 / 2 는 QA 3건 패치 준비본) (Android `versionCode`/`versionName` 은 `android/app/build.gradle` 이 이 파일을 직접 읽습니다.) |
| `siteUrl` | `https://oneulshopping-app.vercel.app` (끝에 `/` 없음) |
| `linkMode` | `inapp` = 인앱 브라우저(SFSafariViewController / Custom Chrome Tab), `external` = 기기 기본 브라우저 |
| `admob.useTestAds` | `false` (실제 ID) |
| `admob.ios` | 앱 ID `ca-app-pub-6790577552144462~3677375067` · 배너 `/7118247425` · 네이티브 `/9915480352` |
| `admob.android` | 앱 ID `ca-app-pub-6790577552144462~6590925975` · 배너 `/6169263300` · 네이티브 `/7510265130` |

### Android AdMob ID — 반영 상태

- Android AdMob 실제 ID 3개가 `admob.android` 에 들어가 있고, `npm run build` / `npm run sync:android` 가 `android/app/src/main/res/values/admob.xml` 의 `admob_app_id` 와 앱 번들(`www/native/native.js`)에 반영합니다. **iOS ID 를 Android 칸에 넣지 마세요.**
- 값을 바꿀 때는 `app.config.json` 의 `admob.android.appId` · `bannerId` · `nativeId` 세 칸만 고치고 `cd mobile && npm run sync:android` → `npm run check:release` 가 `출시 점검 통과` 인지 확인 → `npm test`.
- `npm run check:release` 와 Android 릴리스 워크플로는 실제 ID 가 아니거나 테스트 ID 가 섞이면 **실패**하므로 테스트 ID 가 그대로 스토어에 올라가지 않습니다.
- 광고 단위: 배너(`/6169263300`), 네이티브(`/7510265130`, 미디어 유형에서 동영상 제외).

### 광고 동작 (`src/ads.js` · `src/native.js`)

- 앱 시작 시 UMP 동의 정보 확인 → iOS ATT(추적 허용) 요청 → 하단 **배너**(플로팅 독 바로 위) + 피드 5위 다음 **네이티브**(소형 템플릿) 광고.
- **동의 정보를 확인하지 못하면 실제 광고를 요청하지 않습니다.**
- `NSUserTrackingUsageDescription` · `GADApplicationIdentifier` · `SKAdNetworkItems`(50개) 는 `ios/App/App/Info.plist` 에 들어 있습니다.
- Android 는 `android/app/src/main/AndroidManifest.xml` 의 `com.google.android.gms.ads.APPLICATION_ID` 메타데이터가 `@string/admob_app_id`(`values/admob.xml`)를 가리킵니다.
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

## Android 올리기 (서명된 AAB)

### 필요한 GitHub Secrets 4개 (Settings → Secrets and variables → Actions)

| Secret | 내용 |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | 업로드 키스토어 `.jks` 파일을 base64 로 인코딩한 문자열 (`base64 -w0 upload-keystore.jks`) |
| `ANDROID_KEYSTORE_PASSWORD` | 키스토어 비밀번호 |
| `ANDROID_KEY_ALIAS` | 키 별칭 (예: `upload`) |
| `ANDROID_KEY_PASSWORD` | 키 비밀번호 |

- **오늘의탑 키스토어 재사용 가능**: 같은 개발자 계정(같은 Play Console 계정)이라면 오늘의탑에 쓴 업로드 키스토어와 그 비밀번호를 그대로 재사용해도 됩니다(앱마다 업로드 키는 같아도 무방). 새로 만들 때만 아래 keytool 명령을 실행합니다.
- 새 키스토어 만들기:

```bash
cd mobile/android
keytool -genkeypair -v -keystore upload-keystore.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
cp keystore.properties.example keystore.properties   # 비밀번호 입력 (로컬 빌드용 · git 에 올라가지 않음)
base64 -w0 upload-keystore.jks                      # → ANDROID_KEYSTORE_BASE64 로 저장
./gradlew bundleRelease                             # Windows: gradlew.bat bundleRelease
```

결과물은 `app/build/outputs/bundle/release/app-release.aab`입니다.
키 파일과 `keystore.properties`는 git에 올라가지 않으므로 따로 백업합니다. 두 파일이 없으면 서명되지 않은 AAB가 만들어지며 Play Console에 올릴 수 없습니다.

### 1) GitHub Actions 로 빌드 (권장 · `downloads/oneulshopping-android-release.yml`)

`.github/workflows/android-release.yml` 로 저장소에 한 번 추가한 뒤, Actions → "오늘의쇼핑 Android 릴리스 AAB 빌드 (서명)" → Run workflow(versionCode = `app.config.json` 의 `version.build`) 를 누르면
서명된 `.aab` 가 Artifact(`oneulshopping-signed-aab-b<번호>`)로 올라옵니다. 워크플로가 `npm run check:release` 로 실제 AdMob ID 가 유지되는지 먼저 확인하므로, 테스트 ID 나 빈 ID 로는 실행이 중간에 멈춥니다.
(Pickle GitHub 연결은 workflows 파일을 쓸 수 없어 이 파일도 저장소에 직접 커밋하지 않았습니다 — GitHub 웹에서 1회 추가.)

### 2) Play Console

Google Play Console → 앱 만들기(앱 이름 `오늘의쇼핑`, 기본 언어 한국어, 앱/무료) → 앱 콘텐츠·스토어 등록정보 작성 → 내부 테스트 트랙에 `app-release.aab` 업로드.
등록용 그래픽: `downloads/oneulshopping_play_icon_512.png`, `downloads/oneulshopping_play_feature_1024x500.png`, 스크린샷 4장(`downloads/oneulshopping_play_shot1~4.png`, 1080×1920).

## CI

비공개 저장소에서 macOS 러너를 쓰면 Linux보다 Actions 사용 시간이 빠르게 소진됩니다. iOS·Android 업로드는 필요할 때만 수동 실행합니다.

## 알려진 제한

- 네이티브 광고는 웹 화면 위에 겹쳐 그려지므로 빠르게 스크롤하면 위치가 약간 늦게 따라올 수 있습니다.
- iOS에서는 네이티브 광고 위에서 시작한 스크롤 동작이 목록에 전달되지 않을 수 있습니다.
