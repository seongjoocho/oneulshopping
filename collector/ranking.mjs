// 오늘의쇼핑 — 공정 종합 순위 + 교차 인기(같은 상품이 여러 몰에서 동시에 인기) 계산
//
// 종합 점수(0~100)
//   ① 몰별 순위 백분위  62%  — 1위=1.0, 꼴찌=0.0 (몰 규모와 무관하게 공정)
//   ② 할인율           18%  — 50% 이상이면 만점
//   ③ 리뷰·평점        10%  — 리뷰/평점 데이터가 있는 몰만 반영(없으면 가중치에서 제외)
//   ④ 여러 곳 동시 인기 10%  — 같은 상품이 2곳 인기면 0.5, 3곳 이상이면 1.0
//   → 있는 신호만으로 가중 평균을 다시 정규화한다.

export const WEIGHTS = { pct: 0.62, discount: 0.18, review: 0.10, cross: 0.10 };
export const GUIDE = '종합 = 몰별 순위 백분위 62% + 할인율 18% + 리뷰·평점 10% + 여러 곳 동시 인기 10%';

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;

/* ───────────── 텍스트 정규화 · 교차 매칭 ───────────── */

const STOP = new Set([
  '남성', '여성', '공용', 'unisex', '무료배송', '세일', '기획', '신상', '단독', '특가', '최초가', '할인',
  '정품', '공식', '한정', '리오더', '베스트', 'best', 'sale', 'new', 'women', 'men', '기획전', '증정',
  '사은품', '선물', '세트', 'set', 'pack', '추가', '출시', '품절', '예약', '당일', '새벽', '무료', '배송',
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
  return k.length >= 2 ? k : '';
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

/** 두 상품이 '같은 상품'으로 볼 만한지 — 같은 브랜드 + 이름 토큰 겹침, 또는 이름만 거의 같을 때 */
export function isSameProduct(a, b) {
  const ta = a._tokens || (a._tokens = nameTokens(a.name));
  const tb = b._tokens || (b._tokens = nameTokens(b.name));
  if (!ta.length || !tb.length) return false;
  let shared = 0;
  for (const t of ta) if (tb.includes(t)) shared += 1;
  if (!shared) return false;
  const uni = ta.length + tb.length - shared;
  const jac = shared / uni;
  const ba = a._brandKey ?? (a._brandKey = brandKey(a.brand));
  const bb = b._brandKey ?? (b._brandKey = brandKey(b.brand));
  if (ba && ba === bb) return shared >= 1 || jac >= 0.34;
  return shared >= 2 && jac >= 0.6;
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
    a._brandKey = brandKey(a.brand);
    // 브랜드명은 토큰 비교에서 뺀다 (브랜드만 같고 상품은 다른 경우를 거르기 위해)
    a._tokens = nameTokens(a.name).filter((t) => t.replace(/\s+/g, '') !== a._brandKey);
    if (!a._tokens.length) continue;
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
  return round1((sum / wsum) * 100);
}

/** '지금 화제' — 여러 곳 동시 인기 / 큰 할인 / 상위권 + 할인 */
export function isHot(p) {
  return (p.crossCount || 1) >= 2 || (p.discountRate || 0) >= 40 || (p.rank <= 3 && (p.discountRate || 0) >= 20);
}

/** 모든 상품의 점수·백분위·화제 여부를 계산 (제자리 갱신 + 반환) */
export function computeScores(products) {
  for (const p of products) {
    p.pct = Math.round(percentile(p.rank, p.siteTotal) * 1000) / 1000;
    p.score = scoreProduct(p);
    p.hot = isHot(p);
  }
  return products;
}

/* ───────────── 정렬 ───────────── */

const byid = (a, b) => String(a.id).localeCompare(String(b.id));

export const SORTS = {
  // 종합
  score: (a, b) => b.score - a.score || b.pct - a.pct || (b.discountRate || 0) - (a.discountRate || 0) || byid(a, b),
  // 인기순 — 몰 안에서의 순위가 얼마나 높은지(백분위) 기준
  popular: (a, b) => b.pct - a.pct || b.score - a.score || byid(a, b),
  // 할인순 — 할인율 높은 순
  discount: (a, b) => (b.discountRate || 0) - (a.discountRate || 0) || b.score - a.score || byid(a, b),
};

export function sortProducts(products, sortKey = 'score') {
  const cmp = SORTS[sortKey] || SORTS.score;
  return [...products].sort(cmp);
}
