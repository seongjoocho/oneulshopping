// 오늘의쇼핑 — 공정 종합 순위 + 교차 인기(같은 상품이 여러 몰에서 동시에 인기) + 중복 정리
//
// 종합 점수(0~100)
//   ① 몰별 순위 백분위  62%  — 1위=1.0, 꼴찌=0.0 (몰 규모와 무관하게 공정)
//   ② 할인율           18%  — 50% 이상이면 만점
//   ③ 리뷰·평점        10%  — 리뷰/평점 데이터가 있는 몰만 반영(없으면 가중치에서 제외)
//   ④ 여러 곳 동시 인기 10%  — 같은 상품이 2곳 인기면 0.5, 3곳 이상이면 1.0
//   ⑤ 묶음 상품 감점        — 연합전·기획전·모음전(bundle)은 종합 점수에서 -12점 (단품이 자연스럽게 1위)
//   → 있는 신호만으로 가중 평균을 다시 정규화한다.

export const WEIGHTS = { pct: 0.62, discount: 0.18, review: 0.10, cross: 0.10 };
export const BUNDLE_PENALTY = 12;
export const GUIDE = '인기 순위 + 할인율 + 리뷰 + 여러 몰 동시 인기';

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;

/* ───────────── 텍스트 정규화 · 교차 매칭 ───────────── */

const STOP = new Set([
  '남성', '여성', '공용', 'unisex', '무료배송', '세일', '기획', '신상', '단독', '특가', '최초가', '할인',
  '정품', '공식', '한정', '리오더', '베스트', 'best', 'sale', 'new', 'women', 'men', '기획전', '증정',
  '사은품', '선물', '세트', 'set', 'pack', '추가', '출시', '품절', '예약', '당일', '새벽', '무료', '배송',
  'color', 'colors', '컬러',
]);

export function normText(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9가-힣]+/g, ' ')
    .trim();
}

export function brandKey(brand) {
  const k = normText(brand).replace(/\s+/g, '');
  return k.length >= 1 ? k : '';
}

export function nameTokens(name) {
  const out = [];
  for (const t of normText(name).split(/\s+/)) {
    if (t.length < 2) continue;
    if (STOP.has(t)) continue;
    if (/^\d+$/.test(t) && t.length < 3) continue; // 한두 자리 숫자만 잡음 제거 (1996 같은 모델번호는 유지)
    if (/^[a-z]{1,2}$/.test(t) && t !== 'acg') continue;
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

/** 상품명 토큰 (브랜드에 포함된 토큰은 제외 — 브랜드만 같고 상품은 다른 경우를 거르기 위해) */
function productTokens(p) {
  const bk = p._brandKey ?? (p._brandKey = brandKey(p.brand));
  if (!p._tokens) p._tokens = nameTokens(p.name).filter((t) => !(bk && bk.includes(t)));
  return p._tokens;
}

/**
 * 두 상품이 '같은 상품'인지 — v1.1 강화 규칙
 *  ① 둘 다 브랜드가 있으면 정규화 브랜드가 반드시 같아야 한다 (타 브랜드 상품 차단: 람 vs 8 seconds)
 *  ② 숫자 모델 토큰이 양쪽에 있고 공통이 없으면 다른 모델 (1174470 vs 1180497)
 *  ③ 같은 브랜드: 상품명 토큰이 충분히 겹칠 때만 (한 단어만 겹치는 '에어 맥스 엑시' vs '에어 포스' 차단)
 *  ④ 한쪽 브랜드가 비었으면 이름이 사실상 같을 때만
 */
export function isSameProduct(a, b) {
  const ta = productTokens(a);
  const tb = productTokens(b);
  if (!ta.length || !tb.length) return false;
  const ba = a._brandKey;
  const bb = b._brandKey;
  if (ba && bb && ba !== bb) return false;
  let shared = 0;
  for (const t of ta) if (tb.includes(t)) shared += 1;
  if (!shared) return false;
  const na = ta.filter((t) => /\d/.test(t));
  const nb = tb.filter((t) => /\d/.test(t));
  if (na.length && nb.length && !na.some((t) => tb.includes(t))) return false;
  const jac = shared / (ta.length + tb.length - shared);
  if (ba && bb) {
    // 띄어쓰기만 다른 같은 상품명(예: '클렌징 폼' vs '클렌징폼')은 포함 관계로 판정.
    // 단, 더 긴 쪽에 '주니어·키즈·기모·할인' 같은 다른 옵션 표기가 붙으면 다른 상품.
    const sa = squeezeName(a.name);
    const sb = squeezeName(b.name);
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

const QUALIFIER_RE = /주니어|키즈|리틀키즈|유아|아동|성인|남아|여아|슬림|와이드|오버핏|크롭|롱|숏|미니|맥시|기모|안기모|기장|색상|컬러|color/i;

/** 대괄호·괄호·띄어쓰기·구두점을 모두 지운 압축 상품명 (같은 상품 비교용) */
function squeezeName(name) {
  return normText(name).replace(/\s+/g, '');
}

/**
 * 같은 상품이 여러 몰의 인기 순위에 동시에 오른 것을 묶어 crossCount / crossSites 를 채운다.
 * (상품 객체를 제자리에서 갱신하고 반환)
 */
export function markCross(products) {
  const n = products.length;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < n; i++) {
    const a = products[i];
    if (!productTokens(a).length) continue;
    for (let j = i + 1; j < n; j++) {
      const b = products[j];
      if (a.site === b.site) continue; // 같은 몰끼리는 교차가 아니다
      if (find(i) === find(j)) continue;
      if (isSameProduct(a, b)) union(i, j);
    }
  }

  const clusterSites = new Map(); // root → Map(site → siteName)
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!clusterSites.has(r)) clusterSites.set(r, new Map());
    clusterSites.get(r).set(products[i].site, products[i].siteName || products[i].site);
  }
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const sites = clusterSites.get(r);
    const p = products[i];
    p.crossCount = sites.size;
    p.crossSites = sites.size > 1 ? [...sites.values()] : [];
    delete p._tokens;
    delete p._brandKey;
  }
  return products;
}

/* ───────────── 중복 정리 ───────────── */

const GENDER_TOKENS = new Set(['남성', '여성', '공용', '남녀공용', 'men', 'women', 'unisex', 'man', 'woman']);

/** 같은 몰 상품명 비교용 — 대괄호/괄호 제거, 성별 표기 제거, 소문자·구두점 정리 */
export function coreName(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9가-힣]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !GENDER_TOKENS.has(t))
    .join(' ');
}

/** 대괄호까지 살린 정규화 이름 (같은 몰에서 '제목이 완전히 같은' 중복 판정용) */
function fullNameKey(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[^a-z0-9가-힣]+/g, ' ')
    .trim();
}

// 끝에 붙는 색상 접미사 — ' - 블랙', ' - 스카이 블루', ' - 블랙 HRCO6F802BK'(색상 뒤 모델코드), ' - 블랙 / A236950GHBZ9XX'
const COLOR_WORDS = '스카이\\s*블루|라이트\\s*그레이|다크\\s*그레이|베이비\\s*핑크|올리브\\s*그린|블랙|아이보리|그레이|베이지|브라운|네이비|카키|화이트|핑크|차콜|레드|옐로우|민트|퍼플|올리브|라벤더|와인|버건디|카멜|크림|오트밀|실버|골드|그린|블루|애쉬|멜란지|연청|중청|흑청|먹색|버터|초코|밀크|black|ivory|grey|gray|beige|brown|navy|khaki|white|pink|charcoal|sky\\s*blue|camel|cream|mint|red|yellow|green|blue|silver|gold|olive|lavender|wine|burgundy|oatmeal|ash|melange|butter|chocolate';
const COLOR_SUFFIX_RE = new RegExp(`\\s*[-–—_/]\\s*(?:${COLOR_WORDS})(?:\\s*[/,]?\\s*[A-Za-z0-9][A-Za-z0-9._-]{2,})?\\s*$`, 'i');
// 끝에 붙는 괄호 색상 — '(black)', '(camel beige)', '[BLACK]'
const COLOR_BRACKET_RE = new RegExp(`(?:\\s*[\\[(]\\s*(?:${COLOR_WORDS})(?:\\s+(?:${COLOR_WORDS}))*\\s*[\\])])+\\s*$`, 'i');

/** 색상 접미사·리퍼브 표기를 벗긴 비교용 핵심명 (같은 몰 색상별 중복 판정용) */
export function colorFreeName(name) {
  let s = String(name || '').normalize('NFKC');
  s = s.replace(/\[\s*리퍼브\s*\]|\(\s*리퍼브\s*\)/gi, ' ');
  s = s.replace(/(^|\s|\[|\()리퍼브(?=\s|$|\)|\])/g, ' ');
  s = s.replace(COLOR_BRACKET_RE, ' ');
  s = s.replace(COLOR_SUFFIX_RE, ' ');
  s = coreName(s);
  s = s.replace(/(^|\s)(리퍼브|refurb|refurbished)(?=\s|$)/gi, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

/** 색상 접미사나 리퍼브 표기가 실제로 있는 이름인지 (그런 상품끼리만 색상 키로 묶는다) */
function hasVariantSuffix(name) {
  const raw = String(name || '').normalize('NFKC');
  return /리퍼브|(?<![a-z])refurb(?:ished)?(?![a-z])/i.test(raw) || COLOR_SUFFIX_RE.test(raw) || COLOR_BRACKET_RE.test(raw);
}

/** 리퍼브(재고·반품) 상품 표기 여부 */
function isRefurb(p) {
  return /리퍼브|(?<![a-z])refurb(?:ished)?(?![a-z])/i.test(String(p.name || ''));
}

/** 중복 판정 키 목록 — 하나라도 같으면 같은 상품으로 본다 */
export function dedupeKeys(p) {
  const keys = [];
  const url = String(p.url || '').trim();
  if (url) keys.push(`u:${url}`);
  const bk = brandKey(p.brand);
  if (bk) {
    const cn = coreName(p.name);
    if (cn) {
      // 같은 몰 · 같은 브랜드 · 같은 핵심명 · 같은 가격 (색상/옵션만 다른 경우)
      keys.push(`k:${p.site}|${bk}|${cn}|${p.price}`);
      // 같은 몰 · 같은 브랜드 · 제목이 완전히 같음 (색상별로 가격만 다른 ABC마트식 중복)
      keys.push(`f:${p.site}|${bk}|${fullNameKey(p.name)}`);
    }
  }
  return keys;
}

/** 같은 상품 중 무엇을 남길지 — 몰 안 순위가 더 높은 쪽(동률이면 더 싼 쪽) */
function betterOf(a, b) {
  const pa = percentile(a.rank, a.siteTotal);
  const pb = percentile(b.rank, b.siteTotal);
  if (pa !== pb) return pa > pb ? a : b;
  if ((a.price || 0) !== (b.price || 0)) return (a.price || 0) < (b.price || 0) ? a : b;
  return a;
}

/** 같은 상품 중 무엇을 남길지 — 리퍼브보다 정품 우선, 그 다음 몰 안 순위가 더 높은 쪽(동률이면 더 싼 쪽) */
function pickBetter(cur, cand) {
  const rc = isRefurb(cur);
  const rd = isRefurb(cand);
  if (rc !== rd) return rd ? cur : cand;
  return betterOf(cur, cand) === cand ? cand : cur;
}

/**
 * 중복 제거 — ① 같은 URL(무신사·무신사 뷰티 교차 포함) ② 같은 몰 같은 상품(옵션·색상·리퍼브) 중복.
 * 각 묶음에서 정품 우선 · 몰 안 순위가 가장 높은 1건만 남긴다.
 */
export function dedupeProducts(products) {
  const n = products.length;
  const parent = new Int32Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  const first = new Map();
  for (let i = 0; i < n; i++) {
    for (const k of dedupeKeys(products[i])) {
      if (first.has(k)) union(i, first.get(k));
      else first.set(k, i);
    }
  }
  // 색상 접미사·리퍼브 표기만 다른 같은 몰 같은 상품 (가격 무관) —
  // 묶음 안에 그런 표기가 있는 경우에만 묶는다 (1pack/2pack처럼 괄호 옵션만 다른 상품 오병합 방지)
  const cfGroups = new Map();
  for (let i = 0; i < n; i++) {
    const p = products[i];
    const bk = brandKey(p.brand);
    if (!bk) continue;
    const cf = colorFreeName(p.name);
    if (!cf) continue;
    const k = `c:${p.site}|${bk}|${cf}`;
    if (!cfGroups.has(k)) cfGroups.set(k, []);
    cfGroups.get(k).push(i);
  }
  for (const idxs of cfGroups.values()) {
    if (idxs.length < 2) continue;
    if (!idxs.some((i) => hasVariantSuffix(products[i].name))) continue;
    for (let j = 1; j < idxs.length; j++) union(idxs[0], idxs[j]);
  }
  const best = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const cur = best.get(r);
    best.set(r, cur === undefined ? i : (pickBetter(products[cur], products[i]) === products[i] ? i : cur));
  }
  const keep = new Set();
  for (const idx of best.values()) keep.add(idx);
  return products.filter((_, i) => keep.has(i));
}

/* ───────────── 공정 종합 점수 ───────────── */

export function percentile(siteRank, siteTotal) {
  if (!siteTotal || siteTotal <= 1) return siteRank <= 1 ? 1 : 0;
  return clamp((siteTotal - siteRank) / (siteTotal - 1), 0, 1);
}

/** 리뷰·평점 정규화 (0~1). 리뷰 데이터가 없으면 null → 가중치에서 제외 */
export function reviewNorm(reviewCount, rating) {
  const hasCount = typeof reviewCount === 'number' && Number.isFinite(reviewCount) && reviewCount >= 0;
  const hasRating = typeof rating === 'number' && Number.isFinite(rating) && rating > 0;
  if (!hasCount && !hasRating) return null;
  const parts = [];
  if (hasRating) parts.push(clamp((rating - 3.5) / 1.5, 0, 1)); // 4.5 이상 만점, 3.5 이하 0
  if (hasCount) parts.push(clamp(Math.log10(reviewCount + 1) / Math.log10(5000), 0, 1)); // 5,000개 이상 만점
  if (!parts.length) return null;
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}

export function discountNorm(discountRate) {
  return clamp(Number(discountRate) || 0, 0, 50) / 50;
}

export function crossNorm(crossCount) {
  return clamp(((Number(crossCount) || 1) - 1) / 2, 0, 1);
}

/** 종합 점수(0~100) — 상품 객체의 rank/siteTotal/discountRate/rating/reviewCount/crossCount 사용 */
export function scoreProduct(p) {
  const pct = percentile(p.rank, p.siteTotal);
  const disc = discountNorm(p.discountRate);
  const rev = reviewNorm(p.reviewCount, p.rating);
  const cross = crossNorm(p.crossCount);

  let sum = WEIGHTS.pct * pct + WEIGHTS.discount * disc + WEIGHTS.cross * cross;
  let wsum = WEIGHTS.pct + WEIGHTS.discount + WEIGHTS.cross;
  if (rev !== null) {
    sum += WEIGHTS.review * rev;
    wsum += WEIGHTS.review;
  }
  let score = round1((sum / wsum) * 100);
  if (p.bundle) score = Math.max(0, round1(score - BUNDLE_PENALTY)); // 묶음 상품(연합전·기획전·모음전) 소폭 감점
  return score;
}

/** '지금 화제' — 여러 곳 동시 인기 / 큰 할인 / 상위권 + 할인 */
export function isHot(p) {
  return (p.crossCount || 1) >= 2 || (p.discountRate || 0) >= 40 || (p.rank <= 3 && (p.discountRate || 0) >= 20);
}

/** 묶음 상품(연합전·기획전·모음전 등) — 할인율이 부풀려 보여 할인순 상단을 차지하지 않게 감점 */
export function isBundleName(name) {
  return /연합전|기획전|모음전|세일전|특가전|할인전|득템전|창고대방출|위크\s*세일|블랙\s*프라이데이/i.test(String(name || ''));
}

/** 모든 상품의 점수·백분위·화제 여부·묶음 여부를 계산 (제자리 갱신 + 반환) */
export function computeScores(products) {
  for (const p of products) {
    p.bundle = p.bundle ?? isBundleName(p.name); // 점수 계산 전에 묶음 여부를 먼저 확정
    p.pct = Math.round(percentile(p.rank, p.siteTotal) * 1000) / 1000;
    p.score = scoreProduct(p);
    p.hot = isHot(p);
  }
  return products;
}

/* ───────────── 급상승 — 직전 스냅샷 대비 몰 안 순위 변화 (v1.3) ───────────── */

/**
 * 직전 스냅샷 대비 '몰 안 순위' 변화를 p.rankDelta 에 채운다 (v1.3 · 추가 요청 0회).
 *   rankDelta = 직전 몰 안 순위 − 이번 몰 안 순위  ( +12 = 12자리 상승 · −3 = 3자리 하락 · 0 = 그대로 )
 *   rankDelta = null  → 직전 스냅샷에 없던 상품(새로 랭킹 진입)
 *
 * feed.json 에는 몰 안 순위(rank)를 저장하지 않고 백분위(pct)만 저장하므로,
 *   순위 = round(몰 전체 건수 − pct × (몰 전체 건수 − 1)) 로 역산해 비교한다.
 *   (percentile(rank, total) = (total − rank) / (total − 1) 의 역함수)
 *
 * @param {Array} products  이번 스냅샷 상품 (pct, site, siteTotal 사용)
 * @param {Object|null} prevFeed  직전 feed.json (decodeFeed 한 객체 배열)
 * @param {Map<string, number>|null} siteTotals  이번 스냅샷의 몰별 전체 건수 (없으면 p.siteTotal 사용)
 */
export function attachRankDeltas(products, prevFeed, siteTotals = null) {
  const prev = new Map();
  for (const p of prevFeed?.products || []) prev.set(p.id, p);
  const prevTotals = new Map();
  for (const s of prevFeed?.sites || []) prevTotals.set(s.id, Number(s.count) || 0);

  const totalOf = (p) => Number(p.siteTotal) || (siteTotals && siteTotals.get(p.site)) || prevTotals.get(p.site) || 0;
  const curTotals = new Map();
  for (const p of products) {
    if (!curTotals.has(p.site)) curTotals.set(p.site, totalOf(p));
  }

  let matched = 0;
  for (const p of products) {
    const q = prev.get(p.id);
    const curTotal = Number(p.siteTotal) || (siteTotals && siteTotals.get(p.site)) || curTotals.get(p.site) || 0;
    if (!q || typeof q.pct !== 'number' || !curTotal) { p.rankDelta = null; continue; }
    const prevTotal = prevTotals.get(p.site) || curTotal;
    const rankNow = Math.round(curTotal - (Number(p.pct) || 0) * (curTotal - 1));
    const rankPrev = Math.round(prevTotal - q.pct * (prevTotal - 1));
    p.rankDelta = rankPrev - rankNow;
    matched += 1;
  }
  return { matched, prevAt: prevFeed?.generatedAtMs || null };
}

/* ───────────── 정렬 ───────────── */

const byid = (a, b) => String(a.id).localeCompare(String(b.id));
const bundleRank = (p) => (p.bundle ? 1 : 0);

export const SORTS = {
  // 종합
  score: (a, b) => b.score - a.score || b.pct - a.pct || (b.discountRate || 0) - (a.discountRate || 0) || byid(a, b),
  // 인기순 — 몰 안에서의 순위가 얼마나 높은지(백분위) 기준
  popular: (a, b) => b.pct - a.pct || b.score - a.score || byid(a, b),
  // 할인순 — 할인율 높은 순, 묶음 상품(연합전·기획전·모음전)은 뒤로
  discount: (a, b) => bundleRank(a) - bundleRank(b) || (b.discountRate || 0) - (a.discountRate || 0) || b.score - a.score || byid(a, b),
  // 교차 인기순 — 여러 몰 동시 인기 상품 우선
  cross: (a, b) => (b.crossCount || 1) - (a.crossCount || 1) || b.score - a.score || byid(a, b),
  // 급상승 — 몰 규모와 무관하게 '몰 안 순위 상승 폭' 비율이 큰 순 (신규 진입은 null → 뒤로)
  rising: (a, b) => (riseRatio(b) - riseRatio(a)) || b.score - a.score || byid(a, b),
};

/** 몰 안 순위 상승 비율(0~1) — 서로 다른 몰 규모를 공평하게 비교 */
export function riseRatio(p) {
  if (typeof p.rankDelta !== 'number' || !p.rankDelta) return 0;
  const total = Number(p.siteTotal) || 0;
  if (!total || total < 2) return 0;
  return Math.max(0, p.rankDelta / (total - 1));
}

export function sortProducts(products, sortKey = 'score') {
  const cmp = SORTS[sortKey] || SORTS.score;
  return [...products].sort(cmp);
}
