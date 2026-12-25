// 오늘의쇼핑(오쇼) v1.0 — 프론트엔드 (무의존성 ES 모듈)
// 데이터: ./data/feed.json (수집기가 60분마다 갱신)

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const CAT_LABEL = { all: '전체', padding: '패딩', outer: '아우터', knit: '니트', longsleeve: '긴팔', pants: '바지', shoes: '신발', beauty: '뷰티', living: '리빙', food: '식품', other: '기타' };
const GUIDE = '인기 순위 + 할인율 + 리뷰 + 여러 몰 동시 인기';
// 정렬·필터에 따라 헤더 아래 안내 문구를 바꾼다
const GUIDE_BY_SORT = {
  score: '인기 순위 62% + 할인율 18% + 리뷰 10% + 동시 인기 10%',
  popular: '14곳 쇼핑몰 실시간 인기 순위 기준',
  discount: '정가 대비 할인율 높은 순 (기획전 제외 우선)',
};
const GUIDE_CROSS = '같은 브랜드·상품이 2곳 이상 동시 인기';
const WEIGHTS = { pct: 0.62, discount: 0.18, review: 0.10, cross: 0.10 };
const EAGER_COUNT = 24; // 첫 화면 24개(히어로 1 + 그리드 23)는 즉시 로드 (정렬 전환 시 상단 카드도 바로 채운다)
const PAGE = 60;
const LS = { saved: 'osho.saved.v1', recent: 'osho.recent.v1', theme: 'osho.theme.v1', sort: 'osho.sort.v1', malls: 'osho.malls.v1' };

const state = {
  view: 'rank', // rank | beauty | saved | settings
  category: 'all',
  sort: 'score',
  malls: [],
  hot: false,
  cross: false,
  savedView: 'saved', // saved | recent
  themePref: 'system',
  saved: [],
  recent: [],
  limit: PAGE,
};

let feed = null;
let productIndex = new Map();
let toastTimer = 0;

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
};
const sortList = (list, key) => [...list].sort(CMP[key] || CMP.score);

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
    };
  });
  delete data.cols;
  return data;
}

async function loadFeed(silent = false) {
  // index.html 의 <link rel="preload" href="./data/feed.json" as="fetch" crossorigin="anonymous"> 와 같은 주소로 요청해 프리로드를 그대로 쓴다
  const res = await fetch('./data/feed.json', { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data || !Array.isArray(data.products)) throw new Error('데이터 형식 오류');
  feed = expandFeed(data);
  productIndex = new Map(feed.products.map((p) => [p.id, p]));
  // 저장함·최근 본 상품 중 사라진 상품 정리
  state.saved = state.saved.filter((id) => productIndex.has(id));
  state.recent = state.recent.filter((id) => productIndex.has(id));
  lsSet(LS.saved, state.saved);
  lsSet(LS.recent, state.recent);
  if (!silent) render();
}

/* ───────────── 필터 · 목록 ───────────── */

function activeCategory() {
  return state.view === 'beauty' ? 'beauty' : state.category;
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

function thumbHtml(p, cls = '', eager = false) {
  if (eager) return `<span class="thumb ${cls}"><img src="${esc(p.image)}" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer"><span class="thumb-fb" aria-hidden="true">오쇼</span></span>`;
  return `<span class="thumb ${cls}"><img data-src="${esc(p.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"><span class="thumb-fb" aria-hidden="true">오쇼</span></span>`;
}

function itemHtml(p, n, eager = false) {
  const meta = [];
  meta.push(`<span class="mall">${esc(p.siteName)}</span>`);
  if ((p.crossCount || 1) >= 2) meta.push(`<span class="cross">⚡ ${p.crossCount}곳 인기</span>`);
  if (p.bundle) meta.push(`<span class="bundle-tag">기획전</span>`);
  if (p.brand) meta.push(`<span class="brand">${esc(p.brand)}</span>`);
  return `<article class="item">
    <a class="item-link" href="${esc(p.url)}" target="_blank" rel="noopener nofollow" data-open="${esc(p.id)}" aria-label="${esc(p.name)} 원문 열기">
      <span class="rank ${n <= 3 ? 'top' : ''}">${n}</span>
      ${thumbHtml(p, '', eager)}
      <span class="body">
        <span class="meta">${meta.join('')}</span>
        <span class="p-name">${esc(p.name)}</span>
        <span class="prices"><span class="price">${won(p.price)}</span>${p.originalPrice ? `<s class="orig">${won(p.originalPrice)}</s>` : ''}</span>
      </span>
    </a>
    <div class="side">
      ${discHtml(p)}
      <div class="tools">${toolsHtml(p)}</div>
    </div>
  </article>`;
}

// 1위 배지·칩 문구를 지금 정렬/필터와 맞춘다
function heroBadgeText(cat) {
  if (state.cross) return '교차 1위';
  if (state.hot) return '지금 화제 1위';
  if (state.sort === 'discount') return '할인 1위';
  if (state.sort === 'popular') return '인기 1위';
  const label = cat === 'all' ? '전체' : (CAT_LABEL[cat] || '전체');
  return `${label} 1위`;
}

function heroFootHtml(p) {
  if (state.sort === 'discount') {
    const diff = p.originalPrice && p.originalPrice > p.price ? p.originalPrice - p.price : 0;
    return diff ? `<span class="diff-chip">정가 대비 -${won(diff)}</span>` : '';
  }
  if (state.sort === 'score') return `<span class="score-chip">종합 ${Number(p.score).toFixed(1)}점</span>`;
  return '';
}

function heroHtml(p, cat) {
  return `<section class="hero">
    <a class="hero-link" href="${esc(p.url)}" target="_blank" rel="noopener nofollow" data-open="${esc(p.id)}" aria-label="${esc(p.name)} 원문 열기">
      <div class="hero-top">
        <span class="hero-badge">${esc(heroBadgeText(cat))}</span>
        <span class="mall">${esc(p.siteName)}</span>
        ${(p.crossCount || 1) >= 2 ? `<span class="cross">⚡ ${p.crossCount}곳 인기</span>` : ''}
        ${p.bundle ? `<span class="bundle-tag">기획전</span>` : ''}
      </div>
      <div class="hero-body">
        ${thumbHtml(p, 'hero-thumb', true)}
        <div class="hero-main">
          <div class="hero-brand">${esc(p.brand)}</div>
          <h3 class="hero-name">${esc(p.name)}</h3>
          <div class="prices">
            <span class="price">${won(p.price)}</span>
            ${p.originalPrice ? `<s class="orig">${won(p.originalPrice)}</s>` : ''}
          </div>
        </div>
      </div>
    </a>
    <div class="hero-foot">
      ${discHtml(p, 'big')}
      ${heroFootHtml(p)}
      <div class="hero-tools">${toolsHtml(p)}</div>
    </div>
  </section>`;
}

function feedTitle(list) {
  const cat = activeCategory();
  let t;
  if (state.view === 'beauty') t = '<em>뷰티</em> 랭킹';
  else if (state.malls.length === 1) {
    const s = feed.sites.find((x) => x.id === state.malls[0]);
    t = `<em>${esc(s?.name || '')}</em> ${cat === 'all' ? '랭킹' : esc(CAT_LABEL[cat] || '') + ' 랭킹'}`;
  } else if (state.malls.length > 1) {
    t = `${cat === 'all' ? '<em>전체</em> 통합 랭킹' : `<em>${esc(CAT_LABEL[cat] || '')}</em> 랭킹`} <span style="color:var(--mute);font-weight:600">· ${state.malls.length}곳</span>`;
  } else {
    t = cat === 'all' ? '<em>전체</em> 통합 랭킹' : `<em>${esc(CAT_LABEL[cat] || '')}</em> 랭킹`;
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

const cardPool = new Map(); // id → article.item (정렬·필터를 바꿔도 같은 카드 노드를 재사용 → 이미지 재요청 0)

// 썸네일은 화면 근처(±600px)에 들어올 때 미리 불러온다 — 첫 화면 20개는 eager, 나머지는 선로드로 회색 빈 박스 최소화
const thumbObserver = ('IntersectionObserver' in window) ? new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const img = entry.target;
    thumbObserver.unobserve(img);
    if (img.dataset.src) { img.src = img.dataset.src; delete img.dataset.src; }
  }
}, { rootMargin: '600px 0px' }) : null;

function wireThumbImg(img) {
  const mark = () => img.parentElement && img.parentElement.classList.add('is-broken');
  img.addEventListener('error', mark, { once: true });
  if (img.dataset.src) {
    if (thumbObserver) thumbObserver.observe(img); else { img.src = img.dataset.src; delete img.dataset.src; }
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

function syncItemChrome(el, p, n) {
  const rank = el.querySelector('.rank');
  if (rank) { rank.textContent = String(n); rank.classList.toggle('top', n <= 3); }
  const on = state.saved.includes(p.id);
  $$('[data-save]', el).forEach((btn) => {
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? '저장 취소' : '저장');
    btn.title = on ? '저장 취소' : '저장';
    btn.innerHTML = ICO_BOOKMARK(on);
  });
}

function itemEl(p, n, eager = false) {
  let el = cardPool.get(p.id);
  if (!el) {
    const tpl = document.createElement('template');
    tpl.innerHTML = itemHtml(p, n, eager).trim();
    el = tpl.content.firstElementChild;
    $$('.thumb img', el).forEach(wireThumbImg);
    cardPool.set(p.id, el);
  }
  if (eager) $$('.thumb img', el).forEach(promoteThumbImg);
  syncItemChrome(el, p, n);
  return el;
}

function renderFeed() {
  const feedEl = $('#feed');
  const list = currentList();
  const cat = activeCategory();
  const head = `<div class="feed-head"><h2 class="feed-title">${feedTitle(list)}</h2><span class="feed-sub">${list.length.toLocaleString()}개</span></div>`;
  if (!list.length) {
    feedEl.innerHTML = head + emptyHtml();
    return;
  }
  const shown = list.slice(0, state.limit);
  let html = head + heroHtml(shown[0], cat);
  if (shown.length > 1) html += '<div class="list" id="list"></div>';
  if (list.length > shown.length) {
    html += `<button class="more-btn" type="button" data-more>더 보기 <span>· ${(list.length - shown.length).toLocaleString()}개 남음</span></button>`;
  }
  feedEl.innerHTML = html;
  $$('.hero img[data-src]', feedEl).forEach(wireThumbImg);
  if (shown.length > 1) {
    const listEl = $('#list', feedEl);
    const frag = document.createDocumentFragment();
    // 첫 화면 24개(히어로 1 + 그리드 23)는 loading="eager"로 즉시 로드
    for (let i = 1; i < shown.length; i++) frag.appendChild(itemEl(shown[i], i + 1, i < EAGER_COUNT));
    listEl.appendChild(frag);
  }
}

function wireThumbs(root) {
  $$('.thumb img', root).forEach(wireThumbImg);
}

/* ───────────── 렌더: 저장함 ───────────── */

function renderSaved() {
  const feedEl = $('#feed');
  const ids = state.savedView === 'saved' ? state.saved : state.recent;
  const list = ids.map((id) => productIndex.get(id)).filter(Boolean);
  const isSavedTab = state.savedView === 'saved';
  let html = `<div class="panel">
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
    html += `<div class="empty"><span class="empty-ico" aria-hidden="true">${isSavedTab ? '🔖' : '🕘'}</span><strong>${isSavedTab ? '저장한 상품이 없어요' : '최근 본 상품이 없어요'}</strong>${isSavedTab ? '상품 오른쪽 북마크를 누르면 여기에 모여요.' : '상품을 열어 보면 여기에 기록돼요.'}</div>`;
  } else {
    html += `<div class="list">${list.map((p, i) => itemHtml(p, i + 1)).join('')}</div>`;
  }
  html += '</div>';
  feedEl.innerHTML = html;
  wireThumbs(feedEl);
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
      <p class="set-note" style="margin-top:8px"><strong>인기순</strong> = 몰 안 인기 순위가 높은 순 · <strong>할인순</strong> = 할인율 높은 순(연합전·기획전처럼 묶음 상품은 뒤로) · <strong>묶음 상품</strong>(연합전·기획전·모음전)은 종합 점수에서도 12점 감점 · <strong>지금 화제</strong> = 여러 곳 동시 인기이거나 할인 40% 이상(또는 3위 안 + 20% 이상) · <strong>N곳 인기</strong> = 같은 상품이 2곳 이상 랭킹에 오른 것.</p>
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

    <p class="foot-note">오늘의쇼핑 v${esc(s.version)} · ${esc(kstHM(s.generatedAtMs))} 갱신 (${esc(relTime(s.generatedAtMs))}) · 저장함과 최근 본 상품은 이 기기에만 저장돼요.</p>
  </div>`;
}

/* ───────────── 헤더 안내 문구 ───────────── */

function guideText() {
  if (state.cross) return GUIDE_CROSS;
  return GUIDE_BY_SORT[state.sort] || GUIDE_BY_SORT.score;
}

function updateGuideLine() {
  const el = $('#guideLine');
  if (!el) return;
  el.textContent = guideText();
  el.title = `${GUIDE} · 인기순 = 몰 안 인기 순위 · 할인순 = 할인율(묶음 상품 뒤로) · N곳 인기 = 여러 몰 동시 인기`;
}

/* ───────────── 헤더 상태 ───────────── */

function updateHeaderStats() {
  const statLine = $('#statLine');
  const liveDot = $('.live-dot');
  if (!feed) return;
  const t = feed.totals || {};
  const stale = Date.now() - feed.generatedAtMs > 90 * 60 * 1000;
  const wide = window.matchMedia('(min-width: 900px)').matches;
  const total = Number(t.products || 0).toLocaleString();
  // 모바일은 한 줄에 꼭 맞게 짧게 (예: "999건 · 14곳 · 08:32"), 데스크톱은 자세히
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

function renderChips() {
  const cats = (feed.categories || []).filter((c) => c.id !== 'all');
  $('#catChips').innerHTML = cats.map((c) => `<button class="chip" type="button" data-cat="${esc(c.id)}" aria-pressed="false" title="${esc(c.label)} ${Number(c.count).toLocaleString()}개">${esc(c.label)}</button>`).join('');
  syncChips();
}

/* ───────────── 뷰 전환 ───────────── */

const VIEW_INDEX = { rank: 0, beauty: 1, saved: 2, settings: 3 };

function setView(view) {
  const changed = state.view !== view;
  state.view = view;
  // 다른 탭으로 옮기면 이전 탭의 필터(품목·쇼핑몰·화제·N곳)가 남아 있지 않게 초기화하고 알린다
  if (changed && (state.category !== 'all' || state.malls.length || state.hot || state.cross)) {
    state.category = 'all'; state.malls = []; state.hot = false; state.cross = false;
    lsSet(LS.malls, state.malls);
    toast('탭을 옮겨 필터를 초기화했어요');
  }
  $$('#tabbar .tab').forEach((t) => {
    const on = t.dataset.tab === view;
    t.classList.toggle('is-active', on);
    if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  const idx = VIEW_INDEX[view] ?? 0;
  const pill = $('#dockPill');
  pill.style.transform = `translateX(${idx * 100}%)`;

  $('#chipsWrap').hidden = view !== 'rank';
  $('#sortBar').hidden = !(view === 'rank' || view === 'beauty');
  $('#guideLine').hidden = !(view === 'rank' || view === 'beauty');
  state.limit = PAGE;
  window.scrollTo({ top: 0, behavior: 'auto' });
  render();
}

function render() {
  if (!feed) return;
  if (state.view === 'rank' || state.view === 'beauty') renderFeed();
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
    render();
    requestAnimationFrame(() => chip.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }));
  });
  $('#allChip').addEventListener('click', () => {
    state.category = 'all';
    state.limit = PAGE;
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
  });
  $('#hotChip').addEventListener('click', () => { state.hot = !state.hot; state.limit = PAGE; render(); });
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

  // 하단 독
  $('#tabbar').addEventListener('click', (e) => {
    const tab = e.target.closest('.tab');
    if (!tab) return;
    setView(tab.dataset.tab);
  });

  $('#savedBtn').addEventListener('click', () => { state.savedView = 'saved'; setView('saved'); });
  $('#settingsBtn').addEventListener('click', () => setView('settings'));

  // 새로고침
  $('#refreshBtn').addEventListener('click', async () => {
    const btn = $('#refreshBtn');
    btn.classList.add('is-spinning');
    try { await loadFeed(true); render(); toast('최신 목록으로 불러왔어요'); }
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
      state.category = 'all'; state.malls = []; state.hot = false; state.cross = false; state.limit = PAGE;
      lsSet(LS.malls, state.malls);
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
    if (open) recordRecent(open.dataset.open); // 기본 동작(새 탭 원문 열기)은 그대로
  });

  // ↑/↓ 유리 버튼
  $('#scrollFab').addEventListener('click', () => {
    const fab = $('#scrollFab');
    const top = fab.dataset.dir === 'up' ? 0 : document.documentElement.scrollHeight;
    window.scrollTo({ top, behavior: 'smooth' });
  });

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { syncAllSegs(); onScroll(); if (feed) updateHeaderStats(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#mallSheet').hidden) closeMallSheet(); });
}

/* ───────────── 시작 ───────────── */

function boot() {
  // 저장된 설정 복원
  state.saved = lsGet(LS.saved, []);
  state.recent = lsGet(LS.recent, []);
  state.themePref = lsGet(LS.theme, 'system');
  state.sort = lsGet(LS.sort, 'score');
  state.malls = lsGet(LS.malls, []);
  if (!['score', 'popular', 'discount'].includes(state.sort)) state.sort = 'score';
  if (!Array.isArray(state.saved)) state.saved = [];
  if (!Array.isArray(state.recent)) state.recent = [];
  if (!Array.isArray(state.malls)) state.malls = [];
  applyTheme();
  syncChips();
  bindEvents();

  updateGuideLine();

  loadFeed()
    .then(() => { renderChips(); setView('rank'); onScroll(); })
    .catch(() => {
      $('#feed').innerHTML = `<div class="empty"><span class="empty-ico" aria-hidden="true">📡</span><strong>목록을 불러오지 못했어요</strong>잠시 뒤 다시 시도해 주세요.<div style="margin-top:14px"><button class="btn-primary" type="button" style="flex:none;padding:0 20px;height:44px" onclick="location.reload()">다시 불러오기</button></div></div>`;
      $('#statLine').textContent = '불러오기 실패';
    });
  setInterval(() => { if (feed) updateHeaderStats(); }, 60000);
}

boot();
