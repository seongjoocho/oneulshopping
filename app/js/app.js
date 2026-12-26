// 오늘의쇼핑(오쇼) v1.4.1 — 프론트엔드 (무의존성 ES 모듈)
// 데이터: 배포본은 GitHub feed 브랜치의 최신 app/data/feed.json(GitHub raw)과 main 브랜치 raw 를 함께 받아 generatedAt 이 더 최신인 쪽을 쓴다 — 둘 다 실패하면 ./data/feed.json 폴백 (수집기가 60분마다 갱신)
// v1.2: 히어로 수동 스와이프 캐러셀(3장) · 3:4 사진 카드 그리드 · 2단 카테고리 시트
// v1.2.1: 히어로 1번 슬라이드 상품은 그리드에서 제외(2위부터) · 1개뿐이면 1위 그대로
// v1.3: 급상승 배지·정렬(직전 수집 대비 몰 안 순위) · 최저가·N몰 라벨 · 롱프레스 빠른 비교 트레이 · 좌우 스와이프 품목 이동 · 카테고리 시트에서 기타 분리
// v1.3.1: 쇼핑몰 14곳 → 21곳 (EQL · GS샵 · 신세계라이브쇼핑 · 뉴발란스 · 코오롱몰 · 폴더 · 옥션) — 몰 개수 문구는 feed.json 기준으로 자동
// v1.3.2: 피드를 GitHub raw 라이브로 읽기 — 피드만 바뀐 커밋은 Vercel 재배포를 건너뛰어(app/vercel.json ignoreCommand)도 항상 최신 · 로컬(localhost)·오프라인·원격 실패 시 ./data/feed.json 폴백
// v1.3.3: 자동 수집 커밋을 전용 feed 브랜치로 분리(Vercel 자동 배포 꺼짐 — app/vercel.json git.deploymentEnabled.feed=false → 배포 한도 소모 0) · 배포본은 feed raw 와 main raw 중 generatedAt 이 더 최신인 피드를 사용(갤럭시북이 아직 main 에 푸시해도 옛 피드로 안 굳음)
// v1.4.0: 22번째 쇼핑몰 지그재그 추가(수집기 전용 변경 · 화면은 feed.json 기준으로 자동) — 해외 IP 에서는 지그재그가 200 0B 라 건너뛰고 직전 목록 유지
// v1.4.1: 교차 프로모 필(오늘의탑 인기글 → · 앱 os-app 에서는 숨김) · 딥링크 ?cat=·?sort=(또는 #cat=·#sort=) 초기 로드 적용 · OpenGraph/Twitter 카드 메타(index.html) · ?v=141

const APP_VERSION = '1.4.1';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const CAT_LABEL = { all: '전체', padding: '패딩', outer: '아우터', knit: '니트', longsleeve: '긴팔', pants: '바지', shoes: '신발', other: '기타', beauty: '뷰티', living: '리빙', food: '식품' };

// 2단 카테고리 — 왼쪽 대분류 / 오른쪽 중분류(실제 feed.json 의 상품 category id 와 1:1)
// v1.3: 잡화(other · '기타')는 패션에서 빼내 '기타' 대분류로 따로 분리 — 패션은 패딩·아우터·니트·긴팔·바지·신발만
const CAT_ORDER = ['padding', 'outer', 'knit', 'longsleeve', 'pants', 'shoes', 'other', 'beauty', 'living', 'food'];
const MAJORS = [
  { id: 'all', label: '전체', cats: CAT_ORDER },
  { id: 'fashion', label: '패션', cats: ['padding', 'outer', 'knit', 'longsleeve', 'pants', 'shoes'] },
  { id: 'beauty', label: '뷰티', cats: ['beauty'] },
  { id: 'life', label: '라이프·푸드', cats: ['living', 'food'] },
  { id: 'etc', label: '기타', cats: ['other'] },
];
const MAJOR_OF = Object.fromEntries(MAJORS.filter((m) => m.id !== 'all').flatMap((m) => m.cats.map((c) => [c, m.id])));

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
const PAGE = 60;
const RISE_MIN = 3;      // 급상승 배지 최소 상승 폭(몰 안 순위 자리)
const NEW_TOP_N = 10;    // 신규 진입 NEW 배지: 자기 몰 10위 안
const TRAY_MAX = 3;      // 빠른 비교 트레이 최대 개수
const LONG_PRESS_MS = 380;
const LONG_PRESS_MOVE = 8;
const SWIPE_TRIGGER = 56;
const SWIPE_VELOCITY = 0.45;
const LS = { saved: 'osho.saved.v1', recent: 'osho.recent.v1', theme: 'osho.theme.v1', sort: 'osho.sort.v1', malls: 'osho.malls.v1' };
const SS = { sess: 'osho.sess.v1' };

const state = {
  view: 'rank', // rank | saved | settings
  major: 'all', // all | fashion | beauty | life | etc — 상단 칩에 보여 줄 중분류 묶음
  category: 'all',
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
};

let feed = null;
let productIndex = new Map();
let toastTimer = 0;
let catCounts = {};
let totalCount = 0;
let catSheetMajor = 'all';
let hasDelta = false;              // feed 에 직전 스냅샷 비교(rd)가 있는지
let siteTotalById = new Map();     // 몰 id → 몰 전체 건수 (급상승 비율·신규 상위권 판정)
let press = null;                  // 롱프레스 추적
let suppressClickUntil = 0;        // 롱프레스 직후의 클릭(링크 열림/비교 시트) 차단
let swipe = null;                  // 좌우 스와이프 추적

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
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0B0E16' : '#F5F5F7');
}
mq.addEventListener && mq.addEventListener('change', () => { if (state.themePref === 'system') applyTheme(); });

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

function countCategories() {
  catCounts = {};
  for (const p of feed.products) {
    const c = p.category || 'other';
    catCounts[c] = (catCounts[c] || 0) + 1;
  }
  totalCount = feed.products.length;
  // 사라진 카테고리가 선택돼 있으면 전체로 되돌린다
  if (state.category !== 'all' && !catCounts[state.category]) { state.category = 'all'; state.major = 'all'; }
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
const FEED_REMOTE_TIMEOUT_MS = 3000;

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

async function fetchFeed() {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (!isLocalDev() && !isNativeApp() && !offline) {
    const v = feedCacheBust();
    const settled = await Promise.allSettled([
      fetchFeedJson(`${FEED_URL_REMOTE_FEED}?v=${v}`, FEED_REMOTE_TIMEOUT_MS),
      fetchFeedJson(`${FEED_URL_REMOTE_MAIN}?v=${v}`, FEED_REMOTE_TIMEOUT_MS),
    ]);
    const ok = settled
      .map((r, i) => (r.status === 'fulfilled' && r.value.products.length
        ? { data: r.value, branch: i === 0 ? 'feed' : 'main' } : null))
      .filter(Boolean);
    if (ok.length) {
      ok.sort((a, b) => feedTimeMs(b.data) - feedTimeMs(a.data));   // 최신 피드 우선 (같으면 feed)
      return { data: ok[0].data, source: 'remote', branch: ok[0].branch };
    }
  }
  return { data: await fetchFeedJson(FEED_URL_LOCAL), source: 'local', branch: 'local' };
}

async function loadFeed(silent = false) {
  const { data, source, branch } = await fetchFeed();
  document.documentElement.dataset.feedSource = source;   // 'remote' | 'local' (QA·디버그용)
  document.documentElement.dataset.feedBranch = branch;   // 'feed' | 'main' | 'local'
  feed = expandFeed(data);
  productIndex = new Map(feed.products.map((p) => [p.id, p]));
  siteTotalById = new Map((feed.sites || []).map((s) => [s.id, Number(s.count) || 0]));
  hasDelta = feed.products.some((p) => typeof p.rankDelta === 'number');
  countCategories();
  buildCrossOffers();
  // 저장함·최근 본 상품·빠른 비교 트레이 중 사라진 상품 정리
  state.saved = state.saved.filter((id) => productIndex.has(id));
  state.recent = state.recent.filter((id) => productIndex.has(id));
  const trayBefore = state.tray.length;
  state.tray = state.tray.filter((id) => productIndex.has(id));
  lsSet(LS.saved, state.saved);
  lsSet(LS.recent, state.recent);
  if (!silent || trayBefore !== state.tray.length) renderTray();
  if (!silent) render();
}

/* ───────────── 카테고리 (2단) ───────────── */

function majorCats(majorId) {
  const m = MAJORS.find((x) => x.id === majorId) || MAJORS[0];
  return m.cats.filter((c) => (catCounts[c] || 0) > 0);
}
function majorLabel(id) {
  return (MAJORS.find((m) => m.id === id) || MAJORS[0]).label;
}
function majorCount(id) {
  return id === 'all' ? totalCount : majorCats(id).reduce((s, c) => s + (catCounts[c] || 0), 0);
}

/* ───────────── 필터 · 목록 ───────────── */

function activeCategory() {
  return state.category;
}
function currentList() {
  if (!feed) return [];
  let list = feed.products;
  const cat = activeCategory();
  if (cat !== 'all') list = list.filter((p) => p.category === cat);
  if (state.malls.length) {
    const set = new Set(state.malls);
    list = list.filter((p) => set.has(p.site));
  }
  if (state.hot) list = list.filter((p) => p.hot);
  if (state.cross) list = list.filter((p) => (p.crossCount || 1) >= 2);
  return sortList(list, state.sort);
}

/* ───────────── 공통 조각 ───────────── */

function discHtml(p, cls = '') {
  // 정가(originalPrice)가 없으면 할인율을 띄우지 않는다 (근거 없는 할인율 방지)
  if (!p.discountRate || p.discountRate <= 0 || !p.originalPrice || p.originalPrice <= p.price) return '';
  return `<span class="disc ${cls}">${Math.round(p.discountRate)}%</span>`;
}

function toolsHtml(p) {
  const on = state.saved.includes(p.id);
  return `<button class="tool-btn ${on ? 'is-on' : ''}" type="button" data-save="${esc(p.id)}" aria-label="${on ? '저장 취소' : '저장'}" aria-pressed="${on}" title="${on ? '저장 취소' : '저장'}">${ICO_BOOKMARK(on)}</button>`
    + `<button class="tool-btn" type="button" data-share="${esc(p.id)}" aria-label="공유" title="공유">${ICO_SHARE}</button>`;
}

/* ───────────── 이미지 프레임 (3:4 · 스켈레톤 · contain 자동 감지) ───────────── */

// 썸네일은 화면 근처(±600px)에 들어올 때 미리 불러온다
const thumbObserver = ('IntersectionObserver' in window) ? new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const img = entry.target;
    thumbObserver.unobserve(img);
    if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; }
  }
}, { rootMargin: '600px 0px' }) : null;

function wireThumbImg(img) {
  const frame = img.parentElement;
  const finish = (ok) => {
    if (!frame) return;
    frame.classList.remove('is-loading');
    if (!ok) { frame.classList.add('is-broken'); return; }
    frame.classList.remove('is-broken');
    frame.classList.add('is-loaded');
    // 누끼·식품·패키지·가로로 긴 이미지(가로/세로 > 1.25)는 잘리지 않게 contain 으로
    const w = img.naturalWidth, h = img.naturalHeight;
    frame.classList.toggle('is-contain', !!(w && h && w / h > 1.25));
  };
  img.addEventListener('load', () => finish(true));
  img.addEventListener('error', () => finish(false), { once: true });
  if (img.dataset.src) {
    if (frame) frame.classList.add('is-loading');
    if (thumbObserver) thumbObserver.observe(img);
    else { img.src = img.dataset.src; delete img.dataset.src; }
  } else if (img.getAttribute('src')) {
    if (img.complete && img.naturalWidth) finish(true);
    else if (img.complete && !img.naturalWidth) finish(false);
    else if (frame) frame.classList.add('is-loading');
  }
}

// 이미 만들어 둔 카드가 정렬 전환으로 화면 상단에 올라오면 lazy 교차를 기다리지 않고 바로 src를 채운다
function promoteThumbImg(img) {
  if (img.dataset.src) {
    if (thumbObserver) thumbObserver.unobserve(img);
    img.src = img.dataset.src;
    delete img.dataset.src;
  }
  img.loading = 'eager';
}

/* ───────────── 히어로 캐러셀 (3장 · 수동 스와이프) ───────────── */

function heroSlideMeta(s, cat) {
  const p = s.p;
  const label = cat === 'all' ? '전체' : (CAT_LABEL[cat] || '전체');
  if (s.kind === 'top') {
    const kicker = state.sort === 'rising' ? (hasDelta ? '직전 수집 대비 가장 많이 오른 상품' : '여러 몰 동시 인기 · 상위권 상품')
      : state.sort === 'discount' ? '오늘 최고 할인 특가'
      : state.sort === 'popular' ? '지금 가장 많이 보는 상품'
      : state.cross ? '여러 곳에서 동시에 인기'
      : state.hot ? '오늘 가장 화제인 상품'
      : '오늘 가장 잘나가는 상품';
    return { badge: heroBadgeText(cat), kicker };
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
function heroBadgeText(cat) {
  if (state.cross) return '교차 1위';
  if (state.hot) return '지금 화제 1위';
  if (state.sort === 'discount') return '할인 1위';
  if (state.sort === 'popular') return '인기 1위';
  const label = cat === 'all' ? '전체' : (CAT_LABEL[cat] || '전체');
  if (state.sort === 'rising') return cat === 'all' ? '급상승 1위' : `${label} 급상승 1위`;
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
  const meta = heroSlideMeta(s, activeCategory());
  return `<article class="hero-slide" data-kind="${s.kind}" role="group" aria-roledescription="slide" aria-label="${i + 1} / ${total}">
      <div class="hero-top">
        <span class="hero-badge">${esc(meta.badge)}</span>
        <span class="mall">${esc(p.siteName)}</span>
        ${(p.crossCount || 1) >= 2 ? `<span class="cross">⚡ ${p.crossCount}곳 인기</span>` : ''}
        ${p.bundle ? '<span class="bundle-tag">기획전</span>' : ''}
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
        <div class="hero-tools">${toolsHtml(p)}</div>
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
  const disc = discHtml(p, 'card-disc');
  const srcAttr = eager ? `src="${esc(p.image)}"` : `data-src="${esc(p.image)}"`;
  const loading = eager ? 'eager' : 'lazy';
  return `<article class="card" data-id="${esc(p.id)}">
    <a class="card-link" href="${esc(p.url)}" target="_blank" rel="noopener nofollow" data-open="${esc(p.id)}" aria-label="${esc(p.name)} ${(p.crossCount || 1) >= 2 ? '몰별 가격 비교 보기' : '원문 열기'}">
      <span class="thumb card-media"><img ${srcAttr} alt="" loading="${loading}" decoding="async" referrerpolicy="no-referrer" draggable="false"><span class="thumb-fb" aria-hidden="true">오쇼</span><span class="rank-chip ${n <= 3 ? 'top' : ''}">${n}</span>${disc}</span>
      <span class="card-body">
        <span class="card-mall">${esc(p.siteName)}</span>
        <span class="card-name">${esc(p.name)}</span>
        <span class="card-prices"><span class="price">${won(p.price)}</span>${p.originalPrice > p.price ? `<s class="orig">${won(p.originalPrice)}</s>` : ''}</span>
        ${cardMetaHtml(p)}
      </span>
    </a>
    <button class="card-save ${on ? 'is-on' : ''}" type="button" data-save="${esc(p.id)}" aria-label="${on ? '저장 취소' : '저장'}" aria-pressed="${on}" title="${on ? '저장 취소' : '저장'}">${ICO_BOOKMARK(on)}</button>
  </article>`;
}

const cardPool = new Map(); // id → article.card (정렬·필터를 바꿔도 같은 카드 노드를 재사용 → 이미지 재요청 0)

function syncItemChrome(el, p, n) {
  const rank = el.querySelector('.rank-chip');
  if (rank) { rank.textContent = String(n); rank.classList.toggle('top', n <= 3); }
  el.classList.toggle('is-picked', state.tray.includes(p.id));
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

function feedTitle() {
  const cat = activeCategory();
  const label = cat === 'all' ? '' : (CAT_LABEL[cat] || '');
  let t;
  if (state.malls.length === 1) {
    const s = feed.sites.find((x) => x.id === state.malls[0]);
    t = `<em>${esc(s?.name || '')}</em> ${cat === 'all' ? '랭킹' : esc(label) + ' 랭킹'}`;
  } else if (state.malls.length > 1) {
    t = `${cat === 'all' ? '<em>전체</em> 통합 랭킹' : `<em>${esc(label)}</em> 랭킹`} <span style="color:var(--mute);font-weight:600">· ${state.malls.length}곳</span>`;
  } else {
    t = cat === 'all' ? '<em>전체</em> 통합 랭킹' : `<em>${esc(label)}</em> 랭킹`;
  }
  if (state.hot) t += ' <span style="color:var(--hot)">· ⚡ 지금 화제</span>';
  if (state.cross) t += ' <span style="color:var(--hot)">· N곳 인기</span>';
  return t;
}

function emptyHtml() {
  return `<div class="empty">
    <span class="empty-ico" aria-hidden="true">🛍️</span>
    <strong>조건에 맞는 상품이 없어요</strong>
    다른 품목이나 쇼핑몰을 골라 보세요.
    <div style="margin-top:14px"><button class="btn-ghost" type="button" data-reset-filters style="flex:none;padding:0 18px;height:42px">필터 초기화</button></div>
  </div>`;
}

/* ───────────── 렌더: 랭킹 피드 ───────────── */

function renderFeed() {
  const feedEl = $('#feed');
  const list = currentList();
  const head = `<div class="feed-head"><h2 class="feed-title">${feedTitle()}</h2><span class="feed-sub">${list.length.toLocaleString()}개</span></div>`;
  if (!list.length) {
    feedEl.innerHTML = head + emptyHtml();
    return;
  }
  const slides = heroSlides(list);
  const heroShown = slides.length > 0;
  // 히어로 1번 슬라이드 = 지금 정렬·필터의 1위. 그리드는 2위부터 시작해 1위 중복을 없앤다.
  // 단, 히어로가 숨겨지거나 상품이 1개뿐이면 빈 화면이 생기지 않게 1위부터 그대로 보여 준다.
  const skipFirst = heroShown && list.length > 1;
  const gridList = skipFirst ? list.slice(1) : list;
  const rankBase = skipFirst ? 2 : 1;
  const shown = gridList.slice(0, state.limit);
  let html = head;
  if (heroShown) html += heroCarouselHtml(slides);
  html += '<div class="list" id="list"></div>';
  if (gridList.length > shown.length) {
    html += `<button class="more-btn" type="button" data-more>더 보기 <span>· ${(gridList.length - shown.length).toLocaleString()}개 남음</span></button>`;
  }
  feedEl.innerHTML = html;
  $$('.hero-rail .thumb img', feedEl).forEach(wireThumbImg);
  const listEl = $('#list', feedEl);
  const frag = document.createDocumentFragment();
  // 첫 화면 그리드 24개는 loading="eager"로 즉시 로드
  for (let i = 0; i < shown.length; i++) frag.appendChild(cardEl(shown[i], rankBase + i, i < EAGER_COUNT));
  listEl.appendChild(frag);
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
    list.forEach((p, i) => frag.appendChild(cardEl(p, i + 1, i < 12)));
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
  const stale = Date.now() - feed.generatedAtMs > 90 * 60 * 1000;
  const wide = window.matchMedia('(min-width: 680px)').matches;
  const total = Number(t.products || 0).toLocaleString();
  // 모바일은 한 줄에 꼭 맞게 짧게 (예: "1,443건 · 21곳 · 23:06"), 넓은 화면은 자세히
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
  $('#allChip').classList.toggle('is-on', state.category === 'all' && state.view === 'rank');
  $('#allChip').setAttribute('aria-pressed', String(state.category === 'all'));
  $$('#catChips .chip').forEach((c) => {
    const on = state.view === 'rank' && c.dataset.cat === state.category;
    c.classList.toggle('is-on', on);
    c.setAttribute('aria-pressed', String(on));
  });
  $('#mallSheetBtn').classList.toggle('has-filter', state.malls.length > 0);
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

// 상단 가로 칩 = '전체' + 선택된 대분류의 중분류 빠른 바로가기
function renderChips() {
  const cats = majorCats(state.major);
  $('#catChips').innerHTML = cats.map((c) => `<button class="chip" type="button" data-cat="${esc(c)}" aria-pressed="false" title="${esc(CAT_LABEL[c] || c)} ${Number(catCounts[c] || 0).toLocaleString()}개">${esc(CAT_LABEL[c] || c)}</button>`).join('');
  syncChips();
}

/* ───────────── 2단 카테고리 시트 ───────────── */

function catMajorBtnHtml(m) {
  const on = m.id === catSheetMajor;
  const count = majorCount(m.id);
  return `<button class="cat-major-btn ${on ? 'is-on' : ''}" type="button" data-major="${m.id}" role="tab" aria-selected="${on}">
      <span class="cat-major-label">${esc(m.label)}</span>
      <span class="cat-major-count">${Number(count).toLocaleString()}</span>
    </button>`;
}

function catMinorBtnHtml(c) {
  const on = state.category === c;
  return `<button class="cat-minor-btn ${on ? 'is-on' : ''}" type="button" data-cat="${esc(c)}" aria-pressed="${on}">
      <span class="cat-minor-label">${esc(CAT_LABEL[c] || c)}</span>
      <span class="cat-minor-count">${Number(catCounts[c] || 0).toLocaleString()}개</span>
      <span class="cat-minor-check">${ICO_CHECK}</span>
    </button>`;
}

function renderCatSheet() {
  if (!feed) return;
  $('#catMajor').innerHTML = MAJORS.map(catMajorBtnHtml).join('');
  let minor;
  if (catSheetMajor === 'all') {
    // 전체 — 대분류별 묶음으로 모든 중분류를 펼쳐 보여 준다
    minor = MAJORS.filter((m) => m.id !== 'all').map((m) => {
      const cats = majorCats(m.id);
      if (!cats.length) return '';
      return `<div class="cat-group-cap">${esc(m.label)}</div>${cats.map(catMinorBtnHtml).join('')}`;
    }).join('');
  } else {
    minor = majorCats(catSheetMajor).map(catMinorBtnHtml).join('');
  }
  $('#catMinor').innerHTML = minor;
  $('#catResetBtn').hidden = state.category === 'all';
}

function openCatSheet() {
  if (!feed) return;
  catSheetMajor = state.category === 'all' ? 'all' : (MAJOR_OF[state.category] || 'all');
  renderCatSheet();
  $('#catSheet').hidden = false;
  document.body.classList.add('sheet-open');
  syncViewChrome();
  $('#catSheetClose').focus();
}
function closeCatSheet() {
  if ($('#catSheet').hidden) return;
  $('#catSheet').hidden = true;
  document.body.classList.remove('sheet-open');
  syncViewChrome();
}

// 카테고리 선택 → 랭킹 탭으로 이동해 그 중분류만 보여 준다
function applyCategory(cat) {
  state.category = cat || 'all';
  state.major = state.category === 'all' ? 'all' : (MAJOR_OF[state.category] || 'all');
  state.limit = PAGE;
  const moved = state.view !== 'rank';
  if (moved) {
    state.malls = []; state.hot = false; state.cross = false;
    lsSet(LS.malls, state.malls);
    state.view = 'rank';
  }
  saveSession();
  renderChips();
  syncViewChrome();
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

/* ───────────── 뷰 전환 ───────────── */

const TAB_INDEX = { rank: 0, category: 1, saved: 2, settings: 3 };

function syncViewChrome() {
  const sheetOpen = !$('#catSheet').hidden;
  const activeTab = sheetOpen ? 'category' : state.view;
  $$('#tabbar .tab').forEach((t) => {
    const on = t.dataset.tab === activeTab;
    t.classList.toggle('is-active', on);
    if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  const idx = TAB_INDEX[activeTab] ?? 0;
  $('#dockPill').style.transform = `translateX(${idx * 100}%)`;

  $('#chipsWrap').hidden = state.view !== 'rank';
  $('#sortBar').hidden = state.view !== 'rank';
  $('#guideLine').hidden = state.view !== 'rank';
  $('#crossWrap').hidden = state.view !== 'rank';
}

function setView(view) {
  const changed = state.view !== view;
  state.view = view;
  // 다른 탭으로 옮기면 이전 탭의 필터(품목·쇼핑몰·화제·N곳)가 남아 있지 않게 초기화하고 알린다
  if (changed && (state.category !== 'all' || state.malls.length || state.hot || state.cross)) {
    state.category = 'all'; state.major = 'all'; state.malls = []; state.hot = false; state.cross = false;
    lsSet(LS.malls, state.malls);
    renderChips();
    toast('탭을 옮겨 필터를 초기화했어요');
  }
  syncViewChrome();
  state.limit = PAGE;
  saveSession();
  window.scrollTo({ top: 0, behavior: 'auto' });
  render();
}

function render() {
  if (!feed) return;
  if (state.view === 'rank') renderFeed();
  else if (state.view === 'saved') renderSaved();
  else renderSettings();
  syncChips();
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
  const i = state.saved.indexOf(id);
  if (i >= 0) { state.saved.splice(i, 1); toast('저장을 취소했어요'); }
  else { state.saved.unshift(id); toast('저장했어요 · 저장함에서 다시 볼 수 있어요'); }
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
}

async function shareProduct(id) {
  const p = productIndex.get(id);
  if (!p) return;
  const title = '오늘의쇼핑';
  const text = `${p.brand ? p.brand + ' ' : ''}${p.name} · ${won(p.price)} (${p.siteName})`;
  if (navigator.share) {
    try { await navigator.share({ title, text, url: p.url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${p.url}`);
    toast('상품 링크를 복사했어요');
  } catch {
    toast('공유를 열 수 없어요');
  }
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
  const bd = $('#mallSheet');
  bd.hidden = false;
  document.body.classList.add('sheet-open');
  $('#mallSheetClose').focus();
}
function closeMallSheet() {
  $('#mallSheet').hidden = true;
  document.body.classList.remove('sheet-open');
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
  const bd = $('#cmpSheet');
  bd.hidden = false;
  document.body.classList.add('sheet-open');
  $('#cmpSheetClose').focus();
  return true;
}
function closeCompareSheet() {
  if ($('#cmpSheet').hidden) return;
  $('#cmpSheet').hidden = true;
  document.body.classList.remove('sheet-open');
}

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
  try { if (navigator.vibrate) navigator.vibrate(12); } catch { /* 미지원 무시 */ }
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

// 지금 칩 바에 보이는 순서: 전체 → (대분류의 중분류…)
function swipeSeq() {
  return ['all', ...majorCats(state.major)];
}

function catShort(id) {
  return id === 'all' ? '전체' : (CAT_LABEL[id] || id);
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
  const idx = Math.max(0, seq.indexOf(state.category));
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
    hint.textContent = dx < 0 ? `${catShort(target)} →` : `← ${catShort(target)}`;
    hint.style.opacity = String(p);
    hint.classList.add('is-on');
  } else if (other) other.style.opacity = '0';
}

function onSwipeEnd(e) {
  if (!swipe) return;
  const s = swipe;
  swipe = null;
  if (s.mode !== 'h') { resetSwipeVisual(false); return; }
  const dx = s.dx;
  const dt = Math.max(1, Date.now() - s.t);
  const velocity = Math.abs(dx) / dt;
  const seq = swipeSeq();
  const idx = Math.max(0, seq.indexOf(state.category));
  const target = dx < 0 ? seq[idx + 1] : seq[idx - 1];
  const far = Math.abs(dx) >= SWIPE_TRIGGER || (Math.abs(dx) >= 28 && velocity >= SWIPE_VELOCITY);
  resetSwipeVisual(true);
  if (target && far && e.type !== 'touchcancel') switchCategoryBySwipe(target);
}

// 스와이프로 품목 이동 — 상단 칩을 누른 것과 똑같이 동작(대분류는 유지, 전체로 돌아가면 전체 칩 목록)
function switchCategoryBySwipe(cat) {
  state.category = cat;
  if (cat === 'all') state.major = 'all';
  state.limit = PAGE;
  saveSession();
  renderChips();
  render();
  const chip = $(`#catChips .chip[data-cat="${cat}"]`);
  if (chip) chip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  const feedEl = $('#feed');
  feedEl.classList.remove('is-swap');
  void feedEl.offsetWidth;
  feedEl.classList.add('is-swap');
  setTimeout(() => feedEl.classList.remove('is-swap'), 380);
}

/* ───────────── 세션 복원 (품목·스크롤·트레이 — 탭을 닫으면 사라짐) ───────────── */

function saveSession() {
  try {
    sessionStorage.setItem(SS.sess, JSON.stringify({ cat: state.category, major: state.major, scrollY: Math.round(window.scrollY || 0), tray: state.tray }));
  } catch { /* 저장소 막힘 무시 */ }
}

function readSession() {
  try { return JSON.parse(sessionStorage.getItem(SS.sess) || 'null'); } catch { return null; }
}

// 첫 로드에만 — 저장된 품목·트레이를 되살리고 스크롤 위치를 돌려준다
function restoreSession() {
  const sess = readSession();
  if (!sess || typeof sess !== 'object') return 0;
  if (Array.isArray(sess.tray)) state.tray = sess.tray.filter((id) => productIndex.has(id)).slice(0, TRAY_MAX);
  if (sess.cat && (sess.cat === 'all' || catCounts[sess.cat])) {
    state.category = sess.cat;
    if (sess.cat === 'all') state.major = 'all';
    else if (sess.major && majorCats(sess.major).includes(sess.cat)) state.major = sess.major;
    else state.major = MAJOR_OF[sess.cat] || 'all';
    return Math.max(0, Number(sess.scrollY) || 0);
  }
  return 0;
}

/* ───────────── v1.4.1 딥링크 (?cat= · ?sort= · #cat= · #sort=) ───────────── */

const SORTS = ['score', 'popular', 'discount', 'rising'];
const MAJOR_IDS = ['fashion', 'beauty', 'life', 'etc'];

// 쿼리스트링 → 해시(#cat=beauty&sort=discount) 순으로 읽어 cat·sort 만 뽑는다 (그 밖의 파라미터는 무시)
function readDeepLink() {
  const out = { cat: '', sort: '' };
  const parts = [location.search || '', (location.hash || '').replace(/^#/, '')];
  for (const part of parts) {
    if (!part) continue;
    let q;
    try { q = new URLSearchParams(part); } catch { continue; }
    if (!out.cat) out.cat = String(q.get('cat') || '').trim().toLowerCase();
    if (!out.sort) out.sort = String(q.get('sort') || '').trim().toLowerCase();
  }
  return out;
}

// 첫 로드에만 — 링크의 cat·sort 를 화면에 적용한다. 세션 품목·스크롤 복원보다 우선하고, localStorage 의 정렬 설정은 덮어쓰지 않는다.
// 돌려주는 값: 품목(?cat=)이 실제로 바뀌었는지 (그때만 세션 스크롤 복원을 건너뛴다)
function applyDeepLink() {
  const link = readDeepLink();
  let catApplied = false;
  if (link.sort && SORTS.includes(link.sort)) state.sort = link.sort;
  if (link.cat) {
    if (link.cat === 'all') {
      state.category = 'all'; state.major = 'all'; catApplied = true;
    } else if (CAT_ORDER.includes(link.cat) && (catCounts[link.cat] || 0) > 0) {
      state.category = link.cat; state.major = MAJOR_OF[link.cat] || 'all'; catApplied = true;
    } else if (MAJOR_IDS.includes(link.cat)) {
      // 대분류 이름(예: ?cat=fashion) → 전체 품목에 그 대분류 칩 묶음을 보여 준다
      state.category = 'all'; state.major = link.cat; catApplied = true;
    }
  }
  if (catApplied) state.limit = PAGE;
  return catApplied;
}

/* ───────────── 스크롤 ↑/↓ ───────────── */

let fabTimer = 0;
function onScroll() {
  const fab = $('#scrollFab');
  const doc = document.documentElement;
  const max = doc.scrollHeight - window.innerHeight;
  if (max < 240) { fab.hidden = true; fab.classList.remove('is-show'); return; }
  fab.hidden = false;
  const dir = window.scrollY > 420 ? 'up' : 'down';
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

/* ───────────── 이벤트 연결 ───────────── */

function bindEvents() {
  // 품목 칩
  $('#catChips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.category = chip.dataset.cat;
    state.limit = PAGE;
    saveSession();
    render();
    requestAnimationFrame(() => chip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }));
  });
  $('#allChip').addEventListener('click', () => {
    state.category = 'all';
    state.major = 'all';
    state.limit = PAGE;
    saveSession();
    renderChips();
    render();
  });

  // 정렬 · 빠른 필터
  $('#sortSeg').addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (!b) return;
    state.sort = b.dataset.sort;
    lsSet(LS.sort, state.sort);
    state.limit = PAGE;
    render();
  });  $('#hotChip').addEventListener('click', () => { state.hot = !state.hot; state.limit = PAGE; render(); });
  $('#crossChip').addEventListener('click', () => { state.cross = !state.cross; state.limit = PAGE; render(); });

  // 쇼핑몰 시트
  $('#mallSheetBtn').addEventListener('click', openMallSheet);
  $('#mallSheetClose').addEventListener('click', closeMallSheet);
  $('#mallApplyBtn').addEventListener('click', closeMallSheet);
  $('#mallResetBtn').addEventListener('click', () => {
    state.malls = [];
    lsSet(LS.malls, state.malls);
    state.limit = PAGE;
    renderMallSheet();
    render();
  });
  $('#mallSheet').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) { closeMallSheet(); return; }
    const btn = e.target.closest('[data-mall]');
    if (!btn) return;
    const id = btn.dataset.mall;
    if (id === 'all') state.malls = [];
    else {
      const i = state.malls.indexOf(id);
      if (i >= 0) state.malls.splice(i, 1); else state.malls.push(id);
    }
    lsSet(LS.malls, state.malls);
    state.limit = PAGE;
    renderMallSheet();
    render();
  });

  // 2단 카테고리 시트
  $('#catSheetClose').addEventListener('click', closeCatSheet);
  $('#catResetBtn').addEventListener('click', () => { closeCatSheet(); applyCategory('all'); });
  $('#catMajor').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-major]');
    if (!btn) return;
    catSheetMajor = btn.dataset.major;
    renderCatSheet();
    const on = $(`#catMajor [data-major="${catSheetMajor}"]`);
    if (on) on.focus();
  });
  $('#catMinor').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (!btn) return;
    closeCatSheet();
    applyCategory(btn.dataset.cat);
  });
  $('#catSheet').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeCatSheet();
  });

  // 하단 독
  $('#tabbar').addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    if (tab.dataset.tab === 'category') {
      if ($('#catSheet').hidden) openCatSheet(); else closeCatSheet();
      return;
    }
    if (!$('#catSheet').hidden) closeCatSheet();
    setView(tab.dataset.tab);
  });

  $('#savedBtn').addEventListener('click', () => { state.savedView = 'saved'; setView('saved'); });
  $('#settingsBtn').addEventListener('click', () => setView('settings'));

  // 새로고침
  $('#refreshBtn').addEventListener('click', async () => {
    const btn = $('#refreshBtn');
    btn.classList.add('is-spinning');
    try { await loadFeed(true); renderChips(); render(); toast('최신 목록으로 불러왔어요'); }
    catch { toast('불러오지 못했어요 · 잠시 뒤 다시'); }
    finally { setTimeout(() => btn.classList.remove('is-spinning'), 500); }
  });

  // 피드 내부 클릭 (위임)
  $('#feed').addEventListener('click', (e) => {
    const saveBtn = e.target.closest('[data-save]');
    if (saveBtn) { e.preventDefault(); toggleSave(saveBtn.dataset.save); return; }
    const shareBtn = e.target.closest('[data-share]');
    if (shareBtn) { e.preventDefault(); shareProduct(shareBtn.dataset.share); return; }
    const more = e.target.closest('[data-more]');
    if (more) { state.limit += PAGE; renderFeed(); requestAnimationFrame(syncAllSegs); return; }
    const reset = e.target.closest('[data-reset-filters]');
    if (reset) {
      state.category = 'all'; state.major = 'all'; state.malls = []; state.hot = false; state.cross = false; state.limit = PAGE;
      lsSet(LS.malls, state.malls);
      renderChips();
      render();
      return;
    }
    const sv = e.target.closest('[data-savedview]');
    if (sv) { state.savedView = sv.dataset.savedview; renderSaved(); requestAnimationFrame(syncAllSegs); return; }
    const clear = e.target.closest('[data-clear]');
    if (clear) {
      if (clear.dataset.clear === 'saved') state.saved = []; else state.recent = [];
      lsSet(LS.saved, state.saved); lsSet(LS.recent, state.recent);
      renderSaved(); updateHeaderStats(); requestAnimationFrame(syncAllSegs);
      toast(clear.dataset.clear === 'saved' ? '저장한 상품을 모두 지웠어요' : '최근 본 상품 기록을 지웠어요');
      return;
    }
    const th = e.target.closest('[data-theme-opt]');
    if (th) {
      state.themePref = th.dataset.themeOpt;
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
    if (go) recordRecent(go.dataset.open); // 바로가기: 새 탭 이동은 기본 동작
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
    if (go) { recordRecent(go.dataset.open); closeCompareSheet(); } // 바로가기: 새 탭 이동은 기본 동작
  });

  // ↑/↓ 유리 버튼
  $('#scrollFab').addEventListener('click', () => {
    const fab = $('#scrollFab');
    const top = fab.dataset.dir === 'up' ? 0 : document.documentElement.scrollHeight;
    window.scrollTo({ top, behavior: 'smooth' });
  });

  window.addEventListener('scroll', onScroll, { passive: true });
  let sessTimer = 0;
  window.addEventListener('scroll', () => {
    if (sessTimer) return;
    sessTimer = setTimeout(() => { sessTimer = 0; saveSession(); }, 300);
  }, { passive: true });
  window.addEventListener('pagehide', saveSession);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveSession(); });
  window.addEventListener('resize', () => { syncAllSegs(); onScroll(); if (feed) updateHeaderStats(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#cmpSheet').hidden) closeCompareSheet();
    else if (!$('#catSheet').hidden) closeCatSheet();
    else if (!$('#mallSheet').hidden) closeMallSheet();
    else if (!$('#tray').hidden) clearTray();
  });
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
  applyTheme();
  syncChips();
  bindEvents();

  updateGuideLine();

  loadFeed()
    .then(() => {
      // 같은 탭에서 새로고침했다면 보던 품목·스크롤 위치·빠른 비교 트레이를 그대로 되살린다
      const restored = restoreSession();
      // v1.4.1 — 링크로 들어온 ?cat=·?sort= (또는 #cat=·#sort=) 가 세션 복원보다 우선한다
      const linkedCat = applyDeepLink();
      renderChips();
      if (linkedCat && state.category !== 'all') {
        const chip = $(`#catChips .chip[data-cat="${state.category}"]`);
        if (chip) requestAnimationFrame(() => chip.scrollIntoView({ inline: 'center', block: 'nearest' }));
      }
      setView('rank');
      renderTray();
      if (!linkedCat && restored > 0) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, restored)));
      onScroll();
    })
    .catch(() => {
      $('#feed').innerHTML = `<div class="empty"><span class="empty-ico" aria-hidden="true">📡</span><strong>목록을 불러오지 못했어요</strong>잠시 뒤 다시 시도해 주세요.<div style="margin-top:14px"><button class="btn-primary" type="button" style="flex:none;padding:0 20px;height:44px" onclick="location.reload()">다시 불러오기</button></div></div>`;
      $('#statLine').textContent = '불러오기 실패';
    });
  setInterval(() => { if (feed) updateHeaderStats(); }, 60000);
}

boot();
