// 오늘의쇼핑(오쇼) v1.6.3 — 프론트엔드 (무의존성 ES 모듈)
// 데이터: 배포본은 GitHub feed 브랜치의 최신 app/data/feed.json(GitHub raw)과 main 브랜치 raw 를 함께 받아 generatedAt 이 더 최신인 쪽을 쓴다 — 둘 다 실패하면 ./data/feed.json 폴백 (수집기가 60분마다 갱신)
// v1.2: 히어로 수동 스와이프 캐러셀(3장) · 3:4 사진 카드 그리드 · 2단 카테고리 시트
// v1.2.1: 히어로 1번 슬라이드 상품은 그리드에서 제외(2위부터) · 1개뿐이면 1위 그대로
// v1.3: 급상승 배지·정렬(직전 수집 대비 몰 안 순위) · 최저가·N몰 라벨 · 롱프레스 빠른 비교 트레이 · 좌우 스와이프 품목 이동 · 카테고리 시트에서 기타 분리
// v1.3.1: 쇼핑몰 확장 (EQL · GS샵 · 신세계라이브쇼핑 · 뉴발란스 · 코오롱몰 · 폴더 · 옥션 추가) — 몰 개수 문구는 feed.json 기준으로 자동
// v1.3.2: 피드를 GitHub raw 라이브로 읽기 — 피드만 바뀐 커밋은 Vercel 재배포를 건너뛰어(app/vercel.json ignoreCommand)도 항상 최신 · 로컬(localhost)·오프라인·원격 실패 시 ./data/feed.json 폴백
// v1.3.3: 자동 수집 커밋을 전용 feed 브랜치로 분리(Vercel 자동 배포 꺼짐 — app/vercel.json git.deploymentEnabled.feed=false → 배포 한도 소모 0) · 배포본은 feed raw 와 main raw 중 generatedAt 이 더 최신인 피드를 사용(갤럭시북이 아직 main 에 푸시해도 옛 피드로 안 굳음)
// v1.4.0: 22번째 쇼핑몰 지그재그 추가(수집기 전용 변경 · 화면은 feed.json 기준으로 자동) — 해외 IP 에서는 지그재그가 200 0B 라 건너뛰고 직전 목록 유지
// v1.4.1: 교차 프로모 필(오늘의탑 인기글 → · 앱 os-app 에서는 숨김) · 딥링크 ?cat=·?sort=(또는 #cat=·#sort=) 초기 로드 적용 · OpenGraph/Twitter 카드 메타(index.html)
// v1.5.0: 2단 카테고리 확장(대분류 7개 → 소분류 → 아우터 세부유형) · 기존 name·brand·cat 만으로 클라이언트 분류(수집기/백엔드 변경 0)
//         · 브랜드 필터(브랜드 > 가로 칩 ≥5건 상위 40개 + 검색 바텀시트 전체 브랜드 복수선택) · 딥링크 ?brand= · 3건 미만 분류는 자동 숨김 · ?v=150
// v1.5.1: 대량 상품(3,000~5,000건) 성능 보호 — 브랜드 검색 시트 200개씩 더 보기(검색 시 200개부터) · 피드 원격 fetch 타임아웃 6초 · ?v=151
// v1.5.2: QA 3건 — 하단 독 큰 글씨(1.5~2배) 대응(clamp·flex·≥1.8배 아이콘 전용 html.font-x2) · 테마 전환 시 color-scheme 명시 · 와이드 화면 시트 최대 680px 중앙 · ?v=152
// v1.6.0: 손맛 패치 10선 — 시트 드래그·닫힘 애니 · press 90ms/hover 격리 · iOS 스크롤 잠금·검색 16px · 카드 진입 다이어트·탭 슬라이드 · PTR · 스크롤 연동 크롬(--sy·hd-collapsed·dock.is-down) · 오프라인 배너·캐시 선렌더 · 햅틱/뒤로가기 훅 · ?v=160
// v1.6.1: apple-design 물리 규칙 — ① 시트 관성 투영(project) + 릴리즈 속도 이어받기 ② 닫힘·복귀 중 재드래그(인터럽트, m42 현재 Y에서 점프 0) ③ pointerdown 즉시 눌림(.is-pressing) · ?v=161
// v1.6.1 (2026-12-28): GA4 측정 ID G-8LJZ5KRG9P 활성화 — analytics.js(웹·앱 웹뷰 공통 · platform 파라미터 · Vercel Insights 꺼둠 유지) + 클릭 이벤트(mall_click·cat_click·brand_click·product_click·sort_click·quick_click·tab_click·save_click·share_click·theme_click) · ?v=162
// v1.6.2 (2026-12-29): 첫 설치 1회 0.8초 미니 오프닝 — 3:4 카드 4장이 아래→위로 겹쳐 쌓여 「오쇼」 워드마크로 수렴 · 로딩 병렬 · 데이터 준비 시 조기 크로스페이드 · 탭 즉시 스킵 · 캐시/재방문 생략 · reduced-motion 150ms 페이드 · ?splash=1 · ?v=163
// v1.7 (2026-12-30): 교차 이동 리본 — 오늘의탑 28곳 최신화 · 앱(os-app)에서도 표시 · iOS 앱은 App Store 상품 페이지로 분기(native.js) · ?v=165
// v1.7.1 (2026-12-30): QA 통합 패치 — 원격 피드 타임아웃 12초 · fallback 성공 포함 정상 로드 시 오프라인 배너/이전 목록 해제 · 상단 '이전 목록' 90분→3시간 · 모바일 교차 리본 '· 28곳' 유지 · p.sheet-desc word-break: keep-all · ?v=166
// v1.7.2 (2026-12-30): 1.3.2 통합 패치 — 이미지 로딩 안전망(loading=eager · complete/naturalWidth 체크 · error 1회 재시도) · 앱스토어 리뷰 유도(설정 링크 + 3번째 방문·저장 1회/조회 10회 1회 배너) · ?v=167
// v1.7.3 (2026-12-30): 1.3.2 이미지 4단 안전망 — 2차 referrerpolicy 제거 원본 재시도(retryStage=1) → 3차 wsrv.nl 프록시 480px webp 우회(retryStage=2 · dataset.origSrc 보관 · 이미 wsrv.nl이면 스킵) → 4차 is-broken 폴백 · ?v=168
// v1.7.4 (2027-01-01): 1.3.3 통합 패치 — ① 읽은 상품(최근 본 = osho.recent.v1 재사용) 카드 흐리게 표시 ② 첫 실행/설정 관심 쇼핑몰 3~5곳 선택(건너뛰기 · osho.taste.v1 · 기존 osho.malls.v1 이어받기) → 홈 우선 표시 + 나머지 접기/더보기 ③ 카드 신뢰 한 줄(출처 · 확인 시각) ④ 카드 공유 버튼(랭킹 + 상품명 + 웹 링크 · Capacitor Share/Web Share/클립보드) ⑤ 웹 하단 '앱으로 매일 받기' 버튼(앱 숨김) ⑥ unslop 6규칙 홈 피드 정리 · ?v=169
// v1.6.3 (2026-12-29): QA 통합 패치 — [P0] 오프닝 스킵 클릭스루 차단(pointerdown 취소 + 160ms 뒤 pointer-events 해제 + 400ms 클릭 가드) · [P1] 라이트 런치스크린(#F5F5F7)과 맞춘 라이트 기본 오프닝(다크 모드에서만 #0B0E16) · reduced-motion 자동 종료 150ms 일치 · 첫 로딩 Promise.any 경합(feed raw · main raw · ./data/feed.json 중 먼저 성공 즉시 표시 → 더 최신 피드 도착 시 교체) · 오탑 리본 25곳 · ?v=164
import { initAnalytics, trackMallClick, trackCatClick, trackBrandClick, trackProductClick, trackSortClick, trackQuickClick, trackTabClick, trackSaveClick, trackShareClick, trackThemeClick } from './analytics.js?v=162';

const APP_VERSION = '1.7.4';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// v1.5.0 — 대분류(가로 칩 1줄) · 소분류(2번째 줄) · 아우터 세부유형(아우터 선택 시 2번째 줄) · 브랜드 필터
const MACROS = [
  { id: 'all', label: '전체' },
  { id: 'apparel', label: '의류' },
  { id: 'shoes', label: '슈즈' },
  { id: 'acc', label: '가방·모자·잡화' },
  { id: 'beauty', label: '뷰티' },
  { id: 'life', label: '라이프·푸드' },
  { id: 'etc', label: '기타' },
];
const MACRO_LABEL = Object.fromEntries(MACROS.map((m) => [m.id, m.label]));
const SUB_LABEL = {
  outer: '아우터', knit: '니트', top: '상의', pants: '바지', skirt: '스커트', onepiece: '원피스', homewear: '홈웨어', underwear: '언더웨어',
  bag: '가방', hat: '모자', accessory: '액세서리',
  skincare: '스킨케어', makeup: '메이크업', cleansing: '클렌징', fragrance: '프래그런스', hairbody: '헤어·바디', beauty_etc: '기타',
  sneakers: '스니커즈', boots: '부츠', slipper: '슬리퍼·샌들', loafer: '로퍼·구두', shoes_etc: '기타',
  living: '리빙', food: '식품',
};
const SUB_ORDER = {
  apparel: ['outer', 'knit', 'top', 'pants', 'skirt', 'onepiece', 'homewear', 'underwear'],
  acc: ['bag', 'hat', 'accessory'],
  beauty: ['skincare', 'makeup', 'cleansing', 'fragrance', 'hairbody'],
  shoes: ['sneakers', 'boots', 'slipper', 'loafer', 'shoes_etc'],
  life: ['living', 'food'],
};
const TYPE_LABEL = { padding: '패딩', coat: '코트', jacket: '자켓', jumper: '점퍼', fleece: '플리스', mustang: '무스탕', wind: '바람막이', vest: '베스트' };
const TYPE_ORDER = ['padding', 'coat', 'jacket', 'jumper', 'fleece', 'mustang', 'wind', 'vest'];
const LABEL = { ...MACRO_LABEL, ...SUB_LABEL, ...TYPE_LABEL };
const MIN_BUCKET = 3;   // 0~2건짜리 빈 칸은 아예 그리지 않는다 (빈 칸 0 불변식)
const BRAND_MIN = 5;    // 브랜드 칩: 현재 카테고리에 5건 이상
const BRAND_TOP = 40;   // 브랜드 칩: 건수순 상위 40개
const BRAND_NOTE = '브랜드 미표기 상품(폴더 등)은 필터에서 제외돼요';

const GUIDE = '인기 순위 + 할인율 + 리뷰 + 여러 몰 동시 인기';
// 정렬·필터에 따라 헤더 아래 안내 문구를 바꾼다
const GUIDE_BY_SORT = {
  score: '인기 순위 62% + 할인율 18% + 리뷰 10% + 동시 인기 10%',
  popular: '쇼핑몰 실시간 인기 순위 기준',
  discount: '정가 대비 할인율 높은 순 (기획전 제외 우선)',
  rising: '직전 수집 대비 몰 안 순위가 많이 오른 상품 순',
};
const GUIDE_CROSS = '같은 브랜드·상품이 2곳 이상 동시 인기';
const GUIDE_RISING_FALLBACK = '이전 수집 기록이 없어 여러 몰 동시 인기·상위권 기준';
const WEIGHTS = { pct: 0.62, discount: 0.18, review: 0.10, cross: 0.10 };
const EAGER_COUNT = 24; // 첫 화면 그리드 24개는 즉시 로드 (정렬 전환 시 상단 카드도 바로 채운다)
const PAGE = 60; // 피드 그리드: 처음 60개만 그리고 '더 보기'로 60개씩 추가 (v1.5.1 — 3,000건+ 피드에서도 초기 렌더 가볍게)
const BRAND_SHEET_PAGE = 200; // v1.5.1: 브랜드 시트(고유 브랜드 1,000개+)는 처음 200개 + '더 보기' (검색하면 전체에서 바로 찾음)
const RISE_MIN = 3;      // 급상승 배지 최소 상승 폭(몰 안 순위 자리)
const NEW_TOP_N = 10;    // 신규 진입 NEW 배지: 자기 몰 10위 안
const TRAY_MAX = 3;      // 빠른 비교 트레이 최대 개수
const LONG_PRESS_MS = 380;
const LONG_PRESS_MOVE = 8;
const SWIPE_TRIGGER = 56;
const SWIPE_VELOCITY = 0.45;
const LS = { saved: 'osho.saved.v1', recent: 'osho.recent.v1', theme: 'osho.theme.v1', sort: 'osho.sort.v1', malls: 'osho.malls.v1', feedCache: 'osho.feed.cache.v1', taste: 'osho.taste.v1' };
// v1.7.4 — 관심 쇼핑몰(내 취향) 3~5곳 · 읽은 상품은 기존 최근 본 키(LS.recent)를 그대로 재사용한다
const TASTE_MIN = 3;
const TASTE_MAX = 5;
const APP_STORE_URL = 'https://apps.apple.com/kr/app/id6851916770';
const SS = { sess: 'osho.sess.v1' };
const SPLASH_KEY = 'oneulshopping.splash.seen.v1';   // v1.6.2 — 첫 설치 1회 미니 오프닝(영구 1회 · 오탑의 세션 1회와 다름)
const NATIVE_FEED_CACHE_KEY = 'oneulshopping.native.feed.v1';   // 네이티브 앱(1.1.0+)이 저장하는 랭킹 캐시
const REVIEW_KEY = 'osho.review.prompt.v1';   // v1.7.2 — 앱스토어 리뷰 유도 1회 가드
const REVIEW_URL = 'https://apps.apple.com/kr/app/id6851916770?action=write-review';

const state = {
  view: 'rank', // rank | saved | settings
  macro: 'all', // all | apparel | shoes | acc | beauty | life | etc — 상단 칩 1줄 (대분류)
  sub: '',      // 소분류 키 ('' = 대분류 전체) — 2번째 줄
  type: '',     // 아우터 세부유형 ('' = 전체) — 아우터 선택 시 2번째 줄
  brands: [],   // 선택한 브랜드 키 (소문자·공백 정규화) — 여러 개 동시 선택
  sort: 'score',
  malls: [],
  hot: false,
  cross: false,
  savedView: 'saved', // saved | recent
  themePref: 'system',
  saved: [],
  recent: [],
  tray: [],
  limit: PAGE,
  restLimit: PAGE,       // v1.7.4 — 관심 쇼핑몰 펼침 시 '다른 쇼핑몰' 그리드 페이지 수
  taste: [],            // v1.7.4 — 관심 쇼핑몰 siteId (3~5곳). 홈에서 이 몰 상품을 먼저 보여 준다
  tasteExpanded: false, // 나머지 쇼핑몰 접기/더보기 상태
};

let feed = null;
let productIndex = new Map();
let toastTimer = 0;
let catCounts = {};                 // 하위 호환용: feed total 분류 건수
let totalCount = 0;
let macroTotals = {};               // macro → 전체 건수 (카테고리 시트용)
let subTotals = {};                 // 'macro/sub' → 전체 건수
let typeTotals = {};                // 아우터 세부유형 → 전체 건수
let brandIndex = new Map();         // 브랜드 키 → { key, name, total }
let brandsByCount = [];             // 전체 브랜드 건수순
let catSheetMacro = 'all';
let brandDraft = null;              // 브랜드 시트에서 편집 중인 Set
let brandSheetLimit = BRAND_SHEET_PAGE; // v1.5.1: 브랜드 시트에 그려 둔 개수 (더 보기로 200씩 증가 · 시트를 열거나 검색어를 바꾸면 초기화)
let hasDelta = false;              // feed 에 직전 스냅샷 비교(rd)가 있는지
let siteTotalById = new Map();     // 몰 id → 몰 전체 건수 (급상승 비율·신규 상위권 판정)
let siteVerifiedById = new Map();  // v1.7.4 — 몰 id → 그 몰 확인 시각(ms) (카드 신뢰 한 줄 '출처 · 확인 시각'용)
let tasteAsked = false;            // v1.7.4 — 첫 실행 관심 쇼핑몰 선택을 이미 물었는지(건너뛰기 포함)
let tasteDraft = null;             // v1.7.4 — 관심 쇼핑몰 시트에서 편집 중인 Set
let tasteSheetFromSettings = false; // 설정에서 연 경우에는 '닫기'로 변경 없이 닫는다
let press = null;                  // 롱프레스 추적
let suppressClickUntil = 0;        // 롱프레스 직후의 클릭(링크 열림/비교 시트) 차단
let swipe = null;                  // 좌우 스와이프 추적
let ptrActive = false;             // v1.6.0 — 당겨서 새로고침이 피드 transform을 소유 중
let viewAnimLockUntil = 0;         // v1.6.0 — 탭 방향 슬라이드 중 연타 잠금
let bodyLocked = false;            // v1.6.0 — 시트 열림 중 body 고정 스크롤 잠금
let sheetScrollY = 0;              // 잠금 직전 scrollY (닫힘 후 즉시 복원)
let offlineFromNative = false;     // 앱 브리지의 오프라인 신호
let offlineFromFetch = false;      // 웹 원격 피드 실패 신호
let splashCtl = null;              // v1.6.2 — 미니 오프닝 컨트롤러 ({ active, hide, markReady })
let lastChromeY = 0;               // 스크롤 연동 크롬(--sy·hd-collapsed·dock.is-down)
let chromeDown = 0;
let chromeUp = 0;
let scrollRaf = 0;
let reviewRec = null;              // v1.7.2 — { visits, saves, views, shown, shownAt, action }
let reviewPromptActive = false;    // 지금 배너가 보이는 상태(딱 1회 표시 후 reviewRec.shown=true)
const CARD_STAGGER_MAX = 8;        // v1.6.0 — 첫 8장만 24ms 스태거(cardIn 0.2s), 나머지는 즉시

/* ───────────── 저장소 ───────────── */

function lsGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : JSON.parse(v);
  } catch { return fallback; }
}
function lsSet(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장소 막힘 무시 */ }
}

/* ───────────── 유틸 ───────────── */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = (n) => `${Number(n || 0).toLocaleString('ko-KR')}원`;

/** v1.6.0 — 모션 최소화 설정이면 JS 드래그·슬라이드·햅틱도 쉰다 */
function reducedMotion() {
  try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { return false; }
}

/** v1.6.0 — 햅틱 브리지(window.__appHaptic) 우선 · 웹은 navigator.vibrate 폴백 · 35ms 쓰로틀은 브리지/여기서 공유 */
let lastWebHapticAt = -Infinity;
function haptic(kind = 'impact') {
  try {
    if (typeof window.__appHaptic === 'function') { window.__appHaptic(kind); return; }
    if (reducedMotion()) return;
    const fn = navigator.vibrate;
    if (typeof fn !== 'function') return;
    const now = performance.now();
    if (now >= lastWebHapticAt && now - lastWebHapticAt < 35) return;
    lastWebHapticAt = now;
    fn.call(navigator, kind === 'success' ? [12, 30, 16] : kind === 'selection' ? 8 : 10);
  } catch { /* 미지원 환경 무시 */ }
}

function kstHM(ms) {
  const d = new Date(Number(ms) + 9 * 3600 * 1000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}
function relTime(ms) {
  const m = Math.round((Date.now() - Number(ms)) / 60000);
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}시간 전`;
  return `${Math.round(h / 24)}일 전`;
}

/* v1.7.4 — 신뢰 표시 한 줄: 출처(쇼핑몰) + 그 몰을 확인한 시각(HH:MM 확인). 확인 시각만 작게 보여 준다 */
function verifiedMsOf(p) {
  const t = siteVerifiedById.get(p.site);
  return t || Number(feed?.generatedAtMs) || 0;
}
function verifiedTextOf(p) {
  const t = verifiedMsOf(p);
  return t > 0 ? `${kstHM(t)} 확인` : '확인 시각 없음';
}

/* v1.7.4 — 읽은 상품(본 상품) = 기존 최근 본 키(osho.recent.v1)를 그대로 재사용한다 */
function isReadProduct(id) {
  return state.recent.includes(id);
}
/** 읽음 상태가 바뀌면 화면에 그려 둔 카드·히어로의 흐린 표시를 즉시 맞춘다 */
function syncReadState() {
  const read = new Set(state.recent);
  $$('.card[data-id]').forEach((el) => el.classList.toggle('is-read', read.has(el.dataset.id)));
  $$('.hero-slide[data-slide-id]').forEach((el) => el.classList.toggle('is-read', read.has(el.dataset.slideId)));
}

const CMP = {
  score: (a, b) => b.score - a.score || b.pct - a.pct || (b.discountRate || 0) - (a.discountRate || 0) || String(a.id).localeCompare(String(b.id)),
  popular: (a, b) => b.pct - a.pct || b.score - a.score || String(a.id).localeCompare(String(b.id)),
  // 할인순 — 연합전·기획전·모음전 같은 묶음 상품은 뒤로 (할인율 상단 왜곡 방지)
  discount: (a, b) => (a.bundle ? 1 : 0) - (b.bundle ? 1 : 0) || (b.discountRate || 0) - (a.discountRate || 0) || b.score - a.score || String(a.id).localeCompare(String(b.id)),
  // 급상승 — 몰 규모와 무관한 '몰 안 순위 상승 비율' 큰 순 (비교 기록이 없으면 동시 인기·상위권으로 대체)
  rising: (a, b) => riseScore(b) - riseScore(a) || b.score - a.score || String(a.id).localeCompare(String(b.id)),
};
const sortList = (list, key) => [...list].sort(CMP[key] || CMP.score);

/* ───────────── 급상승 (직전 수집 대비 몰 안 순위 변화) ───────────── */

const mallTotal = (p) => siteTotalById.get(p.site) || 0;

/** 몰 안 순위 역산 — collector 가 pct = (total − rank) / (total − 1) 로 저장한다 */
function mallRank(p) {
  const t = mallTotal(p);
  if (!t || t < 2) return 0;
  return Math.round(t - (Number(p.pct) || 0) * (t - 1));
}

/** 직전 스냅샷에 없던 신규 진입이면서 자기 몰 10위 안 */
function isNewTop(p) {
  if (p.rankDelta !== null) return false; // null 만 '신규 진입' (undefined = 비교 기록 자체가 없는 구버전 피드)
  const r = mallRank(p);
  return r > 0 && r <= NEW_TOP_N;
}

/** 급상승 정렬 점수(0~1) — 몰 규모가 달라도 공평하게 비율로 비교 */
function riseScore(p) {
  if (typeof p._rise === 'number') return p._rise;
  let v = 0;
  if (hasDelta) {
    if (typeof p.rankDelta === 'number') {
      const t = mallTotal(p);
      v = p.rankDelta > 0 && t > 1 ? p.rankDelta / (t - 1) : 0;
    } else if (p.rankDelta === null && isNewTop(p)) {
      v = (Number(p.pct) || 0) * 0.6; // 신규는 몰 상위 10위 안일 때만 — 큰 상승(▲) 상품보다는 뒤에
    }
  } else {
    // 이전 스냅샷 비교가 아직 없을 때: 여러 몰 동시 인기 + 몰 안 상위권 백분위
    v = ((p.crossCount || 1) - 1) * 0.5 + (Number(p.pct) || 0) * 0.5;
  }
  p._rise = v;
  return v;
}

/** 카드·히어로에 붙는 최소 배지 — 상승 ▲N(3자리 이상) 또는 NEW(몰 10위 안 신규 진입) */
function riseBadge(p) {
  if (typeof p.rankDelta === 'number') {
    if (p.rankDelta >= RISE_MIN) return { text: `▲${p.rankDelta}`, cls: 'rise-badge', label: `${p.rankDelta}자리 상승` };
    return null;
  }
  if (isNewTop(p)) return { text: 'NEW', cls: 'rise-badge is-new', label: '오늘 새로 상위권 진입' };
  return null;
}

/* ───────────── 아이콘 ───────────── */

const ICO_BOOKMARK = (on) => `<svg viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.2L5 21V4a1 1 0 0 1 1-1z"/></svg>`;
const ICO_SHARE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="M8 8l4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>`;
const ICO_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;

/* ───────────── 테마 ───────────── */

const mq = window.matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const pref = state.themePref;
  const resolved = pref === 'system' ? (mq.matches ? 'dark' : 'light') : pref;
  document.documentElement.dataset.theme = resolved;
  // v1.5.2 — 앱 다크에서 상단 상태줄·인셋·스크롤바까지 다크로 칠해지도록 color-scheme 명시 (OS 라이트 + 앱 다크에서 흰 바가 묻히는 문제)
  document.documentElement.style.colorScheme = resolved;
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0B0E16' : '#F5F5F7');
}
mq.addEventListener && mq.addEventListener('change', () => { if (state.themePref === 'system') applyTheme(); });

/* v1.5.2 — 시스템 글자 1.8배 이상 확대 감지 → html.font-x2 (하단 독 라벨을 시각적으로 숨기고 아이콘만 · aria-label 유지)
   루트 font-size(15px) 대비 1rem 글자의 실제 렌더 높이를 잰다 — Android WebView 글자 확대(textZoom)와 루트 글자 확대 모두 잡는다. */
function detectFontScale() {
  const html = document.documentElement;
  if (!document.body) return;
  let probe = document.getElementById('fsProbe');
  if (!probe) {
    probe = document.createElement('span');
    probe.id = 'fsProbe';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;pointer-events:none;display:inline-block;padding:0;margin:0;border:0;font-size:1rem;line-height:1;white-space:nowrap;';
    probe.textContent = '가Ag';
    document.body.appendChild(probe);
  }
  const ratio = probe.getBoundingClientRect().height / 15; // 루트 글자 기준 15px
  html.classList.toggle('font-x2', ratio >= 1.8);
}

/* ───────────── 데이터 ───────────── */

// v1.1 가벼운 피드 형식 — cols 배열 + 상품 한 줄 배열을 객체로 펼친다 (구버전 객체 배열도 그대로 지원)
function expandFeed(data) {
  if (!Array.isArray(data.cols) || !data.products.length || !Array.isArray(data.products[0])) {
    // 구버전: siteName 이 상품마다 있음
    return data;
  }
  const cols = data.cols;
  const sites = data.sites || [];
  data.products = data.products.map((r) => {
    const o = {};
    for (let i = 0; i < cols.length; i++) o[cols[i]] = r[i];
    const s = typeof o.site === 'number' ? sites[o.site] : null;
    const siteId = s ? s.id : String(o.site);
    return {
      id: `${siteId}:${o.id}`,
      site: siteId,
      siteName: s ? s.name : siteId,
      brand: o.brand || '',
      name: o.name,
      price: o.price,
      originalPrice: o.orig || 0,
      discountRate: o.disc || 0,
      image: o.img || '',
      url: o.url || '',
      category: o.cat || 'other',
      crossCount: o.cross || 1,
      pct: o.pct || 0,
      score: o.score || 0,
      hot: !!o.hot,
      bundle: !!o.bundle,
      // v1.3: rd(직전 대비 몰 안 순위 상승 자리 수) — 숫자=변화 · null=신규 진입 · undefined=이 열이 없는 구버전 피드
      rankDelta: o.rd,
    };
  });
  delete data.cols;
  return data;
}

/* ───────────── v1.5.0 카테고리 분류기 · 브랜드 인덱스 (기존 name·brand·cat 만 사용 · 0 추가 크롤링) ───────────── */
// 각 상품에 _macro(대분류) · _sub(소분류) · _type(아우터 세부유형) · _bkey(브랜드 키) 를 붙인다.
// 우선순위 규칙으로 상품 하나에 소분류 1개만 붙인다(중복 집계 0). 3건 미만 칸은 화면에서 자동으로 숨긴다.
const CLS = {
  outerMustang: /무스탕|mustang|시어링|shearling|무톤/i,
  outerWind: /바람막이|윈드브레이커|windbreaker|아노락|anorak|방풍|방수\s*(?:자켓|재킷|점퍼)/i,
  outerFleece: /플리스|후리스|fleece|보아|테디|teddy/i,
  outerVest: /베스트|조끼|(?:^|[^a-z])vests?(?:[^a-z]|$)/i,
  outerCoat: /코트|(?:^|[^a-z])coats?(?:[^a-z]|$)|트렌치|trench|발마칸|balmacaan|케이프|cape/i,
  outerJumper: /점퍼|(?:^|[^a-z])jumpers?(?:[^a-z]|$)|블루종|블루존|blouson|bomber|야상/i,
  outerJacket: /자켓|재킷|(?:^|[^a-z])jackets?(?:[^a-z]|$)|블레이저|blazer/i,
  outerPadding: /패딩|푸퍼|(?:^|[^a-z])puffer(?:[^a-z]|$)|다운|구스|웰론|퀼팅|퀼티드|(?:^|[^a-z])(?:quilted|padded|padding)(?:[^a-z]|$)|패디드/i,
  beautFragrance: /향수|퍼퓸|(?:^|[^a-z])(?:edp|edt|parfum)(?:[^a-z]|$)|오\s*드\s*퍼퓸|니치향/i,
  beautFragranceBrand: /퍼퓸|parfum|소스피로|레르드사봉|이스뜨와/i,
  beautCleansing: /클렌징|세안|필링|스크럽|클렌저|cleansing|약산성\s*폼|워시/i,
  beautMakeup: /립\s*(?:스틱|밤|글로스|틴트|라이너|오일|플럼퍼|펜슬|세린|슬리핑|마스크|케어)|립밤|립스틱|립글로스|립틴트|립케어|(?:^|[^a-z])lip\s*(?:stick|balm|gloss|tint|oil|liner|mask|care|serum)|틴트|틴티드|쿠션|파운데이션|컨실러|섀도|쉐도우|마스카라|하이라이터|블러쉬|블러셔|치크|파우더|프라이머|아이라이너|펜슬\s*라이너|브로우|브로우카라|아이팔레트|네일|치크무스|하이라이팅|메이크업|픽서|프렙|글로스|퍼프|눈썹|라이너|(?:^|\s)립(?:\s|$)|메이커|펜슬|프로타주/i,
  beautHairbody: /샴푸|린스|트리트먼트|컨디셔너|헤어|두피|바디|핸드\s*크림|핸드크림|풋크림|치약|칫솔|가글|제모|드라이기|드라이\s*기|고데기|괄사|마사지기|입욕제|비누|스칼프|본드\s*스무더|봉고데기|구강|큐티클|리추얼|(?:^|\s)오일(?:\s|$)/i,
  beautSkincare: /세럼|앰플|토너|로션|스킨|에센스|마스크\s*팩|마스크팩|스킨팩|시트\s*마스크|시트팩|(?:^|[^a-z])(?:serum|toner|ampoule|essence)(?:[^a-z]|$)|크림|패드|미스트|레티놀|나이아신|히알루론|보습|각질|수딩|진정|리프팅|아이크림|캡슐|겔\s*마스크|패치/i,
  shoeBoots: /부츠|(?:^|[^a-z])boots?(?:[^a-z]|$)|워커|방한화|패딩화|앵클|윈터\s*슈즈/i,
  shoeSlipper: /슬리퍼|샌들|(?:^|[^a-z])sandals?(?:[^a-z]|$)|슬라이드|(?:^|\s)뮬(?:\s|$)|(?:^|[^a-z])mules?(?:[^a-z]|$)|클로그|(?:^|[^a-z])clogs?(?:[^a-z]|$)|쪼리|실내화/i,
  shoeLoafer: /로퍼|(?:^|[^a-z])loafers?(?:[^a-z]|$)|구두|메리\s*제인|메리제인|mary\s*jane|플랫|(?:^|[^a-z])flats?(?:[^a-z]|$)|펌프스|pumps?|(?:^|[^a-z])heels?(?:[^a-z]|$)|더비|옥스포드|모카신/i,
  shoeSneakers: /스니커즈|(?:^|[^a-z])sneakers?(?:[^a-z]|$)|운동화|러닝화|러닝|트레이너|trainers?|워킹화|농구화|축구화|조던|에어\s*맥스|에어\s*포스|코르테즈|덩크|와플\s*레이서|보메로|P-?6000|V5\s*RNR|마인드\s*001|리액트|이니시에이터|플렉스|문\s*슈|XT-|GTX|스케이트|어그|(?:^|[^a-z])ugg(?:[^a-z]|$)|슬립\s*온|러너|에어리/i,
  shoeSneakerBrand: /^(나이키|뉴발란스|살로몬|반스|아식스|푸마|휠라|스케쳐스|미즈노|어그|닥터마틴|아디다스|컨버스)$/i,
  shoeSneakerName: /나이키|아디다스|푸마|휠라|아식스|컨버스|반스|뉴발란스|살로몬|스케쳐스|미즈노|언더아머|리복|조던/,
  shoeSlipperBrand: /^크록스$/i,
  shoeSlipperName: /크록스/,
  shoeBootBrand: /^베어파우$/i,
  shoeBootName: /베어파우/,
};
// cat === 'other' 에서 제목 키워드로 구출하는 규칙 — 먼저 맞는 하나가 이긴다.
// 티켓·발찌·플로피햇·주방·가구·가전 같은 0~2건 잡화는 칸을 만들지 않고 '기타'에 남긴다.
const CLS_OTHER = [
  ['acc', 'bag', /가방(?!요리사)|백팩|숄더백|토트백|크로스백|에타백|사첼|버킷백|호보|(?:^|[^a-z])(?:bag|bags|backpack|tote|satchel|pouch|clutch|wallet|baguette)(?:[^a-z]|$)|지갑|백(?=_|$)|숄더\s*백|토트\s*백|크로스\s*백|호보\s*백|미니\s*백|shoulder/i],
  ['acc', 'hat', /비니|볼캡|ball\s*cap|바라클라바|balaclava|beanie|모자(?!\s*관리)|귀달이|이어플랩|버킷햇|(?:^|[^a-z])(?:cap|hat)(?:[^a-z]|$)|(?:대드|신솔로|리믹스)\s*햇/i],
  ['apparel', 'skirt', /스커트|치마|skirt/i],
  ['apparel', 'onepiece', /원피스|드레스|(?:^|[^a-z])(?:dress|dresses)(?:[^a-z]|$)/i],
  ['apparel', 'homewear', /잠옷|파자마|홈웨어|슬립\s*웨어|수면잠옷|pajamas?|sleepwear/i],
  ['apparel', 'underwear', /언더웨어|이너웨어|속옷|팬티|드로즈|트렁크|브라탑|브래지어|브라렛|노와이어|캡내장|브라\s*(?:세트|&)|브라팬티|팬티라이너/i],
  ['apparel', 'pants', /데님\s*팬츠|팬츠|청바지|밴딩\s*진|(?:^|\s)진(?=\s|$)|레깅스|타이즈/i],
  ['apparel', 'knit', /뷔스티에\s*니트|니트\s*세트/i],
  ['apparel', 'top', /블라우스|베이스레이어|셔츠|티셔츠|맨투맨/i],
  ['acc', 'accessory', /머플러|목도리|스카프|장갑|양말|삭스|넥워머|넥커버|벨트|목걸이|귀걸이|반지|팔찌|브레이슬릿|이어링|earrings?|necklace|bracelet|펜던트|시계|선글라스|안경|키링|muffler|scarf|gloves|socks|belt/i],
];

const brandKeyOf = (brand) => String(brand || '').trim().replace(/\s+/g, ' ').toLowerCase();
const brandDisplay = (brand) => String(brand || '').trim().replace(/\s+/g, ' ');

function outerTypeOf(p) {
  if (p.category === 'padding') return 'padding';
  const n = p.name || '';
  if (CLS.outerMustang.test(n)) return 'mustang';
  if (CLS.outerWind.test(n)) return 'wind';
  if (CLS.outerFleece.test(n)) return 'fleece';
  if (CLS.outerVest.test(n)) return 'vest';
  if (CLS.outerCoat.test(n)) return 'coat';
  if (CLS.outerJumper.test(n)) return 'jumper';
  if (CLS.outerJacket.test(n)) return 'jacket';
  if (CLS.outerPadding.test(n)) return 'padding';
  return '';
}

function classifyProduct(p) {
  const cat = p.category || 'other';
  const n = p.name || '';
  const b = p.brand || '';
  p._bkey = brandKeyOf(b);
  p._type = '';
  if (cat === 'outer' || cat === 'padding') { p._macro = 'apparel'; p._sub = 'outer'; p._type = outerTypeOf(p); return; }
  if (cat === 'knit') { p._macro = 'apparel'; p._sub = 'knit'; return; }
  if (cat === 'longsleeve') { p._macro = 'apparel'; p._sub = 'top'; return; }
  if (cat === 'pants') { p._macro = 'apparel'; p._sub = 'pants'; return; }
  if (cat === 'shoes') {
    let sub = '';
    if (CLS.shoeBoots.test(n)) sub = 'boots';
    else if (CLS.shoeSlipper.test(n)) sub = 'slipper';
    else if (CLS.shoeLoafer.test(n)) sub = 'loafer';
    else if (CLS.shoeSneakers.test(n)) sub = 'sneakers';
    if (!sub) {
      if (CLS.shoeSlipperBrand.test(b) || CLS.shoeSlipperName.test(n)) sub = 'slipper';
      else if (CLS.shoeBootBrand.test(b) || CLS.shoeBootName.test(n)) sub = 'boots';
      else if (CLS.shoeSneakerBrand.test(b) || CLS.shoeSneakerName.test(n)) sub = 'sneakers';
    }
    p._macro = 'shoes'; p._sub = sub || 'shoes_etc'; return;
  }
  if (cat === 'beauty') {
    let sub = '';
    if (CLS.beautFragrance.test(n) || CLS.beautFragranceBrand.test(b)) sub = 'fragrance';
    else if (CLS.beautCleansing.test(n)) sub = 'cleansing';
    else if (CLS.beautMakeup.test(n)) sub = 'makeup';
    else if (CLS.beautHairbody.test(n)) sub = 'hairbody';
    else if (CLS.beautSkincare.test(n)) sub = 'skincare';
    p._macro = 'beauty'; p._sub = sub || 'beauty_etc'; return;
  }
  if (cat === 'living' || cat === 'food') { p._macro = 'life'; p._sub = cat; return; }
  // cat === 'other' — 제목 키워드로 구출, 어디에도 안 맞으면 기타
  for (const [macro, sub, re] of CLS_OTHER) {
    if (re.test(n)) { p._macro = macro; p._sub = sub; return; }
  }
  p._macro = 'etc'; p._sub = '';
}

function classifyProducts() {
  macroTotals = {}; subTotals = {}; typeTotals = {}; catCounts = {};
  for (const p of feed.products) {
    classifyProduct(p);
    const c = p.category || 'other';
    catCounts[c] = (catCounts[c] || 0) + 1;
    macroTotals[p._macro] = (macroTotals[p._macro] || 0) + 1;
    if (p._sub) {
      const k = `${p._macro}/${p._sub}`;
      subTotals[k] = (subTotals[k] || 0) + 1;
    }
    if (p._type) typeTotals[p._type] = (typeTotals[p._type] || 0) + 1;
  }
  totalCount = feed.products.length;
  buildBrandIndex();
  // 피드가 갱신돼 선택한 분류·브랜드가 사라졌으면 전체로 되돌린다
  if (state.macro !== 'all' && !macroTotals[state.macro]) { state.macro = 'all'; state.sub = ''; state.type = ''; }
  if (state.sub && !subTotals[`${state.macro}/${state.sub}`]) { state.sub = ''; state.type = ''; }
  if (state.type && !typeTotals[state.type]) state.type = '';
  state.brands = state.brands.filter((k) => brandIndex.has(k));
}

function buildBrandIndex() {
  brandIndex = new Map();
  const rawCounts = new Map(); // key → Map(원본 표기 → 건수)
  for (const p of feed.products) {
    const k = p._bkey;
    if (!k) continue;
    const raw = brandDisplay(p.brand);
    let m = rawCounts.get(k);
    if (!m) { m = new Map(); rawCounts.set(k, m); }
    m.set(raw, (m.get(raw) || 0) + 1);
  }
  for (const [k, m] of rawCounts) {
    let name = k, best = 0, total = 0;
    for (const [raw, n] of m) { total += n; if (n > best) { best = n; name = raw; } }
    brandIndex.set(k, { key: k, name, total });
  }
  brandsByCount = [...brandIndex.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'ko'));
}

/* ───────────── 몰별 가격 비교 (N곳 인기 교차 상품 → 오퍼 묶기) ───────────── */
// 수집기 ranking.mjs 의 교차 매칭 규칙(상품명 토큰·브랜드·숫자 모델)을 그대로 옮겨,
// feed.json 의 crossCount ≥ 2 상품들끼리 같은 상품을 묶어 몰별 가격 오퍼 목록을 만든다.
const STOP = new Set([
  '남성', '여성', '공용', 'unisex', '무료배송', '세일', '기획', '신상', '단독', '특가', '최초가', '할인',
  '정품', '공식', '한정', '리오더', '베스트', 'best', 'sale', 'new', 'women', 'men', '기획전', '증정',
  '사은품', '선물', '세트', 'set', 'pack', '추가', '출시', '품절', '예약', '당일', '새벽', '무료', '배송',
  'color', 'colors', '컬러',
]);
const QUALIFIER_RE = /주니어|키즈|리틀키즈|유아|아동|성인|남아|여아|슬림|와이드|오버핏|크롭|롱|숏|미니|맥시|기모|안기모|기장|색상|컬러|color/i;

function normText(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9가-힣]+/g, ' ')
    .trim();
}
function brandKey(brand) {
  const k = normText(brand).replace(/\s+/g, '');
  return k.length >= 1 ? k : '';
}
function nameTokens(name) {
  const out = [];
  for (const t of normText(name).split(/\s+/)) {
    if (t.length < 2) continue;
    if (STOP.has(t)) continue;
    if (/^\d+$/.test(t) && t.length < 3) continue;
    if (/^[a-z]{1,2}$/.test(t) && t !== 'acg') continue;
    if (!out.includes(t)) out.push(t);
  }
  return out;
}
function prepMatch(p) {
  if (p._bk === undefined) {
    p._bk = brandKey(p.brand);
    p._tokens = nameTokens(p.name).filter((t) => !(p._bk && p._bk.includes(t)));
  }
  return p;
}
function isSameProduct(a, b) {
  prepMatch(a); prepMatch(b);
  const ta = a._tokens, tb = b._tokens;
  if (!ta.length || !tb.length) return false;
  const ba = a._bk, bb = b._bk;
  if (ba && bb && ba !== bb) return false;
  let shared = 0;
  for (const t of ta) if (tb.includes(t)) shared += 1;
  if (!shared) return false;
  const na = ta.filter((t) => /\d/.test(t));
  const nb = tb.filter((t) => /\d/.test(t));
  if (na.length && nb.length && !na.some((t) => tb.includes(t))) return false;
  const jac = shared / (ta.length + tb.length - shared);
  if (ba && bb) {
    const sa = normText(a.name).replace(/\s+/g, '');
    const sb = normText(b.name).replace(/\s+/g, '');
    const short = sa.length <= sb.length ? sa : sb;
    const long = sa.length <= sb.length ? sb : sa;
    if (short.length >= 8 && long.includes(short)) {
      const extra = long.replace(short, '');
      if (!QUALIFIER_RE.test(extra)) return true;
    }
    if (shared >= 2 && jac >= 0.6) return true;
    if (shared >= 1 && jac >= 0.8) return true;
    return false;
  }
  return shared >= 3 && jac >= 0.8;
}

let offersByProduct = new Map(); // 상품 id → 가격 낮은 순 오퍼 배열 (교차 상품만)
function buildCrossOffers() {
  offersByProduct = new Map();
  if (!feed) return;
  const cross = feed.products.filter((p) => (p.crossCount || 1) >= 2);
  if (cross.length < 2) return;
  const n = cross.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (cross[i].site === cross[j].site) continue;
      if (find(i) === find(j)) continue;
      if (isSameProduct(cross[i], cross[j])) parent[find(j)] = find(i);
    }
  }
  const groups = new Map();
  cross.forEach((p, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(p); });
  for (const g of groups.values()) {
    if (new Set(g.map((x) => x.site)).size < 2) continue;
    // 몰별로 가장 저렴한 오퍼 하나씩 → 가격 낮은 순 (몰별 가격 비교)
    const bySite = new Map();
    for (const o of g) {
      const cur = bySite.get(o.site);
      if (!cur || o.price < cur.price || (o.price === cur.price && o.score > cur.score)) bySite.set(o.site, o);
    }
    const mallOffers = [...bySite.values()].sort((a, b) => a.price - b.price || b.score - a.score || String(a.id).localeCompare(String(b.id)));
    if (mallOffers.length < 2) continue;
    for (const p of g) offersByProduct.set(p.id, mallOffers);
  }
}

/* ───────────── 피드 불러오기 (v1.3.3 — feed 브랜치 raw 라이브 + main raw 비교 + 로컬 폴백) ───────────── */
// 자동 수집 커밋은 전용 feed 브랜치에만 쌓이고 그 브랜치는 Vercel 자동 배포가 꺼져 있다(app/vercel.json git.deploymentEnabled.feed=false)
// → 피드가 갱신돼도 Vercel 재배포(무료 Hobby 일일 배포 한도)를 쓰지 않는다.
// 배포본(Vercel)은 feed 브랜치 raw 와 main 브랜치 raw 를 함께 받아 generatedAt 이 더 최신인 쪽을 쓴다
// (갤럭시북 수집기가 아직 main 에 푸시하는 동안에도 옛 쪽으로 굳지 않게).
// 로컬 개발(localhost · file:) · 네이티브 앱(os-app) · 오프라인 · 원격 실패/타임아웃이면 배포본에 들어 있는 ./data/feed.json 으로 폴백.
const FEED_URL_LOCAL = './data/feed.json';
const FEED_URL_REMOTE_FEED = 'https://raw.githubusercontent.com/seongjoocho/oneulshopping/feed/app/data/feed.json';
const FEED_URL_REMOTE_MAIN = 'https://raw.githubusercontent.com/seongjoocho/oneulshopping/main/app/data/feed.json';
const FEED_REMOTE_TIMEOUT_MS = 12000; // v1.7.1: 3,000~5,000건 피드(약 1.4MB)도 모바일 첫 진입에서 받도록 6초 → 12초
const FEED_STALE_MS = 3 * 60 * 60 * 1000; // v1.7.1 — '이전 목록' 기준 90분 → 3시간 (60분 주기 수집·미러 지연 여유, 3시간 넘은 피드는 계속 정직하게 표시)

function isLocalDev() {
  if (location.protocol === 'file:') return true;
  const h = location.hostname;
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}

// 네이티브 앱(Capacitor)은 mobile/src/native.js 가 fetch('./data/feed.json') 를 가로채 siteUrl 원격 피드로 바꾼다 — 기존 경로 그대로 둔다
function isNativeApp() {
  return document.documentElement.classList.contains('os-app');
}

// GitHub raw 는 cache-control: max-age=300 → 분 단위 쿼리로 매분 새 URL 을 만들어 최신 파일을 바로 받는다
function feedCacheBust() {
  return new Date().toISOString().slice(0, 16).replace(/\D/g, '');
}

// 피드가 갱신된 시각(ms) — feed raw 와 main raw 중 더 최신을 고르는 기준
function feedTimeMs(data) {
  const n = Number(data?.generatedAtMs);
  if (Number.isFinite(n) && n > 0) return n;
  const t = Date.parse(data?.generatedAt || '');
  return Number.isFinite(t) ? t : 0;
}

async function fetchFeedJson(url, timeoutMs = 0) {
  const ctrl = timeoutMs && typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
  try {
    const res = await fetch(url, ctrl ? { cache: 'no-store', signal: ctrl.signal } : { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !Array.isArray(data.products)) throw new Error('데이터 형식 오류');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// v1.6.3 — 첫 로딩 가속: feed raw · main raw · 같은 사이트 ./data/feed.json 을 동시에 출발시켜
// Promise.any 로 "먼저 성공·유효 파싱된 쪽"을 즉시 그린다(한쪽 404·실패해도 나머지가 이어받는다).
// 경쟁에서 진 쪽이 더 최신(generatedAtMs)이면 onBetter 로 교체해 신선도는 그대로 지킨다.
function anyValidFeed(promises) {
  if (typeof Promise.any === 'function') return Promise.any(promises);
  return Promise.allSettled(promises).then((rs) => {
    const ok = rs.find((r) => r.status === 'fulfilled');
    if (ok) return ok.value;
    throw new Error('모든 피드 소스 실패');
  });
}

async function fetchFeed(onBetter) {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (!isLocalDev() && !isNativeApp() && !offline) {
    const v = feedCacheBust();
    const jobs = [
      { branch: 'feed', url: `${FEED_URL_REMOTE_FEED}?v=${v}`, timeout: FEED_REMOTE_TIMEOUT_MS },
      { branch: 'main', url: `${FEED_URL_REMOTE_MAIN}?v=${v}`, timeout: FEED_REMOTE_TIMEOUT_MS },
      { branch: 'site', url: FEED_URL_LOCAL, timeout: FEED_REMOTE_TIMEOUT_MS },
    ];
    const raced = jobs.map((job) => fetchFeedJson(job.url, job.timeout).then((data) => {
      if (!isFeedData(data)) throw new Error('빈 피드');
      return { data, branch: job.branch, source: job.branch === 'site' ? 'site' : 'remote' };
    }));
    try {
      const first = await anyValidFeed(raced);
      offlineFromFetch = false;
      updateOfflineBanner();
      // 나머지 경쟁자도 끝까지 보고, 더 최신 피드가 있으면 조용히 교체(신선도 유지)
      Promise.allSettled(raced).then((settled) => {
        const ok = settled.filter((r) => r.status === 'fulfilled').map((r) => r.value);
        ok.sort((a, b) => feedTimeMs(b.data) - feedTimeMs(a.data));   // 최신 피드 우선 (같으면 먼저 도착한 쪽)
        const best = ok[0];
        if (best && best !== first && feedTimeMs(best.data) > feedTimeMs(first.data)) onBetter?.(best);
      });
      return { data: first.data, source: first.source, branch: first.branch };
    } catch {
      // 경쟁한 세 곳 모두 실패 → 아래 로컬 폴백 경로로
    }
  }
  /* v1.7.1 — 경쟁 모두 실패 뒤 폴백이 성공하면 정상 로드이므로 오프라인 배너를 반드시 해제.
     폴백마저 실패했을 때만 오프라인 상태를 켜고 오류를 올린다. */
  try {
    const data = await fetchFeedJson(FEED_URL_LOCAL);
    offlineFromFetch = false;
    updateOfflineBanner();
    return { data, source: 'local', branch: 'local' };
  } catch (err) {
    offlineFromFetch = true;
    updateOfflineBanner();
    throw err;
  }
}

const isFeedData = (d) => !!d && Array.isArray(d.products) && d.products.length > 0;

/** v1.6.0 — 콜드스타트 선렌더: 앱 캐시/번들(native 스냅샷) → 웹 캐시 → 로컬 번들 순으로 즉시 돌려준다 */
async function preloadFeedSnapshot() {
  if (typeof window.__appFeedSnapshot === 'function') {
    try { const snap = await window.__appFeedSnapshot(); if (isFeedData(snap)) return snap; } catch { /* 무시 */ }
  }
  if (isNativeApp()) return null;   // 앱에서 로컬 경로는 native fetch 가로채기로 원격을 기다리므로 스냅샷이 없으면 바로 원격으로
  const cached = lsGet(LS.feedCache, null);
  if (isFeedData(cached)) return cached;
  try { const local = await fetchFeedJson(FEED_URL_LOCAL); return isFeedData(local) ? local : null; } catch { return null; }
}

function applyFeedData(data, source = 'local', branch = 'local') {
  if (!isFeedData(data)) throw new Error('데이터 형식 오류');
  document.documentElement.dataset.feedSource = source;   // 'remote' | 'local' | 'cache' (QA·디버그용)
  document.documentElement.dataset.feedBranch = branch;   // 'feed' | 'main' | 'local' | 'cache'
  feed = expandFeed(data);
  productIndex = new Map(feed.products.map((p) => [p.id, p]));
  siteTotalById = new Map((feed.sites || []).map((s) => [s.id, Number(s.count) || 0]));
  siteVerifiedById = new Map((feed.sites || []).map((s) => {
    const t = Date.parse(s.fetchedAt || '');
    return [s.id, Number.isFinite(t) && t > 0 ? t : Number(feed.generatedAtMs) || 0];
  }));
  hasDelta = feed.products.some((p) => typeof p.rankDelta === 'number');
  classifyProducts();
  buildCrossOffers();
  // 저장함·최근 본 상품·빠른 비교 트레이 중 사라진 상품 정리
  state.saved = state.saved.filter((id) => productIndex.has(id));
  state.recent = state.recent.filter((id) => productIndex.has(id));
  state.tray = state.tray.filter((id) => productIndex.has(id));
  lsSet(LS.saved, state.saved);
  lsSet(LS.recent, state.recent);
}

async function loadFeed(silent = false) {
  const { data, source, branch } = await fetchFeed(upgradeFeed);
  const trayBefore = state.tray.length;
  applyFeedData(data, source, branch);
  if (!isNativeApp()) lsSet(LS.feedCache, data);   // v1.6.0 — 다음 콜드스타트 선렌더용 (앱은 native 캐시가 따로 있음)
  if (!silent || trayBefore !== state.tray.length) renderTray();
  if (!silent) render();
}

/** v1.6.3 — Promise.any 경쟁에서 이긴 피드가 먼저 그려진 뒤, 더 최신 피드가 도착하면 조용히 교체 */
function upgradeFeed(best) {
  if (!best || !isFeedData(best.data)) return;
  applyFeedData(best.data, best.source, best.branch);
  if (!isNativeApp()) lsSet(LS.feedCache, best.data);
  renderChips();
  render();
  renderTray();
}

let refreshing = false;
/** v1.6.0 — 새로고침 버튼과 당겨서 새로고침이 공유 (동시 실행 잠금) */
async function refreshFeed() {
  if (refreshing) return false;
  refreshing = true;
  try {
    await loadFeed(true);
    offlineFromFetch = false;   // v1.7.1 — 새로고침·재시도 성공 시 오프라인 배너 상태 확실히 해제
    updateOfflineBanner();
    renderChips();
    render();
    haptic('success');
    toast('최신 목록으로 불러왔어요');
    return true;
  } catch {
    haptic('warning');
    toast('불러오지 못했어요 · 잠시 뒤 다시');
    return false;
  } finally {
    refreshing = false;
  }
}

/* v1.6.0 — 오프라인 배너 (navigator.onLine === false 또는 네이티브/원격 실패 신호) */
function updateOfflineBanner() {
  const banner = $('#offlineBanner');
  if (!banner) return;
  const offline = (typeof navigator !== 'undefined' && navigator.onLine === false) || offlineFromNative || offlineFromFetch;
  banner.hidden = !offline;
}

/* ───────────── 카테고리 (대분류 → 소분류 → 아우터 세부유형) ───────────── */

function hasSubs(macro) { return !!(SUB_ORDER[macro] && SUB_ORDER[macro].length); }
function visibleSubKeys(macro, counts) {
  const order = SUB_ORDER[macro] || [];
  return order.filter((s) => (counts[s] || 0) >= MIN_BUCKET || (state.macro === macro && state.sub === s));
}
function visibleTypeKeys(counts) {
  return TYPE_ORDER.filter((t) => (counts[t] || 0) >= MIN_BUCKET || (state.macro === 'apparel' && state.sub === 'outer' && state.type === t));
}

function matchCategory(p) {
  if (state.macro === 'all') return true;
  if (p._macro !== state.macro) return false;
  if (state.sub && p._sub !== state.sub) return false;
  if (state.macro === 'apparel' && state.sub === 'outer' && state.type && p._type !== state.type) return false;
  return true;
}

function applyCommonFilters(list) {
  let out = list;
  if (state.malls.length) { const set = new Set(state.malls); out = out.filter((p) => set.has(p.site)); }
  if (state.hot) out = out.filter((p) => p.hot);
  if (state.cross) out = out.filter((p) => (p.crossCount || 1) >= 2);
  return out;
}

// 현재 카테고리(대분류+소분류+유형)에 맞는 상품 — 쇼핑몰·화제·N곳 필터 포함, 브랜드 필터 제외 (브랜드 칩·검색 시트용)
function categoryScope() {
  if (!feed) return [];
  return applyCommonFilters(feed.products.filter(matchCategory));
}
// 현재 대분류만 맞는 상품 — 2번째 줄 소분류 칩의 실시간 건수용 (브랜드·소분류 필터 제외)
function macroScope() {
  if (!feed) return [];
  if (state.macro === 'all') return applyCommonFilters(feed.products);
  return applyCommonFilters(feed.products.filter((p) => p._macro === state.macro));
}
function subCountsLive() {
  const counts = {};
  for (const p of macroScope()) counts[p._sub] = (counts[p._sub] || 0) + 1;
  return counts;
}
function typeCountsLive() {
  const counts = {};
  for (const p of macroScope()) if (p._sub === 'outer' && p._type) counts[p._type] = (counts[p._type] || 0) + 1;
  return counts;
}
function brandCountsLive() {
  const counts = new Map();
  for (const p of categoryScope()) if (p._bkey) counts.set(p._bkey, (counts.get(p._bkey) || 0) + 1);
  return counts;
}
function activeLabel() {
  if (state.macro === 'all') return '';
  if (state.macro === 'apparel' && state.sub === 'outer' && state.type) return TYPE_LABEL[state.type] || '';
  if (state.sub) return SUB_LABEL[state.sub] || '';
  return MACRO_LABEL[state.macro] || '';
}
function activeCategoryKey() {
  // 딥링크·세션용 대표 키 (예: padding · outer · knit · bag / 의류 전체는 apparel)
  if (state.macro === 'all') return 'all';
  if (state.macro === 'apparel' && state.sub === 'outer' && state.type) return state.type;
  if (state.sub) return state.sub;
  return state.macro;
}
function hasActiveFilters() {
  return state.macro !== 'all' || !!state.sub || !!state.type || state.brands.length > 0 || state.malls.length > 0 || state.hot || state.cross;
}

/* ───────────── 필터 · 목록 ───────────── */

function currentList() {
  if (!feed) return [];
  let list = categoryScope();
  if (state.brands.length) {
    const set = new Set(state.brands);
    list = list.filter((p) => p._bkey && set.has(p._bkey));
  }
  const sorted = sortList(list, state.sort);
  // v1.7.4 — 내 취향(관심 쇼핑몰) 우선: 고른 몰 상품을 먼저, 나머지는 같은 정렬 순서 그대로 뒤에 둔다
  // (같은 그룹 안에서는 기존 정렬 그대로라 순위가 흔들리지 않는다)
  if (!tasteActive()) return sorted;
  const taste = new Set(state.taste);
  const mine = [];
  const rest = [];
  for (const p of sorted) (taste.has(p.site) ? mine : rest).push(p);
  return mine.concat(rest);
}

/* ───────────── v1.7.4 관심 쇼핑몰(내 취향) 3~5곳 ───────────── */
// 저장: osho.taste.v1 = { malls: [siteId...], asked: true, skipped: bool }
// 기존 키(osho.malls.v1 · 쇼핑몰 선택 필터)에 이미 고른 곳이 있으면 새 시트를 묻지 않고 취향으로 이어받는다.
function tasteActive() {
  // 쇼핑몰 필터를 직접 걸었을 때는 그 선택을 우선한다 (취향 접기는 필터 없을 때만)
  return state.taste.length > 0 && state.malls.length === 0;
}
function tasteMallNames() {
  if (!feed) return [];
  return state.taste.map((id) => feed.sites.find((s) => s.id === id)?.name || id);
}
function saveTaste() {
  lsSet(LS.taste, { malls: state.taste, asked: true, skipped: !state.taste.length, updatedAt: Date.now() });
  tasteAsked = true;
}
function loadTaste() {
  const raw = lsGet(LS.taste, null);
  if (raw && typeof raw === 'object' && raw.asked) {
    tasteAsked = true;
    state.taste = Array.isArray(raw.malls) ? raw.malls.filter((x) => typeof x === 'string').slice(0, TASTE_MAX) : [];
    return;
  }
  // 기존 쇼핑몰 필터 키 재사용 — 이미 골라 둔 곳이 있으면 그것을 관심 쇼핑몰로 이어받는다
  if (Array.isArray(state.malls) && state.malls.length) {
    state.taste = state.malls.filter((x) => typeof x === 'string').slice(0, TASTE_MAX);
    tasteAsked = true;
    lsSet(LS.taste, { malls: state.taste, asked: true, skipped: false, seededFrom: LS.malls, updatedAt: Date.now() });
  }
}
/** 피드를 받은 뒤: 지금 없는 몰은 취향에서 정리하고, 아직 한 번도 안 물었으면 첫 실행 시트를 띄운다 */
function reconcileTaste() {
  if (!feed) return;
  if (state.taste.length) {
    const valid = state.taste.filter((id) => feed.sites.some((s) => s.id === id));
    if (valid.length !== state.taste.length) { state.taste = valid; if (tasteAsked) saveTaste(); }
  }
  if (!tasteAsked && state.view === 'rank' && !anySheetVisible()) {
    clearTimeout(reconcileTaste._t);
    reconcileTaste._t = setTimeout(() => {
      if (!tasteAsked && state.view === 'rank' && feed && $('#tasteSheet')?.hidden && !anySheetVisible()) openTasteSheet(false);
    }, 700);
  }
}
function tasteSheetListHtml() {
  if (!feed || !tasteDraft) return '';
  return feed.sites.map((s) => {
    const on = tasteDraft.has(s.id);
    const cls = !s.ok ? 'off' : (s.stale ? 'stale' : '');
    return `<button class="mall-btn taste-btn ${on ? 'is-on' : ''}" type="button" data-taste="${esc(s.id)}" aria-pressed="${on}">
      <span class="mall-dot ${cls}" aria-hidden="true"></span>
      <span class="mall-btn-txt"><span class="mall-btn-name">${esc(s.name)}</span><span class="mall-btn-count">${Number(s.count || 0).toLocaleString()}개</span></span>
      <span class="mall-check">${ICO_CHECK}</span>
    </button>`;
  }).join('');
}
function syncTasteSheetFoot() {
  const n = tasteDraft ? tasteDraft.size : 0;
  const count = $('#tasteCount');
  if (count) count.textContent = `${n}/${TASTE_MAX}곳`;
  const hint = $('#tasteHint');
  if (hint) hint.textContent = n < TASTE_MIN ? `${TASTE_MIN}곳 이상 골라 주세요` : (n >= TASTE_MIN ? '고른 몰 상품을 홈에 먼저 보여 드려요' : `${TASTE_MIN}~${TASTE_MAX}곳`);
  const apply = $('#tasteApplyBtn');
  if (apply) apply.disabled = n < TASTE_MIN || n > TASTE_MAX;
}
function renderTasteSheet() {
  $('#tasteGrid').innerHTML = tasteSheetListHtml();
  syncTasteSheetFoot();
}
function openTasteSheet(fromSettings = false) {
  if (!feed) return;
  tasteSheetFromSettings = !!fromSettings;
  tasteDraft = new Set(state.taste);
  const skip = $('#tasteSkipBtn');
  if (skip) skip.textContent = tasteSheetFromSettings ? '닫기' : '건너뛰기';
  renderTasteSheet();
  haptic('selection');
  openSheetBackdrop($('#tasteSheet'), $('#tasteSheetClose'));
}
function closeTasteSheet(vy) {
  const bd = $('#tasteSheet');
  if (!bd || bd.hidden || bd.classList.contains('is-closing')) return;
  haptic('selection');
  closeSheetBackdrop(bd, undefined, typeof vy === 'number' ? vy : 0);
}
function applyTasteDraft() {
  if (!tasteDraft) return;
  const n = tasteDraft.size;
  if (n < TASTE_MIN || n > TASTE_MAX) { toast(`${TASTE_MIN}~${TASTE_MAX}곳을 골라 주세요`); return; }
  // 몰 순서는 피드에 보이는 순서로 정리해 저장한다
  state.taste = feed.sites.map((s) => s.id).filter((id) => tasteDraft.has(id));
  state.tasteExpanded = false;
  state.limit = PAGE;
  saveTaste();
  haptic('success');
  closeTasteSheet();
  toast(`관심 쇼핑몰 ${state.taste.length}곳을 먼저 보여 드려요`);
  render();
}
function skipTaste() {
  state.taste = [];
  state.tasteExpanded = false;
  saveTaste();
  haptic('selection');
  closeTasteSheet();
  toast('관심 쇼핑몰은 설정에서 언제든 고를 수 있어요');
  render();
}
function clearTaste() {
  state.taste = [];
  state.tasteExpanded = false;
  saveTaste();
  haptic('impact');
  render();
}

/* ───────────── 공통 조각 ───────────── */

function discHtml(p, cls = '') {
  // 정가(originalPrice)가 없으면 할인율을 띄우지 않는다 (근거 없는 할인율 방지)
  if (!p.discountRate || p.discountRate <= 0 || !p.originalPrice || p.originalPrice <= p.price) return '';
  return `<span class="disc ${cls}">${Math.round(p.discountRate)}%</span>`;
}

function toolsHtml(p, rank = 0) {
  const on = state.saved.includes(p.id);
  return `<button class="tool-btn ${on ? 'is-on' : ''}" type="button" data-save="${esc(p.id)}" aria-label="${on ? '저장 취소' : '저장'}" aria-pressed="${on}" title="${on ? '저장 취소' : '저장'}">${ICO_BOOKMARK(on)}</button>`
    + `<button class="tool-btn" type="button" data-share="${esc(p.id)}" data-rank="${Number(rank) || 0}" aria-label="공유" title="공유">${ICO_SHARE}</button>`;
}

/* ───────────── 이미지 프레임 (3:4 · 스켈레톤 · contain 자동 감지) ───────────── */

// 썸네일은 화면 근처(±600px)에 들어올 때 미리 불러온다
const thumbObserver = ('IntersectionObserver' in window) ? new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const img = entry.target;
    thumbObserver.unobserve(img);
    if (img.dataset.src) loadThumbSrc(img);
  }
}, { rootMargin: '600px 0px' }) : null;

/* v1.7.2~1.7.3 — iOS WKWebView 4단 이미지 로딩 안전망 (data-retry-stage 가드 · 무한 루프 없음)
   · 1차: 원본 URL — loading="eager" + rAF/150ms/1.5s complete·naturalWidth 재확인
   · 2차 (retryStage='1'): 첫 error → referrerpolicy 제거 후 400ms 뒤 원본 URL 1회 재시도
   · 3차 (retryStage='2'): 2차도 실패 → wsrv.nl 이미지 프록시(480px webp)로 우회 (원본은 dataset.origSrc, 이미 wsrv.nl이면 스킵)
   · 4차: 3차마저 실패 → is-broken 처리 → 깔끔한 '오쇼' 폴백 아이콘 */
function scheduleThumbChecks(img) {
  if (!img || img.dataset.thumbDone === '1') return;
  clearThumbChecks(img);
  const check = () => { if (img.dataset.thumbDone !== '1') syncThumbState(img); };
  const raf = (typeof requestAnimationFrame === 'function') ? requestAnimationFrame(check) : 0;
  const t1 = setTimeout(check, 150);
  const t2 = setTimeout(check, 1500);
  img._thumbChecks = { raf, t1, t2 };
}
function clearThumbChecks(img) {
  const c = img && img._thumbChecks;
  if (!c) return;
  if (c.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(c.raf);
  clearTimeout(c.t1); clearTimeout(c.t2);
  img._thumbChecks = null;
}
const THUMB_PROXY_PREFIX = 'https://wsrv.nl/?url=';
function isWsrvThumbUrl(url) {
  return /^https?:\/\/(?:[^/]+\.)?wsrv\.nl\//i.test(url || '');
}
function thumbProxySrc(origUrl) {
  return `${THUMB_PROXY_PREFIX}${encodeURIComponent(origUrl)}&w=480&output=webp`;
}
function origThumbSrc(img) {
  if (!img) return '';
  if (!img.dataset.origSrc) {
    const u = img._thumbUrl || img.getAttribute('src');
    if (u) img.dataset.origSrc = u;
  }
  return img.dataset.origSrc || '';
}
function startThumbRetry(img) {
  if (!img || img.dataset.retrying === '1') return false;
  if ((img.dataset.retryStage || '0') !== '0') return false;   // 2차는 1차 실패 뒤 딱 1회만
  const url = origThumbSrc(img) || img._thumbUrl || img.getAttribute('src');
  if (!url) return false;
  img.dataset.origSrc = url;
  img.dataset.retryStage = '1';
  img.dataset.retried = '1';                // 이전 버전 가드 호환
  img.dataset.retrying = '1';
  img.removeAttribute('referrerpolicy');   // cjonstyle 등 referrer 정책에 민감한 CDN 대비
  img.parentElement?.classList.add('is-loading');
  img._thumbRetryTimer = setTimeout(() => {
    img._thumbRetryTimer = 0;
    if (img.dataset.thumbDone === '1') return;
    img.dataset.retrying = '0';
    img._thumbUrl = url;
    img.src = url;                          // 같은 URL · referrerpolicy 제거 후 1회 재시도
    if (!syncThumbState(img)) scheduleThumbChecks(img);
  }, 400);
  return true;
}
function startThumbProxy(img) {
  if (!img || img.dataset.retrying === '1') return false;
  if ((img.dataset.retryStage || '0') !== '1') return false;   // 3차는 2차 실패 뒤 딱 1회만
  const orig = origThumbSrc(img);
  if (!orig || isWsrvThumbUrl(orig)) return false;             // 이미 wsrv.nl이면 다시 감싸지 않고 4차(is-broken)로
  img.dataset.retryStage = '2';
  img.removeAttribute('referrerpolicy');
  const proxy = thumbProxySrc(orig);
  img._thumbUrl = proxy;
  img.parentElement?.classList.add('is-loading');
  img.src = proxy;                          // wsrv.nl 프록시(480px webp) 우회
  if (!syncThumbState(img)) scheduleThumbChecks(img);
  return true;
}
function syncThumbState(img) {
  if (!img || !img._thumbFinish || img.dataset.thumbDone === '1') return true;
  // 성공 여부만 본다. 실패(error)는 error 리스너가 2차 원본 재시도 → 3차 wsrv.nl → 4차 is-broken 으로 마무리한다
  // (DOM 에 붙기 전 complete=true·naturalWidth=0 인 상태를 실패로 오인해 불필요한 재시도를 하지 않는다)
  if (img.complete && img.naturalWidth > 0) { img._thumbFinish(true); return true; }
  return false;
}
function loadThumbSrc(img) {
  const src = img.dataset.src;
  if (!src) return;
  delete img.dataset.src;
  if (!img.dataset.origSrc) img.dataset.origSrc = src;
  img._thumbUrl = src;
  const frame = img.parentElement;
  if (frame && img.dataset.thumbDone !== '1') {
    frame.classList.remove('is-broken');
    frame.classList.add('is-loading');
  }
  img.src = src;
  if (!syncThumbState(img)) scheduleThumbChecks(img);
}
function wireThumbImg(img) {
  if (img._thumbWired) return;
  img._thumbWired = true;
  if (!img.dataset.retryStage) img.dataset.retryStage = '0';
  const frame = img.parentElement;
  const finish = (ok) => {
    if (!frame) return;
    if (img.dataset.thumbDone === '1') return;   // 이미 성공한 이미지는 늦게 온 에러로 되돌리지 않는다
    if (!ok) {
      clearThumbChecks(img);
      frame.classList.remove('is-loading');
      frame.classList.remove('is-loaded', 'is-contain');
      frame.classList.add('is-broken');
      return;
    }
    img.dataset.thumbDone = '1';
    img.dataset.retrying = '0';
    clearThumbChecks(img);
    frame.classList.remove('is-loading');
    frame.classList.remove('is-broken');
    frame.classList.add('is-loaded');
    // 누끼·식품·패키지·가로로 긴 이미지(가로/세로 > 1.25)는 잘리지 않게 contain 으로
    const w = img.naturalWidth, h = img.naturalHeight;
    frame.classList.toggle('is-contain', !!(w && h && w / h > 1.25));
  };
  img._thumbFinish = finish;
  img.addEventListener('load', () => finish(true));
  img.addEventListener('error', () => {
    if (img.dataset.thumbDone === '1') return;
    if (img.dataset.retrying === '1') return;  // 400ms 재시도 대기 중 이전 요청의 에러는 무시
    const stage = img.dataset.retryStage || '0';
    if (stage === '0' && startThumbRetry(img)) return;   // 2차: referrerpolicy 제거 후 원본 1회 재시도
    if (stage === '1' && startThumbProxy(img)) return;   // 3차: wsrv.nl 프록시 우회
    finish(false);                                       // 4차: is-broken 폴백 (무한 루프 없음)
  });
  if (img.dataset.src) {
    if (!img.dataset.origSrc) img.dataset.origSrc = img.dataset.src;
    img._thumbUrl = img.dataset.src;
    if (frame) frame.classList.add('is-loading');
    if (thumbObserver) thumbObserver.observe(img);
    else loadThumbSrc(img);
  } else if (img.getAttribute('src')) {
    if (!img.dataset.origSrc) img.dataset.origSrc = img.getAttribute('src');
    img._thumbUrl = img.getAttribute('src');
    if (img.complete && img.naturalWidth > 0) finish(true);
    else {
      if (frame) frame.classList.add('is-loading');
      scheduleThumbChecks(img);
    }
  }
}

// 이미 만들어 둔 카드가 정렬 전환으로 화면 상단에 올라오면 lazy 교차를 기다리지 않고 바로 src를 채운다
function promoteThumbImg(img) {
  img.loading = 'eager';
  if (img.dataset.src) {
    if (thumbObserver) thumbObserver.unobserve(img);
    loadThumbSrc(img);
  } else if (img.getAttribute('src') && img.dataset.thumbDone !== '1') {
    origThumbSrc(img);
    scheduleThumbChecks(img);
  }
}

/* ───────────── 히어로 캐러셀 (3장 · 수동 스와이프) ───────────── */

function heroSlideMeta(s, lab) {
  const p = s.p;
  const label = lab || '전체';
  if (s.kind === 'top') {
    const kicker = state.sort === 'rising' ? (hasDelta ? '직전 수집 대비 가장 많이 오른 상품' : '여러 몰 동시 인기 · 상위권 상품')
      : state.sort === 'discount' ? '오늘 최고 할인 특가'
      : state.sort === 'popular' ? '지금 가장 많이 보는 상품'
      : state.cross ? '여러 곳에서 동시에 인기'
      : state.hot ? '오늘 가장 화제인 상품'
      : '오늘 가장 잘나가는 상품';
    return { badge: heroBadgeText(lab), kicker };
  }
  if (s.kind === 'deal') {
    const diff = (p.originalPrice > p.price) ? p.originalPrice - p.price : 0;
    return { badge: '오늘 최고 할인', kicker: '정가 대비 할인율 1위 · 단품 특가', diff };
  }
  if (s.kind === 'cross') {
    const n = p.crossCount || 2;
    return { badge: `${n}곳 동시 인기 1위`, kicker: '여러 쇼핑몰에서 나란히 인기' };
  }
  return { badge: `${label} 2위`, kicker: '아쉽게 1위 다음 · 오늘의 2위' };
}

// 1위 배지·칩 문구를 지금 정렬/필터와 맞춘다
function heroBadgeText(lab) {
  if (state.cross) return '교차 1위';
  if (state.hot) return '지금 화제 1위';
  if (state.sort === 'discount') return '할인 1위';
  if (state.sort === 'popular') return '인기 1위';
  const label = lab || '전체';
  if (state.sort === 'rising') return lab ? `${label} 급상승 1위` : '급상승 1위';
  return `${label} 1위`;
}

function heroSlides(list) {
  const slides = [];
  const used = new Set();
  // 슬라이드 1 — 지금 목록의 1위 (기본: 오늘 종합 1위)
  const first = list[0];
  if (first) { slides.push({ p: first, kind: 'top' }); used.add(first.id); }
  // 슬라이드 2 — 오늘 최고 할인 특가 (실제 정가 대비 할인율 1위 단품 · 기획전 제외)
  const deals = list.filter((p) => !p.bundle && p.originalPrice > p.price && p.discountRate > 0 && !used.has(p.id))
    .sort((a, b) => (b.discountRate || 0) - (a.discountRate || 0) || b.score - a.score || String(a.id).localeCompare(String(b.id)));
  if (deals.length) { slides.push({ p: deals[0], kind: 'deal' }); used.add(deals[0].id); }
  // 슬라이드 3 — N곳 동시 인기 1위, 없으면 종합 2위
  const cross = list.filter((p) => (p.crossCount || 1) >= 2 && !used.has(p.id)).sort(CMP.score)[0];
  if (cross) { slides.push({ p: cross, kind: 'cross' }); used.add(cross.id); }
  else {
    const second = list.find((p) => !used.has(p.id));
    if (second) slides.push({ p: second, kind: 'second' });
  }
  return slides;
}

function heroFootHtml(s, meta) {
  const p = s.p;
  const bits = [];
  const disc = discHtml(p, 'big');
  if (disc) bits.push(disc);
  const rb = riseBadge(p);
  if (s.kind === 'deal' && meta.diff) bits.push(`<span class="diff-chip">정가 대비 -${won(meta.diff)}</span>`);
  else if (state.sort === 'rising') {
    if (rb) bits.push(`<span class="diff-chip rise-chip">${rb.text === 'NEW' ? 'NEW 상위권 진입' : `${rb.text}위 상승`}</span>`);
    else bits.push(`<span class="score-chip">종합 ${Number(p.score).toFixed(1)}점</span>`);
  }
  else if (s.kind === 'cross' || state.sort === 'score') bits.push(`<span class="score-chip">종합 ${Number(p.score).toFixed(1)}점</span>`);
  else if (state.sort === 'discount' && p.originalPrice > p.price) bits.push(`<span class="diff-chip">정가 대비 -${won(p.originalPrice - p.price)}</span>`);
  return bits.join('');
}

function heroSlideHtml(s, i, total) {
  const p = s.p;
  const meta = heroSlideMeta(s, activeLabel());
  const read = isReadProduct(p.id);
  return `<article class="hero-slide ${read ? 'is-read' : ''}" data-slide-id="${esc(p.id)}" data-kind="${s.kind}" role="group" aria-roledescription="slide" aria-label="${i + 1} / ${total}">
      <div class="hero-top">
        <span class="hero-badge">${esc(meta.badge)}</span>
        <span class="mall">${esc(p.siteName)}</span>
        ${(p.crossCount || 1) >= 2 ? `<span class="cross">⚡ ${p.crossCount}곳 인기</span>` : ''}
        ${p.bundle ? '<span class="bundle-tag">기획전</span>' : ''}
        <span class="hero-verified">${esc(verifiedTextOf(p))}</span>
      </div>
      <a class="hero-link" href="${esc(p.url)}" target="_blank" rel="noopener nofollow" data-open="${esc(p.id)}" aria-label="${esc(p.name)} ${(p.crossCount || 1) >= 2 ? '몰별 가격 비교 보기' : '원문 열기'}">
        <div class="hero-body">
          <span class="thumb hero-thumb"><img src="${esc(p.image)}" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer"><span class="thumb-fb" aria-hidden="true">오쇼</span></span>
          <div class="hero-main">
            <div class="hero-kicker">${esc(meta.kicker)}</div>
            ${p.brand ? `<div class="hero-brand">${esc(p.brand)}</div>` : ''}
            <h3 class="hero-name">${esc(p.name)}</h3>
            <div class="prices">
              <span class="price">${won(p.price)}</span>
              ${p.originalPrice > p.price ? `<s class="orig">${won(p.originalPrice)}</s>` : ''}
            </div>
          </div>
        </div>
      </a>
      <div class="hero-foot">
        ${heroFootHtml(s, meta)}
        <div class="hero-tools">${toolsHtml(p, i + 1)}</div>
      </div>
    </article>`;
}

function heroCarouselHtml(slides) {
  const multi = slides.length > 1;
  const arrows = multi
    ? `<button class="hero-arrow prev" type="button" data-hero-dir="-1" aria-label="이전 추천" title="이전 추천"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>`
      + `<button class="hero-arrow next" type="button" data-hero-dir="1" aria-label="다음 추천" title="다음 추천"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>`
    : '';
  const dots = multi
    ? `<div class="hero-dots" id="heroDots" role="group" aria-label="추천 슬라이드 위치">${slides.map((s, i) => `<button class="hero-dot ${i === 0 ? 'is-on' : ''}" type="button" data-hero-dot="${i}" aria-label="${i + 1}번째 추천" aria-current="${i === 0 ? 'true' : 'false'}"></button>`).join('')}</div>`
    : '';
  return `<section class="hero-carousel" id="heroCarousel" aria-roledescription="carousel" aria-label="오늘의 추천 상품">
      <div class="hero-stage">
        <div class="hero-rail" id="heroRail" tabindex="0" aria-label="추천 상품 ${slides.length}선 · 좌우로 넘겨 보세요">
          ${slides.map((s, i) => heroSlideHtml(s, i, slides.length)).join('')}
        </div>
        ${arrows}
      </div>
      ${dots}
    </section>`;
}

function wireHeroCarousel(root) {
  const rail = $('#heroRail', root);
  if (!rail) return;
  const slides = $$('.hero-slide', rail);
  const dots = $$('[data-hero-dot]', root);
  const prev = $('.hero-arrow[data-hero-dir="-1"]', root);
  const next = $('.hero-arrow[data-hero-dir="1"]', root);
  if (slides.length < 2) return;
  const step = () => (slides[1].offsetLeft - slides[0].offsetLeft) || rail.clientWidth || 1;
  const current = () => Math.max(0, Math.min(slides.length - 1, Math.round(rail.scrollLeft / step())));
  const sync = () => {
    const i = current();
    dots.forEach((d, k) => {
      const on = k === i;
      d.classList.toggle('is-on', on);
      d.setAttribute('aria-current', on ? 'true' : 'false');
    });
    if (prev) prev.disabled = i <= 0;
    if (next) next.disabled = i >= slides.length - 1;
  };
  const go = (i) => {
    const n = Math.max(0, Math.min(slides.length - 1, i));
    rail.scrollTo({ left: n * step(), behavior: 'smooth' });
  };
  let raf = 0;
  rail.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(sync); }, { passive: true });
  dots.forEach((d) => d.addEventListener('click', () => go(Number(d.dataset.heroDot))));
  if (prev) prev.addEventListener('click', () => go(current() - 1));
  if (next) next.addEventListener('click', () => go(current() + 1));
  rail.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(current() + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(current() - 1); }
  });
  sync();
}

/* ───────────── 3:4 사진 카드 (그리드) ───────────── */

// N곳 인기(교차) 상품의 '최저가·N몰' 라벨 — 앱 안에서 같은 상품으로 묶인 몰별 오퍼가 2곳 이상일 때만
function crossLowMeta(p) {
  if ((p.crossCount || 1) < 2) return null;
  const offers = offersByProduct.get(p.id);
  if (!offers || offers.length < 2) return null;
  const malls = new Set(offers.map((o) => o.site)).size;
  if (malls < 2) return null;
  const low = offers[0].price;
  return { malls, low, lowest: p.price <= low };
}

// 가격 아래 한 줄 — 최저가·N몰 라벨(교차 상품만) + 급상승 배지(▲N·NEW, 기준 넘을 때만)
function cardMetaHtml(p) {
  const bits = [];
  const low = crossLowMeta(p);
  if (low) {
    bits.push(`<span class="card-low ${low.lowest ? 'is-low' : ''}" title="${low.malls}곳 쇼핑몰 가격 비교">${low.lowest ? '<b>최저가</b>' : `최저 ${won(low.low)}`} · ${low.malls}몰</span>`);
  }
  const rb = riseBadge(p);
  if (rb) bits.push(`<span class="${rb.cls}" aria-label="${rb.label}" title="${rb.label}">${rb.text}</span>`);
  return bits.length ? `<span class="card-meta">${bits.join('')}</span>` : '';
}

function cardHtml(p, n, eager = false) {
  const on = state.saved.includes(p.id);
  const read = isReadProduct(p.id);
  const disc = discHtml(p, 'card-disc');
  const srcAttr = eager ? `src="${esc(p.image)}"` : `data-src="${esc(p.image)}"`;
  return `<article class="card ${read ? 'is-read' : ''}" data-id="${esc(p.id)}">
    <a class="card-link" href="${esc(p.url)}" target="_blank" rel="noopener nofollow" data-open="${esc(p.id)}" aria-label="${esc(p.name)} ${(p.crossCount || 1) >= 2 ? '몰별 가격 비교 보기' : '원문 열기'}">
      <span class="thumb card-media"><img ${srcAttr} alt="" loading="eager" decoding="async" referrerpolicy="no-referrer" draggable="false"><span class="thumb-fb" aria-hidden="true">오쇼</span><span class="rank-chip ${n <= 3 ? 'top' : ''}">${n}</span>${disc}</span>
      <span class="card-body">
        <span class="card-mall"><span class="card-src">${esc(p.siteName)}</span><span class="card-verified">${esc(verifiedTextOf(p))}</span></span>
        <span class="card-name">${esc(p.name)}</span>
        <span class="card-prices"><span class="price">${won(p.price)}</span>${p.originalPrice > p.price ? `<s class="orig">${won(p.originalPrice)}</s>` : ''}</span>
        ${cardMetaHtml(p)}
      </span>
    </a>
    <div class="card-tools">
      <button class="card-save ${on ? 'is-on' : ''}" type="button" data-save="${esc(p.id)}" aria-label="${on ? '저장 취소' : '저장'}" aria-pressed="${on}" title="${on ? '저장 취소' : '저장'}">${ICO_BOOKMARK(on)}</button>
      <button class="card-share" type="button" data-share="${esc(p.id)}" data-rank="${Number(n) || 0}" aria-label="${n}위 상품 공유" title="공유">${ICO_SHARE}</button>
    </div>
  </article>`;
}

const cardPool = new Map(); // id → article.card (정렬·필터를 바꿔도 같은 카드 노드를 재사용 → 이미지 재요청 0)

function syncItemChrome(el, p, n) {
  const rank = el.querySelector('.rank-chip');
  if (rank) { rank.textContent = String(n); rank.classList.toggle('top', n <= 3); }
  el.classList.toggle('is-picked', state.tray.includes(p.id));
  el.classList.toggle('is-read', isReadProduct(p.id));
  const src = el.querySelector('.card-src');
  if (src) src.textContent = p.siteName;
  const ver = el.querySelector('.card-verified');
  if (ver) ver.textContent = verifiedTextOf(p);
  const share = el.querySelector('[data-share]');
  if (share) { share.dataset.rank = String(Number(n) || 0); share.setAttribute('aria-label', `${n}위 상품 공유`); }
  const on = state.saved.includes(p.id);
  $$('[data-save]', el).forEach((btn) => {
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? '저장 취소' : '저장');
    btn.title = on ? '저장 취소' : '저장';
    btn.innerHTML = ICO_BOOKMARK(on);
  });
}

function cardEl(p, n, eager = false) {
  let el = cardPool.get(p.id);
  if (!el) {
    const tpl = document.createElement('template');
    tpl.innerHTML = cardHtml(p, n, eager).trim();
    el = tpl.content.firstElementChild;
    $$('.thumb img', el).forEach(wireThumbImg);
    cardPool.set(p.id, el);
  }
  if (eager) $$('.thumb img', el).forEach(promoteThumbImg);
  syncItemChrome(el, p, n);
  return el;
}

/* v1.6.0 — 카드 진입 애니 다이어트: 첫 8장만 24ms 스태거(cardIn 0.2s), 나머지는 애니메이션 없음 */
function markCardEnter(card, i) {
  card.classList.remove('card-in');
  card.style.removeProperty('--ci');
  card.style.animationName = '';
  if (i < CARD_STAGGER_MAX) {
    card.style.animationName = 'none';
    void card.offsetWidth;
    card.style.animationName = '';
    card.style.setProperty('--ci', String(i));
    card.classList.add('card-in');
  }
}

function feedTitle() {
  const label = activeLabel();
  const isAll = state.macro === 'all';
  let t;
  if (state.malls.length === 1) {
    const s = feed.sites.find((x) => x.id === state.malls[0]);
    t = `<em>${esc(s?.name || '')}</em> ${isAll ? '랭킹' : esc(label) + ' 랭킹'}`;
  } else if (state.malls.length > 1) {
    t = `${isAll ? '<em>전체</em> 통합 랭킹' : `<em>${esc(label)}</em> 랭킹`} <span style="color:var(--mute);font-weight:600">· ${state.malls.length}곳</span>`;
  } else {
    t = isAll ? '<em>전체</em> 통합 랭킹' : `<em>${esc(label)}</em> 랭킹`;
  }
  if (state.sub && state.sub !== 'outer') {
    // 소분류가 대분류와 함께 둘 다 보이게 (예: 의류 › 아우터)
    if (isAll) t = `<em>${esc(label)}</em> 랭킹`;
  }
  if (state.brands.length) t += ` <span style="color:var(--accent);font-weight:700">· 브랜드 ${state.brands.length}</span>`;
  if (state.hot) t += ' <span style="color:var(--hot)">· ⚡ 지금 화제</span>';
  if (state.cross) t += ' <span style="color:var(--hot)">· N곳 인기</span>';
  return t;
}

function emptyHtml() {
  return `<div class="empty">
    <span class="empty-ico" aria-hidden="true">🛍️</span>
    <strong>조건에 맞는 상품이 없어요</strong>
    다른 카테고리·브랜드나 쇼핑몰을 골라 보세요.
    <div style="margin-top:14px"><button class="btn-ghost" type="button" data-reset-filters style="flex:none;padding:0 18px;height:42px">필터 초기화</button></div>
  </div>`;
}

/* ───────────── 렌더: 랭킹 피드 ───────────── */

function renderFeed() {
  const feedEl = $('#feed');
  const fullList = currentList();
  // v1.7.4 — 관심 쇼핑몰 우선 표시 · 나머지는 접기/더보기
  const tasteOn = tasteActive();
  const mineRaw = tasteOn ? fullList.filter((p) => state.taste.includes(p.site)) : fullList;
  const restRaw = tasteOn ? fullList.filter((p) => !state.taste.includes(p.site)) : [];
  // 이 카테고리에 관심 쇼핑몰 상품이 하나도 없으면 접기 없이 전체를 그대로 보여 준다
  const noMine = tasteOn && mineRaw.length === 0;
  const mine = noMine ? fullList : mineRaw;
  const rest = noMine ? [] : restRaw;
  const hasBoth = tasteOn && mine.length > 0 && rest.length > 0;
  const expanded = hasBoth && state.tasteExpanded;
  const collapsed = hasBoth && !state.tasteExpanded;
  const list = collapsed ? mine : fullList;
  const foldNote = tasteOn && rest.length > 0
    ? (expanded ? `관심 쇼핑몰 ${state.taste.length}곳 먼저 · 다른 쇼핑몰 ${rest.length.toLocaleString()}개 포함` : `관심 쇼핑몰 ${state.taste.length}곳 상품`)
    : '';
  const subText = `${list.length.toLocaleString()}개${foldNote ? ` · ${foldNote}` : ''}`;
  const head = `<div class="feed-head"><h2 class="feed-title">${feedTitle()}</h2><span class="feed-sub">${subText}</span></div>`;
  if (!list.length) {
    feedEl.innerHTML = head + emptyHtml();
    return;
  }
  const slides = heroSlides(list);
  const heroShown = slides.length > 0;
  // 히어로 1번 슬라이드 = 지금 정렬·필터의 1위. 그리드는 2위부터 시작해 1위 중복을 없앤다.
  // 단, 히어로가 숨겨지거나 상품이 1개뿐이면 빈 화면이 생기지 않게 1위부터 그대로 보여 준다.
  const skipFirst = heroShown && list.length > 1;
  const rankBase = skipFirst ? 2 : 1;
  const mineGrid = skipFirst ? mine.slice(1) : mine;
  const shownMine = mineGrid.slice(0, state.limit);
  const shownRest = expanded ? rest.slice(0, state.restLimit) : [];
  let html = head;
  if (heroShown) html += heroCarouselHtml(slides);
  html += '<div class="list" id="list"></div>';
  if (mineGrid.length > shownMine.length) {
    html += `<button class="more-btn" type="button" data-more>더 보기 <span>· ${(mineGrid.length - shownMine.length).toLocaleString()}개 남음</span></button>`;
  }
  if (expanded) {
    html += `<div class="fold-head"><span class="fold-head-title">다른 쇼핑몰</span><span class="fold-head-sub">${rest.length.toLocaleString()}개</span></div><div class="list" id="listRest"></div>`;
    if (rest.length > shownRest.length) {
      html += `<button class="more-btn" type="button" data-more-rest>다른 쇼핑몰 더 보기 <span>· ${(rest.length - shownRest.length).toLocaleString()}개 남음</span></button>`;
    }
    html += `<button class="more-btn fold-btn is-open" type="button" data-taste-toggle>관심 쇼핑몰만 보기</button>`;
  } else if (collapsed) {
    const restSites = new Set(rest.map((p) => p.site)).size;
    html += `<button class="more-btn fold-btn" type="button" data-taste-toggle>다른 쇼핑몰 ${restSites}곳 · ${rest.length.toLocaleString()}개 더 보기</button>`;
  }
  feedEl.innerHTML = html;
  $$('.hero-rail .thumb img', feedEl).forEach(wireThumbImg);
  const listEl = $('#list', feedEl);
  const frag = document.createDocumentFragment();
  // 첫 화면 그리드 24개는 loading="eager"로 즉시 로드
  for (let i = 0; i < shownMine.length; i++) {
    const card = cardEl(shownMine[i], rankBase + i, i < EAGER_COUNT);
    markCardEnter(card, i);
    frag.appendChild(card);
  }
  listEl.appendChild(frag);
  if (expanded) {
    const restEl = $('#listRest', feedEl);
    if (restEl) {
      const frag2 = document.createDocumentFragment();
      const restBase = mine.length + 1;
      for (let i = 0; i < shownRest.length; i++) {
        const card = cardEl(shownRest[i], restBase + i, i < 12);
        markCardEnter(card, i);
        frag2.appendChild(card);
      }
      restEl.appendChild(frag2);
    }
  }
  wireHeroCarousel(feedEl);
}

/* ───────────── 렌더: 저장함 ───────────── */

function renderSaved() {
  const feedEl = $('#feed');
  const ids = state.savedView === 'saved' ? state.saved : state.recent;
  const list = ids.map((id) => productIndex.get(id)).filter(Boolean);
  const isSavedTab = state.savedView === 'saved';
  let html = `<div class="panel saved-panel">
    <h2 class="panel-h">저장함</h2>
    <div class="saved-head">
      <div class="seg" id="savedSeg" role="group" aria-label="저장함 구분">
        <span class="seg-pill" aria-hidden="true"></span>
        <button class="seg-btn ${isSavedTab ? 'is-on' : ''}" type="button" data-savedview="saved" aria-pressed="${isSavedTab}">저장한 상품</button>
        <button class="seg-btn ${!isSavedTab ? 'is-on' : ''}" type="button" data-savedview="recent" aria-pressed="${!isSavedTab}">최근 본 상품</button>
      </div>
      ${list.length ? `<button class="text-btn" type="button" data-clear="${isSavedTab ? 'saved' : 'recent'}">전체 삭제</button>` : ''}
    </div>
    <p class="feed-sub" style="padding:0 2px 8px">${list.length.toLocaleString()}개 · ${isSavedTab ? '마음에 든 상품을 모아 두세요' : '최근에 열어 본 상품 최대 50개'}</p>`;
  if (!list.length) {
    html += `<div class="empty"><span class="empty-ico" aria-hidden="true">${isSavedTab ? '🔖' : '🕘'}</span><strong>${isSavedTab ? '저장한 상품이 없어요' : '최근 본 상품이 없어요'}</strong>${isSavedTab ? '상품 사진 오른쪽 위 북마크를 누르면 여기에 모여요.' : '상품을 열어 보면 여기에 기록돼요.'}</div>`;
  } else {
    html += '<div class="list" id="savedList"></div>';
  }
  html += '</div>';
  feedEl.innerHTML = html;
  if (list.length) {
    const listEl = $('#savedList', feedEl);
    const frag = document.createDocumentFragment();
    list.forEach((p, i) => { const card = cardEl(p, i + 1, i < 12); markCardEnter(card, i); frag.appendChild(card); });
    listEl.appendChild(frag);
  }
}

/* ───────────── 렌더: 설정 ───────────── */

function renderSettings() {
  const feedEl = $('#feed');
  const s = feed;
  const t = s.totals || {};
  const w = WEIGHTS;
  const pct = (v) => `${Math.round(v * 100)}%`;
  const srcRows = s.sites.map((site) => {
    const cls = !site.ok ? 'off' : (site.stale ? 'stale' : '');
    const stateTxt = !site.ok ? '확인 실패' : (site.stale ? '직전 목록 유지' : '방금 확인 · 정상');
    return `<div class="src-row"><span class="src-dot ${cls}" aria-hidden="true"></span><span class="src-name">${esc(site.name)}</span><span class="src-count">${Number(site.count || 0).toLocaleString()}개</span><span class="src-state" style="color:${site.ok && !site.stale ? 'var(--mute)' : 'var(--bad)'}">${stateTxt}</span></div>`
      + (site.error ? `<div class="src-err">잠시 연결하지 못했어요. 이전에 확인한 목록을 보여 드려요.</div>` : '');
  }).join('');
  const themeBtn = (id, label) => `<button class="seg-btn ${state.themePref === id ? 'is-on' : ''}" type="button" data-theme-opt="${id}" aria-pressed="${state.themePref === id}">${label}</button>`;

  feedEl.innerHTML = `<div class="panel">
    <h2 class="panel-h">설정</h2>

    <section class="set-sec">
      <h3 class="set-h">화면 모드</h3>
      <div class="seg seg-3" id="themeSeg" role="group" aria-label="화면 모드">
        <span class="seg-pill" aria-hidden="true"></span>
        ${themeBtn('system', '시스템')}${themeBtn('light', '라이트')}${themeBtn('dark', '다크')}
      </div>
    </section>

    <section class="set-sec">
      <h3 class="set-h">관심 쇼핑몰 <span class="set-h-sub">${state.taste.length ? `${state.taste.length}곳 · 홈에 먼저 보여 드려요` : '3~5곳을 고르면 홈이 가벼워져요'}</span></h3>
      <p class="set-note">자주 보는 쇼핑몰을 3~5곳 골라 두면 홈에서 그 몰 상품을 먼저 보여 드려요. 나머지는 접아 두고 '더 보기'로 펼쳐요. 이미 열어 본 상품은 카드가 횡리게 표시돼요.</p>
      ${state.taste.length ? `<div class="taste-summary">${tasteMallNames().map((n) => `<span class="taste-chip">${esc(n)}</span>`).join('')}</div>` : ''}
      <div class="taste-actions">
        <button class="btn-primary" type="button" data-taste-open>${state.taste.length ? '관심 쇼핑몰 바꾸기' : '관심 쇼핑몰 고르기'}</button>
        ${state.taste.length ? '<button class="btn-ghost" type="button" data-taste-clear>초기화</button>' : ''}
      </div>
    </section>

    <section class="set-sec">
      <h3 class="set-h">종합 순위 기준 <span class="set-h-sub">100점 만점</span></h3>
      <ul class="weight-list">
        <li><span>인기 순위 (그 몰에서의 순위)</span><b>${pct(w.pct)}</b></li>
        <li><span>할인율</span><b>${pct(w.discount)}</b></li>
        <li><span>리뷰·평점 (있는 몰만)</span><b>${pct(w.review)}</b></li>
        <li><span>여러 몰 동시 인기</span><b>${pct(w.cross)}</b></li>
      </ul>
      <p class="set-note" style="margin-top:10px">${esc(GUIDE)}로 100점 만점을 매겨요. 몰마다 규모가 달라서 절대 순위 대신 <strong>그 몰 안에서의 인기 순위</strong>로 비교하고, 리뷰 정보가 없는 몰은 그 항목을 빼고 나머지로 다시 계산해요.</p>
      <p class="set-note" style="margin-top:8px"><strong>인기순</strong> = 몰 안 인기 순위가 높은 순 · <strong>할인순</strong> = 할인율 높은 순(연합전·기획전처럼 묶음 상품은 뒤로) · <strong>급상승</strong> = 직전 수집 때와 비교해 몰 안 순위가 많이 오른 순(▲12 = 12자리 상승, NEW = 몰 10위 안 신규 진입 · 수집 때마다 한 번 비교·추가 요청 없음) · <strong>묶음 상품</strong>(연합전·기획전·모음전)은 종합 점수에서도 12점 감점 · <strong>지금 화제</strong> = 여러 곳 동시 인기이거나 할인 40% 이상(또는 3위 안 + 20% 이상) · <strong>N곳 인기</strong> = 같은 상품이 2곳 이상 랭킹에 오른 것.</p>
      <p class="set-note" style="margin-top:8px"><strong>빠른 사용</strong> · 상품 카드를 길게 누르면 빠른 비교 트레이에 담겨요(최대 3개) · 피드를 좌우로 밀면 다음 품목으로 넘어가요 · 가격 아래 <strong>최저가 · N몰</strong>은 여러 몰에 오른 상품의 가장 싼 가격이에요.</p>
    </section>

    <section class="set-sec">
      <h3 class="set-h">데이터 출처 <span class="set-h-sub">${t.sitesOk ?? 0}/${t.sitesTotal ?? s.sites.length}곳 정상 · ${esc(kstHM(s.generatedAtMs))} 갱신 · ${esc(relTime(s.generatedAtMs))}</span></h3>
      <div class="src-list">${srcRows}</div>
      <p class="set-note" style="margin-top:10px">상품 ${Number(t.products || 0).toLocaleString()}개 · 약 1시간마다 자동 갱신 · 확인에 실패한 몰은 직전 정상 목록을 유지하거나 숨겨요.</p>
    </section>

    <section class="set-sec">
      <h3 class="set-h">안내</h3>
      <p class="set-note">오늘의쇼핑은 각 쇼핑몰이 <strong>공개한 인기 랭킹</strong>에서 상품명·가격·순위·원문 링크만 모아 보여 주는 서비스예요. 쇼핑몰과 공식 제휴 관계가 아니며 공식 로고(BI)도 쓰지 않아요. 가격·재고·할인은 쇼핑몰 사정에 따라 바뀔 수 있어 원문에서 확인해 주세요.</p>
      <p class="set-note" style="margin-top:8px"><strong>제휴(경제적 이해관계) 안내</strong>: 일부 상품 링크는 제휴 링크로 제공될 수 있으며, 이 경우 이용자가 구매하면 서비스 운영자가 일정 수수료를 받을 수 있어요. 수수료가 상품 가격에는 영향이 없어요. 제휴 링크 적용 시 이 화면과 각 페이지에 먼저 알려 드려요.</p>
      <div class="link-row" style="margin-top:12px">
        <a class="link-pill" href="./privacy.html">개인정보처리방침</a>
        <a class="link-pill" href="./terms.html">이용약관</a>
      </div>
    </section>

    <section class="set-sec review-sec" aria-label="앱스토어 리뷰">
      <h3 class="set-h">오늘의쇼핑이 도움이 되나요? <span class="set-h-sub">별점 한 줄이 큰 힘이 돼요</span></h3>
      <a class="review-link" href="${REVIEW_URL}" target="_blank" rel="noopener" data-review-link>⭐ 앱스토어 리뷰 남기기</a>
    </section>

    <p class="foot-note">오늘의쇼핑 v${APP_VERSION} · ${esc(kstHM(s.generatedAtMs))} 갱신 (${esc(relTime(s.generatedAtMs))}) · 저장함과 최근 본 상품은 이 기기에만 저장돼요.</p>
  </div>`;
}

/* ───────────── 헤더 안내 문구 ───────────── */

function guideText() {
  if (state.cross) return GUIDE_CROSS;
  if (state.sort === 'popular') {
    const n = Number(feed?.totals?.sitesTotal ?? feed?.sites?.length ?? 0);
    if (n > 0) return `${n}곳 쇼핑몰 실시간 인기 순위 기준`;
  }
  if (state.sort === 'rising') {
    if (!hasDelta) return GUIDE_RISING_FALLBACK;
    const hm = feed && feed.prevAt ? kstHM(feed.prevAt) : '';
    return `${hm ? `${hm} 대비 ` : '직전 수집 대비 '}몰 안 순위가 많이 오른 상품 순`;
  }
  return GUIDE_BY_SORT[state.sort] || GUIDE_BY_SORT.score;
}

function updateGuideLine() {
  const el = $('#guideLine');
  if (!el) return;
  el.textContent = guideText();
  el.title = `${GUIDE} · 인기순 = 몰 안 인기 순위 · 할인순 = 할인율(묶음 상품 뒤로) · 급상승 = 직전 수집 대비 몰 안 순위 상승 폭 · N곳 인기 = 여러 몰 동시 인기`;
}

/* ───────────── 헤더 상태 ───────────── */

function updateHeaderStats() {
  const statLine = $('#statLine');
  const liveDot = $('.live-dot');
  if (!feed) return;
  const t = feed.totals || {};
  const stale = !(feed.generatedAtMs > 0) || Date.now() - feed.generatedAtMs > FEED_STALE_MS;
  const wide = window.matchMedia('(min-width: 680px)').matches;
  const total = Number(t.products || 0).toLocaleString();
  // 모바일은 한 줄에 꼭 맞게 짧게 (예: "1,443건 · 22곳 · 23:06"), 넓은 화면은 자세히
  const parts = wide
    ? [`${total}개 상품`, `${t.sitesOk ?? 0}곳`, `${kstHM(feed.generatedAtMs)} 갱신`, '약 1시간마다']
    : [`${total}건`, `${t.sitesOk ?? 0}곳`, kstHM(feed.generatedAtMs)];
  if (stale) parts.push('이전 목록');
  statLine.textContent = parts.join(' · ');
  statLine.title = `${kstHM(feed.generatedAtMs)} 갱신 · ${relTime(feed.generatedAtMs)} · 약 1시간마다 자동 갱신 · ${t.sitesOk ?? 0}/${t.sitesTotal ?? 0}곳 정상`;
  liveDot.classList.toggle('is-stale', stale);

  const savedBadge = $('#savedBadge');
  savedBadge.hidden = state.saved.length === 0;
  savedBadge.textContent = state.saved.length > 99 ? '99+' : String(state.saved.length);
  $('#savedTabDot').hidden = state.saved.length === 0;
}

/* ───────────── 셀렉트 알약 정렬 ───────────── */

function syncSegPill(seg) {
  const pill = seg && seg.querySelector('.seg-pill');
  if (!pill) return;
  const btn = seg.querySelector('.seg-btn.is-on');
  if (!btn) return;
  pill.style.width = `${btn.offsetWidth}px`;
  pill.style.transform = `translateX(${btn.offsetLeft}px)`;
}

function syncAllSegs() {
  $$('.seg').forEach(syncSegPill);
}

function syncChips() {
  const rank = state.view === 'rank';
  const allOn = state.macro === 'all' && rank;
  $('#allChip').classList.toggle('is-on', allOn);
  $('#allChip').setAttribute('aria-pressed', String(allOn));
  $$('#macroChips .chip').forEach((c) => {
    const on = rank && c.dataset.macro === state.macro;
    c.classList.toggle('is-on', on);
    c.setAttribute('aria-pressed', String(on));
  });
  $('#mallSheetBtn').classList.toggle('has-filter', state.malls.length > 0);
  $('#brandMorePill').classList.toggle('has-filter', state.brands.length > 0);
  $('#hotChip').classList.toggle('is-on', state.hot);
  $('#hotChip').setAttribute('aria-pressed', String(state.hot));
  $('#crossChip').classList.toggle('is-on', state.cross);
  $('#crossChip').setAttribute('aria-pressed', String(state.cross));
  $$('#sortSeg .seg-btn').forEach((b) => {
    const on = b.dataset.sort === state.sort;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

/* ───────────── v1.5.0 상단 칩: 대분류 → 소분류(2번째 줄) → 브랜드(3번째 줄) ───────────── */

const ICO_BACK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`;

function renderMacroChips() {
  $('#macroChips').innerHTML = MACROS.filter((m) => m.id !== 'all').map((m) => `<button class="chip" type="button" data-macro="${m.id}" aria-pressed="false" title="${esc(m.label)}">${esc(m.label)}</button>`).join('');
}

// 2번째 줄 — 대분류를 고르면 소분류 칩(실시간 건수 · 3건 이상만). 아우터를 고르면 아우터 세부유형 칩으로 바뀐다.
function renderSubChips() {
  const wrap = $('#subChipsWrap');
  const el = $('#subChips');
  if (state.view !== 'rank' || state.macro === 'all' || !hasSubs(state.macro)) {
    wrap.hidden = true; el.innerHTML = ''; return;
  }
  wrap.hidden = false;
  if (state.macro === 'apparel' && state.sub === 'outer') {
    const counts = typeCountsLive();
    const total = subCountsLive().outer || 0;
    const keys = visibleTypeKeys(counts);
    el.innerHTML = `<button class="subchip subchip-back" type="button" data-sub-back aria-label="의류 소분류로 돌아가기" title="의류 소분류로 돌아가기">${ICO_BACK}</button>`
      + `<button class="subchip ${state.type === '' ? 'is-on' : ''}" type="button" data-sub="outer" data-type="" aria-pressed="${state.type === ''}">아우터 전체 <span class="cnt">${total.toLocaleString()}</span></button>`
      + keys.map((t) => `<button class="subchip ${state.type === t ? 'is-on' : ''}" type="button" data-sub="outer" data-type="${t}" aria-pressed="${state.type === t}">${esc(TYPE_LABEL[t])} <span class="cnt">${(counts[t] || 0).toLocaleString()}</span></button>`).join('');
    return;
  }
  const counts = subCountsLive();
  const keys = visibleSubKeys(state.macro, counts);
  el.innerHTML = keys.map((k) => `<button class="subchip ${state.sub === k ? 'is-on' : ''}" type="button" data-sub="${k}" aria-pressed="${state.sub === k}">${esc(SUB_LABEL[k] || k)} <span class="cnt">${(counts[k] || 0).toLocaleString()}</span></button>`).join('');
}

function activeFilterSummary() {
  const parts = [];
  const lab = activeLabel();
  if (lab) parts.push(lab);
  if (state.malls.length === 1) {
    const s = feed.sites.find((x) => x.id === state.malls[0]);
    parts.push(s?.name || '쇼핑몰 1곳');
  } else if (state.malls.length > 1) parts.push(`쇼핑몰 ${state.malls.length}곳`);
  if (state.hot) parts.push('지금 화제');
  if (state.cross) parts.push('N곳 인기');
  return parts.join(' · ') || '필터 적용 중';
}

// 3번째 줄 — 브랜드 필터 (현재 카테고리 기준 5건 이상 · 건수순 상위 40개 · 선택한 브랜드는 항상 보인다)
function renderBrandBar() {
  const bar = $('#brandBar');
  const note = $('#filterNote');
  if (state.view !== 'rank' || !feed) { bar.hidden = true; note.hidden = true; return; }
  bar.hidden = false;
  const counts = brandCountsLive();
  const ranked = [...counts.entries()]
    .filter(([, n]) => n >= BRAND_MIN)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, BRAND_TOP)
    .map(([k]) => k);
  const active = state.brands.filter((k) => brandIndex.has(k));
  const keys = [...active.filter((k) => !ranked.includes(k)), ...ranked];
  $('#brandChips').innerHTML = keys.map((k) => {
    const b = brandIndex.get(k);
    if (!b) return '';
    const on = state.brands.includes(k);
    const n = counts.get(k) || 0;
    return `<button class="brand-chip ${on ? 'is-on' : ''}" type="button" data-brand-key="${esc(k)}" aria-pressed="${on}" title="${esc(b.name)} · ${n.toLocaleString()}개">${esc(b.name)}</button>`;
  }).join('');
  if (hasActiveFilters()) {
    note.hidden = false;
    $('#filterNoteText').textContent = state.brands.length ? BRAND_NOTE : activeFilterSummary();
  } else {
    note.hidden = true;
  }
}

function renderChips() {
  renderMacroChips();
  renderSubChips();
  renderBrandBar();
  syncChips();
}

/* ───────────── v1.6.0 시트 공통 — iOS 배경 스크롤 완전 잠금 · 닫힘 애니 · 드래그 ───────────── */
/* v1.6.1 — Apple-design 물리 3규칙: ① 관성 투영(project) + 속도 이어받기 ② 닫힘 중 재드래그(인터럽트) ③ pointerdown 즉시 눌림 */

const SHEET_IDS = ['brandSheet', 'catSheet', 'mallSheet', 'cmpSheet', 'tasteSheet'];
const sheetElById = (id) => document.getElementById(id);
const isSheetOpen = (bd) => !!bd && !bd.hidden && !bd.classList.contains('is-closing');
const isSheetVisible = (bd) => !!bd && !bd.hidden;
const anySheetVisible = () => SHEET_IDS.some((id) => isSheetVisible(sheetElById(id)));

/* Apple 공식 감속 투영: project(v, decel) = (v / 1000) * decel / (1 - decel) — v(px/s) → 남는 이동 거리(px) */
const SHEET_DECEL = 0.996;          // 0.992~0.998 범위 — 모바일 시트 감각
const SHEET_VEL_CLAMP = 6000;       // px/s
const SHEET_PROJECT_CLAMP = 900;    // px
function sheetProject(vy, decel = SHEET_DECEL) {
  const v = Math.max(-SHEET_VEL_CLAMP, Math.min(SHEET_VEL_CLAMP, vy));
  const d = (v / 1000) * decel / (1 - decel);
  return Math.max(-SHEET_PROJECT_CLAMP, Math.min(SHEET_PROJECT_CLAMP, d));
}

/* 경계 위(위로) 당김 — 고무줄 저항: -|dy|^0.7 (최대 64px) */
function sheetRubber(dy) {
  return dy >= 0 ? dy : -Math.min(64, Math.pow(-dy, 0.7));
}

/* 현재 화면의 시트 translateY(px) — getComputedStyle().transform 의 DOMMatrix m42 (점프 0 인터럽트 기준값) */
function sheetYNow(sheet) {
  const tr = getComputedStyle(sheet).transform;
  if (!tr || tr === 'none') return 0;
  try { return new DOMMatrixReadOnly(tr).m42; } catch { return 0; }
}

function cancelSheetAnim(sheet) {
  const a = sheet && sheet._anim;
  if (!a) return null;
  if (a.raf) cancelAnimationFrame(a.raf);
  if (a.timer) clearTimeout(a.timer);
  sheet._anim = null;
  return a;
}

/** 1D 스프링(rAF) — 릴리즈 속도(v0, px/s)를 이어받아 target 까지 짧게 감속 · 중간 인터럽트 가능 */
function runSheetSpring(sheet, { from, to, velocity = 0, response = 0.34, damping = 1, kind = 'return', onDone }) {
  cancelSheetAnim(sheet);
  const anim = { kind, x: from, v: velocity, raf: 0, timer: 0 };
  sheet._anim = anim;
  const paint = (x) => { sheet.style.transform = `translateY(${x.toFixed(1)}px)`; };
  const finish = () => {
    if (sheet._anim !== anim) return;
    if (anim.raf) cancelAnimationFrame(anim.raf);
    if (anim.timer) clearTimeout(anim.timer);
    sheet._anim = null;
    paint(to);
    if (onDone) onDone();
  };
  paint(from);
  if (reducedMotion()) {   // 모션 최소화: 스프링·탄성 없이 즉시 전환
    anim.timer = setTimeout(finish, 16);
    return anim;
  }
  const w0 = (2 * Math.PI) / response;
  const k = w0 * w0;
  const c = 2 * damping * w0;
  let last = performance.now();
  const step = (now) => {
    if (sheet._anim !== anim) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    const n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const acc = -k * (anim.x - to) - c * anim.v;
      anim.v += acc * h;
      anim.x += anim.v * h;
    }
    if (Math.abs(anim.x - to) < 0.6 && Math.abs(anim.v) < 12) { finish(); return; }
    paint(anim.x);
    anim.raf = requestAnimationFrame(step);
  };
  anim.raf = requestAnimationFrame(step);
  anim.timer = setTimeout(finish, 900);   // rAF 정지(백그라운드 탭) 안전 폴백
  return anim;
}

function lockBodyScroll() {
  if (bodyLocked) return;
  sheetScrollY = Math.max(0, window.scrollY || 0);
  document.documentElement.style.scrollBehavior = 'auto';
  document.body.style.top = `-${sheetScrollY}px`;
  document.body.classList.add('sheet-open');
  bodyLocked = true;
}

function unlockBodyScroll() {
  if (!bodyLocked || anySheetVisible()) return;
  const y = sheetScrollY;
  document.documentElement.style.scrollBehavior = 'auto';
  document.body.classList.remove('sheet-open');
  document.body.style.top = '';
  window.scrollTo(0, y);
  bodyLocked = false;
  requestAnimationFrame(() => { document.documentElement.style.scrollBehavior = ''; });
}

function openSheetBackdrop(bd, focusTarget) {
  if (!bd) return;
  clearTimeout(bd._closeTimer);
  bd._closeTimer = 0;
  const wasClosing = bd.classList.contains('is-closing');
  bd.classList.remove('is-closing');
  bd.style.animation = '';
  bd.style.opacity = '';
  const sheet = bd.querySelector('.sheet');
  if (sheet) {
    cancelSheetAnim(sheet);
    clearTimeout(sheet._dragBackTimer);
    sheet.classList.remove('is-dragging');
    sheet.style.transition = '';
    sheet.style.animation = '';
    sheet.style.transform = '';
  }
  const wasHidden = bd.hidden;
  bd.hidden = false;
  lockBodyScroll();
  if (!wasHidden && wasClosing && sheet) {   // 닫힘 중 재오픈 → 열림 애니 다시 재생
    sheet.style.animation = 'none';
    void sheet.offsetWidth;
    sheet.style.animation = '';
  }
  if (focusTarget) requestAnimationFrame(() => { try { focusTarget.focus({ preventScroll: true }); } catch { /* 무시 */ } });
}

/** 닫힘: 현재 위치(드래그·인터럽트 중이면 그 화면 Y)에서 릴리즈 속도를 이어받아 스프링으로 내리고 hidden → body 잠금 해제
 *  v1.6.1 — rAF 물리라 닫히는 동안에도 pointerdown 으로 잡아 다시 열 수 있다(인터럽트 가능) */
function closeSheetBackdrop(bd, onClosed, releaseVy = 0) {
  if (!bd || bd.hidden || bd.classList.contains('is-closing')) return;
  const sheet = bd.querySelector('.sheet');
  bd.style.animation = '';
  bd.style.opacity = '';
  bd.classList.add('is-closing');
  clearTimeout(bd._closeTimer);
  bd._closeTimer = 0;
  if (!sheet) { finalizeSheetClose(bd, onClosed); return; }
  const fromY = sheetYNow(sheet);
  const prev = sheet._anim;
  const v0 = (typeof releaseVy === 'number' && releaseVy) ? releaseVy : (prev ? prev.v : 0);
  const h = Math.max(sheet.offsetHeight + 8, 1);
  sheet.classList.remove('is-dragging');
  sheet.style.transition = 'none';
  sheet.style.animation = 'none';
  const finish = () => {
    if (!bd.classList.contains('is-closing')) return;   // 닫힘 중 다시 잡았음
    finalizeSheetClose(bd, onClosed);
  };
  runSheetSpring(sheet, { from: fromY, to: h, velocity: v0, response: 0.26, damping: 0.94, kind: 'close', onDone: finish });
  bd._closeTimer = setTimeout(finish, 950);   // rAF 정지 대비 안전 폴백
}

function finalizeSheetClose(bd, onClosed) {
  clearTimeout(bd._closeTimer);
  bd._closeTimer = 0;
  if (bd.hidden) return;
  const sheet = bd.querySelector('.sheet');
  bd.hidden = true;
  bd.classList.remove('is-closing');
  bd.style.animation = '';
  bd.style.opacity = '';
  if (sheet) {
    cancelSheetAnim(sheet);
    sheet.classList.remove('is-dragging');
    sheet.style.transition = '';
    sheet.style.animation = '';
    sheet.style.transform = '';
  }
  if (typeof onClosed === 'function') onClosed();
  unlockBodyScroll();
}

/* v1.6.1 — 손잡이 드래그(Apple-design 물리): 1:1 추적 · 위로 밀면 고무줄(|dy|^0.7) ·
 *  놓는 순간 최근 120ms(4~6표본) 속도(px/s)를 Apple 감속 투영(project)으로 정지 위치 예상 →
 *  `현재 Y + project(vy) > 닫힘 임계값` 또는 빠른 플릭(vy > 700px/s)이면 닫힘, 아니면 스프링 복귀.
 *  복귀/닫힘은 릴리즈 속도를 이어받는 1D 스프링 rAF(damping 1.0, 던진 복귀만 0.9) ·
 *  닫힘·복귀 애니 중에도 pointerdown 으로 잡아 m42 현재 Y 에서 점프 없이 이어서 드래그(인터럽트). */
function bindSheetDrag() {
  const CLOSE_RATIO = 0.22;      // 시트 높이 대비 닫힘 임계값
  const MIN_CLOSE_PX = 90;
  const FLICK_VY = 700;          // px/s (아래로 +) — 빠른 플릭은 짧게 끌어도 닫힘
  const VEL_WINDOW_MS = 120;     // 속도 계산 윈도우
  const MAX_SAMPLES = 6;
  const VEL_STALE_MS = 90;       // 마지막 이동 후 이만큼 멈췄으면 속도 0
  const sheets = [
    { backdrop: $('#brandSheet'), close: closeBrandSheet, onCatch: () => { if (!brandDraft) brandDraft = new Set(state.brands); } },
    { backdrop: $('#catSheet'), close: closeCatSheet },
    { backdrop: $('#mallSheet'), close: closeMallSheet },
    { backdrop: $('#cmpSheet'), close: closeCompareSheet },
  ];
  for (const { backdrop, close, onCatch } of sheets) {
    if (!backdrop) continue;
    const sheet = backdrop.querySelector('.sheet');
    if (!sheet) continue;
    let drag = null;

    const sampleVel = (d, now) => {   // px/s (아래로 +)
      const s = d.samples;
      if (s.length < 2 || now - s[s.length - 1].t > VEL_STALE_MS) return 0;
      const first = s[0], last = s[s.length - 1];
      const dt = last.t - first.t;
      if (dt < 8) return 0;
      return ((last.y - first.y) / dt) * 1000;
    };

    sheet.addEventListener('pointerdown', (e) => {
      if (backdrop.hidden || drag) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const closing = backdrop.classList.contains('is-closing');
      const animating = !!sheet._anim;                        // 닫힘 또는 복귀 스프링 진행 중
      const caught = closing || animating;
      if (!caught && !target.closest('.sheet-grab')) return;   // 평상시: 손잡이에서만 (내부 스크롤과 충돌 0)
      if (!caught) {
        // 내부 스크롤 컨테이너가 최상단일 때만 허용
        let node = target;
        while (node && node !== sheet) {
          if (node.scrollHeight > node.clientHeight + 1 && node.scrollTop > 0) return;
          node = node.parentElement;
        }
        if (sheet.scrollTop > 0) return;
      }
      if (e.cancelable) e.preventDefault();
      const now = performance.now();
      let baseY = sheetYNow(sheet);
      if (caught) {
        // 진행 중인 rAF 스프링·CSS 전환을 즉시 취소하고 m42 현재 화면 Y 에서 새 드래그 시작 (점프 0)
        cancelSheetAnim(sheet);
        clearTimeout(backdrop._closeTimer);
        backdrop._closeTimer = 0;
        backdrop.classList.remove('is-closing');
        backdrop.style.animation = 'none';
        backdrop.style.opacity = '1';
        if (typeof onCatch === 'function') onCatch();
      }
      drag = { id: e.pointerId, startY: e.clientY, baseY, y: baseY, caught, moved: 0, samples: [{ y: e.clientY, t: now }] };
      clearTimeout(sheet._dragBackTimer);
      sheet.classList.add('is-dragging');
      sheet.style.transition = 'none';
      sheet.style.animation = 'none';
      sheet.style.transform = `translateY(${baseY.toFixed(1)}px)`;
      try { sheet.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
    });

    sheet.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const now = performance.now();
      const raw = e.clientY - drag.startY;
      const y = sheetRubber(drag.baseY + raw);
      drag.y = y;
      drag.moved = Math.max(drag.moved, Math.abs(raw));
      drag.samples.push({ y: e.clientY, t: now });
      while (drag.samples.length > MAX_SAMPLES || (drag.samples.length > 2 && now - drag.samples[0].t > VEL_WINDOW_MS)) drag.samples.shift();
      sheet.style.transform = `translateY(${y.toFixed(1)}px)`;
    });

    const finish = (e) => {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      const d = drag;
      drag = null;
      const now = performance.now();
      sheet.classList.remove('is-dragging');
      try { sheet.releasePointerCapture(d.id); } catch { /* 무시 */ }
      const vy = sampleVel(d, now);                          // px/s
      const h = sheet.offsetHeight;
      const closeLine = Math.max(MIN_CLOSE_PX, h * CLOSE_RATIO);
      const curY = d.y;
      const projected = curY + sheetProject(vy);             // Apple 감속 투영 정지 예상 위치
      const shouldClose = vy > FLICK_VY || projected > closeLine;
      if (d.moved > 6 || d.caught) sheet._suppressClickUntil = now + 350;
      if (shouldClose) {
        close(vy);                                           // 현재 m42 Y 에서 릴리즈 속도를 이어받아 닫힘
      } else if (reducedMotion()) {
        cancelSheetAnim(sheet);
        sheet.style.transition = ''; sheet.style.transform = '';
      } else {
        const flung = Math.abs(vy) >= 250;
        runSheetSpring(sheet, {
          from: curY, to: 0, velocity: vy, response: 0.34, damping: flung ? 0.9 : 1.0, kind: 'return',
          onDone: () => {   // 복귀 완료 — 인라인 스타일 정리 (animation:none 은 다음 openSheetBackdrop 이 초기화)
            sheet.style.transition = ''; sheet.style.transform = '';
          },
        });
      }
    };
    sheet.addEventListener('pointerup', finish);
    sheet.addEventListener('pointercancel', finish);
    sheet.addEventListener('dragstart', (e) => { if (drag) e.preventDefault(); });
    sheet.addEventListener('pointerleave', (e) => { if (drag && e.pointerId === drag.id && e.buttons === 0) finish(e); });
    // 드래그·인터럽트 직후의 클릭(버튼 오작동) 차단
    sheet.addEventListener('click', (e) => {
      if (sheet._suppressClickUntil && performance.now() < sheet._suppressClickUntil) {
        sheet._suppressClickUntil = 0;
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
  }
}

/* ───────────── v1.6.1 Apple-design: pointerdown 즉시 눌림 피드백 ─────────────
 * :active·click 지연을 기다리지 않고 pointerdown 시점에 .is-pressing 을 붙이고
 * pointerup·pointercancel·pointerleave·스크롤(8px 이동)에서 즉시 뗀다. */

const PRESS_FEEDBACK_SEL = 'button, a, [role="button"], [role="tab"], .card, .chip, .subchip, .brand-chip, .brand-row, .tab, .mall-btn, .cmp-row, .icon-btn';
function bindPressFeedback() {
  let pressed = null;   // { el, id, x, y, scroll }
  const clear = () => {
    if (!pressed) return;
    if (pressed.el) pressed.el.classList.remove('is-pressing');
    pressed = null;
  };
  const pick = (target) => {
    if (!(target instanceof Element)) return null;
    const card = target.closest('.card');
    if (card && !target.closest('button')) return card;   // 카드 탭 — 카드 전체가 눌림
    const el = target.closest(PRESS_FEEDBACK_SEL);
    if (!el) return null;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return null;
    return el;
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = pick(e.target);
    if (!el) return;
    clear();
    pressed = { el, id: e.pointerId, x: e.clientX, y: e.clientY, scroll: window.scrollY };
    el.classList.add('is-pressing');   // pointerdown 즉시 (click·:active 지연 0)
  }, { capture: true, passive: true });
  document.addEventListener('pointermove', (e) => {
    if (!pressed || e.pointerId !== pressed.id) return;
    if (Math.abs(e.clientX - pressed.x) > 8 || Math.abs(e.clientY - pressed.y) > 8 || Math.abs(window.scrollY - pressed.scroll) > 2) clear();
  }, { passive: true });
  document.addEventListener('pointerup', clear, { passive: true });
  document.addEventListener('pointercancel', clear, { passive: true });
  document.addEventListener('pointerleave', clear, { passive: true });
  window.addEventListener('scroll', clear, { passive: true });
  window.addEventListener('blur', clear);
}

/* ───────────── v1.5.0 브랜드 검색 시트 (전체 브랜드 · 검색 · 복수선택) ───────────── */

function openBrandSheet() {
  if (!feed) return;
  brandDraft = new Set(state.brands);
  brandSheetLimit = BRAND_SHEET_PAGE;
  $('#brandSearch').value = '';
  renderBrandSheet();
  haptic('selection');
  openSheetBackdrop($('#brandSheet'), $('#brandSheetClose'));
}
function closeBrandSheet(vy) {
  const bd = $('#brandSheet');
  if (!bd || bd.hidden || bd.classList.contains('is-closing')) return;
  haptic('selection');
  brandDraft = null;
  closeSheetBackdrop(bd, undefined, typeof vy === 'number' ? vy : 0);
}
// v1.5.1: 고유 브랜드가 1,000개+여도 처음에는 BRAND_SHEET_PAGE(200)개만 그리고 나머지는 '더 보기' 또는 검색으로
function brandSheetListHtml(counts) {
  const rawQ = String($('#brandSearch').value || '').trim();
  const q = rawQ.toLowerCase().replace(/\s+/g, '');
  const c = counts || brandCountsLive();
  const list = [...brandsByCount].sort((a, b) => {
    const ca = c.get(a.key) || 0, cb = c.get(b.key) || 0;
    if (ca !== cb) return cb - ca;
    return b.total - a.total || a.name.localeCompare(b.name, 'ko');
  });
  const filtered = q ? list.filter((b) => (b.name.toLowerCase().replace(/\s+/g, '').includes(q) || b.key.replace(/\s+/g, '').includes(q))) : list;
  if (!filtered.length) return `<div class="brand-empty">'${esc(rawQ)}' 브랜드를 찾지 못했어요</div>`;
  const shown = filtered.slice(0, brandSheetLimit);
  const rows = shown.map((b) => {
    const on = !!(brandDraft && brandDraft.has(b.key));
    const n = c.get(b.key) || 0;
    const off = n === 0;
    return `<button class="brand-row ${on ? 'is-on' : ''} ${off ? 'is-off' : ''}" type="button" data-brand-key="${esc(b.key)}" aria-pressed="${on}" ${off ? 'aria-disabled="true" tabindex="-1"' : ''}>
      <span class="brand-check">${ICO_CHECK}</span>
      <span class="brand-row-name">${esc(b.name)}</span>
      <span class="brand-row-count">${off ? '이 카테고리 0개' : `${n.toLocaleString()}개`}</span>
    </button>`;
  }).join('');
  if (filtered.length > shown.length) {
    return rows + `<button class="brand-more-btn" type="button" data-brand-more>더 보기 <span>· ${(filtered.length - shown.length).toLocaleString()}개 남음</span></button>`;
  }
  return rows;
}
function renderBrandSheet() {
  if (!feed) return;
  const counts = brandCountsLive();
  $('#brandSheetDesc').textContent = `전체 ${brandsByCount.length}개 브랜드 · 지금 카테고리 ${counts.size}개 · 여러 개를 함께 고를 수 있어요.`;
  $('#brandList').innerHTML = brandSheetListHtml(counts);
  const n = brandDraft ? brandDraft.size : state.brands.length;
  $('#brandApplyBtn').textContent = n ? `적용 (${n})` : '적용';
  $('#brandResetBtn').disabled = n === 0;
}

function toggleBrandKey(key) {
  if (!brandIndex.has(key)) return;
  haptic('selection');
  const i = state.brands.indexOf(key);
  if (i >= 0) state.brands.splice(i, 1); else state.brands.push(key);
  trackBrandClick(key, { on: state.brands.includes(key), via: 'chip' });
  state.limit = PAGE;
  saveSession();
  render();
}

/* ───────────── 2단 카테고리 시트 (왼쪽: 대분류 / 오른쪽: 소분류 + 건수) ───────────── */

function majorTotalCount(id) {
  return id === 'all' ? totalCount : (macroTotals[id] || 0);
}

function catMajorBtnHtml(m) {
  const on = m.id === catSheetMacro;
  const count = majorTotalCount(m.id);
  return `<button class="cat-major-btn ${on ? 'is-on' : ''}" type="button" data-major="${m.id}" role="tab" aria-selected="${on}">
      <span class="cat-major-label">${esc(m.label)}</span>
      <span class="cat-major-count">${Number(count).toLocaleString()}</span>
    </button>`;
}

function sheetRowHtml({ macro, sub = '', type = '', label, count }) {
  const active = state.macro === macro && state.sub === sub && state.type === type;
  return `<button class="cat-minor-btn ${active ? 'is-on' : ''}" type="button" data-sheet-macro="${macro}" data-sheet-sub="${sub}" data-sheet-type="${type}" aria-pressed="${active}">
      <span class="cat-minor-label">${esc(label)}</span>
      <span class="cat-minor-count">${Number(count || 0).toLocaleString()}개</span>
      <span class="cat-minor-check">${ICO_CHECK}</span>
    </button>`;
}

function sheetRowsFor(macro) {
  const out = [];
  if (macro === 'all') {
    for (const m of MACROS) {
      if (m.id === 'all') continue;
      if (m.id === 'etc') {
        out.push(`<div class="cat-group-cap">${esc(m.label)}</div>` + sheetRowHtml({ macro: 'etc', label: '기타 전체', count: macroTotals.etc || 0 }));
        continue;
      }
      const order = (SUB_ORDER[m.id] || []).filter((s) => (subTotals[`${m.id}/${s}`] || 0) >= MIN_BUCKET);
      out.push(`<div class="cat-group-cap">${esc(m.label)}</div>` + order.map((s) => sheetRowHtml({ macro: m.id, sub: s, label: SUB_LABEL[s], count: subTotals[`${m.id}/${s}`] || 0 })).join(''));
    }
    return out.join('');
  }
  out.push(sheetRowHtml({ macro, label: `${MACRO_LABEL[macro]} 전체`, count: macroTotals[macro] || 0 }));
  if (macro === 'etc') {
    out.push('<p class="cat-sheet-note">광고·티켓·식품처럼 어느 분류에도 안 맞은 상품만 모았어요.</p>');
    return out.join('');
  }
  if (macro === 'apparel') {
    out.push('<div class="cat-group-cap">아우터</div>');
    out.push(sheetRowHtml({ macro, sub: 'outer', label: '아우터 전체', count: subTotals['apparel/outer'] || 0 }));
    for (const t of TYPE_ORDER) {
      const n = typeTotals[t] || 0;
      if (n < MIN_BUCKET) continue;
      out.push(sheetRowHtml({ macro, sub: 'outer', type: t, label: TYPE_LABEL[t], count: n }));
    }
    out.push('<div class="cat-group-cap">그 밖의 의류</div>');
    for (const s of SUB_ORDER.apparel) {
      if (s === 'outer') continue;
      const n = subTotals[`apparel/${s}`] || 0;
      if (n < MIN_BUCKET) continue;
      out.push(sheetRowHtml({ macro, sub: s, label: SUB_LABEL[s], count: n }));
    }
    return out.join('');
  }
  const order = (SUB_ORDER[macro] || []).filter((s) => (subTotals[`${macro}/${s}`] || 0) >= MIN_BUCKET);
  out.push(order.map((s) => sheetRowHtml({ macro, sub: s, label: SUB_LABEL[s], count: subTotals[`${macro}/${s}`] || 0 })).join(''));
  return out.join('');
}

function renderCatSheet() {
  if (!feed) return;
  $('#catMajor').innerHTML = MACROS.map(catMajorBtnHtml).join('');
  $('#catMinor').innerHTML = sheetRowsFor(catSheetMacro);
  $('#catResetBtn').hidden = !hasActiveFilters();
}

function openCatSheet() {
  if (!feed) return;
  catSheetMacro = state.macro === 'all' ? 'all' : state.macro;
  renderCatSheet();
  haptic('selection');
  openSheetBackdrop($('#catSheet'), $('#catSheetClose'));
  syncViewChrome();
}
function closeCatSheet(vy) {
  const bd = $('#catSheet');
  if (!bd || bd.hidden || bd.classList.contains('is-closing')) return;
  haptic('selection');
  closeSheetBackdrop(bd, undefined, typeof vy === 'number' ? vy : 0);
  syncViewChrome();
}

// 카테고리 선택 → 랭킹 탭으로 이동해 그 분류만 보여 준다 (소분류·아우터 세부유형 포함)
function applySelection(macro, sub = '', type = '', { scroll = true, via = '' } = {}) {
  if (!MACRO_LABEL[macro]) macro = 'all';
  if (macro === 'all' || !(SUB_ORDER[macro] || []).includes(sub)) sub = '';
  if (!(macro === 'apparel' && sub === 'outer' && TYPE_LABEL[type])) type = '';
  const changed = state.macro !== macro || state.sub !== sub || state.type !== type;
  if (changed) haptic('selection');
  if (via) trackCatClick(macro, sub, type, { via });
  state.macro = macro; state.sub = sub; state.type = type;
  state.limit = PAGE;
  const moved = state.view !== 'rank';
  if (moved) {
    state.malls = []; state.hot = false; state.cross = false;
    lsSet(LS.malls, state.malls);
    state.view = 'rank';
  }
  saveSession();
  syncViewChrome();
  render();
  if (scroll && (changed || moved)) window.scrollTo({ top: 0, behavior: 'auto' });
}

function resetAllFilters() {
  haptic('impact');
  state.macro = 'all'; state.sub = ''; state.type = ''; state.brands = [];
  state.malls = []; state.hot = false; state.cross = false;
  lsSet(LS.malls, state.malls);
  state.limit = PAGE;
  saveSession();
  syncViewChrome();
  render();
}

/* ───────────── 뷰 전환 ───────────── */

const TAB_INDEX = { rank: 0, category: 1, saved: 2, settings: 3 };

function syncViewChrome() {
  const sheetOpen = isSheetOpen($('#catSheet'));
  const activeTab = sheetOpen ? 'category' : state.view;
  $$('#tabbar .tab').forEach((t) => {
    const on = t.dataset.tab === activeTab;
    t.classList.toggle('is-active', on);
    if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  const idx = TAB_INDEX[activeTab] ?? 0;
  $('#dockPill').style.transform = `translateX(${idx * 100}%)`;

  const rank = state.view === 'rank';
  $('#chipsWrap').hidden = !rank;
  $('#subChipsWrap').hidden = !rank || state.macro === 'all' || !hasSubs(state.macro);
  $('#brandBar').hidden = !rank;
  $('#sortBar').hidden = !rank;
  $('#guideLine').hidden = !rank;
  $('#crossWrap').hidden = !rank;
  if (!rank) $('#filterNote').hidden = true;
}

function setView(view) {
  const changed = state.view !== view;
  const prevView = state.view;
  state.view = view;
  // 다른 탭으로 옮기면 이전 탭의 필터(카테고리·브랜드·쇼핑몰·화제·N곳)가 남아 있지 않게 초기화하고 알린다
  if (changed && hasActiveFilters()) {
    state.macro = 'all'; state.sub = ''; state.type = ''; state.brands = [];
    state.malls = []; state.hot = false; state.cross = false;
    lsSet(LS.malls, state.malls);
    toast('탭을 옮겨 필터를 초기화했어요');
  }
  state.limit = PAGE;
  syncViewChrome();
  saveSession();
  window.scrollTo({ top: 0, behavior: 'auto' });
  render();
  syncReviewPromptVisibility();
  if (view === 'rank') setTimeout(maybeShowReviewPrompt, 300);
  if (changed) {
    haptic('selection');
    const prevIdx = TAB_INDEX[prevView] ?? 0;
    const nextIdx = TAB_INDEX[view] ?? 0;
    if (prevIdx !== nextIdx) {
      animateFeedSlide(nextIdx > prevIdx ? 1 : -1);
      viewAnimLockUntil = Date.now() + 280;   // v1.6.0 — 방향 슬라이드 중 연타 잠금
    }
  }
}

/* v1.6.0 — 탭 전환 방향 슬라이드 (오탑 0.26s 패턴 · 연타 잠금 · reduced-motion 존중) */
function animateFeedSlide(dir) {
  const feedEl = $('#feed');
  if (!feedEl || reducedMotion()) return;
  feedEl.classList.remove('slide-next', 'slide-prev', 'is-swap', 'is-snap');
  feedEl.style.transition = '';
  feedEl.style.transform = '';
  feedEl.style.opacity = '';
  void feedEl.offsetWidth;
  feedEl.classList.add(dir > 0 ? 'slide-next' : 'slide-prev');
  clearTimeout(animateFeedSlide._t);
  animateFeedSlide._t = setTimeout(() => feedEl.classList.remove('slide-next', 'slide-prev'), 300);
}

function render() {
  if (!feed) return;
  if (state.view === 'rank') renderFeed();
  else if (state.view === 'saved') renderSaved();
  else renderSettings();
  renderChips();
  updateGuideLine();
  updateHeaderStats();
  requestAnimationFrame(syncAllSegs);
}

/* ───────────── 토스트 ───────────── */

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-on'), 1900);
}

/* ───────────── 저장 · 최근 본 · 공유 ───────────── */

function updateSaveButtons(id) {
  const on = state.saved.includes(id);
  $$('[data-save]').forEach((btn) => {
    if (btn.dataset.save !== id) return;
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? '저장 취소' : '저장');
    btn.title = on ? '저장 취소' : '저장';
    btn.innerHTML = ICO_BOOKMARK(on);
  });
}

function toggleSave(id) {
  haptic('success');
  const i = state.saved.indexOf(id);
  if (i >= 0) { state.saved.splice(i, 1); toast('저장을 취소했어요'); }
  else { state.saved.unshift(id); toast('저장했어요 · 저장함에서 다시 볼 수 있어요'); noteReviewSave(); }
  { const p = productIndex.get(id); if (p) trackSaveClick(p, state.saved.includes(id)); }
  lsSet(LS.saved, state.saved);
  updateHeaderStats();
  if (state.view === 'saved') renderSaved(); else updateSaveButtons(id);
  requestAnimationFrame(syncAllSegs);
}

function recordRecent(id) {
  const i = state.recent.indexOf(id);
  if (i >= 0) state.recent.splice(i, 1);
  state.recent.unshift(id);
  if (state.recent.length > 50) state.recent.length = 50;
  lsSet(LS.recent, state.recent);
  syncReadState();
}

/* v1.7.4 — 공유 웹 링크: 지금 보고 있는 정렬·카테고리를 그대로 살려 받는 사람도 같은 랭킹을 보게 한다 */
function shareWebLink() {
  const base = 'https://oneulshopping-app.vercel.app/';
  const q = new URLSearchParams();
  const cat = activeCategoryKey();
  if (cat && cat !== 'all') q.set('cat', cat);
  if (state.sort && state.sort !== 'score') q.set('sort', state.sort);
  q.set('utm_source', 'share');
  q.set('utm_medium', 'rank');
  return `${base}?${q.toString()}`;
}

async function shareProduct(id, rank = 0) {
  const p = productIndex.get(id);
  if (!p) return;
  trackShareClick(p);
  const n = Number(rank) || 0;
  const brand = p.brand && !String(p.name).toLowerCase().includes(String(p.brand).toLowerCase()) ? `${p.brand} ` : '';
  const title = n > 0 ? `오늘의쇼핑 랭킹 ${n}위: ${brand}${p.name}` : `오늘의쇼핑: ${brand}${p.name}`;
  const url = shareWebLink();
  const plain = `${title} ${url}`;
  // ① Capacitor Share (앱 브리지 window.__appShare — native.js) ② Web Share API ③ 클립보드 복사 + 짧은 토스트
  if (typeof window.__appShare === 'function') {
    try {
      const res = await window.__appShare({ title: '오늘의쇼핑', text: title, url, dialogTitle: '오늘의쇼핑 공유' });
      if (res !== false) return;
    } catch (e) {
      if (e && (e.name === 'AbortError' || /cancel/i.test(String(e.message || '')))) return;
    }
  }
  if (navigator.share) {
    try { await navigator.share({ title: '오늘의쇼핑', text: title, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(plain);
    toast('공유 문구를 복사했어요 · 붙여넣기만 하세요');
  } catch {
    toast('공유를 열 수 없어요');
  }
}

/* ───────────── v1.7.2 앱스토어 리뷰 유도 (설정 링크 + 영구 1회 배너) ───────────── */

function reviewIsAndroid() {
  return document.documentElement.classList.contains('os-platform-android');
}
function loadReviewRec() {
  const raw = lsGet(REVIEW_KEY, null);
  const r = raw && typeof raw === 'object' ? raw : {};
  const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
  return {
    visits: num(r.visits),
    saves: num(r.saves),
    views: num(r.views),
    shown: !!r.shown,
    shownAt: num(r.shownAt),
    action: typeof r.action === 'string' ? r.action : '',
  };
}
function saveReviewRec() { if (reviewRec) lsSet(REVIEW_KEY, reviewRec); }
function reviewEligible() {
  if (!reviewRec || reviewRec.shown) return false;
  return (reviewRec.visits >= 3 && reviewRec.saves >= 1) || reviewRec.views >= 10;
}
function noteReviewSave() {
  if (!reviewRec || reviewRec.shown || reviewIsAndroid()) return;
  reviewRec.saves += 1;
  saveReviewRec();
  maybeShowReviewPrompt();
}
function noteReviewView() {
  if (!reviewRec || reviewRec.shown || reviewIsAndroid()) return;
  reviewRec.views += 1;
  saveReviewRec();
  maybeShowReviewPrompt();
}
function syncReviewPromptVisibility() {
  const box = $('#reviewPrompt');
  if (!box) return;
  const canShow = reviewPromptActive && state.view === 'rank';
  if (!canShow) {
    box.classList.remove('is-on');
    box.hidden = true;
    return;
  }
  if (box.hidden) {
    box.hidden = false;
    requestAnimationFrame(() => { if (reviewPromptActive && state.view === 'rank') box.classList.add('is-on'); });
  }
}
function maybeShowReviewPrompt() {
  if (!reviewEligible() || reviewIsAndroid() || state.view !== 'rank') return;
  reviewRec.shown = true;
  reviewRec.shownAt = Date.now();
  saveReviewRec();
  reviewPromptActive = true;
  syncReviewPromptVisibility();
}
function dismissReviewPrompt(action) {
  reviewPromptActive = false;
  const box = $('#reviewPrompt');
  if (box) { box.classList.remove('is-on'); box.hidden = true; }
  if (reviewRec) { reviewRec.action = action || ''; saveReviewRec(); }
}
function initReviewPrompt() {
  reviewRec = loadReviewRec();
  if (reviewIsAndroid()) return;
  if (!reviewRec.shown) {
    reviewRec.visits += 1;   // 앱을 새로 열 때마다 1회 방문(영구 shown 이면 더 세지 않는다)
    saveReviewRec();
  }
  const box = $('#reviewPrompt');
  if (box) {
    box.querySelectorAll('a[data-review-link]').forEach((a) => { a.href = REVIEW_URL; });
    box.addEventListener('click', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      if (t.closest('[data-review-later]')) {
        haptic('selection');
        dismissReviewPrompt('later');
        toast('리뷰는 설정에서 언제든 남길 수 있어요');
        return;
      }
      if (t.closest('a[data-review-link]')) {
        haptic('impact');
        dismissReviewPrompt('review');
      }
    });
  }
  setTimeout(maybeShowReviewPrompt, 900);
}

/* ───────────── 쇼핑몰 시트 ───────────── */

function renderMallSheet() {
  if (!feed) return;
  const total = (feed.totals && feed.totals.products) || feed.products.length;
  const allOn = state.malls.length === 0;
  let html = `<button class="mall-btn ${allOn ? 'is-on' : ''}" type="button" data-mall="all" aria-pressed="${allOn}">
      <span class="mall-dot" aria-hidden="true"></span>
      <span class="mall-btn-txt"><span class="mall-btn-name">전체 쇼핑몰</span><span class="mall-btn-count">${Number(total).toLocaleString()}개</span></span>
      <span class="mall-check">${ICO_CHECK}</span>
    </button>`;
  html += feed.sites.map((s) => {
    const on = state.malls.includes(s.id);
    const cls = !s.ok ? 'off' : (s.stale ? 'stale' : '');
    return `<button class="mall-btn ${on ? 'is-on' : ''}" type="button" data-mall="${esc(s.id)}" aria-pressed="${on}">
      <span class="mall-dot ${cls}" aria-hidden="true"></span>
      <span class="mall-btn-txt"><span class="mall-btn-name">${esc(s.name)}</span><span class="mall-btn-count">${Number(s.count || 0).toLocaleString()}개${s.ok ? (s.stale ? ' · 직전' : '') : ' · 실패'}</span></span>
      <span class="mall-check">${ICO_CHECK}</span>
    </button>`;
  }).join('');
  $('#mallGrid').innerHTML = html;
}

function openMallSheet() {
  renderMallSheet();
  haptic('selection');
  openSheetBackdrop($('#mallSheet'), $('#mallSheetClose'));
}
function closeMallSheet(vy) {
  const bd = $('#mallSheet');
  if (!bd || bd.hidden || bd.classList.contains('is-closing')) return;
  haptic('selection');
  closeSheetBackdrop(bd, undefined, typeof vy === 'number' ? vy : 0);
}

/* ───────────── 몰별 가격 비교 시트 ───────────── */

const ICO_EXT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 16L16 8"/><path d="M9 8h7v7"/></svg>`;

function cmpRowHtml(o, i, clickedSite) {
  const best = i === 0;
  const cur = o.site === clickedSite;
  const disc = (o.discountRate > 0 && o.originalPrice > o.price) ? `<span class="cmp-disc">${Math.round(o.discountRate)}%</span>` : '';
  return `<a class="cmp-row ${best ? 'is-best' : ''} ${cur ? 'is-current' : ''}" role="listitem" href="${esc(o.url)}" target="_blank" rel="noopener nofollow" data-open="${esc(o.id)}" aria-label="${esc(o.siteName)} ${esc(o.name)} ${won(o.price)} 바로가기">
      <span class="cmp-rank" aria-hidden="true">${i + 1}</span>
      <span class="cmp-row-main">
        <span class="cmp-row-top">
          <span class="cmp-mall">${esc(o.siteName)}</span>
          ${best ? '<span class="cmp-best-badge">최저가</span>' : ''}
          ${cur ? '<span class="cmp-cur-tag">보던 상품</span>' : ''}
        </span>
        <span class="cmp-row-name">${esc(o.name)}</span>
        <span class="cmp-row-prices">
          <span class="cmp-price">${won(o.price)}</span>
          ${o.originalPrice > o.price ? `<s class="cmp-orig">${won(o.originalPrice)}</s>` : ''}
          ${disc}
        </span>
      </span>
      <span class="cmp-go">바로가기${ICO_EXT}</span>
    </a>`;
}

function renderCompareSheet(id) {
  const p = productIndex.get(id);
  const offers = offersByProduct.get(id) || [];
  if (!p || !offers.length) return;
  const mallCount = new Set(offers.map((o) => o.site)).size;
  const low = offers[0].price;
  const high = offers[offers.length - 1].price;
  const diff = high - low;
  $('#cmpHead').innerHTML = `<span class="thumb cmp-thumb"><img src="${esc(p.image)}" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer"><span class="thumb-fb" aria-hidden="true">오쇼</span></span>
    <div class="cmp-head-main">
      <div class="cmp-summary"><span class="cmp-count">${mallCount}곳 최저가</span><span class="cmp-low">${won(low)}</span></div>
      <div class="cmp-name">${esc(p.name)}</div>
      <div class="cmp-sub">${diff > 0 ? `최고가 ${won(high)} · 최대 ${won(diff)} 차이` : `${mallCount}곳 같은 가격`}</div>
    </div>`;
  $$('#cmpHead .thumb img').forEach(wireThumbImg);
  $('#cmpList').innerHTML = offers.map((o, i) => cmpRowHtml(o, i, p.site)).join('');
}

function openCompareSheet(id) {
  const offers = offersByProduct.get(id);
  if (!offers || offers.length < 2) return false;
  renderCompareSheet(id);
  haptic('impact');
  openSheetBackdrop($('#cmpSheet'), $('#cmpSheetClose'));
  return true;
}
function closeCompareSheet(vy) {
  const bd = $('#cmpSheet');
  if (!bd || bd.hidden || bd.classList.contains('is-closing')) return;
  haptic('selection');
  closeSheetBackdrop(bd, undefined, typeof vy === 'number' ? vy : 0);
}

/* v1.6.0 — Android 뒤로가기 스택: 열린 시트 → 비교 트레이 → 활성 필터 → 홈(랭킹) 탭. 처리했으면 true */
function closeTopSheet() {
  const steps = [
    ['cmpSheet', closeCompareSheet],
    ['catSheet', closeCatSheet],
    ['brandSheet', closeBrandSheet],
    ['mallSheet', closeMallSheet],
    ['tasteSheet', closeTasteSheet],
  ];
  for (const [id, close] of steps) {
    const bd = sheetElById(id);
    if (isSheetVisible(bd)) { close(); return true; }   // 닫힘 애니 중이어도 true — 앱을 내리지 않는다
  }
  return false;
}

window.__appBack = function appBack() {
  if (closeTopSheet()) return true;
  if (state.tray.length || !$('#tray').hidden) { clearTray(); return true; }
  if (hasActiveFilters()) { resetAllFilters(); return true; }
  if (state.view !== 'rank') { setView('rank'); return true; }
  return false;
};

/* ───────────── 빠른 비교 트레이 (롱프레스) ───────────── */

const EMPTY_SLOT = `<div class="tray-slot is-empty" aria-hidden="true"><span class="tray-empty"><b>+</b>길게 눌러 담기</span></div>`;

function traySlotHtml(p, fresh = false) {
  const disc = discHtml(p, 'tray-disc');
  return `<div class="tray-slot ${fresh ? 'is-fresh' : ''}" role="listitem" data-tray-slot="${esc(p.id)}">
      <span class="thumb tray-thumb"><img src="${esc(p.image)}" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer" draggable="false"><span class="thumb-fb" aria-hidden="true">오쇼</span></span>
      <button class="tray-remove" type="button" data-tray-remove="${esc(p.id)}" aria-label="${esc(p.name)} 비교에서 빼기" title="빼기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <span class="tray-mall">${esc(p.siteName)}</span>
      <span class="tray-prices"><span class="tray-price">${won(p.price)}</span>${disc}</span>
      <a class="tray-go" href="${esc(p.url)}" target="_blank" rel="noopener nofollow" data-open="${esc(p.id)}" aria-label="${esc(p.name)} ${esc(p.siteName)} 바로가기">바로가기${ICO_EXT}</a>
    </div>`;
}

function syncPickedCards() {
  const set = new Set(state.tray);
  $$('.card').forEach((el) => el.classList.toggle('is-picked', set.has(el.dataset.id)));
}

function renderTray(freshId = null) {
  const el = $('#tray');
  if (!el) return;
  state.tray = state.tray.filter((id) => productIndex.has(id));
  const ids = state.tray;
  const open = ids.length > 0;
  const wasOpen = !el.hidden;
  el.hidden = !open;
  document.body.classList.toggle('has-tray', open);
  syncPickedCards();
  if (!open) return;
  $('#trayCount').textContent = String(ids.length);
  const slots = ids.map((id) => traySlotHtml(productIndex.get(id), id === freshId));
  for (let i = ids.length; i < TRAY_MAX; i++) slots.push(EMPTY_SLOT);
  const grid = $('#trayGrid');
  grid.innerHTML = slots.join('');
  $$('.tray-thumb img', grid).forEach(wireThumbImg);
  if (!wasOpen) { el.classList.remove('is-in'); void el.offsetWidth; el.classList.add('is-in'); }
  saveSession();
}

function toggleTray(id) {
  if (!productIndex.has(id)) return;
  const i = state.tray.indexOf(id);
  if (i >= 0) { state.tray.splice(i, 1); renderTray(); return; }
  if (state.tray.length >= TRAY_MAX) { toast('빠른 비교는 최대 3개까지 담을 수 있어요'); return; }
  state.tray.push(id);
  renderTray(id);
}

function clearTray() {
  if (!state.tray.length && $('#tray').hidden) return;
  haptic('selection');
  state.tray = [];
  renderTray();
}

/* ── 롱프레스(380ms) — 스크롤·이동 8px 넘으면 취소, 손을 때면 일반 탭 그대로 ── */

function cancelPress() {
  if (!press) return;
  clearTimeout(press.timer);
  if (press.el) press.el.classList.remove('is-pressing');
  press = null;
}

function firePress() {
  if (!press) return;
  const { id, el } = press;
  press = null;
  if (el) el.classList.remove('is-pressing');
  suppressClickUntil = Date.now() + 700; // 이번 탭은 링크·비교 시트로 넘어가지 않게
  haptic('impact');
  toggleTray(id);
}

function onPressDown(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (document.body.classList.contains('sheet-open')) return;
  const t = e.target instanceof Element ? e.target : null;
  if (!t) return;
  const card = t.closest('.card');
  if (!card || !card.dataset.id) return;
  if (t.closest('button, .card-save')) return;
  cancelPress();
  press = { id: card.dataset.id, el: card, x: e.clientX, y: e.clientY, scroll: window.scrollY, timer: 0 };
  card.classList.add('is-pressing');
  press.timer = setTimeout(firePress, LONG_PRESS_MS);
}

function onPressMove(e) {
  if (!press) return;
  if (Math.abs(e.clientX - press.x) > LONG_PRESS_MOVE || Math.abs(e.clientY - press.y) > LONG_PRESS_MOVE || Math.abs(window.scrollY - press.scroll) > 2) cancelPress();
}

function onPressUp() { cancelPress(); }

/* ───────────── 제스처 탐색 — 피드를 좌우로 밀어 품목 이동 ───────────── */

const selKey = (x) => `${x.macro || 'all'}|${x.sub || ''}|${x.type || ''}`;

// 지금 화면의 칩 줄 순서대로 스와이프 이동 대상 목록을 만든다
function swipeSeq() {
  if (state.macro === 'all') return MACROS.map((m) => ({ macro: m.id, sub: '', type: '', label: m.label }));
  if (state.macro === 'apparel' && state.sub === 'outer') {
    const counts = typeCountsLive();
    return [
      { macro: 'apparel', sub: 'outer', type: '', label: '아우터 전체' },
      ...visibleTypeKeys(counts).map((t) => ({ macro: 'apparel', sub: 'outer', type: t, label: TYPE_LABEL[t] })),
    ];
  }
  const counts = subCountsLive();
  return [
    { macro: state.macro, sub: '', type: '', label: MACRO_LABEL[state.macro] },
    ...visibleSubKeys(state.macro, counts).map((k) => ({ macro: state.macro, sub: k, type: '', label: SUB_LABEL[k] || k })),
  ];
}
function swipeIndex(seq) {
  const cur = `${state.macro}|${state.sub}|${state.type}`;
  const i = seq.findIndex((x) => selKey(x) === cur);
  return i < 0 ? 0 : i;
}

function hideSwipeHints() {
  ['#swipePrev', '#swipeNext'].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.style.opacity = '0';
    el.classList.remove('is-on');
  });
}

function resetSwipeVisual(snap = false) {
  const feedEl = $('#feed');
  if (snap) feedEl.classList.add('is-snap');
  feedEl.style.transform = '';
  feedEl.style.opacity = '';
  hideSwipeHints();
  if (snap) setTimeout(() => feedEl.classList.remove('is-snap'), 340);
}

function onSwipeStart(e) {
  swipe = null;
  if (state.view !== 'rank' || !feed) return;
  if (document.body.classList.contains('sheet-open')) return;
  if (!e.touches || e.touches.length !== 1) return;
  const t = e.touches[0];
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;
  // 히어로 캐러셀·트레이·버튼에서 시작한 스와이프는 품목 이동으로 쓰지 않는다
  if (target.closest('#heroCarousel, .hero-carousel, #tray, .sheet, button')) return;
  if (swipeSeq().length < 2) return;
  swipe = { id: t.identifier, x: t.clientX, y: t.clientY, t: Date.now(), mode: '', dx: 0 };
}

function onSwipeMove(e) {
  if (!swipe) return;
  const list = e.touches ? [...e.touches] : [];
  const t = list.find((x) => x.identifier === swipe.id) || list[0];
  if (!t) return;
  const dx = t.clientX - swipe.x;
  const dy = t.clientY - swipe.y;
  swipe.dx = dx;
  if (!swipe.mode) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
    // 세로 스크롤을 먼저 움직였으면 절대 가로채지 않는다 (세로 스크롤 락)
    if (Math.abs(dx) > Math.abs(dy) * 1.4) swipe.mode = 'h';
    else { swipe.mode = 'v'; resetSwipeVisual(false); return; }
  }
  if (swipe.mode !== 'h') return;
  const seq = swipeSeq();
  const idx = swipeIndex(seq);
  const target = dx < 0 ? seq[idx + 1] : seq[idx - 1];
  const feedEl = $('#feed');
  const shift = Math.max(-46, Math.min(46, dx * 0.34));
  feedEl.style.transform = `translate3d(${shift}px,0,0)`;
  feedEl.style.opacity = String(1 - Math.min(0.2, Math.abs(dx) / 560));
  const p = Math.min(1, Math.abs(dx) / 70);
  const hint = target ? $(dx < 0 ? '#swipeNext' : '#swipePrev') : null;
  const other = $(dx < 0 ? '#swipePrev' : '#swipeNext');
  if (other) { other.style.opacity = '0'; other.classList.remove('is-on'); }
  if (hint) {
    hint.textContent = dx < 0 ? `${target.label} →` : `← ${target.label}`;
    hint.style.opacity = String(p);
    hint.classList.add('is-on');
  } else if (other) other.style.opacity = '0';
}

function onSwipeEnd(e) {
  if (!swipe) return;
  const s = swipe;
  swipe = null;
  if (s.mode !== 'h') { if (!ptrActive) resetSwipeVisual(false); return; }   // v1.6.0 — PTR 이 피드 transform 을 소유 중이면 건드리지 않는다
  const dx = s.dx;
  const dt = Math.max(1, Date.now() - s.t);
  const velocity = Math.abs(dx) / dt;
  const seq = swipeSeq();
  const idx = swipeIndex(seq);
  const target = dx < 0 ? seq[idx + 1] : seq[idx - 1];
  const far = Math.abs(dx) >= SWIPE_TRIGGER || (Math.abs(dx) >= 28 && velocity >= SWIPE_VELOCITY);
  resetSwipeVisual(true);
  if (target && far && e.type !== 'touchcancel') switchSelectionBySwipe(target);
}

// 스와이프로 품목 이동 — 칩을 누른 것과 똑같이 동작
function switchSelectionBySwipe(target) {
  applySelection(target.macro, target.sub || '', target.type || '', { scroll: false, via: 'swipe' });
  const chip = $('#macroChips .chip.is-on') || $('#subChips .subchip.is-on');
  if (chip) chip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  const feedEl = $('#feed');
  feedEl.classList.remove('is-swap');
  void feedEl.offsetWidth;
  feedEl.classList.add('is-swap');
  setTimeout(() => feedEl.classList.remove('is-swap'), 380);
}

/* ───────────── v1.6.0 당겨서 새로고침 (오탑 패턴 이식) ─────────────
   60px 임계 · MAX 92 · 데드존 24 · dy > |dx|*1.8 · scrollY <= 0 에서만 · 가로 스와이프/히어로 레일과 축 충돌 0 */
function bindPullToRefresh() {
  const THRESHOLD = 60;
  const MAX = 92;
  const VERT_START = 18;
  const V_RATIO = 1.8;
  const DEADZONE = 24;
  const ptr = $('#ptr');
  const ptrText = $('#ptrText');
  const header = $('#header');
  const feedEl = $('#feed');
  if (!ptr || !ptrText || !header || !feedEl) return;
  let startX = null;
  let startY = null;
  let dist = 0;
  let pulling = false;
  let armed = false;
  let busy = false;

  const positionPtr = () => { ptr.style.top = `${Math.round(header.getBoundingClientRect().bottom + 8)}px`; };
  const paint = (d) => {
    ptr.classList.add('show');
    ptr.classList.toggle('ready', d >= THRESHOLD);
    ptr.classList.remove('loading');
    ptrText.textContent = d >= THRESHOLD ? '놓으면 업데이트' : '당겨서';
    const shift = Math.min(d * 0.5, 34);
    feedEl.style.transform = shift ? `translateY(${shift}px)` : '';
  };
  const hidePtrUI = () => ptr.classList.remove('show', 'ready', 'loading');
  const reset = (keepFeed = false) => {
    startX = null;
    startY = null;
    dist = 0;
    pulling = false;
    armed = false;
    ptrActive = false;
    hidePtrUI();
    if (!keepFeed) {
      feedEl.style.transition = 'transform .2s ease';
      feedEl.style.transform = '';
      setTimeout(() => { feedEl.style.transition = ''; }, 220);
    }
  };

  document.addEventListener('touchstart', (e) => {
    startX = null;
    startY = null;
    dist = 0;
    pulling = false;
    armed = false;
    ptrActive = false;
    if (busy || state.view !== 'rank' || !feed || bodyLocked || e.touches.length !== 1) return;
    if (swipe && swipe.mode === 'h') return;
    const target = e.target instanceof Element ? e.target : null;
    // 히어로 레일·시트·트레이에서 시작한 손짓은 PTR 로 가로채지 않는다
    if (target && target.closest('#heroCarousel, .hero-carousel, .sheet, #tray, .ptr')) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (swipe && swipe.mode === 'h') {
      if (pulling || ptr.classList.contains('show')) reset();
      return;
    }
    if (startY == null || e.touches.length !== 1 || busy) return;
    const x = e.touches[0].clientX;
    const y = e.touches[0].clientY;
    const dx = x - startX;
    const dy = y - startY;
    if (!pulling) {
      if (!(window.scrollY <= 0 && dy >= VERT_START && dy > Math.abs(dx) * V_RATIO)) return;
      if (bodyLocked || document.body.classList.contains('sheet-open')) return;
      pulling = true;
      ptrActive = true;
    }
    if (window.scrollY > 0) { reset(); return; }
    if (e.cancelable) e.preventDefault();
    if (dy < DEADZONE) return;
    dist = Math.min(MAX, dy * 0.5);
    feedEl.style.transition = 'none';
    positionPtr();
    paint(dist);
    if (dist >= THRESHOLD && !armed) { armed = true; haptic('impact'); }   // 임계점 진동 1회
  }, { passive: false });

  const finish = async () => {
    if (startY == null) return;
    if (!pulling) { startX = null; startY = null; dist = 0; return; }
    const ready = dist >= THRESHOLD;
    if (!ready) { reset(); return; }
    startX = null;
    startY = null;
    dist = 0;
    pulling = false;
    ptrActive = false;
    busy = true;
    ptr.classList.add('show', 'loading');
    ptr.classList.remove('ready');
    ptrText.textContent = '업데이트 중…';
    feedEl.style.transition = 'transform .2s ease';
    feedEl.style.transform = 'translateY(20px)';
    try { await refreshFeed(); } finally {
      setTimeout(() => { busy = false; reset(); }, 220);
    }
  };
  document.addEventListener('touchend', finish, { passive: true });
  document.addEventListener('touchcancel', () => reset(), { passive: true });
}

/* ───────────── 세션 복원 (카테고리·브랜드·스크롤·트레이 — 탭을 닫으면 사라짐) ───────────── */

function saveSession() {
  try {
    sessionStorage.setItem(SS.sess, JSON.stringify({
      macro: state.macro, sub: state.sub, type: state.type, brands: state.brands,
      scrollY: bodyLocked ? sheetScrollY : Math.round(window.scrollY || 0), tray: state.tray,
    }));
  } catch { /* 저장소 막힘 무시 */ }
}

function readSession() {
  try { return JSON.parse(sessionStorage.getItem(SS.sess) || 'null'); } catch { return null; }
}

// 첫 로드에만 — 저장된 카테고리·브랜드·트레이를 되살리고 스크롤 위치를 돌려준다
function restoreSession() {
  const sess = readSession();
  if (!sess || typeof sess !== 'object') return 0;
  if (Array.isArray(sess.tray)) state.tray = sess.tray.filter((id) => productIndex.has(id)).slice(0, TRAY_MAX);
  if (Array.isArray(sess.brands)) state.brands = sess.brands.filter((k) => brandIndex.has(k));
  let macro = '', sub = '', type = '';
  if (sess.macro && MACRO_LABEL[sess.macro]) { macro = sess.macro; sub = sess.sub || ''; type = sess.type || ''; }
  else if (sess.cat) { const d = DEEP_CAT[sess.cat]; if (d) { macro = d.macro; sub = d.sub || ''; type = d.type || ''; } }
  else if (sess.major === 'fashion') macro = 'apparel';
  if (macro) {
    if (macro === 'all' || !(SUB_ORDER[macro] || []).includes(sub)) sub = '';
    if (!(macro === 'apparel' && sub === 'outer' && TYPE_LABEL[type])) type = '';
    state.macro = macro; state.sub = sub; state.type = type;
    return Math.max(0, Number(sess.scrollY) || 0);
  }
  return 0;
}

/* ───────────── 딥링크 (?cat= · ?brand= · ?sort= · #cat= · #brand= · #sort=) ───────────── */

const SORTS = ['score', 'popular', 'discount', 'rising'];
// ?cat= 키 → 대분류·소분류·아우터 세부유형 (v1.4.1 키 longsleeve·other 와 대분류 fashion 도 그대로 지원)
const DEEP_CAT = {
  all: { macro: 'all' },
  apparel: { macro: 'apparel' }, fashion: { macro: 'apparel' },
  shoes: { macro: 'shoes' },
  acc: { macro: 'acc' }, bag: { macro: 'acc', sub: 'bag' }, hat: { macro: 'acc', sub: 'hat' }, accessory: { macro: 'acc', sub: 'accessory' },
  beauty: { macro: 'beauty' },
  life: { macro: 'life' }, living: { macro: 'life', sub: 'living' }, food: { macro: 'life', sub: 'food' },
  etc: { macro: 'etc' }, other: { macro: 'etc' },
  outer: { macro: 'apparel', sub: 'outer' },
  knit: { macro: 'apparel', sub: 'knit' }, longsleeve: { macro: 'apparel', sub: 'top' }, top: { macro: 'apparel', sub: 'top' },
  pants: { macro: 'apparel', sub: 'pants' }, skirt: { macro: 'apparel', sub: 'skirt' },
  onepiece: { macro: 'apparel', sub: 'onepiece' }, homewear: { macro: 'apparel', sub: 'homewear' }, underwear: { macro: 'apparel', sub: 'underwear' },
  padding: { macro: 'apparel', sub: 'outer', type: 'padding' }, coat: { macro: 'apparel', sub: 'outer', type: 'coat' },
  jacket: { macro: 'apparel', sub: 'outer', type: 'jacket' }, jumper: { macro: 'apparel', sub: 'outer', type: 'jumper' },
  fleece: { macro: 'apparel', sub: 'outer', type: 'fleece' }, mustang: { macro: 'apparel', sub: 'outer', type: 'mustang' },
  wind: { macro: 'apparel', sub: 'outer', type: 'wind' }, vest: { macro: 'apparel', sub: 'outer', type: 'vest' },
  skincare: { macro: 'beauty', sub: 'skincare' }, makeup: { macro: 'beauty', sub: 'makeup' },
  cleansing: { macro: 'beauty', sub: 'cleansing' }, fragrance: { macro: 'beauty', sub: 'fragrance' }, hairbody: { macro: 'beauty', sub: 'hairbody' },
  sneakers: { macro: 'shoes', sub: 'sneakers' }, boots: { macro: 'shoes', sub: 'boots' }, slipper: { macro: 'shoes', sub: 'slipper' },
  loafer: { macro: 'shoes', sub: 'loafer' }, shoes_etc: { macro: 'shoes', sub: 'shoes_etc' },
};

// 쿼리스트링 → 해시(#cat=beauty&sort=discount&brand=…) 순으로 읽어 cat·brand·sort 만 뽑는다 (그 밖의 파라미터는 무시)
function readDeepLink() {
  const out = { cat: '', sort: '', brand: '' };
  const parts = [location.search || '', (location.hash || '').replace(/^#/, '')];
  for (const part of parts) {
    if (!part) continue;
    let q;
    try { q = new URLSearchParams(part); } catch { continue; }
    if (!out.cat) out.cat = String(q.get('cat') || '').trim().toLowerCase();
    if (!out.sort) out.sort = String(q.get('sort') || '').trim().toLowerCase();
    if (!out.brand) out.brand = String(q.get('brand') || '').trim();
  }
  return out;
}

// 첫 로드에만 — 링크의 cat·brand·sort 를 화면에 적용한다. 세션 복원보다 우선하고, localStorage 의 정렬 설정은 덮어쓰지 않는다.
// 돌려주는 값: 링크가 실제로 적용됐는지 (그때만 세션 스크롤 복원을 건너뛴다)
function applyDeepLink() {
  const link = readDeepLink();
  let applied = false;
  if (link.sort && SORTS.includes(link.sort)) { state.sort = link.sort; applied = true; }
  if (link.cat) {
    const sel = DEEP_CAT[link.cat];
    if (sel) {
      const macro = sel.macro || 'all';
      let sub = sel.sub || '';
      let type = sel.type || '';
      if (macro === 'all') {
        state.macro = 'all'; state.sub = ''; state.type = ''; applied = true;
      } else if ((macroTotals[macro] || 0) > 0) {
        // 실제 데이터에 없는 소분류·유형이면 그 위 분류로 안전 폴백
        if (sub && !((subTotals[`${macro}/${sub}`] || 0) > 0)) { sub = ''; type = ''; }
        if (type && !((typeTotals[type] || 0) > 0)) type = '';
        state.macro = macro; state.sub = sub; state.type = type; applied = true;
      }
      state.limit = PAGE;
    }
  }
  if (link.brand) {
    const keys = link.brand.split(',').map(brandKeyOf).filter(Boolean);
    const found = keys.filter((k) => brandIndex.has(k));
    if (found.length) { state.brands = [...new Set(found)]; applied = true; }
  }
  return applied;
}

/* ───────────── 스크롤 ↑/↓ ───────────── */

let fabTimer = 0;
/* v1.6.0 — 오탑의 스크롤 연동 크롬 이식: --sy(0~60px→0~1) · hd-collapsed 헤더 상태줄 접힘 · dock.is-down 미세 반응 */
function onScroll() {
  if (bodyLocked) return;   // 시트로 body 가 position:fixed 인 동안(window.scrollY=0) 은 건드리지 않는다
  const fab = $('#scrollFab');
  const doc = document.documentElement;
  const y = Math.max(0, window.scrollY || 0);
  const dy = y - lastChromeY;
  const sy = Math.min(1, Math.max(0, y / 60));
  doc.style.setProperty('--sy', sy.toFixed(3));
  doc.classList.toggle('hd-collapsed', sy > 0.5);
  const dock = $('#dock');
  if (dy > 0) {
    chromeUp = 0;
    chromeDown += dy;
    if (chromeDown >= 2) dock?.classList.add('is-down');
  } else if (dy < 0) {
    chromeDown = 0;
    chromeUp += -dy;
    if (chromeUp >= 6) dock?.classList.remove('is-down');
  }
  if (y <= 0) { dock?.classList.remove('is-down'); chromeDown = 0; chromeUp = 0; }
  lastChromeY = y;

  const max = doc.scrollHeight - window.innerHeight;
  if (max < 240) { fab.hidden = true; fab.classList.remove('is-show'); return; }
  fab.hidden = false;
  const dir = y > 420 ? 'up' : 'down';
  if (fab.dataset.dir !== dir) {
    fab.dataset.dir = dir;
    fab.setAttribute('aria-label', dir === 'up' ? '맨 위로' : '맨 아래로');
    fab.title = dir === 'up' ? '맨 위로' : '맨 아래로';
  }
  // 스크롤하는 동안에만 보이고, 멈추면 1.5초 뒤 사라진다 (카드 위에 겹쳐 남지 않게)
  fab.classList.add('is-show');
  clearTimeout(fabTimer);
  fabTimer = setTimeout(() => fab.classList.remove('is-show'), 1500);
}

function queueOnScroll() {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; onScroll(); });
}

/* ───────────── 이벤트 연결 ───────────── */

function bindEvents() {
  // 대분류 칩 (1줄) — 이미 선택된 대분류를 다시 누르면 그 대분류 전체로 (소분류·세부유형 해제)
  $('#macroChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    applySelection(chip.dataset.macro, '', '', { via: 'chip' });
    requestAnimationFrame(() => chip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }));
  });
  $('#allChip').addEventListener('click', () => applySelection('all', '', '', { via: 'all_chip' }));

  // 소분류 칩 (2번째 줄 · 아우터 세부유형 포함)
  $('#subChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.subchip');
    if (!chip) return;
    if (chip.hasAttribute('data-sub-back')) { applySelection(state.macro, '', '', { via: 'subchip' }); return; }
    const sub = chip.dataset.sub || '';
    const type = chip.dataset.type || '';
    if (state.macro === 'apparel' && sub === 'outer') {
      // '아우터 전체'(type='')면 아우터로, 유형 칩은 같은 유형을 다시 누르면 해제
      const nextType = type && state.type === type ? '' : type;
      applySelection('apparel', 'outer', nextType, { via: 'subchip' });
      return;
    }
    // 같은 소분류를 다시 누르면 해제(대분류 전체)
    applySelection(state.macro, state.sub === sub ? '' : sub, '', { via: 'subchip' });
  });

  // 브랜드 칩 (3번째 줄) — 토글 · 여러 개 동시 선택
  $('#brandChips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-brand-key]');
    if (!chip) return;
    toggleBrandKey(chip.dataset.brandKey);
  });
  $('#brandMoreBtn').addEventListener('click', openBrandSheet);
  $('#brandMorePill').addEventListener('click', openBrandSheet);
  $('#brandSheetClose').addEventListener('click', closeBrandSheet);
  $('#brandSheet').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) { closeBrandSheet(); return; }
    const more = e.target.closest('[data-brand-more]');
    if (more) { brandSheetLimit += BRAND_SHEET_PAGE; renderBrandSheet(); return; }
    const row = e.target.closest('[data-brand-key]');
    if (!row) return;
    const key = row.dataset.brandKey;
    if (!brandIndex.has(key)) return;
    if (!brandDraft) brandDraft = new Set(state.brands);
    const counts = brandCountsLive();
    if (!(counts.get(key) > 0)) { toast('이 카테고리에는 해당 브랜드 상품이 없어요'); return; }
    if (brandDraft.has(key)) brandDraft.delete(key); else brandDraft.add(key);
    trackBrandClick(key, { on: brandDraft.has(key), via: 'sheet' });
    renderBrandSheet();
  });
  $('#brandSearch').addEventListener('input', () => { brandSheetLimit = BRAND_SHEET_PAGE; renderBrandSheet(); });
  $('#brandApplyBtn').addEventListener('click', () => {
    haptic('success');
    if (brandDraft) state.brands = [...brandDraft];
    state.limit = PAGE;
    closeBrandSheet();
    saveSession();
    render();
  });
  $('#brandResetBtn').addEventListener('click', () => {
    haptic('impact');
    if (brandDraft) brandDraft.clear();
    state.brands = [];
    state.limit = PAGE;
    saveSession();
    renderBrandSheet();
    render();
  });
  $('#filterNote').addEventListener('click', (e) => {
    if (e.target.closest('#filterResetBtn')) resetAllFilters();
  });

  // 정렬 · 빠른 필터
  $('#sortSeg').addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (!b) return;
    haptic('selection');
    state.sort = b.dataset.sort;
    trackSortClick(state.sort);
    lsSet(LS.sort, state.sort);
    state.limit = PAGE;
    render();
  });  $('#hotChip').addEventListener('click', () => { haptic('impact'); state.hot = !state.hot; trackQuickClick('hot', state.hot); state.limit = PAGE; render(); });
  $('#crossChip').addEventListener('click', () => { haptic('impact'); state.cross = !state.cross; trackQuickClick('cross', state.cross); state.limit = PAGE; render(); });

  // 쇼핑몰 시트
  $('#mallSheetBtn').addEventListener('click', openMallSheet);
  $('#mallSheetClose').addEventListener('click', closeMallSheet);
  $('#mallApplyBtn').addEventListener('click', closeMallSheet);
  $('#mallResetBtn').addEventListener('click', () => {
    haptic('impact');
    state.malls = [];
    trackMallClick('all', { on: true, via: 'reset' });
    lsSet(LS.malls, state.malls);
    state.limit = PAGE;
    renderMallSheet();
    render();
  });
  $('#mallSheet').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) { closeMallSheet(); return; }
    const btn = e.target.closest('[data-mall]');
    if (!btn) return;
    haptic('selection');
    const id = btn.dataset.mall;
    if (id === 'all') state.malls = [];
    else {
      const i = state.malls.indexOf(id);
      if (i >= 0) state.malls.splice(i, 1); else state.malls.push(id);
    }
    trackMallClick(id, { on: id === 'all' ? true : state.malls.includes(id), via: 'sheet' });
    lsSet(LS.malls, state.malls);
    state.limit = PAGE;
    renderMallSheet();
    render();
  });

  // v1.7.4 — 관심 쇼핑몰(내 취향) 선택 시트
  $('#tasteSheetClose').addEventListener('click', () => closeTasteSheet());
  $('#tasteApplyBtn').addEventListener('click', applyTasteDraft);
  $('#tasteSkipBtn').addEventListener('click', () => {
    if (tasteSheetFromSettings) closeTasteSheet();
    else skipTaste();
  });
  $('#tasteSheet').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) { closeTasteSheet(); return; }
    const btn = e.target.closest('[data-taste]');
    if (!btn || !tasteDraft) return;
    const id = btn.dataset.taste;
    if (tasteDraft.has(id)) tasteDraft.delete(id);
    else if (tasteDraft.size >= TASTE_MAX) { haptic('warning'); toast(`최대 ${TASTE_MAX}곳까지 고를 수 있어요`); return; }
    else tasteDraft.add(id);
    haptic('selection');
    renderTasteSheet();
  });

  // 2단 카테고리 시트 (왼쪽 대분류 → 오른쪽 소분류·아우터 세부유형)
  $('#catSheetClose').addEventListener('click', closeCatSheet);
  $('#catResetBtn').addEventListener('click', () => { closeCatSheet(); resetAllFilters(); });
  $('#catMajor').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-major]');
    if (!btn) return;
    haptic('selection');
    catSheetMacro = btn.dataset.major;
    renderCatSheet();
    const on = $(`#catMajor [data-major="${catSheetMacro}"]`);
    if (on) on.focus();
  });
  $('#catMinor').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sheet-macro]');
    if (!btn) return;
    closeCatSheet();
    applySelection(btn.dataset.sheetMacro, btn.dataset.sheetSub || '', btn.dataset.sheetType || '', { via: 'sheet' });
  });
  $('#catSheet').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeCatSheet();
  });

  // 하단 독
  $('#tabbar').addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    trackTabClick(tab.dataset.tab);
    if (tab.dataset.tab === 'category') {
      if ($('#catSheet').hidden) openCatSheet(); else closeCatSheet();
      return;
    }
    if (Date.now() < viewAnimLockUntil) return;   // v1.6.0 — 탭 방향 슬라이드 중 연타 잠금
    if (!$('#catSheet').hidden) closeCatSheet();
    if (!$('#brandSheet').hidden) closeBrandSheet();
    setView(tab.dataset.tab);
  });

  $('#savedBtn').addEventListener('click', () => { state.savedView = 'saved'; setView('saved'); });
  $('#settingsBtn').addEventListener('click', () => setView('settings'));

  // 새로고침 (v1.6.0 — 당겨서 새로고침과 refreshFeed 공유 · 동시 실행 잠금)
  $('#refreshBtn').addEventListener('click', async () => {
    if (refreshing) return;
    haptic('impact');
    const btn = $('#refreshBtn');
    btn.classList.add('is-spinning');
    try { await refreshFeed(); }
    finally { setTimeout(() => btn.classList.remove('is-spinning'), 500); }
  });

  // 피드 내부 클릭 (위임)
  $('#feed').addEventListener('click', (e) => {
    const saveBtn = e.target.closest('[data-save]');
    if (saveBtn) { e.preventDefault(); toggleSave(saveBtn.dataset.save); return; }
    const shareBtn = e.target.closest('[data-share]');
    if (shareBtn) { e.preventDefault(); haptic('impact'); shareProduct(shareBtn.dataset.share, Number(shareBtn.dataset.rank) || 0); return; }
    const tasteToggle = e.target.closest('[data-taste-toggle]');
    if (tasteToggle) {
      haptic('selection');
      state.tasteExpanded = !state.tasteExpanded;
      state.limit = PAGE;
      state.restLimit = PAGE;
      renderFeed();
      requestAnimationFrame(syncAllSegs);
      return;
    }
    if (e.target.closest('[data-more-rest]')) {
      haptic('selection');
      state.restLimit += PAGE;
      renderFeed();
      requestAnimationFrame(syncAllSegs);
      return;
    }
    if (e.target.closest('[data-taste-open]')) { openTasteSheet(true); return; }
    if (e.target.closest('[data-taste-clear]')) { clearTaste(); toast('관심 쇼핑몰을 비웠어요 · 홈에 모든 쇼핑몰이 다시 나와요'); return; }
    const more = e.target.closest('[data-more]');
    if (more) { haptic('selection'); state.limit += PAGE; renderFeed(); requestAnimationFrame(syncAllSegs); return; }
    const reset = e.target.closest('[data-reset-filters]');
    if (reset) { resetAllFilters(); return; }
    const sv = e.target.closest('[data-savedview]');
    if (sv) { state.savedView = sv.dataset.savedview; renderSaved(); requestAnimationFrame(syncAllSegs); return; }
    const clear = e.target.closest('[data-clear]');
    if (clear) {
      if (clear.dataset.clear === 'saved') state.saved = []; else state.recent = [];
      lsSet(LS.saved, state.saved); lsSet(LS.recent, state.recent);
      syncReadState();
      renderSaved(); updateHeaderStats(); requestAnimationFrame(syncAllSegs);
      toast(clear.dataset.clear === 'saved' ? '저장한 상품을 모두 지웠어요' : '최근 본 상품 기록을 지웠어요');
      return;
    }
    const th = e.target.closest('[data-theme-opt]');
    if (th) {
      haptic('selection');
      state.themePref = th.dataset.themeOpt;
      trackThemeClick(state.themePref);
      lsSet(LS.theme, state.themePref);
      applyTheme();
      renderSettings();
      requestAnimationFrame(syncAllSegs);
      return;
    }
    const open = e.target.closest('[data-open]');
    if (open) {
      const id = open.dataset.open;
      const p = productIndex.get(id);
      noteReviewView();
      if (p) trackProductClick(p, { via: open.closest('.hero-link') ? 'hero' : (state.view === 'saved' ? 'saved' : 'card') });
      // N곳 인기(교차) 상품은 바로 튕기지 않고 몰별 가격 비교 시트를 먼저 연다
      if (p && (p.crossCount || 1) >= 2 && offersByProduct.has(id)) {
        e.preventDefault();
        recordRecent(id);
        openCompareSheet(id);
        return;
      }
      recordRecent(id); // 단품: 기본 동작(새 탭 원문 열기)은 그대로
    }
  });

  // 빠른 비교 트레이 (롱프레스로 담고, 여기서 빼기·비우기·바로가기)
  $('#trayClear').addEventListener('click', () => { clearTray(); });
  $('#trayClose').addEventListener('click', () => { clearTray(); });
  $('#trayGrid').addEventListener('click', (e) => {
    const rm = e.target.closest('[data-tray-remove]');
    if (rm) { e.preventDefault(); toggleTray(rm.dataset.trayRemove); return; }
    const go = e.target.closest('[data-open]');
    if (go) { noteReviewView(); recordRecent(go.dataset.open); const p = productIndex.get(go.dataset.open); if (p) trackProductClick(p, { via: 'tray' }); } // 바로가기: 새 탭 이동은 기본 동작
  });

  // 롱프레스(380ms) — 카드를 길게 누르면 빠른 비교 트레이에 담기/빼기
  const feedEl = $('#feed');
  feedEl.addEventListener('pointerdown', onPressDown);
  feedEl.addEventListener('pointermove', onPressMove);
  feedEl.addEventListener('pointerup', onPressUp);
  feedEl.addEventListener('pointercancel', onPressUp);
  feedEl.addEventListener('pointerleave', onPressUp);
  feedEl.addEventListener('contextmenu', (e) => { if (e.target instanceof Element && e.target.closest('.card')) e.preventDefault(); });
  // 롱프레스 직후의 클릭은 링크·비교 시트로 넘기지 않는다 (캡처 단계에서 먼저 잡아 차단)
  feedEl.addEventListener('click', (e) => {
    if (Date.now() < suppressClickUntil) {
      suppressClickUntil = 0;
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  // 좌우 스와이프 — 피드를 밀어 품목 이동 (세로 스크롤·히어로 캐러셀과 충돌하지 않음)
  feedEl.addEventListener('touchstart', onSwipeStart, { passive: true });
  feedEl.addEventListener('touchmove', onSwipeMove, { passive: true });
  feedEl.addEventListener('touchend', onSwipeEnd, { passive: true });
  feedEl.addEventListener('touchcancel', onSwipeEnd, { passive: true });

  // 몰별 가격 비교 시트
  $('#cmpSheetClose').addEventListener('click', closeCompareSheet);
  $('#cmpSheet').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) { closeCompareSheet(); return; }
    const go = e.target.closest('[data-open]');
    if (go) { noteReviewView(); recordRecent(go.dataset.open); const p = productIndex.get(go.dataset.open); if (p) trackProductClick(p, { via: 'compare' }); closeCompareSheet(); } // 바로가기: 새 탭 이동은 기본 동작
  });

  // ↑/↓ 유리 버튼
  $('#scrollFab').addEventListener('click', () => {
    haptic('impact');
    const fab = $('#scrollFab');
    const top = fab.dataset.dir === 'up' ? 0 : document.documentElement.scrollHeight;
    window.scrollTo({ top, behavior: reducedMotion() ? 'auto' : 'smooth' });
  });

  window.addEventListener('scroll', queueOnScroll, { passive: true });
  let sessTimer = 0;
  window.addEventListener('scroll', () => {
    if (sessTimer) return;
    sessTimer = setTimeout(() => { sessTimer = 0; saveSession(); }, 300);
  }, { passive: true });
  window.addEventListener('pagehide', saveSession);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveSession(); });
  window.addEventListener('resize', () => { syncAllSegs(); onScroll(); if (feed) updateHeaderStats(); });
  window.addEventListener('online', updateOfflineBanner);
  window.addEventListener('offline', updateOfflineBanner);
  window.addEventListener('oneulshopping-offline', (e) => { offlineFromNative = !!(e && e.detail); updateOfflineBanner(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#cmpSheet').hidden) closeCompareSheet();
    else if (!$('#catSheet').hidden) closeCatSheet();
    else if (!$('#brandSheet').hidden) closeBrandSheet();
    else if (!$('#mallSheet').hidden) closeMallSheet();
    else if (!$('#tasteSheet').hidden) closeTasteSheet();
    else if (!$('#tray').hidden) clearTray();
  });
}

/* ───────────── v1.6.2 첫 설치 1회 0.8초 미니 오프닝 ───────────── */
/* 트리거: oneulshopping.splash.seen.v1 영구 1회 · 이미 캐시된 랭킹(feed 캐시)이 있으면 생략 · ?splash=1 강제 재생.
   모션: 3:4 카드 4장 수렴 → 「오쇼」 워드마크(총 0.8초 이내) · 데이터 준비 시 즉시 크로스페이드 · 탭/클릭 즉시 스킵.
   안전장치: 1.0초 fail-safe(JS + CSS) — 어떤 경우에도 1초 넘게 화면을 막지 않는다. */
function splashHasCachedFeed() {
  for (const key of [LS.feedCache, NATIVE_FEED_CACHE_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      if (isFeedData(JSON.parse(raw))) return true;
    } catch { /* 깨진 캐시·저장소 막힘은 캐시 없음으로 본다 */ }
  }
  return false;
}

function initSplash() {
  const sp = $('#splash');
  if (!sp) return null;
  const forced = new URLSearchParams(location.search).get('splash') === '1';
  let seen = false;
  try { seen = localStorage.getItem(SPLASH_KEY) === '1'; } catch { /* 무시 */ }
  const hasCache = splashHasCachedFeed();

  // 이미 본 적이 있거나, 기존 설치에 랭킹 캐시가 있으면 오프닝 없이 바로 그리드로
  if (!forced && (seen || hasCache)) {
    if (!seen && hasCache) { try { localStorage.setItem(SPLASH_KEY, '1'); } catch { /* 무시 */ } }
    sp.remove();
    return null;
  }

  const reduced = reducedMotion();
  let hiding = false;
  let removed = false;
  let autoTimer = 0;
  let failSafeTimer = 0;
  let takeTimer = 0;
  const markSeen = () => { try { localStorage.setItem(SPLASH_KEY, '1'); } catch { /* 무시 */ } };
  markSeen();   // 표시하는 순간 1회 소진(중간 종료·새로고침에도 다시 안 뜸)
  if (reduced) sp.classList.add('is-reduced');

  let clickGuardUntil = 0;
  // v1.6.3 [P0] — 오프닝이 떠 있는 동안(스킵 크로스페이드 160ms 포함) 합성 click 이 뒤 그리드·헤더에 닿지 않게 캡처 단계에서 차단
  const clickGuard = (e) => {
    if (Date.now() < clickGuardUntil) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  document.addEventListener('click', clickGuard, true);

  const remove = () => {
    if (removed) return;
    removed = true;
    clearTimeout(autoTimer); clearTimeout(failSafeTimer); clearTimeout(takeTimer);
    document.removeEventListener('click', clickGuard, true);
    sp.classList.add('is-take');   // v1.6.3 — DOM 에서 빼기 직전에야 pointer-events:none
    sp.remove();
  };
  const hide = () => {
    if (hiding || removed) return;
    hiding = true;
    markSeen();   // 탭/클릭 즉시 스킵 · 자동 종료 · 데이터 준비 종료 모두 저장
    clickGuardUntil = Date.now() + 400;   // v1.6.3 — 크로스페이드 뒤에 오는 합성 click 차단
    // v1.6.3 — pointer-events:none 을 즉시 걸지 않는다: 160ms 크로스페이드 동안 이 레이어가 뒤 그리드 클릭을 막고, DOM 제거와 함께 사라진다
    sp.classList.add('is-hiding');
    clearTimeout(autoTimer); clearTimeout(failSafeTimer);
    takeTimer = setTimeout(remove, reduced ? 150 : 160);
  };

  // v1.6.3 [P0] 탭/클릭 즉시 스킵 — pointerdown 을 취소·전파 차단해 같은 제스처의 합성 click 이 뒤로 새지 않게 한다
  const skip = (e) => {
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    clickGuardUntil = Date.now() + 400;
    hide();
  };
  sp.addEventListener('pointerdown', skip, { once: true, passive: false });
  sp.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); clickGuardUntil = Date.now() + 400; hide(); }, { once: true });

  // 자동 종료: 카드 수렴·워드마크가 모두 끝나는 0.8초(모션 최소화는 150ms) + 160ms 크로스페이드
  autoTimer = setTimeout(hide, reduced ? 150 : 800);
  // 하드 fail-safe: 어떤 이유로든 1.0초가 되면 DOM 에서 즉시 제거
  failSafeTimer = setTimeout(() => { hide(); remove(); }, 980);

  return { active: true, hide, markReady: hide };
}

/* ───────────── 시작 ───────────── */

function boot() {
  // 저장된 설정 복원
  state.saved = lsGet(LS.saved, []);
  state.recent = lsGet(LS.recent, []);
  state.themePref = lsGet(LS.theme, 'system');
  state.sort = lsGet(LS.sort, 'score');
  state.malls = lsGet(LS.malls, []);
  if (!['score', 'popular', 'discount', 'rising'].includes(state.sort)) state.sort = 'score';
  if (!Array.isArray(state.saved)) state.saved = [];
  if (!Array.isArray(state.recent)) state.recent = [];
  if (!Array.isArray(state.malls)) state.malls = [];
  loadTaste();   // v1.7.4 — 관심 쇼핑몰(기존 osho.malls.v1 이 있으면 이어받기 · 없으면 첫 실행 시트)
  // v1.6.1 — 방문·클릭 통계(GA4 · 웹·앱 웹뷰 공통 · platform 파라미터 · 실패해도 앱 동작에 영향 0)
  initAnalytics();
  applyTheme();
  splashCtl = initSplash();   // v1.6.2 — 첫 설치 1회 미니 오프닝(뒤에서 bootFeed 가 같은 프레임에 병렬 시작)
  detectFontScale();
  window.addEventListener('resize', detectFontScale, { passive: true });
  window.addEventListener('orientationchange', detectFontScale, { passive: true });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', detectFontScale, { passive: true });
  syncChips();
  bindEvents();
  bindPullToRefresh();
  bindSheetDrag();
  bindPressFeedback();
  initReviewPrompt();

  updateGuideLine();
  updateOfflineBanner();
  bootFeed();
  setInterval(() => { if (feed) updateHeaderStats(); }, 60000);
}

/* v1.6.0 — 콜드스타트: 캐시/번들 선렌더(원격 6초 대기 제거) → 원격 도착 시 현재 화면 상태를 지키며 교체 */
async function bootFeed() {
  let earlyDone = false;
  let linked = false;
  let restored = 0;
  // v1.6.3 — 선렌더 스냅샷과 원격 경합(fetchFeed 의 Promise.any)을 같은 프레임에 동시 출발
  const feedPromise = fetchFeed(upgradeFeed);
  try {
    // 둘 중 먼저 유효하게 돌아온 쪽으로 바로 그린다(원격이 먼저면 선렌더는 건너뛴다 — 옛 스냅샷이 최신 피드를 덮지 않게)
    const early = await Promise.race([preloadFeedSnapshot().catch(() => null), feedPromise.then(() => null, () => null)]);
    if (early) {
      applyFeedData(early, 'cache', 'cache');
      restored = restoreSession();
      linked = applyDeepLink();
      renderChips();
      if (linked) {
        const chip = $('#subChips .subchip.is-on') || $('#macroChips .chip.is-on');
        if (chip) requestAnimationFrame(() => chip.scrollIntoView({ inline: 'center', block: 'nearest' }));
      }
      setView('rank');
      renderTray();
      if (!linked && restored > 0) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, restored)));
      onScroll();
      syncReadState();
      reconcileTaste();
      earlyDone = true;
      splashCtl?.markReady();   // v1.6.2 — 데이터가 먼저 준비되면 0.8초를 기다리지 않고 크로스페이드 종료
    }
  } catch (err) {
    console.warn('[오늘의쇼핑] 캐시 선렌더 실패', err);
  }
  try {
    const { data, source, branch } = await feedPromise;
    applyFeedData(data, source, branch);
    if (!isNativeApp()) lsSet(LS.feedCache, data);   // v1.6.0 — 다음 콜드스타트 선렌더용
    if (!earlyDone) {
      // 같은 탭에서 새로고침했다면 보던 카테고리·브랜드·스크롤 위치·빠른 비교 트레이를 그대로 되살린다
      restored = restoreSession();
      // 링크로 들어온 ?cat=·?brand=·?sort= (또는 #cat=·#brand=·#sort=) 가 세션 복원보다 우선한다
      linked = applyDeepLink();
      renderChips();
      if (linked) {
        const chip = $('#subChips .subchip.is-on') || $('#macroChips .chip.is-on');
        if (chip) requestAnimationFrame(() => chip.scrollIntoView({ inline: 'center', block: 'nearest' }));
      }
      setView('rank');
      renderTray();
      if (!linked && restored > 0) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, restored)));
      syncReadState();
      reconcileTaste();
    } else {
      // 선렌더 뒤 원격 교체 — 사용자가 그 사이 바꾼 필터·탭은 그대로 둔다
      renderChips();
      render();
      renderTray();
      syncReadState();
      reconcileTaste();
    }
    onScroll();
    updateOfflineBanner();
    splashCtl?.markReady();   // v1.6.2 — 그리드 준비 완료 → 오프닝 크로스페이드 종료
  } catch (err) {
    if (!earlyDone) {
      $('#feed').innerHTML = `<div class="empty"><span class="empty-ico" aria-hidden="true">📡</span><strong>목록을 불러오지 못했어요</strong>잠시 뒤 다시 시도해 주세요.<div style="margin-top:14px"><button class="btn-primary" type="button" style="flex:none;padding:0 20px;height:44px" onclick="location.reload()">다시 불러오기</button></div></div>`;
      $('#statLine').textContent = '불러오기 실패';
    }
    updateOfflineBanner();
    splashCtl?.markReady();   // v1.6.2 — 실패 화면도 가리지 않게 오프닝 종료
  }
}

boot();
