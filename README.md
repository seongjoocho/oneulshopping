# 오늘의쇼핑 (오쇼) v1.6.3 — 22곳 인기 상품 품목별 통합 랭킹

> 저장소: <https://github.com/seongjoocho/oneulshopping> · 웹앱: `app/` (정적 · 빌드 없음) · 수집기: `collector/` (Node 18+ 무의존성)
> **v1.7.4 (2027-01-01 · 앱 `1.3.3 (build 7)`)**: **1.3.3 통합 패치** — ① 읽은 상품(최근 본 = `osho.recent.v1` 재사용) 카드 흐리게(라이트·다크 · `본 상품` 배지) ② 첫 실행/설정 관심 쇼핑몰 3~5곳 선택(`건너뛰기` · `osho.taste.v1` · 기존 `osho.malls.v1` 이어받기) → 홈 우선 표시 + 나머지는 `다른 쇼핑몰 더 보기` 접기/펼치기(별도 그리드) ③ 카드 신뢰 한 줄 `출처 · 확인 시각`(몰별 `fetchedAt`) ④ 카드 공유 버튼(`오늘의쇼핑 랭킹 N위: 상품명 URL` · Capacitor Share `@capacitor/share` → Web Share API → 클립보드+토스트) ⑤ 웹 하단 `앱으로 매일 받기` CTA(App Store 정식 링크 · 앱 `html.os-app` 숨김) ⑥ unslop 6규칙 홈 피드 정리(버튼 8px/카드 12px · 4의 배수 간격 · 왼쪽 시작선 · 700/800 절제) · 수집기 `folderstyle` 페이지별 1회 재시도(간헐 `fetch failed` 대응 · 단위 116→122개) · ASO 메모 `docs/aso-1.3.3.md` · `?v=169`. (`nbkorea` HTTP 404는 구 공식몰 2026-12-31 운영 종료가 원인 — 코드 변경 없이 보고)
> **v1.6.3 (2026-12-29)**: **QA 통합 패치(P0+P1+P2)** — [P0] 오프닝 스킵 클릭스루 차단(`pointerdown` `{passive:false}` + `preventDefault/stopPropagation` · `pointer-events:none` 을 160ms 크로스페이드 뒤 DOM 제거 직전까지 미룸 · 400ms 캡처 click 가드) · [P1] 라이트 런치스크린(#F5F5F7)과 같은 라이트 기본 오프닝(다크 모드에서만 #0B0E16) · reduced-motion 자동 종료 150ms 일치 · 첫 로딩 `Promise.any` 경합(선렌더 스냅샷과 같은 프레임에 병렬 출발 · feed raw · main raw · `./data/feed.json` 중 먼저 성공 즉시 표시 → 더 최신 `generatedAtMs` 도착 시 교체) · [P2] 오탑 리본 `25곳` · 수집기 `decodeHtmlEntities`(`&#숫자;`·`&#xhex;` 포함) · `/manifest.webmanifest` → `/manifest.json` 리라이트 · `APP_VERSION 1.6.3` · `?v=164` · 앱 `1.3.0 (build 4)`.
> **v1.5.3 (2026-12-28 · 수집기)**: **하위 몰 수집량 확장** — 4,019 → **4,961건(22/22곳 · raw 1,368,607B · gzip 423,672B(-9) · 고유 브랜드 1,619개 · 샘플 0)**. 나이키 24→**300**(공개 wall API `api.nike.com/discover/product_wall/v1/...` `count=100` × 4요청 · `nike-api-caller-id` 헤더 · 실패 시 HTML 폴백 · 상한 400) · SSG닷컴 40→**196**(랭킹 HTML 40 + `frontapi.ssg.com/dp/api/v2/page/area` 2~5페이지 · 상한 200) · 현대Hmall 40→**300**(주간베스트 API `wk-best-disp-new` `listSize=300` 1요청 · 실패 시 HTML 폴백) · 화해 50→**199**(gateway 랭킹 detail 5102 전체 + 카테고리 5104 스킨케어·5178 클렌징/필링·5223 마스크/팩·5297 선케어 각 50건 · 상한 200) · 지그재그 60→**100 예정**(카테고리 436 아우터·547 팬츠 추가 · 국내 IP 전용) · ABC마트 104→**158**(성별 코드 10001·10002·10003 분할 · 7요청) · 뉴발란스 84→**123**(cIdx 1269·1272·1273·1840 추가) · 신세계라이브쇼핑 88→**108**(AJAX 5페이지까지). `SITE_CAPS` 합계 **5,420** ≤ `TOTAL_CAP` **6,000**(5,000→6,000 · feed.json 약 1.37MB) · 단위 테스트 106 → **113개**. EQL(44)은 `page` 쿼리가 서버에서 무시되고 `더 보기`가 POST(godListHtml)라 이번엔 유지.
> **v1.6.1 (2026-12-27)**: **apple-design 핵심 물리 규칙 3가지** — ① 시트 관성 투영 `project(v, 0.996) = (v/1000)·decel/(1-decel)` + 최근 120ms(4~6표본) 릴리즈 속도 이어받기(빠른 플릭 `vy>700px/s` 또는 `현재 Y + project > 닫힘 임계값(높이 22%·최소 90px)`면 닫힘) · rAF 1D 스프링 복귀/닫힘(일반 damping 1.0 · 던진 복귀만 0.9 · reduced-motion 즉시 전환) · 위로 당김 고무줄 `-|dy|^0.7`(최대 64px) ② 닫힘·복귀 애니 도중 재드래그(인터럽트): `DOMMatrix.m42` 현재 화면 Y에서 점프 0 · `setPointerCapture` · 다시 끌어올리면 열림 상태·body 잠금·`__appBack` 그대로 복구 ③ `pointerdown` 즉시 눌림 `.is-pressing`(26개 `:active` 규칙 미러 + 저특이도 `:where` 기본 0.97 · pointerup/cancel/leave/스크롤 8px에서 해제) · 시트 4종 전부 적용 · `APP_VERSION 1.6.1` · `?v=161`.
> **v1.6.0 (2026-12-27)**: **손맛 패치 10선 전면 적용** — ④ 시트 4종 드래그 닫기·translateY(100%) 260ms 닫힘 애니 · ⑤ press 90ms·이미지 0.1s·`:hover` 7곳 `@media (hover:hover) and (pointer:fine)` 격리 · ⑥ `.brand-search` 16px·시트 열림 중 body `position:fixed; top:-scrollY` 완전 잠금/복원 · ⑦ 카드 첫 8장만 24ms 스태거(0.2s)·탭 방향 슬라이드 0.26s+연타 잠금 · ⑧ 당겨서 새로고침(60px·MAX 92·데드존 24·dy>|dx|×1.8·haptic 1회) · ⑨ 스크롤 연동 크롬(`--sy`·`hd-collapsed`·`dock.is-down`) · ⑩ 오프라인 배너·`online/offline`·캐시/번들 선렌더 후 원격 교체 · ① Capacitor Haptics 브리지(`__appHaptic`, 35ms 쓰로틀, reduced-motion) · ② Android 뒤로가기 스택(`__appBack`, 시트→트레이→필터→랭킹) · ③ iOS 120Hz(`CADisableMinimumFrameDurationOnPhone`) · app `1.1.0 (build 2)` 준비본 · `APP_VERSION 1.6.0` · `?v=160` · 단위 116/116 · Playwright 63/63.
> **v1.5.2 (2026-12-27)**: **자바모카 QA 3건 공통 패치** — ② 하단 독 큰 글씨(1.5~2배) 대응: `.tabbar` flex · `min-height: 56px` · 높이 auto · 탭 `flex:1 1 0; min-width:0` · 터치 ≥48px · 아이콘 24px 고정 · 라벨 `clamp(10px, 2.7vw, 12.5px)` + 한 줄 ellipsis · **≥1.8배(html.font-x2)면 라벨 시각적 숨김 + 아이콘만(aria-label 유지)** · fontScale/textZoom 잠금 없음 · ③ `applyTheme()` 에 `color-scheme` 명시 + `:root`/다크 CSS color-scheme · 앱 `native.js` `syncSystemBars()` rAF·240ms 지연 재호출 + `visibilitychange` 재동기화 · ① 와이드 화면 유지(560→780→1120 · 2→3→4열) + 바텀시트 최대 680 중앙 · 독 430 중앙 · `mobile/android` 방향 고정 해제 · app `1.1.0 (build 2)` 준비본(www 동기화) · `APP_VERSION 1.5.2` · `?v=152` · `tools/capture_v152.py` 30/30 OK.
> 22개 쇼핑몰의 **공개 인기 랭킹**에서 상품명·가격·순위·원문 링크만 모아, **품목별(패딩·아우터·니트·긴팔·바지·신발·뷰티·리빙·식품) 통합 순위**로 보여 주는 웹 MVP입니다.
> **v1.5.1 (2026-12-27)**: **몰별 수집 상한 확장 + 대량 피드 성능 보호** — 1,452건 → **3,175건(22/22곳 · raw 870,910B · gzip 266KB)**. 몰별 상한 `SITE_CAPS`(합계 3,593 < `TOTAL_CAP` 5,000): GS샵·옥션 100→200(1회 응답 그대로) · CJ온스타일 50→284(size=400) · 다이소 30→500(cntPerPage=500) · 화해 20→50(gateway API `rankings/5102/details?page_size=50`) · 무신사·무신사 뷰티 100→300(`link.next` 2페이지) · SSF 60→180(여성 클릭+여성 판매+남성 클릭) · 컬리 96→288(3페이지) · EQL 30→60(WOMEN+MEN) · 신세계라이브쇼핑 30→90(AJAX 랭킹 2~4페이지) · 뉴발란스 28→84(cIdx 1385·1386·1387) · 지그재그 20→60(기본 상의 + 가방 623 + 스커트 560 · curl 폴백/skip 유지) · 옥션 EUC-KR·carry/skip·rd 로직 불변. 같은 몰 추가 요청은 최대 3회 · 요청 사이 1.2초 · 10페이지 이상 연속 호출 없음. 웹: 브랜드 검색 시트 **200개씩 더 보기**(고유 브랜드 1,098개 · 검색은 전체에서) · 그리드 60개 + 더 보기 그대로 · 원격 피드 타임아웃 3초→6초 · `APP_VERSION 1.5.1` · `?v=151`.
> **v1.5.1 확장 2차 (2026-12-27 03:07 · 수집기)**: **4개 몰 카테고리·기간·탭 분할** — 3,175 → **4,034건(22/22곳 · raw 1,084,313B · gzip 339KB · 고유 브랜드 1,351개 · 샘플 0)**. 29CM 100→**480**(`categoryList` 5개: 전체 `100100100` + 여성가방 `269100100` + 여성슈즈 `270100100` + 뷰티 `266100100` + 주방/생활 `292100100` · 5요청) · W컨셉 200→**394**(`dateType` daily·weekly·monthly·realtime 4요청 · 상한 400) · 코오롱몰 100→**290**(공개 GraphQL `www.kolonmall.com/graphql` `bestItems` `pageSize=300` 1요청 · 실패 시 `/View/Best` HTML 폴백 · 상한 300) · ABC마트 40→**168**(`tabGbn`·`searchType` 4탭 R/V·W/P·M/P·R/S · R/S 실시간 판매 랭킹 90건 · 상한 200). `SITE_CAPS` 합계 **4,404** ≤ `TOTAL_CAP` 5,000 · 추가 요청은 몰당 최대 4회 · 요청 사이 1.2초 · 중복 제거 그대로 · 기존 18곳·`mobile/`·`.github/`·`app/` 코드 무변경(그리드 60·브랜드 200 분할 그대로 동작 · Playwright 27/27 OK) · 단위 테스트 99 → **106개**.
> **v1.5.0 (2026-12-27)**: **2단 카테고리 확장 + 브랜드 필터** (기존 feed.json 의 name·brand·cat 만으로 클라이언트 분류 · 수집기·백엔드 변경 0 · 추가 크롤링 0) — 대분류 7개(전체·의류·슈즈·가방·모자·잡화·뷰티·라이프·푸드·기타) → 2번째 줄 **소분류 칩**(실시간 건수 표시 · 3건 이상만 · 빈 칸 0): 의류=아우터·니트·상의·바지·스커트·원피스·홈웨어·언더웨어 / 가방·모자·잡화=가방·모자·액세서리 / 뷰티=스킨케어·메이크업·클렌징·프래그런스·헤어·바디 / 슈즈=스니커즈·부츠·슬리퍼·샌들·로퍼·구두·기타 / 라이프·푸드=리빙·식품. **아우터**를 고르면 2번째 줄이 세부유형 칩(패딩·코트·자켓·점퍼·플리스·무스탕·바람막이·베스트 8개 · 우선순위 1개 배정 · 뒤로가기·아우터 전체)으로 전환 · 기존 `other` 중 가방·모자·액세서리·스커트·원피스·홈웨어·언더웨어·팬츠·니트·상의를 제목 키워드로 구출(티켓·발찌·플로피햇·주방·가구·가전 같은 0~2건 잡화는 칸 없음 · 남은 47건은 기타) · **브랜드 필터** 3번째 줄: 현재 카테고리 기준 5건 이상·건수순 상위 40개 칩(다중 선택·토글·선택 칩 항상 표시) + `브랜드 >`·`더보기` **브랜드 검색 시트**(전체 브랜드 600여 개 검색·복수 선택·건수 배지·초기화/적용 · 현재 카테고리 밖 브랜드는 '이 카테고리 0개' 비활성) + 브랜드 필터 중 `브랜드 미표기 상품(폴더 등)은 필터에서 제외돼요` 안내 + 1탭 `전체 초기화` · 하단 독 `카테고리` **2열 시트**(왼쪽 대분류 / 오른쪽 소분류+건수 · 의류는 아우터 세부유형까지 · 29CM식) · 딥링크 `?brand=`(쉼표 구분 다중) 추가, `?cat=`은 새 대분류·소분류·아우터 유형과 v1.4.1 키(padding·outer·knit·longsleeve·pants·shoes·other·beauty·living·food·fashion) 모두 지원 · 색상 도트 필터는 **제외**(제목 색상어 16% → 4/4 보류) · `?v=150`.
> **v1.4.2 (2026-12-26 · 수집기)**: **지그재그 curl 폴백** — 갤럭시북(국내 IP)에서 Node `fetch`(undici TLS 지문)가 지그재그 CloudFront 에서 `HTTP 200 · 0B` 를 받음(같은 네트워크 PowerShell `Invoke-WebRequest` 는 211,819B · 상품 326건) → 지그재그 전용으로 **Node fetch 먼저 → 응답이 1,000자 미만(또는 오류)이면 `curl.exe`(win32)/`curl` 로 같은 공개 페이지 1회 폴백**(`-sS -L -m 20 -A UA -H 'Accept-Language: ko-KR,ko;q=0.9' -H 'Accept: text/html,application/xhtml+xml'` · `-w` 로 HTTP 상태 마커 · `maxBuffer` 8MB · `execFileSync` 인자 배열 = 셸 없음) → 그래도 0B(해외 IP · GitHub Actions)면 기존 `e.skip=true` 그대로(직전 목록 유지). curl 이 403 차단 페이지를 주면 채택하지 않음 · 다른 21곳 무변경 · 단위 테스트 8개 추가(87 → 95).
> **v1.4.1 (2026-12-26)**: **교차 프로모 필 + OG 카드 + 딥링크** — 헤더 바로 아래 얇은 Apple 톤 필 `🔥 오늘의탑 인기글 →`(https://oneultop.vercel.app/?utm_source=oneulshopping&utm_medium=cross_ribbon · 새 창 · 랭킹 탭에서만 · `html.os-app` 앱에서는 CSS로 숨김 · 데스크톱 ≥680px에서는 부제 `에펨 · 더쿠 · 클리앙 등 15곳` 노출) · `index.html`에 OpenGraph(`og:title`·`og:description`·`og:url`=`https://oneulshopping-app.vercel.app/`·`og:image`=`https://oneulshopping-app.vercel.app/icons/icon-512.png` 512×512·`og:type`) + `twitter:card=summary` · **딥링크** `?cat=`(패딩·아우터·니트·긴팔·바지·신발·기타·뷰티·리빙·식품·`all` 또는 대분류 `fashion`·`beauty`·`life`·`etc`) · `?sort=`(`score`·`popular`·`discount`·`rising`) · 해시(`#cat=knit&sort=rising`)도 동일 · 초기 로드에서 세션 복원보다 우선하고 localStorage 정렬 설정은 덮어쓰지 않음 · `?v=141`.
> **v1.4.0 (2026-12-26)**: **22번째 쇼핑몰 지그재그 추가** — `zigzag.kr/categories/-1` 의 `__NEXT_DATA__` 안 `CnvProductCard` JSON(상품명·판매가·정가·할인율·리뷰·샵·이미지)을 중괄호 매칭으로 추출(따옴표 이스케이프·JSON 깨짐도 폴백) · **국내 IP(갤럭시북) 실측 20건** · 해외 IP 에서 CloudFront 가 `HTTP 200 · 0B` 만 돌려주면 **실패로 세지 않고 건너뛰고(skip) 직전 피드의 지그재그 상품을 유지** · 이어받은 상품의 `pct → rank·siteTotal` 복원(점수 0 으로 무너지던 버그 수정) · 제목·설명·매니페스트 `22곳` · `?v=140`.
> **v1.3.3 (2026-12-26)**: **feed 브랜치 분리 — Vercel 배포 한도 0** — 피드 자동 커밋을 전용 `feed` 브랜치로 옮기고 `app/vercel.json` 에 `"git": {"deploymentEnabled": {"feed": false}}` 추가(피드 갱신은 재배포 없음) · 배포본은 `feed` raw 와 `main` raw 를 함께 받아 `generatedAt` 이 더 최신인 쪽을 읽는다(3초 타임아웃 → `./data/feed.json` 폴백 · localhost/파일/네이티브 `os-app` 은 로컬 우선 · `<html data-feed-branch="feed|main|local">`) · 워크플로는 `feed` 브랜치에만 커밋·푸시(`main` 커밋 0) · `?v=133`.
> **v1.3.2 (2026-12-26)**: **라이브 피드** — 배포본은 GitHub raw `main/app/data/feed.json` 을 직접 읽는다(성공 시 `<html data-feed-source="remote">` · 실패/3초 타임아웃/오프라인/로컬(localhost · file:)은 `./data/feed.json` 폴백) · `app/vercel.json` **ignoreCommand**: `data/feed.json` 만 바뀐 커밋은 Vercel 재빌드 생략(exit 0) · `index.html` preload 제거 → `preconnect`(raw.githubusercontent.com) · `?v=132`.
> **v1.3.1 (2026-12-26)**: 쇼핑몰 **14곳 → 21곳** 확장 — 실측 통과한 7곳(**EQL · GS샵 · 신세계라이브쇼핑 · 뉴발란스 · 코오롱몰 · 폴더 · 옥션**) 추가(신규몰 몰당 최대 100건 · 폴더는 5페이지) · 옥션 EUC-KR 본문 디코드 · 쇼핑몰 시트 22개(전체+21곳) · 상태줄·제목 `21곳` · 폴더(신발 랭킹)·뉴발란스 모델코드 품목 보정 · `?v=131`.
> **v1.3.0 (2026-12-26)**:  정렬 4단에 **`급상승`** 추가(직전 수집 대비 몰 안 순위 상승 폭 · 카드 배지 `▲12`/`NEW`) · 교차 상품 가격 아래 **`최저가 · N몰`** 라벨 · 카드 **롱프레스(380ms) 빠른 비교 트레이**(최대 3개 나란히 · 사진·몰·가격·할인률·바로가기) · **좌우 스와이프 품목 이동**(세로 스크롤 락 · 히어로/칩바 충돌 없음) · 2단 카테고리 시트에서 `기타` 대분류 분리 · 세션 복원(품목·스크롤·트레이) · `?v=130`.
> **v1.2.x (2026-12-26)**: 히어로 수동 스와이프 캐러셀(3장) · 3:4 사진 카드 그리드 · 하단 독 `카테고리` 2단 시트 · 몰별 가격 비교 시트 · 히어로 1위 상품 그리드 중복 제거.
> **v1.1.1 (2026-12-25)**: 2차 재검수 잔여 결함 마감 — 발마칸(단독)→아우터, 토륨/세륨→패딩, 후드집업→아우터, 잠옷·파자마→기타, 헤드폰·시계→기타, 패딩·퀼팅 코트 7건→아우터, 같은 몰 색상 접미사(`- 블랙`·`(black)`)·리퍼브 표기 중복 제거(정품 우선), 묶음 상품 종합 점수 -12점 감점, 정렬별 가이드 문구 동적 전환, `feed.json` preload, 첫 화면 24개 eager·정렬 전환 시 상단 카드 즉시 로드, `?v=111`.
> **v1.1 (2026-12-25)**: 교차 QA 치명·권장 결함 전수 수정 — 품목 분류기 전면 보강(아우터 탭 신설 · 오분류 0건 목표), 중복 제거(같은 URL·같은 몰 옵션), `N곳 인기` 교차 매칭 강화(같은 브랜드+핵심 토큰), 정가 없는 할인율 숨김, 묶음 상품(연합전/기획전/모음전) 할인순 감점, feed.json 508KB→265KB 경량화(열 기반) + 첫 화면 20개 eager·±600px 선로드, 정렬 배지 문구 일치, 설정 소비자 문구, 모바일 헤더 저장함 버튼 정리, 캐시 버스터 v=110.

## 수집 대상 22곳 (v1.5.3 하위 몰 확장 · 2026-12-28 실측 · 22/22 성공 · 4,961건)

| # | 몰 | 방식 | 수집 건수 | 비고 |
|---|---|---|---|---|
| 1 | 무신사 | JSON `api.musinsa.com/api2/hm/web/v5/pans/ranking?storeCode=musinsa&subPan=product` + `link.next` 2페이지 | 300 | 최대 3요청 · Referer/Origin 헤더 필요 |
| 2 | 무신사 뷰티 | 위와 같은 API `storeCode=beauty` + `link.next` 2페이지 | 300 | 최대 3요청 |
| 3 | 29CM | JSON `recommend-api.29cm.co.kr/api/v4/best/items?categoryList=…&periodSort=NOW&limit=100` — `categoryList` 5개(전체 `100100100` · 여성가방 `269100100` · 여성슈즈 `270100100` · 뷰티 `266100100` · 주방/생활 `292100100`) | 100 → **480** | 5요청 · 요청 사이 1.2초 · 카테고리 합집합 중복 제거 · `offset` 은 서버가 무시(total=100) |
| 4 | W컨셉 | `POST gw-front.wconcept.co.kr/display/api/best/v1/product` + 공개 `DISPLAY-API-KEY` 헤더 — `dateType` daily·weekly·monthly·realtime | 200 → **394** | 4요청(각 200건 → 중복 제거 약 390 · 상한 400) · `domain`·`genderType`·`pageNo` 는 서버가 무시 |
| 5 | 나이키 KR | 공개 wall API `api.nike.com/discover/product_wall/v1/marketplace/KR/.../consumerChannelId/…?path=/kr/w/best-sellers-76m50&anchor=0&count=100` + `pages.next` 3페이지 (`nike-api-caller-id` 헤더 · 실패 시 HTML `__NEXT_DATA__` 폴백) | 24 → **300** | 4요청(총 564건 중 400건 · 색상 옵션 중복 정리 후 300) · 상한 400 |
| 6 | ABC마트 | HTML 조각 `/display/ranking/list?tabGbn=…&searchType=…&searchChnnlNo=10001&genderGbnCode=…&rowsPerPage=40` — 4탭 R/V(실시간 많이 본) · W/P(주간) · M/P(월간) · R/S(실시간 판매 90건) + 성별 코드 10001·10002·10003 | 40 → **158** | 7요청 · `rowsPerPage` 무시(40 고정) · 상한 200 · R/S 는 `stock-disp-yn` span·공백 가격 마크업 대응 |
| 7 | SSF샵 | HTML `/ranking?...` (`li.god-item`) | 60 → **180** | 여성 클릭랭킹 + 여성 판매랭킹 + 남성 클릭랭킹 (3요청 · 중복 정리 후 약 132) |
| 8 | SSG닷컴 | HTML `__NEXT_DATA__` (`/page/pc/ranking.ssg`) 40 + `POST frontapi.ssg.com/dp/api/v2/page/area` 2~5페이지 | 40 → **196** | 5요청(HTML 1 + POST 4) · 상한 200 · 2페이지 이상 상품은 `itemNm`·`displayPrc`·`dispRankOrdr` 모양 |
| 9 | 컬리 | JSON `api.kurly.com/collection/v2/home/sites/market/product-collections/market-best-logic/products?sort_type=4&page=1..3&per_page=96` | **288** | 3요청 |
| 10 | 다이소몰 | JSON `/ssn/search/GoodsBestSale?period=D&pageNum=1&cntPerPage=500` | **490** | 1회 응답 500건(중복 정리 후 490) · 이미지 `cdn.daisomall.co.kr` |
| 11 | 현대Hmall | JSON `www.hmall.com/md/api/cache?url=/api/hf/dp/v1/wk-best/wk-best-disp-new&…&listSize=300&mode=real&deviceInfo=pc` (실패 시 HTML `__NEXT_DATA__` `/md/dpa/searchSectItem?sectId=2838312` 폴백) | 40 → **300** | 1요청 · 상한 300 |
| 12 | CJ온스타일 | JSON `display-frontapi.cjonstyle.com/rank/list?ctgId=G00011&rankTpCd=c016&size=400&pmType=PC` | **284** | 서버가 돌려주는 최대치(size 600+ 도 284) |
| 13 | 화해 | JSON `gateway.hwahae.co.kr/v14/rankings/{id}/details?page=1&page_size=50` — 5102(전체) + 5104(스킨케어) · 5178(클렌징/필링) · 5223(마스크/팩) · 5297(선케어) (실패 시 기존 HTML `/rankings` 폴백) | 50 → **199** | 5요청 · 각 ranking detail 최대 50건(total_count=50 · 2페이지 없음) · 상한 200 |
| 14 | 하프클럽 | HTML `__NUXT_DATA__` (devalue 평탄 배열 직접 디코딩) | 100 | `/best` → `/best/product?interval=24` |
| 15 | **EQL(한섬)** | HTML `/display/snbList` + `/display/snbList?categoryNumber=EQLA02` | 30 → **60** | WOMEN 30 + MEN 30 (2요청 · 중복 정리 후 43) |
| 16 | **GS샵** | HTML `with.gsshop.com/main/V2/ranking?mseq=W00656` (`article.prd-item` 200건 → 상위 200건) | 100 → **200** | 1회 응답 그대로 · 평점·상품평 포함 |
| 17 | **신세계라이브쇼핑** | HTML `m.shinsegaetvshopping.com/category/ranking?viewType=` + AJAX `/category/ranking-goods?bannerCode=1146139&currentPage=2..5` | 30 → **108** | 초기 30 + AJAX 2~5페이지(페이지당 20 · 6페이지부터 0건) · `data-gtm-item-*` 속성 파싱 · 상한 110 |
| 18 | **뉴발란스 KR** | HTML `/product/featuredList.action?cIdx=1385·1386·1387·1269·1272·1273·1840&cateGrpCode=250100` | 28 → **123** | 7요청 (베스트 3 + 카테고리 cIdx 4 · 각 28건 · 1840 은 6건) · 상한 130 |
| 19 | **코오롱몰** | 공개 GraphQL `www.kolonmall.com/graphql` `bestItems` (`pageSize=300` 1요청 · 실패 시 `/View/Best` HTML RSC `"bestItems"` 폴백) | 100 → **290** | `totalCount=290` 전부 · 상한 300 · `?page=2` HTML 는 같은 목록 |
| 20 | **폴더** | HTML `/shop/shopbrand.html?type=Y&xcode=013&mcode=001&page=N` (`li.item_list`) — 5페이지 | 97 | 신발 랭킹(한 페이지 20건) · **6페이지부터 0건이라 97이 최대** |
| 21 | **옥션** | HTML `corners.auction.co.kr/corner/categorybest.aspx` (**EUC-KR/ks_c_5601-1987 디코드** · `li.box_best-item-wrap` 200건 → 상위 200건) | 100 → **200** | 순위 없는 '맞춤 AI픽' 광고 블록 제외 · `content-type` charset 으로 자동 디코드 |
| 22 | **지그재그** | HTML `zigzag.kr/categories/-1` + 카테고리 `623`(가방)·`560`(스커트)·`436`(아우터)·`547`(팬츠) (`__NEXT_DATA__` → `CnvProductCard` JSON) | 20 → **100 예정** | 5요청 · 각 페이지 20건(국내 IP 갤럭시북만 · v1.5.3 추가 카테고리 2개는 국내 IP 실측 전) · Node fetch 0B 면 curl 폴백 1회(v1.4.2) → 그래도 0B 면 skip(직전 유지) |

- **수집 원칙 (v1.5.3)**: 몰별 상한은 `SITE_CAPS` (합계 5,420 ≤ `TOTAL_CAP` 6,000 — 6,000건을 넘으면 종합 점수 상위 6,000건만 유지). 1회 응답에 상품이 많은 몰은 cap 만 올리고, 페이지·카테고리·기간·탭 파라미터가 통하는 몰만 추가 요청(**몰당 최대 4회** · 29CM 5요청 · 폴더 5페이지) · 요청 사이 1.2초 딜레이 · 25초 타임아웃 · 재시도 없음 · 같은 몰 10페이지 이상 연속 호출 없음. 2026-12-28 실측 feed.json **1,368,607B / gzip 423,672B(-9) · 428,592B(-6)** (4,961건 · 약 1.37MB).
- **확장 실측 메모 (2026-12-27 03:00)**: 29CM `offset` 은 같은 목록이지만 `categoryList` 코드가 통한다(여성가방 `269100100` · 여성슈즈 `270100100` · 뷰티 `266100100` · 주방/생활 `292100100` · 가구 `291100100` · 남성의류 `272100100` 각 100건 · `periodSort` 는 `NOW` 만 유효) · W컨셉 `dateType` 4종(daily·weekly·monthly·realtime)이 서로 다른 200건(합집합 약 390 · `domain`·`genderType` 무시) · 코오롱몰 `/View/Best` HTML 은 100건이지만 공개 GraphQL `bestItems(pageSize:300)` 한 번이면 `totalCount=290` 전부 · ABC마트 `rowsPerPage` 는 무시되지만 `tabGbn`·`searchType`(R/V·W/P·M/P·R/S)과 `genderGbnCode`(10000 남성·10002 키즈)·`ctgrNo` 가 통한다 · 나이키(`pageData.next` 는 caller-id 헤더 필요 · 유지) · 폴더(6페이지부터 0건 · 유지) · `folderstyle`·`nike` 는 기존 수량 유지.
- **해외 IP(AWS) vs 국내 IP(갤럭시북)**: 2026-12-27 02:26 KST AWS 실측에서 지그재그·뉴발란스 모두 200 OK(지그재그 210KB · 60건) — 지그재그가 CloudFront 0B 로 막히면 기존 skip 으로 직전 60건을 유지한다. 해외 IP에서 막히면 0건으로 줄지 않는다.
- **실패 처리**: 실패한 몰은 `sites[].ok=false` + `error` 를 기록하고, 직전 `feed.json` 의 그 몰 상품을 그대로 유지(없으면 0건 숨김). **가짜·샘플 카드 없음** (`totals.sample = 0`).
- **건너뜀(skip) 처리 (지그재그)**: Node `fetch` 가 0B(1,000자 미만)면 시스템 `curl`(win32 `curl.exe`)로 같은 공개 페이지를 딱 1회 다시 요청하고, HTTP 200 + fetch 보다 긴 본문일 때만 채택한다(`curlGetZigzag`). 그래도 해외 IP 에서 CloudFront 가 `HTTP 200 · 0B` 를 돌려주면 수집기가 `e.skip=true` 로 던져 `sites[]` 에 `skipped:true` · `ok:true` · `stale:true`(직전 목록 유지) 로 기록하고 **실패 수(`sitesFail`)에 넣지 않는다**. 직전 피드에 지그재그 상품이 있으면 그대로 이어받는다. 이어받은 상품은 `pct`(몰 안 백분위)로 `rank·siteTotal` 을 되살려 점수가 0 으로 무너지지 않는다(`restoreCarriedRank`). HTML 이 200B 이상인데 0건이면 실패로 기록하며 로그에 `CnvProductCardPrice·final_price·product_id·이스케이프` 진단 카운트를 남긴다.
- **법적 안전**: 쇼핑몰 공식 로고(BI) 미사용 — 몰 이름은 **텍스트 배지**만. 썸네일은 각 몰 이미지 서버 주소를 그대로 불러옴(재호스팅 없음).

## 폴더 구조

```
work/oneulshopping/
├─ .github/workflows/collect.yml   매시 17분 자동 수집 → app/data/feed.json 을 feed 브랜치에만 커밋·푸시 (main 커밋 없음 · workflow_dispatch 가능)
├─ app/                            웹앱 (정적, Vercel Root Directory)
│  ├─ index.html                   단일 화면 (헤더 · 품목 칩 · 정렬 바 · 피드 · 글래스 독 · 쇼핑몰 시트)
│  ├─ css/styles.css               Apple·Toss 미니멀 (라이트/다크 · 1px 헤어라인 · 26/20/16 라운드)
│  ├─ js/app.js                    필터/정렬/저장함/최근 본/공유/테마/몰 시트/↑↓ 유리 버튼/딥링크 (?cat=·?brand=·?sort=) · 2단 카테고리 분류기 · 브랜드 필터 · 대량 피드 성능 보호 (v1.5.1 · 피드는 feed·main raw 중 최신 + 로컬 폴백)
│  ├─ vercel.json                  Vercel ignoreCommand(피드만 바뀐 커밋 재빌드 생략) + git.deploymentEnabled.feed=false(feed 브랜치 자동 배포 끔)
│  ├─ data/feed.json               수집 결과 (수집기가 갱신 · 배포본에서는 오프라인/실패 폴백용)
│  ├─ fonts/PretendardVariable.woff2
│  ├─ icons/                       favicon.svg · icon-192/512 · maskable · apple-touch-icon
│  ├─ manifest.json · privacy.html · terms.html
│  ├─ app-ads.txt                  AdMob app-ads.txt (google.com, pub-6790577552144462, DIRECT, …)
├─ mobile/                         iOS 앱 패키징 (Capacitor 8 · AdMob 실제 ID · 자세히는 mobile/README.md)
│  ├─ app.config.json              com.oneulshopping.app · 1.0.0(1) · iOS AdMob 앱 ID/배너/네이티브 ID
│  ├─ src/                         앱 전용 브리지 (native.js · ads.js · feed.js · native.css) — app/ 원본은 그대로
│  └─ ios/                         Xcode 프로젝트 (Info.plist GADApplicationIdentifier · NSUserTrackingUsageDescription · AppIcon 1024)
├─ collector/
│  ├─ collect.mjs                  22곳 파서 + 수집 실행 (CLI · EUC-KR 디코드 · 지그재그 CnvProductCard · curl 폴백)
│  ├─ classify.mjs                 품목 자동 분류기
│  ├─ ranking.mjs                  공정 종합 순위 + 교차 인기 매칭 + 정렬
│  ├─ parsers.test.mjs             단위 테스트 106개 (node --test · 지그재그 17개 + v1.5.1 4개 + v1.5.2 4개 몰 분할 7개 포함)
│  ├─ backfill.mjs                 v1.3 최초 배포용 rd(급상승 자리 수) 백필 스크립트
│  └─ fixtures/                    실제 응답을 잘라 만든 테스트 픽스처 (388KB · 신규 7곳 포함)
├─ tools/capture_v151.py           Playwright 검증 27항목 (3,000건+ 대량 피드 · 초기 60개 + 더 보기 · 브랜드 시트 200개 더 보기/검색 · 부족 품목 증가 · 회귀 · 다크모드 · 390px · 오류 0) + v1.5.1 스크린샷 6장
├─ tools/capture_v150.py           Playwright 검증 92항목 (라이브 feed 브랜치 22/22 · 대분류→소분류→아우터 유형 · 브랜드 칩/검색 시트 · 2열 카테고리 시트 · 딥링크 ?cat=·?brand=·?sort= · 회귀) + v1.5.0 스크린샷 4장
├─ tools/capture_v141.py           Playwright 검증 20항목 (OG 메타 · 교차 프로모 필 390/1280 · os-app 숨김 · 딥링크 ?cat=·?sort=·# · 세션/localStorage 우선순위) + 스크린샷
├─ tools/capture_v131.py           Playwright 검증 170항목 + v1.3.1 화면 스크린샷 (22malls · 지그재그 · auction · v1.3 이하 회귀 포함 · 버전은 app.js 에서 읽음)
├─ tools/capture_v13.py            Playwright 검증 162항목 + v1.3 스크린샷 (이전 버전)
├─ tools/capture_v12.py            Playwright 검증 117항목 + v1.2 스크린샷 (이전 버전)
├─ tools/capture_ios_shots.py      iOS App Store 스크린샷 4장 (1179×2556) 캡처 + 합성
├─ tools/make_ios_icon.py          iOS 앱 아이콘(1024×1024 RGB) · 스플래시 생성
└─ README.md
```

## iOS 앱 · App Store 업로드 (v1.0.0)

- **Bundle ID** `com.oneulshopping.app` · 앱 이름 `오늘의쇼핑` · 버전 `1.0.0 (1)` · `https://oneulshopping-app.vercel.app/`
- **AdMob (iOS 실제 ID)**: 앱 `ca-app-pub-6790577552144462~3677375067` · 배너 `/7118247425` · 네이티브 `/9915480352` (`useTestAds: false`, Android 는 미발급 → 보류)
- **app-ads.txt**: `https://oneulshopping-app.vercel.app/app-ads.txt`
- **업로드 워크플로**: `downloads/oneulshopping-ios-release.yml` → GitHub 웹에서 `.github/workflows/ios-release.yml` 로 1회 추가 (Pickle GitHub App 은 workflows 파일 쓰기 불가) → Actions 수동 실행 (`workflow_dispatch`, secrets `ASC_ISSUER_ID` · `ASC_KEY_ID` · `ASC_KEY_P8` · `APPLE_TEAM_ID` — 오늘의탑과 같은 값)
- **산출물**: `downloads/oneulshopping_ios_61_shot1..4.png` (1179×2556 RGB · Dynamic Island 6.1") · `downloads/오늘의쇼핑_iOS_출시문구.md`
```

## 실행

```bash
# 수집 (22곳 → app/data/feed.json)
node collector/collect.mjs
node collector/collect.mjs --only=eql,gsshop,auction   # 일부 몰만 갱신 (나머지는 직전 feed 유지)
node collector/collect.mjs --only=zigzag            # 지그재그만 갱신 (국내 IP 갤럭시북에서)
node collector/collect.mjs --dry                   # 저장 없이 요약만

# 단위 테스트
node --test collector/parsers.test.mjs             # 106 tests
node --test mobile/test/mobile.test.mjs            # 10 tests (모바일 브리지 상성)

# 로컬 화면
python3 -m http.server 8765 --directory app        # http://127.0.0.1:8765/

# Playwright 검증 + 스크린샷 (v1.5.1 · 3,175건 대량 피드 · 브랜드 시트 더 보기)
LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v151.py
# 이전 버전 회귀용
LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v150.py
LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v131.py
```

## 품목 분류 (`collector/classify.mjs` · v1.1)

`전체 · 패딩 · 아우터 · 니트 · 긴팔 · 바지 · 신발 · 뷰티 · 리빙 · 식품` (+ 어디에도 안 맞는 잡화·가방·주얼리·스커트·원피스·수트 등은 `other` — '전체'에만 노출, 탭에는 안 나옴)

1. **순수 상품명 기준 매칭**: `[브랜드]`·`(옵션)` 대괄호/괄호 구간과 `brand` 필드를 제거한 텍스트로만 판정 (예: `[망고매니플리즈] BELLO WOOL COAT`→식품, `[디자인스킨] … 소파`→뷰티 오매칭 차단).
2. 몰 카테고리가 **신발**이면 이름보다 먼저 신뢰 (ABC마트 · 나이키 `신발` · 29CM `여성슈즈` — '나이키 코트 헤리티지'는 신발).
3. 잡화(가방·주얼리·모자·양말·장갑·속옷·스커트·원피스·수트)는 먼저 `other`로 분리.
4. `바지 → 신발 → 패딩 → 아우터 → 니트 → 식품 → 뷰티 → 리빙 → (반팔/민소매 제외) → 긴팔` 순으로 먼저 맞는 규칙 하나가 이김 (예: `패딩팬츠`→바지, `패딩 슬립온`→신발, `부츠컷`→바지, `캐시미어 코트`→아우터, `캐시미어 팬츠`→바지, `캐시미어 머플러`→기타, `알파카…`의 '파카'→파카 아님).
5. 남은 상품은 몰 카테고리 힌트 → 브랜드 힌트(어그·살로몬·미즈노·캠퍼·푸마 등) → 몰 기본값(컬리=식품, 무신사 뷰티·화해=뷰티 — 보충제 BCAA·크레아틴·프로틴은 식품) → `other`.
6. **0건 카테고리는 탭에서 자동 숨김** (`visibleCategories`).

## 공정 종합 순위 (`collector/ranking.mjs`)

```
종합 점수(0~100) = 가중 평균(
  몰별 순위 백분위 62%   ← (몰 전체건수 − 순위)/(몰 전체건수 − 1) · 1위=1.0, 꼴찌=0.0
  할인율           18%   ← 50% 이상 만점
  리뷰·평점        10%   ← 평점 3.5~5.0 + 리뷰수 log(5,000) 정규화 · 데이터 있는 몰만 반영(없으면 가중치에서 제외 후 재정규화)
  여러 곳 동시 인기 10%   ← 같은 상품이 2곳 랭킹 → 0.5 · 3곳 이상 → 1.0
)
```
- **교차 인기 매칭 (v1.1 강화)**: ① 둘 다 브랜드가 있으면 정규화 브랜드가 **반드시 같아야** 한다 ② 숫자 모델 토큰이 양쪽에 있고 공통이 없으면 다른 모델(1174470 vs 1180497) ③ 같은 브랜드는 상품명 토큰 Jaccard ≥ 0.6(2개 이상 공통) 또는 띄어쓰기만 다른 포함 관계 ④ 한쪽 브랜드가 비었으면 이름이 사실상 같을 때만 — `람` vs `8 seconds` 같은 타 브랜드 묶임 차단.
- **중복 정리 (`dedupeProducts`)**: ① 같은 URL(무신사·무신사 뷰티 교차 포함) ② 같은 몰·같은 브랜드·같은 핵심명+가격(색상 옵션) ③ 같은 몰·같은 브랜드·제목이 완전히 같은 경우(색상별 가격만 다른 ABC마트식) → 몰 안 순위가 가장 높은 1건만 유지.
- **정렬 4단**: `종합`(score) · `인기순`(몰 안 순위 백분위=pct) · `할인순`(할인율, 단 연합전·기획전·모음전 묶음 상품은 뒤로) · `급상승`(직전 수집 대비 몰 안 순위 상승 비율).
- **정가 없는 할인율 제거**: `originalPrice`가 없으면 `discountRate=0`으로 저장하고 화면에도 표시하지 않는다.
- **지금 화제** = 여러 곳 동시 인기(2곳+) 또는 할인율 40%+ 또는 (3위 안 && 할인 20%+) · **N곳 인기** = `crossCount ≥ 2`.
- **히어로 배지 문구**: 종합 `전체/품목 1위` + `종합 XX.X점` · 할인순 `할인 1위` + `N%` + `정가 대비 -XX,XXX원` · 인기순 `인기 1위` · N곳 인기 `교차 1위`.
- 상단 가이드 1줄: `종합 = 인기 순위 62% + 할인율 18% + 리뷰 10% + 동시 인기 10%`.

## feed.json 구조 (v1.3.1 · 열 기반 경량 JSON · 약 392KB / gzip 약 121KB)

```jsonc
{
  "app": "오늘의쇼핑", "version": "1.3.1",
  "generatedAt": "2026-12-26T19:39:39+09:00", "generatedAtMs": 1798281579980,
  // ↑ 직전 스냅샷 시각 — 급상승(rd)이 '무엇 대비' 인지 표시할 때 쓴다 (없으면 null)
  "prevAt": 1798279565618,
  "totals": { "products": 1461, "sitesTotal": 22, "sitesOk": 22, "sitesFail": 0, "sample": 0 },
  "categories": [ { "id": "all", "label": "전체", "count": 1442 }, { "id": "padding", "label": "패딩", "count": 163 }, { "id": "outer", "label": "아우터", "count": 215 }, ... ],
  "sites": [ { "id": "musinsa", "name": "무신사", "group": "패션", "ok": true, "status": 200, "count": 101, "ms": 545, "error": null, "stale": false, "carried": false, "fetchedAt": "..." } ],
  // 상품 1건 = cols 순서대로 배열 한 줄 (키 이름 반복 제거 · 사용 안 하는 rank/siteTotal/review/rating/crossSites 제거)
  // v1.3: 맨 끝 rd = 직전 수집 대비 몰 안 순위 상승 자리 수 (+12 = 12자리 상승 · −3 = 하락 · 0 = 그대로 · null = 직전에 없던 신규 진입)
  "cols": ["id","site","brand","name","price","orig","disc","img","url","cat","cross","pct","score","hot","bundle","rd"],
  "products": [ ["7667506", 0, "코오롱스포츠", "UL 후드 헤비 다운 재킷 ...", 552000, 690000, 20, "https://image.msscdn.net/...", "https://www.musinsa.com/products/7667506", "padding", 1, 1, 78.4, 0, 0, 12], ... ]
}
```
- **급상승(`rd`) 계산**: 60분마다 수집할 때 직전 `feed.json` 의 `pct`(몰 안 백분위)로 직전 순위를 역산해 `직전 순위 − 이번 순위`를 `rd` 에 넣는다 (`collector/ranking.mjs` `attachRankDeltas`). 추가 네트워크 요청 0회 · `rd` 열이 없는 구버전 피드도 그대로 읽고(앱은 여러 몰 동시 인기·상위권 기준으로 폴백) 모든 기존 키는 유지된다.
- **급상승 배지**: `rd ≥ 3` → `▲12`, `rd = null` 이고 자기 몰 10위 안 → `NEW`. **급상승 정렬**은 `rd / (몰 전체 건수 − 1)` 비율이 큰 순(신규는 몰 상위 10위 안일 때만 반영).
- `site`는 `sites` 배열 인덱스, `id`는 사이트 접두어를 뺀 원본 id → 앱이 `siteId:rawId` 로 복원 (`app.js` `expandFeed`). `collect.mjs`의 `decodeFeed()`로 구버전 객체 배열도 그대로 읽음(`--only` 직전 피드 유지용).
- `bundle`=연합전·기획전·모음전 등 묶음 상품 표시. `hot`·`bundle`은 1/0.

## 자동 수집 · 배포

- **GitHub Actions** `.github/workflows/collect.yml`: `cron: '17 * * * *'` (매시 17분 · 60분 간격 저부하) + `workflow_dispatch`. 테스트 → 수집 → 바뀐 `app/data/feed.json` 을 **전용 `feed` 브랜치에만** 커밋·푸시한다(`main` 커밋 없음 → Vercel 재배포 0). 수집 전에 `origin/feed:app/data/feed.json` 을 먼저 받아 급상승(`rd`)·이전 상품 계산 기준으로 쓴다.
  - ⚠️ Pickle GitHub 연결(GitHub App)은 `workflows` 파일을 쓸 수 없어 이 v1.3.3 워크플로 변경분만 저장소에 자동으로 올리지 못했다. GitHub 웹에서 <https://github.com/seongjoocho/oneulshopping/edit/main/.github/workflows/collect.yml> 을 열어 `downloads/oneulshopping-collect.yml` 내용으로 통째로 바꾸고 Commit 하세요. 그 전까지는 예전 워크플로가 `main` 으로 푸시하지만, 사이트가 feed·main 중 더 최신 `generatedAt` 을 고르므로 화면은 정상이다.
- **Vercel**: 저장소를 연결하고 **Root Directory를 `app`** 으로 지정하면 빌드 없이 정적 배포됩니다 (Framework Preset: Other · Build Command 없음).
  - 순서: vercel.com → Add New → Project → `seongjoocho/oneulshopping` Import → Root Directory `app` → Deploy → **라이브 <https://oneulshopping-app.vercel.app/>** (배포됨 · HTTP 200).
- **Vercel Hobby 배포 한도 차단 (v1.3.3 · feed 브랜치 분리)**
  - 피드 자동 커밋은 `feed` 브랜치(데이터 전용 오펀 브랜치: `app/data/feed.json` + `app/vercel.json`)에만 쌓이고, `app/vercel.json` 의 `"git": {"deploymentEnabled": {"feed": false}}` 로 그 브랜치의 자동 배포를 끈다(Vercel 은 push 된 커밋의 `vercel.json` 을 읽으므로 `feed` 브랜치에도 `app/vercel.json` 이 들어 있다). **피드 갱신은 배포 한도를 0으로 소모.**
  - 배포본은 `https://raw.githubusercontent.com/seongjoocho/oneulshopping/feed/app/data/feed.json` 과 `https://raw.githubusercontent.com/seongjoocho/oneulshopping/main/app/data/feed.json` 을 함께 받아 `generatedAt` 이 **더 최신**인 쪽을 쓴다(3초 타임아웃 · 둘 다 실패하면 `./data/feed.json` 폴백 · localhost/file:/네이티브 앱 `os-app` 은 로컬 우선). QA: `<html data-feed-source="remote|local" data-feed-branch="feed|main|local">`.
  - Hobby 한도는 **계정 전체 `Deployments Created per Day 100건`** (프로젝트별 아님). Ignored Build Step(`ignoreCommand`)으로 취소된 빌드도 배포 쿼터에 카운트된다고 알려져 있어, 한도는 브랜치 분리로 없앴다. `ignoreCommand`(v1.3.2)는 그대로 둔다 — `main` 에 피드만 바뀐 커밋이 올라오면 빌드를 건너뛴다(`VERCEL_GIT_PREVIOUS_SHA` 우선 · 얕은 클론이라 없으면 `HEAD^` · 둘 다 없으면 안전하게 빌드).
  - 갤럭시북 수집기가 아직 `main` 에 푸시해도 안전하다(사이트가 더 최신 `generatedAt` 을 고른다). PC 스크립트를 `feed` 로 옮기려면: 받을 때 `git fetch origin feed` 후 임시 worktree(`git worktree add --detach .feed origin/feed`)로 `app/data/feed.json` 만 커밋하고 `git -C .feed push origin HEAD:feed`.

## 화면 (v1.3)

- **v1.3 추가**: 정렬 4단(종합·인기순·할인순·급상승 — 좁은 화면에서 정렬 바가 2줄로 정리) · 카드 가격 아래 `최저가 · N몰`(교차 상품만) + `▲N`/`NEW` 급상승 배지 · 카드 **롱프레스(380ms)** → 하단 독 위 **빠른 비교 트레이**(최대 3개 나란히 · 사진 4:5·몰·가격·할인률·바로가기·빼기·비우기) · 피드 **좌우 스와이프**로 품목 이동(`전체 → 패딩 → 아우터 …` · 누르는 동안 피드가 살짝 따라오고 `패딩 →` 알약 · 세로 스크롤/히어로 캐러셀/칩바 스와이프와 충돌 없음) · 카테고리 시트 대분류 `전체·패션·뷰티·라이프·푸드·기타`(패션에서 `기타` 분리) · 새로고침 시 보던 품목·스크롤·트레이 복원(sessionStorage) · `?v=130`.

## 화면 (v1.1)

- **상단**: `오쇼` 워드마크 + `1,461개 상품 · 22곳 · 19:39 갱신 · 약 1시간마다` + 품목 칩(전체 고정 + 가로 스크롤 · 아우터 포함 9개) + `∨` 쇼핑몰 필터 시트(전체 + 22곳 멀티 선택). 모바일 헤더의 저장함 아이콘은 숨김(하단 독 저장함이 주 진입, 데스크톱만 표시).
- **정렬 바**: `종합 | 인기순 | 할인순` 3단 토글(리퀴드 알약) + `⚡ 지금 화제` / `N곳 인기` 필터 분리 + 가이드 1줄
- **리스트**: 1위 톤온톤 히어로(정렬 기준 배지 · `종합 XX.X점`/`정가 대비 -원` · `기획전` 태그) + 순위 숫자 + 썸네일(`cover`, `top center` · 깨짐 fallback) + 몰 텍스트 배지 + `⚡ N곳 인기` + 브랜드/상품명(2줄 말줄임) + 최종가/원가(취소선)/할인율(정가 있을 때만) + 원문 새 탭 링크 + 저장/공유
- **저장함**: `저장한 상품 | 최근 본 상품`(최대 50건) · 전체 삭제 · localStorage 전용
- **설정 탭**: 화면 모드(시스템/라이트/다크) · 종합 순위 기준(인기 순위 62% + 할인율 18% + 리뷰·평점 10% + 여러 몰 동시 인기 10%) · 22곳 상태(`방금 확인 · 정상`) · 제휴 공시 · 약관
- **하단**: 캡슐형 플로팅 글래스 독(`랭킹 · 뷰티 · 저장함 · 설정`) + 리퀴드 알약 · 탭을 옮기면 이전 필터를 초기화하고 토스트로 알림 · 첫 화면 24개 썸네일은 `loading="eager"`(정렬 전환 시 상단 카드도 즉시 src), 나머지는 ±600px 선로드(IntersectionObserver) · 양 끝 여백 168px로 독에 가리지 않음
- **반응형**: 모바일 390px 단일 열 · 데스크톱(≥1000px) 2열 그리드(max 1040px) · 캐시 버스터 `?v=111`

## 법적·운영 안내

- 쇼핑몰 공식 로고(BI) 미사용, 텍스트 배지만. 상품 이미지는 원본 URL 핫링크(재호스팅 없음).
- `terms.html` 에 **제휴(어필리에이트) 링크 경제적 이해관계 공시** 문구 포함 — 현재(2026-12-25)는 제휴 링크 미적용으로 명시, 적용 시 상단 고지.
- 이미지·상품 삭제 요청 시 즉시 제외(연락처: seongjooc@gmail.com).
- 공개 랭킹 메타(상품명·가격·순위·원문 링크)만 수집 · 60분당 1회 · 로그인/우회 없음.
