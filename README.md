# 오늘의쇼핑 (오쇼) v1.0 — 14곳 인기 상품 품목별 통합 랭킹

> 저장소: <https://github.com/seongjoocho/oneulshopping> · 웹앱: `app/` (정적 · 빌드 없음) · 수집기: `collector/` (Node 18+ 무의존성)
> 14개 쇼핑몰의 **공개 인기 랭킹**에서 상품명·가격·순위·원문 링크만 모아, **품목별(패딩·니트·긴팔·바지·신발·뷰티·리빙·식품) 통합 순위**로 보여 주는 웹 MVP입니다.

## 수집 대상 14곳 (2026-12-25 실측 · 14/14 성공 · 999건)

| # | 몰 | 방식 | 수집 건수 | 비고 |
|---|---|---|---|---|
| 1 | 무신사 | JSON `api.musinsa.com/api2/hm/web/v5/pans/ranking?storeCode=musinsa&subPan=product` | 101 | Referer/Origin 헤더 필요 |
| 2 | 무신사 뷰티 | 위와 같은 API `storeCode=beauty` | 102 | |
| 3 | 29CM | JSON `recommend-api.29cm.co.kr/api/v4/best/items?categoryList=100100100&periodSort=NOW&limit=100` | 100 | |
| 4 | W컨셉 | `POST gw-front.wconcept.co.kr/display/api/best/v1/product` + 공개 `DISPLAY-API-KEY` 헤더 | 200 | |
| 5 | 나이키 KR | HTML `__NEXT_DATA__` (`/kr/w/best-sellers-76m50`) | 24 | 총 564건 중 1페이지 |
| 6 | ABC마트 | HTML 조각 `/display/ranking/list?tabGbn=R&searchType=V&searchChnnlNo=10001&rowsPerPage=40` | 40 | |
| 7 | SSF샵 | HTML `/ranking?...` (`li.god-item`) | 60 | |
| 8 | SSG닷컴 | HTML `__NEXT_DATA__` (`/page/pc/ranking.ssg`) | 40 | |
| 9 | 컬리 | JSON `api.kurly.com/collection/v2/home/sites/market/product-collections/market-best-logic/products?sort_type=4&page=1&per_page=96` | 96 | |
| 10 | 다이소몰 | JSON `/ssn/search/GoodsBestSale?period=D&pageNum=1&cntPerPage=30` | 30 | 이미지 `cdn.daisomall.co.kr` |
| 11 | 현대Hmall | HTML `__NEXT_DATA__` (`/md/dpa/searchSectItem?sectId=2838312`) | 36~40 | `bestRealList` + `bestCartItemList` 중복 제거 |
| 12 | CJ온스타일 | JSON `display-frontapi.cjonstyle.com/rank/list?ctgId=G00011&rankTpCd=c016&size=50&pmType=PC` | 50 | |
| 13 | 화해 | HTML `__NEXT_DATA__` (`/rankings`) | 20 | 기본 '급상승' |
| 14 | 하프클럽 | HTML `__NUXT_DATA__` (devalue 평탄 배열 직접 디코딩) | 100 | `/best` → `/best/product?interval=24` |

- **수집 원칙**: 1회 실행 시 몰당 요청 1회 · 요청 사이 1.2초 딜레이 · 25초 타임아웃 · 재시도 없음.
- **실패 처리**: 실패한 몰은 `sites[].ok=false` + `error` 를 기록하고, 직전 `feed.json` 의 그 몰 상품을 그대로 유지(없으면 0건 숨김). **가짜·샘플 카드 없음** (`totals.sample = 0`).
- **법적 안전**: 쇼핑몰 공식 로고(BI) 미사용 — 몰 이름은 **텍스트 배지**만. 썸네일은 각 몰 이미지 서버 주소를 그대로 불러옴(재호스팅 없음).

## 폴더 구조

```
work/oneulshopping/
├─ .github/workflows/collect.yml   매시 17분 자동 수집 → feed.json 커밋·푸시 (수동 실행 workflow_dispatch 가능)
├─ app/                            웹앱 (정적, Vercel Root Directory)
│  ├─ index.html                   단일 화면 (헤더 · 품목 칩 · 정렬 바 · 피드 · 글래스 독 · 쇼핑몰 시트)
│  ├─ css/styles.css               Apple·Toss 미니멀 (라이트/다크 · 1px 헤어라인 · 26/20/16 라운드)
│  ├─ js/app.js                    필터/정렬/저장함/최근 본/공유/테마/몰 시트/↑↓ 유리 버튼
│  ├─ data/feed.json               수집 결과 (수집기가 갱신)
│  ├─ fonts/PretendardVariable.woff2
│  ├─ icons/                       favicon.svg · icon-192/512 · maskable · apple-touch-icon
│  ├─ manifest.json · privacy.html · terms.html
├─ collector/
│  ├─ collect.mjs                  14곳 파서 + 수집 실행 (CLI)
│  ├─ classify.mjs                 품목 자동 분류기
│  ├─ ranking.mjs                  공정 종합 순위 + 교차 인기 매칭 + 정렬
│  ├─ parsers.test.mjs             단위 테스트 37개 (node --test)
│  └─ fixtures/                    실제 응답을 잘라 만든 테스트 픽스처 (312KB)
├─ tools/capture_v1.py             Playwright 검증 28항목 + 스크린샷 3장
└─ README.md
```

## 실행

```bash
# 수집 (14곳 → app/data/feed.json)
node collector/collect.mjs
node collector/collect.mjs --only=musinsa,ssg     # 일부 몰만 갱신 (나머지는 직전 feed 유지)
node collector/collect.mjs --dry                   # 저장 없이 요약만

# 단위 테스트
node --test collector/parsers.test.mjs             # 37 tests

# 로컬 화면
python3 -m http.server 8765 --directory app        # http://127.0.0.1:8765/

# Playwright 검증 + 스크린샷
python3 tools/capture_v1.py
```

## 품목 분류 (`collector/classify.mjs`)

`전체 · 패딩 · 니트 · 긴팔 · 바지 · 신발 · 뷰티 · 리빙 · 식품` (+ 어디에도 안 맞는 상품은 `other` — '전체'에만 노출, 탭에는 안 나옴)

1. 몰이 준 카테고리 문자열이 결정적이면 우선 (예: 29CM `여성의류 니트웨어` → 니트, 29CM `여성슈즈 스니커즈` → 신발, 다이소 소분류, 하프클럽 `식품 건강식품`, 나이키 `FOOTWEAR`, ABC마트, 화해·무신사 뷰티).
2. 아니면 상품명·브랜드 정규식 (패딩 → 니트 → 신발 → 바지 → 뷰티 → 식품 → 리빙 → 긴팔 순).
3. **0건 카테고리는 탭에서 자동 숨김** (`visibleCategories`).

## 공정 종합 순위 (`collector/ranking.mjs`)

```
종합 점수(0~100) = 가중 평균(
  몰별 순위 백분위 62%   ← (몰 전체건수 − 순위)/(몰 전체건수 − 1) · 1위=1.0, 꼴찌=0.0
  할인율           18%   ← 50% 이상 만점
  리뷰·평점        10%   ← 평점 3.5~5.0 + 리뷰수 log(5,000) 정규화 · 데이터 있는 몰만 반영(없으면 가중치에서 제외 후 재정규화)
  여러 곳 동시 인기 10%   ← 같은 상품이 2곳 랭킹 → 0.5 · 3곳 이상 → 1.0
)
```
- **교차 인기 매칭**: 브랜드 정규화 키가 같고 이름 토큰이 겹치거나(브랜드 토큰 제외), 브랜드가 달라도 이름 토큰 Jaccard ≥ 0.6 이면 같은 상품 클러스터로 묶어 `crossCount`/`crossSites` 를 붙인다 (Union-Find).
- **정렬 3단**: `종합`(score) · `인기순`(몰 안 순위 백분위=pct) · `할인순`(할인율).
- **지금 화제** = 여러 곳 동시 인기(2곳+) 또는 할인율 40%+ 또는 (3위 안 && 할인 20%+) · **N곳 인기** = `crossCount ≥ 2`.
- 상단 가이드 1줄: `종합 = 순위 백분위 62% + 할인율 18% + 리뷰 10% + 동시 인기 10%`.

## feed.json 구조

```jsonc
{
  "app": "오늘의쇼핑", "version": "1.0.0",
  "generatedAt": "2026-12-25T08:32:00+09:00", "generatedAtMs": 1766628720000,
  "guide": "종합 = 몰별 순위 백분위 62% + ...",
  "totals": { "products": 999, "sitesTotal": 14, "sitesOk": 14, "sitesFail": 0, "sample": 0 },
  "categories": [ { "id": "all", "label": "전체", "count": 999 }, { "id": "padding", "label": "패딩", "count": 127 }, ... ],
  "sites": [ { "id": "musinsa", "name": "무신사", "group": "패션", "ok": true, "status": 200, "count": 101, "ms": 545, "error": null, "stale": false, "carried": false, "fetchedAt": "..." } ],
  "products": [ {
      "id": "musinsa:7667506", "site": "musinsa", "siteName": "무신사",
      "rank": 1, "siteTotal": 101,
      "brand": "코오롱스포츠", "name": "UL 후드 헤비 다운 재킷 ...",
      "price": 552000, "originalPrice": 690000, "discountRate": 20,
      "image": "https://image.msscdn.net/...", "url": "https://www.musinsa.com/products/7667506",
      "category": "padding", "reviewCount": null, "rating": null,
      "crossCount": 1, "crossSites": [], "pct": 1, "score": 78.4, "hot": false
  } ]
}
```

## 자동 수집 · 배포

- **GitHub Actions** `.github/workflows/collect.yml`: `cron: '17 * * * *'` (매시 17분 · 60분 간격 저부하) + `workflow_dispatch`. 테스트 → 수집 → `app/data/feed.json` 변경 시 자동 커밋·푸시.
  - ⚠️ Pickle GitHub 연결(GitHub App)은 `workflows` 파일을 쓸 수 없어 이 파일만 저장소 히스토리에서 빠져 있습니다. GitHub 웹에서 파일을 1회 추가하세요: **Add file → Create new file → `.github/workflows/collect.yml`** → 내용은 `downloads/oneulshopping-collect.yml` 그대로 붙여넣기 → Commit.
- **Vercel**: 저장소를 연결하고 **Root Directory를 `app`** 으로 지정하면 빌드 없이 정적 배포됩니다 (Framework Preset: Other · Build Command 없음).
  - 순서: vercel.com → Add New → Project → `seongjoocho/oneulshopping` Import → Root Directory `app` → Deploy → `https://oneulshopping.vercel.app/`.

## 화면 (v1.0)

- **상단**: `오쇼` 워드마크 + `999개 상품 · 14곳 · 08:32 갱신` + 품목 칩(전체 고정 + 가로 스크롤) + `∨` 쇼핑몰 필터 시트(전체 + 14곳 멀티 선택)
- **정렬 바**: `종합 | 인기순 | 할인순` 3단 토글(리퀴드 알약) + `⚡ 지금 화제` / `N곳 인기` 필터 분리 + 가이드 1줄
- **리스트**: 1위 톤온톤 히어로(`{품목} 1위` 배지 · 종합 점수) + 순위 숫자 + 썸네일(깨짐 fallback) + 몰 텍스트 배지 + `⚡ N곳 인기` + 브랜드/상품명 + 최종가/원가(취소선)/할인율(tabular-nums) + 원문 새 탭 링크 + 저장/공유
- **저장함**: `저장한 상품 | 최근 본 상품`(최대 50건) · 전체 삭제 · localStorage 전용
- **설정 탭**: 화면 모드(시스템/라이트/다크) · 종합 순위 가중치 설명 · 14곳 수집 상태(성공/실패/건수/ms) · 제휴(경제적 이해관계) 공시 · 개인정보처리방침/이용약관
- **하단**: 캡슐형 플로팅 글래스 독(`랭킹 · 뷰티 · 저장함 · 설정`) + 리퀴드 알약 슬라이드 · `↑/↓` 유리 버튼 · 썸네일은 화면 ±320px 진입 시에만 로드(IntersectionObserver)
- **반응형**: 모바일 390px 단일 열 · 데스크톱(≥1000px) 2열 그리드(max 1040px)

## 법적·운영 안내

- 쇼핑몰 공식 로고(BI) 미사용, 텍스트 배지만. 상품 이미지는 원본 URL 핫링크(재호스팅 없음).
- `terms.html` 에 **제휴(어필리에이트) 링크 경제적 이해관계 공시** 문구 포함 — 현재(2026-12-25)는 제휴 링크 미적용으로 명시, 적용 시 상단 고지.
- 이미지·상품 삭제 요청 시 즉시 제외(연락처: seongjooc@gmail.com).
- 공개 랭킹 메타(상품명·가격·순위·원문 링크)만 수집 · 60분당 1회 · 로그인/우회 없음.
