#!/usr/bin/env node
// 오늘의쇼핑(오쇼) — 22곳 통합 수집기 v1.4 (14곳 + v1.3.1 신규 7곳: EQL·GS샵·신세계라이브쇼핑·뉴발란스·코오롱몰·폴더·옥션 + 지그재그)
// Node 18+ 무의존성 · 순차 수집(요청 사이 1.2초 딜레이) · 사이트별 25초 타임아웃 · 1회 시도
// 사용법:
//   node collector/collect.mjs                    → 22곳 전부 수집 → app/data/feed.json
//   node collector/collect.mjs --only=musinsa,ssg → 일부 몰만 다시 수집(나머지는 직전 feed.json 유지)
//   node collector/collect.mjs --out=/tmp/x.json  → 출력 경로 변경
//   node collector/collect.mjs --dry             → 파일 쓰지 않고 콘솔 요약만

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { classify, visibleCategories } from './classify.mjs';
import { markCross, computeScores, dedupeProducts, isBundleName, attachRankDeltas, GUIDE, WEIGHTS } from './ranking.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUT = path.resolve(__dirname, '../app/data/feed.json');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const BASE_HEADERS = { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9' };
const DELAY_MS = 1200;
const TIMEOUT_MS = 25000;

/* ───────────── 공통 유틸 ───────────── */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* v1.6.3 — HTML 엔티티 디코딩 보강: named 기본 + `&#숫자;` · `&#xhex;` (옥션 `&#183;` → `·` 등).
   한 번만 디코드해 `&amp;lt;` 같은 이중 인코딩이 `<` 로 풀려 태그처럼 보이는 일을 막는다. */
export function decodeHtmlEntities(s) {
  return String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, ent) => {
    if (ent[0] === '#') {
      const hex = ent[1] === 'x' || ent[1] === 'X';
      const code = parseInt(hex ? ent.slice(2) : ent.slice(1), hex ? 16 : 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10FFFF) return m;
      try { return String.fromCodePoint(code); } catch { return m; }
    }
    switch (ent.toLowerCase()) {
      case 'nbsp': return ' ';
      case 'amp': return '&';
      case 'lt': return '<';
      case 'gt': return '>';
      case 'quot': return '"';
      case 'apos': return "'";
      case 'middot': return '·';
      case 'frasl': return '/';
      case 'hellip': return '…';
      case 'ndash': return '–';
      case 'mdash': return '—';
      default: return m;
    }
  });
}
const decodeEntities = decodeHtmlEntities;
const stripTags = (s) => decodeEntities(String(s || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const toNum = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = Number(String(v ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const intOrNull = (v) => {
  const n = toNum(v);
  return n > 0 ? Math.round(n) : null;
};
const floatOrNull = (v) => {
  const n = Number(String(v ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function extractNextData(html) {
  const m = String(html || '').match(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('__NEXT_DATA__ 없음');
  return JSON.parse(m[1]);
}

/** 깊이 우선으로 조건에 맞는 배열을 찾아 가장 큰 것 하나를 돌려준다 */
function findLargestArray(o, predicate) {
  let best = null;
  const walk = (v) => {
    if (Array.isArray(v)) {
      if (v.length && predicate(v) && (!best || v.length > best.length)) best = v;
      for (const x of v) walk(x);
    } else if (v && typeof v === 'object') {
      for (const k of Object.keys(v)) walk(v[k]);
    }
  };
  walk(o);
  return best;
}

/** nuxt devalue 평탄 배열 디코더 (하프클럽 __NUXT_DATA__) */
export function decodeDevalue(arr) {
  const memo = new Map();
  const hydrate = (i) => {
    if (memo.has(i)) return memo.get(i);
    const v = arr[i];
    if (typeof v === 'number') {
      if (v === -1 || v === -2) return undefined;
      if (v === -3) return NaN;
      if (v === -4) return Infinity;
      if (v === -5) return -Infinity;
      if (v === -6) return -0;
      return v;
    }
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) {
      if (typeof v[0] === 'string') {
        const t = v[0];
        if (['Reactive', 'ShallowReactive', 'Ref', 'ShallowRef', 'EmptyRef', 'VersionedRef'].includes(t)) return hydrate(v[1]);
        if (t === 'Set') { const s = new Set(); memo.set(i, s); for (let k = 1; k < v.length; k++) s.add(hydrate(v[k])); return s; }
        if (t === 'Map') { const mp = new Map(); memo.set(i, mp); for (let k = 1; k < v.length; k += 2) mp.set(hydrate(v[k]), hydrate(v[k + 1])); return mp; }
        if (t === 'Date') return new Date(arr[v[1]]);
        if (t === 'BigInt') return BigInt(arr[v[1]]);
        if (t === 'RegExp') return new RegExp(arr[v[1]], arr[v[2]]);
        if (t === 'NuxtError' || t === 'Error') return { __error: t, message: hydrate(v[1]) };
        return { __type: t, value: v.slice(1).map(hydrate) };
      }
      const out = [];
      memo.set(i, out);
      for (const x of v) out.push(hydrate(x));
      return out;
    }
    const o = {};
    memo.set(i, o);
    for (const k of Object.keys(v)) o[k] = hydrate(v[k]);
    return o;
  };
  return hydrate(0);
}

/* ───────────── 14곳 파서 ───────────── */
// 모든 파서는 "원본 응답 텍스트"를 받아 아래 모양의 배열을 돌려준다.
// { id, rank, brand, name, price, originalPrice, discountRate, image, url, reviewCount, rating, siteCategory }

/** 무신사 · 무신사 뷰티 — api.musinsa.com/api2/hm/web/v5/pans/ranking */
export function parseMusinsa(text) {
  const d = JSON.parse(text);
  const mods = d?.data?.modules || [];
  const out = [];
  const seen = new Set();
  let seq = 0;
  for (const m of mods) {
    if (m?.type !== 'MULTICOLUMN' || !Array.isArray(m.items)) continue;
    for (const it of m.items) {
      if (it?.type !== 'PRODUCT_COLUMN' || !it.id) continue;
      const id = String(it.id);
      if (seen.has(id)) continue;
      const info = it.info || {};
      const price = toNum(info.finalPrice);
      if (!info.productName || !(price > 0)) continue;
      seen.add(id);
      seq += 1;
      const p = it.impressionEventLog?.ga4?.payload || {};
      const rate = intOrNull(info.discountRatio) || 0;
      let original = intOrNull(p.original_price);
      if (!original && rate > 0 && price > 0) original = Math.round(price / (1 - rate / 100));
      out.push({
        id,
        rank: intOrNull(it.image?.rank) || seq,
        brand: info.brandName || '',
        name: info.productName,
        price,
        originalPrice: original && original > price ? original : null,
        discountRate: rate,
        image: it.image?.url || '',
        url: it.onClick?.url || `https://www.musinsa.com/products/${id}`,
        reviewCount: null,
        rating: null,
        siteCategory: null,
      });
    }
  }
  return out;
}

/** 29CM — recommend-api.29cm.co.kr/api/v4/best/items */
export function parse29cm(text) {
  const d = JSON.parse(text);
  const list = d?.data?.content || [];
  return list.map((it, i) => {
    const cat = (it.frontCategoryInfo || [])[0] || {};
    const price = toNum(it.lastSalePrice);
    return {
      id: String(it.itemNo),
      rank: i + 1,
      brand: it.frontBrandNameKor || it.frontBrandNameEng || '',
      name: it.itemName || '',
      price,
      originalPrice: toNum(it.consumerPrice) > price ? toNum(it.consumerPrice) : null,
      discountRate: intOrNull(it.lastSalePercent) || 0,
      image: it.imageUrl ? (String(it.imageUrl).startsWith('http') ? it.imageUrl : `https://img.29cm.co.kr${it.imageUrl}`) : '',
      url: `https://www.29cm.co.kr/products/${it.itemNo}`,
      reviewCount: intOrNull(it.reviewCount),
      rating: floatOrNull(it.reviewAveragePoint),
      siteCategory: [cat.category1Name, cat.category2Name].filter(Boolean).join(' '),
    };
  }).filter((x) => x.name && x.price > 0);
}

/** W컨셉 — POST gw-front.wconcept.co.kr/display/api/best/v1/product */
export function parseWconcept(text) {
  const d = JSON.parse(text);
  const list = d?.data?.content || [];
  return list.map((it, i) => {
    const price = toNum(it.finalPrice);
    return {
      id: String(it.itemCd),
      rank: i + 1,
      brand: it.brandNameKr || it.brandNameEn || '',
      name: String(it.itemName || '').trim(),
      price,
      originalPrice: toNum(it.customerPrice) > price ? toNum(it.customerPrice) : null,
      discountRate: intOrNull(it.finalDiscountRate) || 0,
      image: it.productImageUrl || '',
      url: it.landingUrl || `https://www.wconcept.co.kr/Product/${it.itemCd}`,
      reviewCount: intOrNull(it.reviewCnt),
      rating: floatOrNull(it.reviewScore),
      siteCategory: [it.categoryDepthName1, it.mediumName].filter(Boolean).join(' '),
    };
  }).filter((x) => x.name && x.price > 0);
}

/** 나이키 wall(productGroupings) → 공통 상품 배열 — HTML __NEXT_DATA__ 과 wall API JSON 이 같은 모양이다 */
function nikeRowsFromWall(wall) {
  const out = [];
  const seen = new Set();
  for (const g of wall?.productGroupings || []) {
    for (const p of g?.products || []) {
      if (!p?.productCode || seen.has(p.productCode)) continue;
      const price = toNum(p.prices?.currentPrice);
      if (!p.copy?.title || !(price > 0)) continue;
      seen.add(p.productCode);
      out.push({
        id: p.productCode,
        rank: out.length + 1,
        brand: '나이키',
        name: `${p.copy.title} ${p.copy.subTitle || ''}`.trim(),
        price,
        originalPrice: toNum(p.prices?.initialPrice) > price ? toNum(p.prices.initialPrice) : null,
        discountRate: intOrNull(p.prices?.discountPercentage) || 0,
        image: p.colorwayImages?.squarishURL || p.colorwayImages?.portraitURL || '',
        url: p.pdpUrl?.url || '',
        reviewCount: null,
        rating: null,
        siteCategory: p.productType === 'FOOTWEAR' ? '신발' : '의류',
      });
    }
  }
  return out;
}

/** 나이키 KR — /kr/w/best-sellers-76m50 __NEXT_DATA__ (1페이지 24건) */
export function parseNike(html) {
  const d = extractNextData(html);
  return nikeRowsFromWall(d?.props?.pageProps?.initialState?.Wall || {});
}

/** 나이키 KR wall API JSON — api.nike.com/discover/product_wall/v1/... (count=100 · pages.next 로 다음 페이지) */
export function parseNikeWall(text) {
  let d;
  try { d = JSON.parse(text); } catch { return []; }
  return nikeRowsFromWall(d);
}

/** ABC마트 — /display/ranking/list HTML 조각 */
export function parseAbcmart(html) {
  const blocks = String(html).split(/(?=<li class="col-list-item prod-item)/).slice(1);
  const out = [];
  for (const raw of blocks) {
    const b = raw.slice(0, raw.indexOf('</li>') > 0 ? raw.indexOf('</li>') : undefined);
    const idm = b.match(/data-product-no="(\d+)"/);
    // v1.5.2: 실시간 판매 랭킹(tabGbn=R&searchType=S)은 prod-name 과 prod-price 사이에 <span class="stock-disp-yn"></span> 이 끼고 가격에도 공백이 있다 → 둘 다 허용
    const namem = b.match(/<span class="prod-name">([\s\S]*?)<\/span>\s*(?:<span class="stock-disp-yn">[\s\S]*?<\/span>\s*)?<span class="prod-price">/);
    const pricem = b.match(/class="price-cost">\s*([\d,]+)\s*</);
    if (!idm || !namem || !pricem) continue;
    const name = stripTags(namem[1].replace(/<span class="badge-gender"[\s\S]*?<\/span>/, ' '));
    const price = toNum(pricem[1]);
    if (!name || !(price > 0)) continue;
    const norm = toNum((b.match(/class="price-normal-cost">\s*([\d,]+)\s*</) || [])[1]);
    const pct = intOrNull((b.match(/class="price-sale-percent">\s*\[?(\d+)%?\]?/) || [])[1]) || (norm > price ? Math.round((1 - price / norm) * 100) : 0);
    const img = (b.match(/<img src="([^"]+)"/) || [])[1] || '';
    const href = (b.match(/<a href="([^"]+)" class="prod-link"/) || [])[1] || `/product?prdtNo=${idm[1]}`;
    out.push({
      id: idm[1],
      rank: intOrNull((b.match(/<span class="ranking[^"]*">(\d+)</) || [])[1]) || out.length + 1,
      brand: stripTags((b.match(/<span class="prod-brand">([\s\S]*?)<\/span>/) || [])[1] || ''),
      name,
      price,
      originalPrice: norm > price ? norm : null,
      discountRate: pct,
      image: img,
      url: href.startsWith('http') ? href : `https://abcmart.a-rt.com${href}`,
      reviewCount: null,
      rating: null,
      siteCategory: '신발',
    });
  }
  return out;
}

/** SSF샵 — /ranking HTML (li.god-item) */
export function parseSsf(html) {
  const blocks = String(html).split(/(?=<li class="god-item")/).slice(1);
  const out = [];
  for (const raw of blocks) {
    const b = raw.slice(0, raw.indexOf('</li>') > 0 ? raw.indexOf('</li>') : undefined);
    const idm = b.match(/data-prdno="([^"]+)"/);
    const namem = b.match(/<span class="name">([\s\S]*?)<\/span>/);
    if (!idm || !namem) continue;
    const priceBlock = (b.match(/<span class="price">([\s\S]*?)<\/span>\s*<span class="color">/) || b.match(/<span class="price">([\s\S]*?)<\/span>\s*<span class="score">/) || [])[1] || '';
    if (!priceBlock) continue;
    const delHtml = (priceBlock.match(/<del>[\s\S]*?<\/del>/) || [''])[0];
    const emHtml = (priceBlock.match(/<em class="sale">[\s\S]*?<\/em>/) || [''])[0];
    const rest = priceBlock.replace(delHtml, ' ').replace(emHtml, ' ').replace(/<span class="wa_hidden">[\s\S]*?<\/span>/g, ' ');
    const price = toNum(stripTags(rest));
    const norm = toNum(stripTags(delHtml));
    if (!(price > 0)) continue;
    const pct = intOrNull(stripTags(emHtml)) || (norm > price ? Math.round((1 - price / norm) * 100) : 0);
    const href = ((b.match(/<a href="([^"]+)"/) || [])[1] || '').split('?')[0];
    out.push({
      id: idm[1],
      rank: intOrNull((b.match(/<span class="order">(\d+)</) || [])[1]) || out.length + 1,
      brand: stripTags((b.match(/<span class="brand">([\s\S]*?)<\/span>/) || [])[1] || ''),
      name: stripTags(namem[1]),
      price,
      originalPrice: norm > price ? norm : null,
      discountRate: pct,
      image: (b.match(/<img src="([^"]+)"/) || [])[1] || '',
      url: href ? (href.startsWith('http') ? href : `https://www.ssfshop.com${href}`) : '',
      reviewCount: intOrNull(stripTags((b.match(/<span class="review">[^<]*<em>([\d,]+)<\/em>/) || [])[1] || '')),
      rating: floatOrNull((b.match(/class="point">[\s\S]*?<em>([\d.]+)<\/em>/) || [])[1]),
      siteCategory: null,
    });
  }
  return out;
}

/** SSG닷컴 — /page/pc/ranking.ssg __NEXT_DATA__ */
export function parseSsg(html) {
  const d = extractNextData(html);
  const queries = d?.props?.pageProps?.dehydratedState?.queries || [];
  const stateData = queries.map((q) => q?.state?.data).filter(Boolean);
  let list = null;
  for (const sd of stateData) {
    const found = findLargestArray(sd, (arr) => arr[0] && typeof arr[0] === 'object' && 'itemId' in arr[0] && 'itemName' in arr[0]);
    if (found && (!list || found.length > list.length)) list = found;
  }
  if (!list) return [];
  return list.map((it, i) => {
    const pi = it.priceInfo || {};
    const price = toNum(pi.rawPrimaryPrice) || toNum(pi.primaryPrice);
    const orig = toNum(pi.strikeOutPrice);
    const rate = intOrNull(pi.discountRate) || (orig > price ? Math.round((1 - price / orig) * 100) : 0);
    return {
      id: String(it.itemId),
      rank: intOrNull(it.rankIndex) || i + 1,
      brand: it.brandName || '',
      name: it.itemName || '',
      price,
      originalPrice: orig > price ? orig : null,
      discountRate: rate,
      image: it.itemImgUrl || '',
      url: it.itemUrl || it.itemDetailLink || '',
      reviewCount: intOrNull(it.reviewCount),
      rating: floatOrNull(it.reviewScore),
      siteCategory: null,
    };
  }).filter((x) => x.name && x.price > 0);
}

/** 컬리 — api.kurly.com .../market-best-logic/products */
export function parseKurly(text) {
  const d = JSON.parse(text);
  const list = Array.isArray(d?.data) ? d.data : d?.data?.products || d?.data?.list || [];
  return list.map((it, i) => {
    const price = toNum(it.discounted_price) || toNum(it.sales_price);
    const orig = toNum(it.sales_price);
    const rc = String(it.review_count ?? '').replace(/[^0-9]/g, '');
    return {
      id: String(it.no),
      rank: intOrNull(it.ranking_number) || i + 1,
      brand: it.brand_name || '',
      name: it.name || '',
      price,
      originalPrice: orig > price ? orig : null,
      discountRate: intOrNull(it.discount_rate) || (orig > price ? Math.round((1 - price / orig) * 100) : 0),
      image: it.list_image_url || it.product_vertical_medium_url || '',
      url: `https://www.kurly.com/goods/${it.no}`,
      reviewCount: rc ? parseInt(rc, 10) : null,
      rating: null,
      siteCategory: null,
    };
  }).filter((x) => x.name && x.price > 0);
}

/** 다이소몰 — /ssn/search/GoodsBestSale */
export function parseDaiso(text) {
  const d = JSON.parse(text);
  const docs = d?.resultSet?.result?.[0]?.resultDocuments || [];
  return docs.map((it, i) => {
    const price = toNum(it.pdPrc);
    const sub = String(it.GROUP_SMALL_CTGR || '').split('>').pop() || '';
    return {
      id: String(it.pdNo),
      rank: intOrNull(it.NOW_RANK) || i + 1,
      brand: it.brndNm || '',
      name: it.pdNm || '',
      price,
      originalPrice: null,
      discountRate: 0,
      image: it.pdImgUrl ? (String(it.pdImgUrl).startsWith('http') ? it.pdImgUrl : `https://cdn.daisomall.co.kr${it.pdImgUrl}`) : '',
      url: `https://www.daisomall.co.kr/pd/pdr/SCR_PDR_0001?pdNo=${it.pdNo}`,
      reviewCount: intOrNull(it.revwCnt),
      rating: floatOrNull(it.avgStscVal),
      siteCategory: sub.trim(),
    };
  }).filter((x) => x.name && x.price > 0);
}

/** 현대Hmall 이미지 주소 규칙: 10자리 상품코드 → static/{p3[1]}/{p3[0]}/{p2}/{p1}/{코드}_{n}.jpg */
export function hmallImageUrl(slitmCd, imgNm = '') {
  const code = String(slitmCd);
  let name = imgNm || `${code}_0.jpg`;
  if (/^\d+$/.test(code) && code.length === 10) {
    const p1 = code.slice(2, 4), p2 = code.slice(4, 6), p3 = code.slice(6, 8);
    return `https://image.hmall.com/static/${p3[1]}/${p3[0]}/${p2}/${p1}/${name}`;
  }
  return `https://image.hmall.com/static/${name}`;
}

/** 현대Hmall — /md/dpa/searchSectItem?sectId=2838312 __NEXT_DATA__ (bestRealList + bestCartItemList) */
export function parseHmall(html) {
  const d = extractNextData(html);
  const bi = d?.props?.pageProps?.res?.bestInfo || {};
  const list = [...(bi.bestRealList || []), ...(bi.bestCartItemList || [])];
  const out = [];
  const seen = new Set();
  for (const it of list) {
    if (!it?.slitmCd || seen.has(it.slitmCd)) continue;
    const price = toNum(it.sellPrc);
    if (!it.slitmNm || !(price > 0)) continue;
    seen.add(it.slitmCd);
    out.push({
      id: String(it.slitmCd),
      rank: intOrNull(it.qryRank) || out.length + 1,
      brand: it.brndNm || '',
      name: it.slitmNm,
      price,
      originalPrice: null,
      discountRate: 0,
      image: hmallImageUrl(it.slitmCd, it.itemBaseImgNm || it.orglImgNm || ''),
      url: `https://www.hmall.com/md/pda/itemPtc?slitmCd=${it.slitmCd}`,
      reviewCount: intOrNull(it.itemEvalCnt),
      rating: floatOrNull(it.itemEvalEvgScrg),
      siteCategory: null,
    });
  }
  return out;
}

/** CJ온스타일 — display-frontapi.cjonstyle.com/rank/list */
export function parseCjonstyle(text) {
  const d = JSON.parse(text);
  const list = d?.result?.rankList || d?.data?.rankList || [];
  return list.map((r, i) => {
    const b = r?.itemInfo?.itemBaseInfo || {};
    const rv = r?.itemInfo?.itemReviewInfo || {};
    const price = toNum(b.salePrice ?? b.custSalePrice);
    const hp = toNum(b.hpSalePrice);
    const rate = hp > price ? Math.round((1 - price / hp) * 100) : intOrNull(b.discountRate) || 0;
    const img = (b.imgUrlList || [])[0] || '';
    return {
      id: String(b.itemCd),
      rank: intOrNull(r.rank) || i + 1,
      brand: b.repBrandNm || '',
      name: b.displayItemName || b.itemNm || '',
      price,
      originalPrice: hp > price ? hp : null,
      discountRate: rate,
      image: img ? (img.startsWith('//') ? `https:${img}` : img) : '',
      url: b.itemLink || `https://display.cjonstyle.com/p/item/${b.itemCd}`,
      reviewCount: intOrNull(rv.count),
      rating: floatOrNull(rv.score),
      siteCategory: '여성패션',
    };
  }).filter((x) => x.name && x.price > 0);
}

/** 화해 — rankingDetails 1건 → 피드 원본 상품 */
function hwahaeItem(x, i) {
  const p = x.product || {};
  const g = x.goods;
  const price = g ? toNum(g.price) : toNum(p.price);
  const rate = g ? intOrNull(g.discount_rate) || 0 : 0;
  const original = g && rate > 0 ? Math.round(price / (1 - rate / 100)) : null;
  return {
    id: String(p.id),
    rank: i + 1,
    brand: x.brand?.name || '',
    name: p.name || '',
    price,
    originalPrice: original && original > price ? original : null,
    discountRate: rate,
    image: (g && g.image_url) || p.image_url || '',
    url: g ? `https://www.hwahae.co.kr/goods/${g.id}` : `https://www.hwahae.co.kr/products/${p.id}`,
    reviewCount: intOrNull(p.review_count),
    rating: floatOrNull(p.review_rating),
    siteCategory: '뷰티',
  };
}
function mapHwahaeDetails(det) {
  return (det || []).map(hwahaeItem).filter((x) => x.name && x.price > 0);
}

/** 화해 — /rankings __NEXT_DATA__ (rankingProducts.data.details) */
export function parseHwahae(html) {
  const d = extractNextData(html);
  const det = d?.props?.pageProps?.rankingProducts?.data?.details || [];
  return mapHwahaeDetails(det);
}

/** 화해 — gateway.hwahae.co.kr/v14/rankings/{id}/details?page=1&page_size=50 (v1.5.1 · 20 → 50건) */
export function parseHwahaeRanking(text) {
  const d = JSON.parse(text);
  const det = d?.data?.details || d?.data?.data?.details || [];
  return mapHwahaeDetails(det);
}

/** 하프클럽 — /best → /best/product?interval=24 __NUXT_DATA__ (devalue) */
export function parseHalfclub(html) {
  const m = String(html).match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('__NUXT_DATA__ 없음');
  const root = decodeDevalue(JSON.parse(m[1]));
  const list = root?.pinia?.meta?.bestProductData?.data || [];
  return list.map((it, i) => {
    const sel = toNum(it.selPrc);
    const dc = toNum(it.dcPrcPc);
    const norm = toNum(it.normPrc);
    const price = dc > 0 && dc <= sel ? dc : sel;
    const original = norm > price ? norm : null;
    const rate = original ? Math.round((1 - price / original) * 100) : 0;
    const img = it.prdImg ? `https://cdn2.halfclub.com/${String(it.prdImg).replace(/^\/+/, '')}` : '';
    return {
      id: String(it.prdNo),
      rank: i + 1,
      brand: it.brandNm || '',
      name: it.prdNm || '',
      price,
      originalPrice: original,
      discountRate: rate,
      image: img,
      url: String(it.appPrdDtlUrl || `https://m.halfclub.com/product/${it.prdNo}`).replace(/^http:/, 'https:'),
      reviewCount: typeof it.reviewQty === 'number' ? it.reviewQty : null,
      rating: typeof it.reviewStar === 'number' && it.reviewStar > 0 ? it.reviewStar : null,
      siteCategory: [it.dpCtgrNm1, it.dpCtgrNm2].filter(Boolean).join(' '),
    };
  }).filter((x) => x.name && x.price > 0);
}

/* ───────────── v1.3.1 신규 7곳 파서 ───────────── */

/** 응답 본문 디코드 — 옥션(ks_c_5601-1987)처럼 EUC-KR 로 오는 HTML 을 UTF-8 로 잘못 읽지 않게 */
export function decodeBody(bytes, contentType = '') {
  const cs = String(contentType || '').toLowerCase();
  if (/euc-kr|ks_c_5601|cp949|ms949/.test(cs)) return new TextDecoder('euc-kr').decode(bytes);
  return new TextDecoder('utf-8').decode(bytes);
}

/** EQL(한섬) — /display/snbList HTML (a.link_wrap.go-product-detail · 30건) */
export function parseEql(html) {
  const src = String(html);
  const re = /<a\s+href="(\/product\/[^"]+\/detail)"\s+class="link_wrap go-product-detail"([\s\S]*?)>/g;
  const out = [];
  let m;
  while ((m = re.exec(src))) {
    const open = m[0];
    const godNo = (open.match(/godNo="([^"]+)"/) || [])[1];
    if (!godNo) continue;
    const end = src.indexOf('</a>', re.lastIndex);
    const block = src.slice(re.lastIndex, end < 0 ? undefined : end);
    const clean = block.replace(/<!--[\s\S]*?-->/g, ' ');
    const price = toNum((clean.match(/<span class="current">([\s\S]*?)<\/span>/) || [])[1] || '');
    if (!(price > 0)) continue;
    const name = decodeEntities((open.match(/godNm="([^"]+)"/) || [])[1] || '').replace(/\s+/g, ' ').trim();
    if (!name) continue;
    const norm = toNum((clean.match(/<del class="normal">([\s\S]*?)<\/del>/) || [])[1] || '');
    const pct = intOrNull((clean.match(/<span class="discount">([\s\S]*?)<\/span>/) || [])[1] || '') || (norm > price ? Math.round((1 - price / norm) * 100) : 0);
    const imgRaw = (block.match(/<img[^>]+src="([^"]+)"/) || [])[1] || '';
    const brand = decodeEntities((open.match(/brndNm="([^"]+)"/) || [])[1] || (block.match(/<span class="brand">([\s\S]*?)<\/span>/) || [])[1] || '').trim();
    out.push({
      id: godNo,
      rank: out.length + 1,
      brand,
      name,
      price,
      originalPrice: norm > price ? norm : null,
      discountRate: pct,
      image: imgRaw.startsWith('//') ? `https:${imgRaw}` : imgRaw,
      url: `https://www.eqlstore.com/product/${godNo}/detail`,
      reviewCount: null,
      rating: null,
      siteCategory: null,
    });
  }
  return out;
}

/** GS샵 — with.gsshop.com/main/V2/ranking HTML 조각 (article.prd-item · 최대 200건) */
export function parseGsshop(html) {
  const blocks = String(html).split(/(?=<article class="prd-item)/).slice(1);
  const out = [];
  for (const raw of blocks) {
    const end = raw.indexOf('</article>');
    const b = end >= 0 ? raw.slice(0, end) : raw;
    const id = (b.match(/data-prdcd="(\d+)"/) || [])[1];
    const nameM = b.match(/<span class="prd-name">([\s\S]*?)<\/span>/);
    const priceM = b.match(/<span class="set-price">[\s\S]*?<strong>([\d,]+)<\/strong>/);
    if (!id || !nameM || !priceM) continue;
    const name = stripTags(nameM[1]);
    const price = toNum(priceM[1]);
    if (!name || !(price > 0)) continue;
    const normRaw = (b.match(/<del class="o-price">([\s\S]*?)<\/del>/) || [])[1] || '';
    const norm = toNum(stripTags(normRaw));
    const pct = intOrNull((b.match(/<span class="price-discount">[\s\S]*?<strong>(\d+)<\/strong>/) || [])[1] || '') || (norm > price ? Math.round((1 - price / norm) * 100) : 0);
    const rank = intOrNull((b.match(/aria-label="Best (\d+)"/) || [])[1]) || intOrNull((b.match(/[?&]rank=(\d+)/) || [])[1]) || out.length + 1;
    out.push({
      id,
      rank,
      brand: stripTags((b.match(/<em class="brand-name">([\s\S]*?)<\/em>/) || [])[1] || ''),
      name,
      price,
      originalPrice: norm > price ? norm : null,
      discountRate: pct,
      image: (b.match(/<img src="([^"]+)"/) || [])[1] || '',
      url: `https://with.gsshop.com/prd/prd.gs?prdid=${id}&rank=${rank}`,
      reviewCount: intOrNull((b.match(/<span class="user-comment">[\s\S]*?\(([\d,]+)건\)/) || [])[1] || ''),
      rating: floatOrNull((b.match(/<span class="user-eval">[\s\S]*?<strong>([\d.]+)점<\/strong>/) || [])[1]),
      siteCategory: null,
    });
  }
  return out;
}

/** 신세계라이브쇼핑 — m.shinsegaetvshopping.com/category/ranking HTML (.rank_num 1~30) */
export function parseShinsegae(html) {
  const src = String(html);
  const re = /goPage\('\/display\/detail\/(\d+)'\s*,\s*this\);?"[^>]*>\s*<span class="rank_num">(\d+)<\/span>/g;
  const out = [];
  let m;
  while ((m = re.exec(src))) {
    const id = m[1];
    const rank = intOrNull(m[2]) || out.length + 1;
    const end = src.indexOf('</a>', re.lastIndex);
    const b = src.slice(re.lastIndex, end < 0 ? undefined : end);
    const name = stripTags((b.match(/<span class="goods__name-item">([\s\S]*?)<\/span>/) || [])[1] || '');
    const price = toNum((b.match(/<p class="goods__price-sale"><span>([\d,]+)<\/span>/) || [])[1] || '');
    if (!name || !(price > 0)) continue;
    const norm = toNum((b.match(/<p class="goods__price-origin"><span>([\d,]+)<\/span>/) || [])[1] || '');
    const pct = intOrNull((b.match(/<p class="goods__price-discount"><span>(\d+)<\/span>/) || [])[1] || '') || (norm > price ? Math.round((1 - price / norm) * 100) : 0);
    out.push({
      id,
      rank,
      brand: stripTags((b.match(/<strong class="goods__name-brand">([\s\S]*?)<\/strong>/) || [])[1] || ''),
      name,
      price,
      originalPrice: norm > price ? norm : null,
      discountRate: pct,
      image: (b.match(/<img src="([^"]+)"/) || [])[1] || '',
      url: `https://m.shinsegaetvshopping.com/display/detail/${id}`,
      reviewCount: null,
      rating: null,
      siteCategory: null,
    });
  }
  return out;
}

/** 뉴발란스 KR — /product/featuredList.action HTML (div.pro_area · 28건) */
export function parseNbkorea(html) {
  const blocks = String(html).split(/(?=<li[^>]*>\s*<div class="pro_area)/).slice(1);
  const out = [];
  for (const raw of blocks) {
    const styleM = raw.match(/data-style="([^"]+)"/);
    const nameM = raw.match(/<p class="prdName_name">([\s\S]*?)<\/p>/);
    const priceM = raw.match(/<div class="reduced_price">[\s\S]*?<p>([\d,]+)/);
    if (!styleM || !nameM || !priceM) continue;
    const name = stripTags(nameM[1]);
    const price = toNum(priceM[1]);
    if (!name || !(price > 0)) continue;
    const color = (raw.match(/data-color="([^"]+)"/) || [])[1] || '';
    const cIdx = (raw.match(/data-cIdx="([^"]+)"/) || [])[1] || '1385';
    const norm = toNum((raw.match(/<del>([\d,]+)<span>원<\/span><\/del>/) || [])[1] || '');
    const pct = intOrNull((raw.match(/<p class="c_red">(\d+)%<\/p>/) || [])[1] || '') || (norm > price ? Math.round((1 - price / norm) * 100) : 0);
    const imgRaw = (raw.match(/data-src="([^"]+)"/) || raw.match(/data-base-img="([^"]+)"/) || [])[1] || '';
    out.push({
      id: color ? `${styleM[1]}-${color}` : styleM[1],
      rank: out.length + 1,
      brand: '뉴발란스',
      name,
      price,
      originalPrice: norm > price ? norm : null,
      discountRate: pct,
      image: imgRaw.startsWith('//') ? `https:${imgRaw}` : imgRaw,
      url: `https://www.nbkorea.com/product/productDetail.action?styleCode=${styleM[1]}&colCode=${encodeURIComponent(color)}&cIdx=${encodeURIComponent(cIdx)}`,
      reviewCount: null,
      rating: null,
      siteCategory: null,
    });
  }
  return out;
}

/** 문자열 pos 의 '{' 부터 짝이 맞는 JSON 객체 문자열을 잘라낸다 */
function extractJsonObject(src, pos) {
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = pos; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth += 1;
    else if (c === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(pos, i + 1);
    }
  }
  return null;
}

/** 코오롱몰 bestItems 결과 1건 → 공통 상품 모양 (HTML RSC 파서 · GraphQL 파서가 함께 쓴다) */
function kolonmallRow(it, i) {
  const pr = it?.price || {};
  const price = toNum(pr.price);
  const norm = toNum(pr.wishPrice);
  return {
    id: String(it.code),
    rank: i + 1,
    brand: it.supplierBrandName || '',
    name: it.name || '',
    price,
    originalPrice: norm > price ? norm : null,
    discountRate: intOrNull(pr.discountRate) || (norm > price ? Math.round((1 - price / norm) * 100) : 0),
    image: it.representationImage || '',
    url: `https://www.kolonmall.com/Product/${it.code}`,
    reviewCount: null,
    rating: null,
    siteCategory: [it.stdCategoryLevel1, it.stdCategoryLevel2, it.stdCategoryLevel3].filter(Boolean).join(' ') || null,
  };
}

/** 코오롱몰 — /View/Best Next.js RSC flight 안 "bestItems":{...results[]} (100건) */
export function parseKolonmall(html) {
  const src = String(html);
  const re = /"bestItems":\{/g;
  let m;
  let best = null;
  while ((m = re.exec(src))) {
    const pos = m.index + m[0].length - 1; // '{'
    const json = extractJsonObject(src, pos);
    if (!json) continue;
    try {
      const obj = JSON.parse(json);
      if (Array.isArray(obj?.results) && obj.results.length) { best = obj; break; }
    } catch { /* 다음 블록 시도 */ }
  }
  if (!best) return [];
  return best.results.map(kolonmallRow).filter((x) => x.id && x.name && x.price > 0);
}

/** 폴더 — /shop/shopbrand.html HTML (li.item_list · 페이지당 20건 · 8페이지까지 160건) */
export const FOLDERSTYLE_MAX_PAGES = 8;
export const FOLDERSTYLE_PAGE_SIZE = 20;
export const folderstylePageUrl = (page) => `https://www.folderstyle.com/shop/shopbrand.html?type=Y&xcode=013&mcode=001&sort=regdate&page=${page}`;
/* v1.7.4 — 간헐 `fetch failed`(페이지 요청 하나가 연결 끊김으로 reject) 대응:
 *  · 페이지 요청 하나가 실패하면 1.2초 뒤 그 페이지를 딱 1회 다시 요청한다(재시도).
 *  · 1페이지가 두 번 다 실패하면 사이트 실패로 던지고(직전 목록 유지), 2페이지 이후가 두 번 다 실패하면
 *    이미 받은 앞 페이지 목록으로 마무리한다(다른 몰 로더와 같은 방식 · 전체 실패로 만들지 않음). */
export async function loadFolderstyle({ getTextFn = getText, sleepFn = sleep } = {}) {
  const cap = capForSite('folderstyle');
  const out = [];
  for (let page = 1; page <= FOLDERSTYLE_MAX_PAGES; page++) {
    if (page > 1) await sleepFn(DELAY_MS);
    let r = null;
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        r = await getTextFn(folderstylePageUrl(page), { Accept: 'text/html' });
        lastErr = null;
        break;
      } catch (e) {
        lastErr = e;
        if (attempt === 0) await sleepFn(DELAY_MS);
      }
    }
    if (!r) {
      if (page === 1) throw lastErr || new Error('fetch failed');
      break;
    }
    if (r.status !== 200) {
      if (page === 1) throw new Error(`HTTP ${r.status}`);
      break;
    }
    const items = parseFolderstyle(r.text);
    if (!items.length) {
      if (page === 1) throw new Error('파싱 결과 0건');
      break;
    }
    const offset = out.length;
    for (let i = 0; i < items.length; i++) out.push({ ...items[i], rank: offset + i + 1 });
    if (out.length >= cap || items.length < FOLDERSTYLE_PAGE_SIZE) break;
  }
  return out.slice(0, cap);
}

export function parseFolderstyle(html) {
  const blocks = String(html).split(/(?=<li class="item_list)/).slice(1);
  const out = [];
  for (const raw of blocks) {
    const end = raw.indexOf('</li>');
    const b = end >= 0 ? raw.slice(0, end) : raw;
    const id = (b.match(/[?&]branduid=(\d+)/) || b.match(/data-uid="(\d+)"/) || [])[1];
    const nameM = b.match(/<p class="prdname">([\s\S]*?)<\/p>/);
    const priceM = b.match(/<span class="price">([\d,]+)원<\/span>/);
    if (!id || !nameM || !priceM) continue;
    const name = stripTags(nameM[1]);
    const price = toNum(priceM[1]);
    if (!name || !(price > 0)) continue;
    const norm = toNum((b.match(/<strike>([\d,]+)원<\/strike>/) || [])[1] || '');
    const pct = intOrNull((b.match(/<span class="percent">\[?(\d+)%?\]?<\/span>/) || [])[1] || '') || (norm > price ? Math.round((1 - price / norm) * 100) : 0);
    const imgRaw = (b.match(/<img[^>]*class="MS_prod_img_m"[^>]*src="([^"]+)"/) || b.match(/<img[^>]*src="([^"]+)"/) || [])[1] || '';
    const image = imgRaw.startsWith('//') ? `https:${imgRaw}` : (imgRaw.startsWith('/') ? `https://www.folderstyle.com${imgRaw}` : imgRaw);
    out.push({
      id,
      rank: intOrNull((b.match(/data-index="(\d+)"/) || [])[1]) || out.length + 1,
      brand: '',
      name,
      price,
      originalPrice: norm > price ? norm : null,
      discountRate: pct,
      image,
      url: `https://www.folderstyle.com/shop/shopdetail.html?branduid=${id}`,
      reviewCount: null,
      rating: null,
      siteCategory: '신발', // 폴더 랭킹(xcode=013&mcode=001)은 신발 랭킹 — '나이키 코트 비전 로우' 같은 신발이 아우터로 새지 않게
    });
  }
  return out;
}

/** 옥션 — corners.auction.co.kr/corner/categorybest.aspx HTML (EUC-KR 디코드 후 · li.box_best-item-wrap 200건) */
export function parseAuction(html) {
  const blocks = String(html).split(/(?=<li class="[^"]*box_best-item-wrap)/).slice(1);
  const out = [];
  for (const raw of blocks) {
    const end = raw.indexOf('</li>');
    const b = end >= 0 ? raw.slice(0, end) : raw;
    const rank = intOrNull((b.match(/<div class="rank">(\d+)<\/div>/) || [])[1]);
    const id = (b.match(/data-id="([^"]+)"/) || [])[1];
    const titleM = b.match(/<h4 class="text__item-title"><a[^>]*>([\s\S]*?)<\/a>/);
    const price = toNum((b.match(/<strong class="text__normal-price">([\d,]+)<\/strong>/) || [])[1] || '');
    if (!rank || !id || !titleM || !(price > 0)) continue;
    const name = stripTags(titleM[1]);
    if (!name) continue;
    const norm = toNum(stripTags((b.match(/<del class="text__original-price">([\s\S]*?)<\/del>/) || [])[1] || ''));
    const pct = intOrNull((b.match(/<span class="text__discount-title">(\d+)%<\/span>/) || [])[1] || '') || (norm > price ? Math.round((1 - price / norm) * 100) : 0);
    const imgRaw = (b.match(/<img[^>]*\bsrc="([^"]+)"/) || [])[1] || '';
    out.push({
      id,
      rank,
      brand: '',
      name,
      price,
      originalPrice: norm > price ? norm : null,
      discountRate: pct,
      image: imgRaw.startsWith('//') ? `https:${imgRaw}` : imgRaw,
      url: `https://itempage3.auction.co.kr/detailview.aspx?ItemNo=${id}`,
      reviewCount: null,
      rating: null,
      siteCategory: null,
    });
  }
  return out;
}

/* ───────────── v1.4 신규 1곳: 지그재그 (한국 IP 전용 · Next.js 페이지 안 CnvProductCard JSON) ───────────── */

const pickFirst = (...vals) => {
  for (const v of vals) if (v !== undefined && v !== null && v !== '') return v;
  return null;
};

/**
 * 지그재그 — https://zigzag.kr/categories/-1 (2026-12-26 실측 211,819B+ · __NEXT_DATA__ 안 apolloState)
 *   "product_id":"171834823",
 *   "product":{"title":"…","image":{"normal":"https://cf.product-image.s.zigzag.kr/…","dark":null,"size":{"width":400,"height":400,"ratio":null}},"color_option_list":null},
 *   "price":{"__typename":"CnvProductCardPrice","final_price":19430,"final_price_discount_rate":35,"max_price":29900,"final_price_suffix":""},
 *   "review":{"__typename":"CnvProductCardReview","count":"3,559","score":4.9},
 *   "badge":{…}, "shop":{"name":"스파오"} …
 * 같은 JSON 이 Next.js RSC flight 처럼 \" 로 이스케이프돼 있어도 파싱한다.
 * CloudFront 가 HTTP 200 · 0B 만 돌려주면(해외 IP 등) 빈 문자열 → [] (수집기가 건너뛰고 직전 목록 유지).
 */
export function parseZigzag(text) {
  const src = String(text || '');
  if (src.length < 200) return [];
  let items = extractZigzagCards(src);
  if (!items.length && src.includes('\\"')) items = extractZigzagCards(src.replace(/\\"/g, '"'));
  return items;
}

/** 파싱 결과가 0건일 때 원인을 좁히는 진단 카운트 (수집 로그·오류 메시지용) */
export function zigzagDiagnostics(text) {
  const s = String(text || '');
  const count = (re) => (s.match(re) || []).length;
  return {
    bytes: Number(Buffer.byteLength(s, 'utf8')),
    cardPrice: count(/CnvProductCardPrice/g),
    finalPrice: count(/"final_price"\s*:/g),
    productId: count(/"product_id"\s*:/g),
    escaped: /\\"(?:final_price|CnvProductCardPrice)\\"/.test(s),
  };
}

/** JSON 문자열 → 지그재그 상품 카드 필드 (CnvProductCard · 다른 모양이면 이름이 비슷한 필드로 폴백) */
function zigzagItemFromObject(o) {
  if (!o || typeof o !== 'object') return null;
  const c = (o.product_card && typeof o.product_card === 'object') ? o.product_card : o;
  const prod = (c.product && typeof c.product === 'object') ? c.product : {};
  const priceObj = (c.price && typeof c.price === 'object') ? c.price : {};
  const reviewObj = (c.review && typeof c.review === 'object') ? c.review : {};
  const shopObj = (c.shop && typeof c.shop === 'object') ? c.shop : {};
  const imgObj = (prod.image && typeof prod.image === 'object') ? prod.image : null;
  const badgeBrand = c.badge && Array.isArray(c.badge.brand_name_badge_list)
    ? (c.badge.brand_name_badge_list[0]?.text?.text ?? null) : null;

  const id = pickFirst(c.product_id, c.catalog_product_id, c.productId, c.catalogProductId, prod.product_id, prod.id, c.id);
  const name = pickFirst(prod.title, c.title, c.name, c.product_name, c.productName, prod.name);
  const price = toNum(pickFirst(
    priceObj.final_price, priceObj.finalPrice, priceObj.sale_price, priceObj.salePrice, priceObj.price,
    c.final_price, c.sale_price, c.display_price, typeof c.price === 'number' ? c.price : null,
  ));
  if (id === null || !name || !(price > 0)) return null;
  const orig = toNum(pickFirst(
    priceObj.max_price, priceObj.maxPrice, priceObj.original_price, priceObj.origin_price, priceObj.consumer_price,
    c.max_price, c.original_price, c.consumer_price,
  ));
  const rate = pickFirst(priceObj.final_price_discount_rate, priceObj.discount_rate, priceObj.discountRate,
    c.final_price_discount_rate, c.discount_rate, c.discountRate);
  const image = pickFirst(
    imgObj?.normal, imgObj?.dark,
    typeof prod.image === 'string' ? prod.image : null,
    typeof c.image === 'string' ? c.image : null,
    c.image?.normal, c.image?.dark,
    c.image_url, c.imageUrl, c.thumbnail_url,
  );
  const reviewCountRaw = pickFirst(reviewObj.count, c.review_count, c.reviewCount);
  const scoreRaw = pickFirst(reviewObj.score, c.review_score, c.reviewScore, c.rating);
  const urlRaw = pickFirst(c.product_url, c.productUrl, c.url, prod.url, c.landing_url);
  let imageStr = String(image || '').trim();
  if (imageStr.startsWith('//')) imageStr = `https:${imageStr}`;
  const urlStr = typeof urlRaw === 'string' && /^https?:\/\//.test(urlRaw) ? urlRaw : `https://zigzag.kr/catalog/products/${id}`;
  return {
    id: String(id),
    name: decodeEntities(String(name)),
    brand: String(pickFirst(shopObj.name, c.shop_name, c.shopName, c.brand?.name, c.brand_name, c.brandName, prod.shop_name, badgeBrand) || '').trim(),
    price,
    originalPrice: orig,
    discountRate: rate,
    image: imageStr,
    url: urlStr,
    reviewCount: reviewCountRaw === null || reviewCountRaw === undefined ? null : intOrNull(String(reviewCountRaw)),
    rating: scoreRaw === null || scoreRaw === undefined ? null : floatOrNull(scoreRaw),
  };
}

/** final_price 위치에서 가까운 '{' 부터 바깥으로 넓히며 이 상품 카드의 JSON 객체를 찾아 파싱한다 */
function zigzagCardAt(s, anchor) {
  const pidKey = s.lastIndexOf('"product_id"', anchor);
  const from = pidKey >= 0 && anchor - pidKey <= 20000 ? pidKey : anchor;
  let start = s.lastIndexOf('{', from);
  for (let tries = 0; tries < 8 && start >= 0 && from - start <= 20000; tries++) {
    const json = extractJsonObject(s, start);
    if (json && anchor <= start + json.length) { // anchor 를 품은 객체만 (앞 카드 객체 오인 방지)
      try {
        const item = zigzagItemFromObject(JSON.parse(json));
        if (item) return item;
      } catch { /* 다음 후보 */ }
    }
    start = s.lastIndexOf('{', start - 1);
  }
  return null;
}

/** JSON 경계가 깨져 구조 파싱이 안 될 때 — final_price 주변 글자에서 필드를 정규식으로 건진다 */
function zigzagCardFromWindow(s, anchor) {
  const before = s.slice(Math.max(0, anchor - 20000), anchor);
  const after = s.slice(anchor, Math.min(s.length, anchor + 5000));
  const idm = [...before.matchAll(/"product_id"\s*:\s*"?([A-Za-z0-9_-]+)"?/g)].pop();
  if (!idm) return null;
  const tm = [...before.matchAll(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/g)].pop();
  let name = '';
  if (tm) { try { name = JSON.parse(`"${tm[1]}"`); } catch { name = tm[1]; } }
  if (!name) return null;
  const head = s.slice(anchor, anchor + 240);
  const pm = head.match(/^"final_price"\s*:\s*(\d+)/);
  const price = pm ? Number(pm[1]) : 0;
  if (!(price > 0)) return null;
  const dm = head.match(/"final_price_discount_rate"\s*:\s*(\d+)/);
  const mm = head.match(/"max_price"\s*:\s*(\d+)/);
  const normals = [...before.matchAll(/"normal"\s*:\s*"([^"]+)"/g)];
  const image = normals.length ? normals[normals.length - 1][1] : '';
  const shopM = after.match(/"shop"\s*:\s*\{[^{}]*?"name"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  let brand = '';
  if (shopM) { try { brand = JSON.parse(`"${shopM[1]}"`); } catch { brand = shopM[1]; } }
  const rvM = after.match(/"review"\s*:\s*(\{[^{}]*\})/);
  let reviewCount = null;
  let rating = null;
  if (rvM) {
    try {
      const rv = JSON.parse(rvM[1]);
      reviewCount = intOrNull(String(rv.count ?? ''));
      rating = floatOrNull(rv.score);
    } catch { /* 리뷰 없음 */ }
  }
  return {
    id: idm[1], name, brand, price,
    originalPrice: mm ? Number(mm[1]) : null,
    discountRate: dm ? Number(dm[1]) : 0,
    image, url: `https://zigzag.kr/catalog/products/${idm[1]}`,
    reviewCount, rating,
  };
}

function extractZigzagCards(s) {
  const out = [];
  const seen = new Set();
  const re = /"final_price"\s*:\s*\d+/g;
  let m;
  while ((m = re.exec(s))) {
    const anchor = m.index;
    const item = zigzagCardAt(s, anchor) || zigzagCardFromWindow(s, anchor);
    if (!item) continue;
    const id = String(item.id || '').trim();
    const name = String(item.name || '').replace(/\s+/g, ' ').trim();
    const price = toNum(item.price);
    if (!id || !name || !(price > 0) || seen.has(id)) continue;
    seen.add(id);
    const orig = toNum(item.originalPrice);
    const rate = intOrNull(item.discountRate) || (orig > price ? Math.round((1 - price / orig) * 100) : 0);
    out.push({
      id,
      rank: out.length + 1,
      brand: String(item.brand || '').trim(),
      name,
      price,
      originalPrice: orig > price ? orig : null,
      discountRate: rate,
      image: String(item.image || '').trim(),
      url: String(item.url || '').trim() || `https://zigzag.kr/catalog/products/${id}`,
      reviewCount: typeof item.reviewCount === 'number' ? item.reviewCount : null,
      rating: typeof item.rating === 'number' ? item.rating : null,
      siteCategory: null,
    });
  }
  return out;
}

/* ───────────── 사이트 정의 (22곳) ───────────── */

/* ── v1.5.1 몰별 수집 상한 (2026-12-27 · 1,452 → 3,000~5,000건 확장) ──
 * · 1회 응답에 상품이 많이 오는 몰은 cap 만 올려 추가 요청 없이 늘린다 (GS샵 200 · 옥션 200 · CJ온스타일 284 · 다이소 500 · 화해 50).
 * · 페이지·카테고리 파라미터가 통하는 몰만 1~3회 추가 요청(요청 사이 1.2초)으로 펼친다
 *   (무신사·무신사 뷰티·SSF·컬리·EQL·신세계라이브쇼핑·뉴발란스·폴더·지그재그 · 같은 몰 10페이지 이상 연속 호출 금지).
 * · v1.5.2 (2026-12-27): 4개 몰 카테고리·기간·탭 분할 — 29CM 200→480(카테고리 5회) · W컨셉 200→400(dateType 4회) ·
 *   코오롱몰 100→300(공개 GraphQL pageSize=300 1회) · ABC마트 40→200(랭킹 탭 4회). 추가 요청은 몰당 최대 4회 · 요청 사이 1.2초.
 * · 몰별 상한 합계(약 4,400건)가 TOTAL_CAP(5,000건)보다 낮게 잡혀 있어 feed.json 은 5,000건을 넘지 않는다.
 * · v1.5.3 (2026-12-28): 하위 6곳 + 보너스 3곳 확장 — nike 24→400 · ssg 40→200 · hmall 40→300 · hwahae 50→200 ·
 *   zigzag 80→100 · nbkorea 90→130 · shinsegae 100→110 · abcmart 성별 분할(200 유지) · SITE_CAPS 합계 5,420 ≤ TOTAL_CAP 6,000(feed.json 약 1.37MB). */
export const SITE_CAPS = {
  musinsa: 300, musinsa_beauty: 300, '29cm': 480, wconcept: 400, nike: 400, abcmart: 200,
  ssf: 180, ssg: 200, kurly: 300, daiso: 500, hmall: 300, cjonstyle: 300, hwahae: 200, halfclub: 100,
  eql: 60, gsshop: 200, shinsegae: 110, nbkorea: 130, kolonmall: 300, folderstyle: 160, auction: 200, zigzag: 100,
};
export const TOTAL_CAP = 6000;
const NEW_MALL_CAP = 200; // (구 상수 · 호환용) 신규 몰 기본 상한 — 실제 상한은 SITE_CAPS

export function capForSite(siteId) {
  const cap = Number(SITE_CAPS[siteId]);
  return Number.isFinite(cap) && cap > 0 ? cap : NEW_MALL_CAP;
}

async function getText(url, headers = {}, method = 'GET', body = undefined) {
  const res = await fetch(url, {
    method,
    headers: { ...BASE_HEADERS, ...headers },
    body,
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const buf = new Uint8Array(await res.arrayBuffer());
  const text = decodeBody(buf, res.headers.get('content-type') || '');
  return { status: res.status, text, finalUrl: res.url };
}

/* ── v1.4.2 지그재그 curl 폴백 ──
 * 지그재그 CloudFront 는 Node(undici) TLS 지문에 HTTP 200 + 0B 를 준다.
 * (갤럭시북 국내 IP 실측: PowerShell Invoke-WebRequest 211,819B · 상품 326건 / Node fetch 0B)
 * 그래서 Node fetch 가 0B(또는 1,000자 미만)일 때만 표준 HTTP 클라이언트 curl(curl.exe on Windows)로
 * 같은 공개 페이지를 딱 1회 다시 요청한다. (우회·위조 아님 · execFileSync 인자 배열이라 셸 없음 → 인젝션 없음)
 * curl 도 0B(해외 IP · GitHub Actions)면 기존 e.skip 로직이 직전 목록을 그대로 지킨다. */
const ZIGZAG_URL = 'https://zigzag.kr/categories/-1';
const ZIGZAG_HEADERS = { Accept: 'text/html,application/xhtml+xml', Referer: 'https://zigzag.kr/' };
const ZIGZAG_FALLBACK_BELOW = 1000; // 이 길이(trim) 미만이면 빈 응답으로 보고 curl 폴백
const ZIGZAG_CURL_MARKER = '__ZIGZAG_HTTP__';
const CURL_BIN = process.platform === 'win32' ? 'curl.exe' : 'curl';

/** curl stdout 을 본문과 HTTP 상태로 분리 — `-w '\n__ZIGZAG_HTTP__%{http_code}'` 마커 기준 (마커 없으면 null) */
export function parseZigzagCurlOutput(stdout) {
  const buf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(String(stdout ?? ''));
  const idx = buf.lastIndexOf(Buffer.from(ZIGZAG_CURL_MARKER));
  if (idx < 0) return null;
  const code = (buf.subarray(idx + ZIGZAG_CURL_MARKER.length).toString('utf8').match(/\d{3}/) || [])[0];
  if (!code) return null;
  let body = buf.subarray(0, idx);
  if (body.length && body[body.length - 1] === 0x0a) body = body.subarray(0, body.length - 1); // -w 앞 개행 제거
  const text = decodeBody(body, '');
  return { status: Number(code), text, bytes: body.length };
}

/** 시스템 curl 로 지그재그 공개 페이지 1회 요청 (동기 — 수집기는 사이트를 순서대로 돈다) */
export function curlGetZigzag(url = ZIGZAG_URL, { headers = ZIGZAG_HEADERS, exec = execFileSync, bin = CURL_BIN } = {}) {
  const args = [
    '-sS', '-L', '-m', '20',
    '-A', UA,
    '-H', 'Accept-Language: ko-KR,ko;q=0.9',
    '-H', `Accept: ${headers.Accept || 'text/html,application/xhtml+xml'}`,
  ];
  if (headers.Referer) args.push('-H', `Referer: ${headers.Referer}`);
  args.push('-w', `\\n${ZIGZAG_CURL_MARKER}%{http_code}`, url);
  const stdout = exec(bin, args, { timeout: TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024, windowsHide: true, encoding: 'buffer' });
  const parsed = parseZigzagCurlOutput(stdout);
  if (!parsed) throw new Error('curl 폴백: 응답 파싱 실패');
  return { ...parsed, via: 'curl' };
}

/** 지그재그 페이지 텍스트 — Node fetch 먼저, 0B·과소 응답(또는 네트워크 오류)이면 curl 폴백 1회 */
export async function fetchZigzagText({ url = ZIGZAG_URL, headers = ZIGZAG_HEADERS, getTextFn = getText, curlFn = curlGetZigzag } = {}) {
  let firstErr = null;
  let status = 0;
  let text = '';
  try {
    const r = await getTextFn(url, headers);
    status = Number(r?.status) || 0;
    text = String(r?.text || '');
  } catch (err) {
    firstErr = err;
  }
  if (!firstErr && status === 200 && text.trim().length >= ZIGZAG_FALLBACK_BELOW) {
    return { status, text, bytes: Buffer.byteLength(text), via: 'fetch' };
  }
  try {
    const c = curlFn(url, { headers });
    const ct = String(c?.text || '');
    // curl 이 HTTP 200 + fetch 보다 긴 본문을 줄 때만 채택 — 403 차단 페이지 등은 채택하지 않고 원래의 0B(건너뜀)를 유지
    if ((Number(c?.status) || 0) === 200 && ct.trim().length > text.trim().length) {
      return { status: 200, text: ct, bytes: c?.bytes ?? Buffer.byteLength(ct), via: 'curl' };
    }
  } catch { /* curl 없음·실패 → 원래 fetch 결과(또는 오류) 그대로 기록 */ }
  if (firstErr) throw firstErr;
  return { status, text, bytes: Buffer.byteLength(text), via: 'fetch' };
}

/** 지그재그 추가 카테고리 — 기본 페이지(/categories/-1)는 상의 랭킹 1섹션 20건뿐이라, 부족한 품목을 1회씩만 더 본다
 * v1.5.3: 가방 623 · 스커트 560 + 아우터 436 · 팬츠 547 (각 20건 · 최대 100건). 실패한 카테고리는 건너뛰고 나머지 유지. */
export const ZIGZAG_EXTRA_CATEGORIES = ['623', '560', '436', '547'];

/** 지그재그 수집 본체 — fetch(+curl 폴백) → 파싱. 그래도 0B 면 기존 e.skip(직전 목록 유지)으로 건너뛴다
 *  extraCategories 는 SITES(운영)에서만 넘긴다 — 단위 테스트의 loadZigzag({getTextFn, curlFn}) 는 기본 1페이지 그대로. */
export async function loadZigzag({ url = ZIGZAG_URL, headers = ZIGZAG_HEADERS, getTextFn = getText, curlFn = curlGetZigzag, extraCategories = [] } = {}) {
  const cap = capForSite('zigzag');
  const r = await fetchZigzagText({ url, headers, getTextFn, curlFn });
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  const text = String(r.text || '');
  if (text.trim().length < 200) {
    // 해외 IP CloudFront: fetch·curl 모두 HTTP 200 + 0B — 실패로 세지 않고 이번만 건너뛴다(직전 피드의 지그재그 상품 유지)
    const e = new Error(`빈 응답(${text.length}B · HTTP ${r.status}) — curl 폴백 후에도 0B · 해외 IP CloudFront 차단 · 국내 IP(갤럭시북)만 수집`);
    e.skip = true;
    e.status = r.status;
    throw e;
  }
  const base = parseZigzag(text);
  if (!base.length) {
    const d = zigzagDiagnostics(text);
    throw new Error(`파싱 결과 0건 (${d.bytes}B · CnvProductCardPrice ${d.cardPrice} · final_price ${d.finalPrice} · product_id ${d.productId} · 이스케이프 ${d.escaped ? '예' : '아니오'})`);
  }
  const out = [];
  const seen = new Set();
  for (const it of base) {
    if (seen.has(it.id)) continue;
    seen.add(it.id); out.push(it);
  }
  for (const cid of extraCategories) {
    if (out.length >= cap) break;
    try {
      await sleep(DELAY_MS); // 같은 몰 추가 요청 사이 1.2초 (polite delay)
      const er = await fetchZigzagText({ url: `https://zigzag.kr/categories/${cid}`, headers, getTextFn, curlFn });
      if ((Number(er?.status) || 0) !== 200) continue;
      const et = String(er?.text || '');
      if (et.trim().length < 200) continue; // 이 카테고리만 0B(차단) → 건너뛰고 나머지 유지
      for (const it of parseZigzag(et)) {
        if (seen.has(it.id)) continue;
        seen.add(it.id); out.push(it);
        if (out.length >= cap) break;
      }
    } catch { /* 추가 카테고리 1개 실패는 무시 — 기본 20건은 그대로 */ }
  }
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

const MUSINSA_HEADERS = { Referer: 'https://www.musinsa.com/', Origin: 'https://www.musinsa.com', Accept: 'application/json, text/plain, */*' };
const WCONCEPT_KEY = 'VWmkUPgs6g2fviPZ5JQFQ3pERP4tIXv/J2jppLqSRBk=';

/* ───────────── v1.5.1 확장 로더 (추가 요청은 몰당 1~3회 · 사이 1.2초 · 추가 페이지 실패 시 이미 받은 앞페이지는 유지) ───────────── */

const MUSINSA_MAX_PAGES = 3; // 1페이지 + link.next 로 다음 2페이지까지 (페이지당 약 100건)
async function loadMusinsaPaged(storeCode, siteId) {
  const cap = capForSite(siteId);
  const firstUrl = `https://api.musinsa.com/api2/hm/web/v5/pans/ranking?storeCode=${storeCode}&subPan=product`;
  const r = await getText(firstUrl, MUSINSA_HEADERS);
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  const out = [];
  const seen = new Set();
  const addText = (text) => {
    for (const it of parseMusinsa(text)) {
      if (seen.has(it.id)) continue;
      seen.add(it.id); out.push(it);
    }
  };
  addText(r.text);
  let next = null;
  try { next = JSON.parse(r.text)?.link?.next || null; } catch { /* link 없음 → 1페이지만 */ }
  for (let page = 2; page <= MUSINSA_MAX_PAGES && next && out.length < cap; page++) {
    await sleep(DELAY_MS);
    let rr = null;
    try { rr = await getText(next, MUSINSA_HEADERS); } catch { break; }
    if (!rr || rr.status !== 200) break;
    addText(rr.text);
    try { next = JSON.parse(rr.text)?.link?.next || null; } catch { next = null; }
  }
  if (!out.length) throw new Error('파싱 결과 0건');
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

const CM29_HEADERS = { Referer: 'https://www.29cm.co.kr/', Origin: 'https://www.29cm.co.kr', Accept: 'application/json' };

/* ───────────── v1.5.2: 4개 몰 카테고리·기간·탭 분할 (29CM · W컨셉 · 코오롱몰 · ABC마트) ─────────────
 * · 실측 2026-12-27: 29CM 은 offset 이 무시(total=100)되지만 categoryList 코드가 통하고,
 *   W컨셉은 domain·genderType 이 무시되지만 dateType(daily·weekly·monthly·realtime)이 통하며,
 *   코오롱몰은 /View/Best HTML(100건) 대신 공개 GraphQL bestItems resultSize=300 한 번으로 290건 전부,
 *   ABC마트는 rowsPerPage 가 무시(40 고정)되지만 tabGbn·searchType 랭킹 탭이 통한다(실시간 판매 랭킹 90건).
 * · 몰당 추가 요청 최대 4회 · 요청 사이 1.2초(DELAY_MS) · 추가 요청 1개가 실패해도 앞서 받은 목록은 유지. */

/** 29CM 카테고리 분할 — 전체 베스트(100) + 여성가방 · 여성슈즈 · 뷰티 · 주방/생활 (각 최대 100건 · 중복 제거) */
export const CM29_CATEGORIES = [
  '100100100', // 전체 베스트
  '269100100', // 여성가방 (숄더백·보스턴백 …)
  '270100100', // 여성슈즈 (로퍼·플랫·부츠 …)
  '266100100', // 뷰티
  '292100100', // 주방/생활 (리빙)
];
export async function load29cmPaged({ getTextFn = getText } = {}) {
  const cap = capForSite('29cm');
  const out = [];
  const seen = new Set();
  for (let i = 0; i < CM29_CATEGORIES.length; i++) {
    if (i > 0) await sleep(DELAY_MS);
    const code = CM29_CATEGORIES[i];
    let r = null;
    try {
      r = await getTextFn(`https://recommend-api.29cm.co.kr/api/v4/best/items?categoryList=${code}&periodSort=NOW&gender=&limit=100&offset=0`, CM29_HEADERS);
    } catch (e) { if (i === 0) throw e; continue; }
    if (!r || r.status !== 200) { if (i === 0) throw new Error(`HTTP ${r?.status || 0}`); continue; }
    for (const it of parse29cm(r.text)) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); }
    if (i === 0 && !out.length) throw new Error('파싱 결과 0건');
    if (out.length >= cap) break;
  }
  if (!out.length) throw new Error('파싱 결과 0건');
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

/** W컨셉 기간 분할 — 같은 공개 API 의 dateType 을 일간·주간·월간·실시간으로 (각 200건 · 중복 제거 약 388건) */
export const WCONCEPT_DATE_TYPES = ['daily', 'weekly', 'monthly', 'realtime'];
export async function loadWconceptPaged({ getTextFn = getText } = {}) {
  const cap = capForSite('wconcept');
  const out = [];
  const seen = new Set();
  for (let i = 0; i < WCONCEPT_DATE_TYPES.length; i++) {
    if (i > 0) await sleep(DELAY_MS);
    const body = JSON.stringify({
      domain: 'WOMEN', genderType: 'all', dateType: WCONCEPT_DATE_TYPES[i], ageGroup: 'all',
      depth1Code: 'ALL', depth2Code: 'ALL', pageSize: 200, pageNo: 1,
    });
    let r = null;
    try {
      r = await getTextFn('https://gw-front.wconcept.co.kr/display/api/best/v1/product', {
        'Content-Type': 'application/json; charset=utf-8',
        'DISPLAY-API-KEY': WCONCEPT_KEY,
        Origin: 'https://display.wconcept.co.kr',
        Referer: 'https://display.wconcept.co.kr/',
      }, 'POST', body);
    } catch (e) { if (i === 0) throw e; continue; }
    if (!r || r.status !== 200) { if (i === 0) throw new Error(`HTTP ${r?.status || 0}`); continue; }
    for (const it of parseWconcept(r.text)) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); }
    if (i === 0 && !out.length) throw new Error('파싱 결과 0건');
    if (out.length >= cap) break;
  }
  if (!out.length) throw new Error('파싱 결과 0건');
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

/** 코오롱몰 공개 GraphQL — /View/Best HTML 에 박힌 bestItems 쿼리 그대로 (totalCount 290 · resultSize 300 한 번) */
export const KOLONMALL_GRAPHQL_URL = 'https://www.kolonmall.com/graphql';
export const KOLONMALL_BEST_QUERY = 'query bestItems($catalogType:String$categoryName:String$categoryCode:String$janesType:String$age:String$gender:String$page:Int$pageSize:Int$maxSize:Int$product:String$minDiscountRate:Int$couponApplicable:Boolean$sort:String){bestItems(where:{catalogType:$catalogType categoryName:$categoryName categoryCode:$categoryCode janesType:$janesType age:$age gender:$gender maxSize:$maxSize product:$product minDiscountRate:$minDiscountRate couponApplicable:$couponApplicable sort:$sort}pageNum:$page resultSize:$pageSize){page{totalCount currentPage perPage}results{code color name supplierBrandName supplierCode supplierOwnFlag representationImage videoYn sellingPoint soldOutYn price{discountRate price wishPrice currencyIso formattedPrice formattedWishPrice symbol}bestProductYn stdCategoryLevel1 stdCategoryLevel2 stdCategoryLevel3}}}';

/** GraphQL 응답 { data: { bestItems: { results[] } } } → parseKolonmall 과 같은 모양의 상품 배열 */
export function parseKolonmallGraphql(text) {
  const d = JSON.parse(text);
  const list = d?.data?.bestItems?.results;
  if (!Array.isArray(list)) return [];
  return list.map(kolonmallRow).filter((x) => x.id && x.name && x.price > 0);
}

export async function loadKolonmallBest({ getTextFn = getText } = {}) {
  const cap = capForSite('kolonmall');
  try {
    const r = await getTextFn(KOLONMALL_GRAPHQL_URL, {
      'Content-Type': 'application/json; charset=utf-8', Accept: 'application/json',
      Origin: 'https://www.kolonmall.com', Referer: 'https://www.kolonmall.com/View/Best',
    }, 'POST', JSON.stringify({ operationName: 'bestItems', variables: { page: 1, pageSize: 300 }, query: KOLONMALL_BEST_QUERY }));
    if (r?.status === 200) {
      const items = parseKolonmallGraphql(r.text);
      if (items.length) return items.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
    }
  } catch { /* GraphQL 실패 → 아래 HTML 폴백 */ }
  const r = await getTextFn('https://www.kolonmall.com/View/Best', { Accept: 'text/html' });
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  const items = parseKolonmall(r.text);
  if (!items.length) throw new Error('파싱 결과 0건');
  return items.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

/** ABC마트 랭킹 탭 분할 — tabGbn·searchType 조합 4개 + 성별 코드 3개 (rowsPerPage 는 서버가 무시 · R/S 실시간 판매 랭킹은 90건)
 * v1.5.3: genderGbnCode 10001·10002·10003 도 서로 다른 40건을 준다(2026-12-28 실측) → 4탭 + 성별 3요청 = 최대 200건 */
export const ABCMART_RANK_TABS = [
  ['R', 'V', ''], // 실시간 · 많이 본 상품 (기본 40건)
  ['W', 'P', ''], // 주간 · 온라인 BEST (40건)
  ['M', 'P', ''], // 월간 · 온라인 BEST (40건)
  ['R', 'S', ''], // 실시간 · 판매 랭킹 (90건)
  ['R', 'V', '10001'], // 실시간 · 많이 본 · genderGbnCode 10001 (40건)
  ['R', 'V', '10002'], // genderGbnCode 10002 (40건)
  ['R', 'V', '10003'], // genderGbnCode 10003 (40건)
];
export async function loadAbcmartPaged({ getTextFn = getText } = {}) {
  const cap = capForSite('abcmart');
  const out = [];
  const seen = new Set();
  for (let i = 0; i < ABCMART_RANK_TABS.length; i++) {
    if (i > 0) await sleep(DELAY_MS);
    const [tabGbn, searchType, genderGbnCode = ''] = ABCMART_RANK_TABS[i];
    const url = `https://abcmart.a-rt.com/display/ranking/list?tabGbn=${tabGbn}&searchType=${searchType}&searchChnnlNo=10001&genderGbnCode=${genderGbnCode}&ctgrNo=&rowsPerPage=40`;
    let r = null;
    try {
      r = await getTextFn(url, { Referer: 'https://abcmart.a-rt.com/display/ranking/main?searchChnnlNo=10001&tabGbn=R&searchType=V&rowsPerPage=40', Accept: 'text/html' });
    } catch (e) { if (i === 0) throw e; continue; }
    if (!r || r.status !== 200) { if (i === 0) throw new Error(`HTTP ${r?.status || 0}`); continue; }
    for (const it of parseAbcmart(r.text)) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); }
    if (i === 0 && !out.length) throw new Error('파싱 결과 0건');
    if (out.length >= cap) break;
  }
  if (!out.length) throw new Error('파싱 결과 0건');
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

const SSF_RANKINGS = [
  ['CLICK_RANK', 'CTGRY_FEMALE'], // 기본 (여성 실시간 클릭랭킹 60)
  ['SALE_RANK', 'CTGRY_FEMALE'],  // 여성 실시간 판매랭킹 60
  ['CLICK_RANK', 'CTGRY_MALE'],   // 남성 실시간 클릭랭킹 60
];
async function loadSsfPaged() {
  const cap = capForSite('ssf');
  const out = [];
  const seen = new Set();
  for (let i = 0; i < SSF_RANKINGS.length; i++) {
    const [rankSect, ctgryFlterCd] = SSF_RANKINGS[i];
    if (i > 0) await sleep(DELAY_MS);
    const url = `https://www.ssfshop.com/ranking?rankSect=${rankSect}&ctgryFlterCd=${ctgryFlterCd}&preferAgeCd=ALL&brndShopId=&dspCtgryNo=`;
    let r = null;
    try { r = await getText(url, { Accept: 'text/html' }); } catch (e) { if (i === 0) throw e; break; }
    if (!r || r.status !== 200) { if (i === 0) throw new Error(`HTTP ${r?.status || 0}`); break; }
    let added = 0;
    for (const it of parseSsf(r.text)) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); added += 1; }
    if (i === 0 && !out.length) throw new Error('파싱 결과 0건');
    if (!added) continue;
  }
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

const KURLY_MAX_PAGES = 3; // per_page=96 · 요청 사이 1.2초
const KURLY_HEADERS = { Referer: 'https://www.kurly.com/', Origin: 'https://www.kurly.com', Accept: 'application/json' };
async function loadKurlyPaged() {
  const cap = capForSite('kurly');
  const out = [];
  const seen = new Set();
  for (let page = 1; page <= KURLY_MAX_PAGES; page++) {
    if (page > 1) await sleep(DELAY_MS);
    const url = `https://api.kurly.com/collection/v2/home/sites/market/product-collections/market-best-logic/products?sort_type=4&page=${page}&per_page=96&filters=`;
    let r = null;
    try { r = await getText(url, KURLY_HEADERS); } catch (e) { if (page === 1) throw e; break; }
    if (!r || r.status !== 200) { if (page === 1) throw new Error(`HTTP ${r?.status || 0}`); break; }
    let added = 0;
    for (const it of parseKurly(r.text)) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); added += 1; }
    if (!added) break;
  }
  if (!out.length) throw new Error('파싱 결과 0건');
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

async function loadEqlPaged() {
  const cap = capForSite('eql');
  const urls = [
    'https://www.eqlstore.com/display/snbList',                 // WOMEN 신상품 30
    'https://www.eqlstore.com/display/snbList?categoryNumber=EQLA02', // MEN 신상품 30
  ];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < urls.length; i++) {
    if (i > 0) await sleep(DELAY_MS);
    let r = null;
    try { r = await getText(urls[i], { Accept: 'text/html' }); } catch (e) { if (i === 0) throw e; break; }
    if (!r || r.status !== 200) { if (i === 0) throw new Error(`HTTP ${r?.status || 0}`); break; }
    let added = 0;
    for (const it of parseEql(r.text)) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); added += 1; }
    if (i === 0 && !out.length) throw new Error('파싱 결과 0건');
    if (!added) continue;
  }
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

/** 신세계라이브쇼핑 AJAX 랭킹 목록(/category/ranking-goods) HTML 한 조각 → 상품 배열 (data-gtm-item-* 속성) */
export function parseShinsegaeList(html) {
  const blocks = String(html).split(/(?=<li[\s>])/).slice(1);
  const out = [];
  const seen = new Set();
  for (const raw of blocks) {
    const end = raw.indexOf('</li>');
    const b = end >= 0 ? raw.slice(0, end) : raw;
    const idm = b.match(/data-gtm-item-id="(\d+)"/);
    if (!idm) continue;
    const id = idm[1];
    if (seen.has(id)) continue;
    const name = stripTags((b.match(/data-gtm-item-name="([^"]*)"/) || [])[1] || '');
    const brand = stripTags(decodeEntities((b.match(/data-gtm-item-brand="([^"]*)"/) || [])[1] || (b.match(/<span class="brand_name">([\s\S]*?)<\/span>/) || [])[1] || ''));
    const price = toNum((b.match(/<div class="goods_price">[\s\S]*?<em>([\d,]+)<\/em>/) || [])[1] || (b.match(/data-gtm-item-price="([^"]*)"/) || [])[1] || '');
    const rank = intOrNull((b.match(/data-gtm-item-index="(\d+)"/) || [])[1]) || out.length + 1;
    const img = (b.match(/data-original="([^"]+)"/) || [])[1] || (b.match(/<img[^>]+src="([^"]+)"/) || [])[1] || '';
    if (!name || !(price > 0)) continue;
    seen.add(id);
    out.push({
      id, rank, brand, name, price,
      originalPrice: null, discountRate: 0,
      image: img, url: `https://m.shinsegaetvshopping.com/display/detail/${id}`,
      reviewCount: null, rating: null, siteCategory: null,
    });
  }
  return out;
}

const SHINSEGAE_MAX_AJAX_PAGE = 5; // 초기 30건 + AJAX 2~5페이지(페이지당 20건 · 6페이지부터 0건 · v1.5.3 4→5)
async function loadShinsegaePaged() {
  const cap = capForSite('shinsegae');
  const r = await getText('https://m.shinsegaetvshopping.com/category/ranking?viewType=', { Accept: 'text/html' });
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  const first = parseShinsegae(r.text);
  if (!first.length) throw new Error('파싱 결과 0건');
  const out = [];
  const seen = new Set();
  for (const it of first) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); }
  const exclude = (r.text.match(/id="rankingGoodsList"[^>]*data-exclude-goods-codes="([^"]*)"/) || [])[1] || '';
  for (let page = 2; page <= SHINSEGAE_MAX_AJAX_PAGE && out.length < cap; page++) {
    await sleep(DELAY_MS);
    let rr = null;
    try {
      rr = await getText(`https://m.shinsegaetvshopping.com/category/ranking-goods?bannerCode=1146139&currentPage=${page}&areaName=${encodeURIComponent('TV방송')}&excludeGoodsCodes=${encodeURIComponent(exclude)}`, {
        Accept: 'text/html', Referer: 'https://m.shinsegaetvshopping.com/category/ranking?viewType=', 'X-Requested-With': 'XMLHttpRequest',
      });
    } catch { break; }
    if (!rr || rr.status !== 200) break;
    const more = parseShinsegaeList(rr.text);
    if (!more.length) break;
    for (const it of more) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); }
  }
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

const NBKOREA_CIDX = ['1385', '1386', '1387', '1269', '1272', '1273', '1840']; // v1.5.3: 베스트 3 + cIdx 1269·1272·1273·1840 (각 28건 · 1840 은 6건 · 합집합 123건)
/** 뉴발란스 KR 은 해외 IP(GitHub Actions)에서 HTTP 403 으로 막는다 — 지그재그(해외 IP 0B)와 같은 e.skip(직전 목록 유지) 대상
 *  국내 IP(갤럭시북)에서의 403 은 그대로 실패로 남겨 차단과 구분한다. */
export function isNbkoreaOverseasBlock(status, env = process.env) {
  return Number(status) === 403 && env?.GITHUB_ACTIONS === 'true';
}
export async function loadNbkoreaPaged({ getTextFn = getText, env = process.env } = {}) {
  const cap = capForSite('nbkorea');
  const out = [];
  const seen = new Set();
  for (let i = 0; i < NBKOREA_CIDX.length; i++) {
    if (i > 0) await sleep(DELAY_MS);
    const url = `https://www.nbkorea.com/product/featuredList.action?cIdx=${NBKOREA_CIDX[i]}&cateGrpCode=250100`;
    let r = null;
    try { r = await getTextFn(url, { Accept: 'text/html' }); } catch (e) { if (i === 0) throw e; break; }
    if (!r || r.status !== 200) {
      if (i === 0) {
        const status = Number(r?.status) || 0;
        if (isNbkoreaOverseasBlock(status, env)) {
          // 해외 IP(GitHub Actions, 2026-12-28 17:17 실측: HTTP 403) — 실패로 세지 않고 이번만 건너뛴다 → collect() 가 직전 목록을 유지
          const e = new Error(`HTTP ${status} — 해외 IP(GitHub Actions) 차단 · 국내 IP(갤럭시북)만 수집`);
          e.skip = true;
          e.status = status;
          throw e;
        }
        throw new Error(`HTTP ${status}`);
      }
      break;
    }
    let added = 0;
    for (const it of parseNbkorea(r.text)) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); added += 1; }
    if (i === 0 && !out.length) throw new Error('파싱 결과 0건');
    if (!added) continue;
  }
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

/* ───────────── v1.5.3 하위 몰 수집량 확장 (2026-12-28 실측 · 추가 요청은 몰당 최대 4회 · 요청 사이 1.2초) ─────────────
 * · 나이키: HTML 1페이지(24) → 공개 wall API count=100 × 최대 4요청(400 · 중복 정리 후 약 300 · 실패 시 기존 HTML 폴백)
 * · SSG닷컴: 랭킹 HTML 40 + frontapi /v2/page/area 2~5페이지(약 40씩 · 최대 196 · 추가 4요청)
 * · 현대Hmall: 주간베스트 API listSize=300 1요청(300 · 실패 시 기존 searchSectItem HTML 폴백)
 * · 화해: gateway rankings/{id}/details — 5102 전체 + 카테고리 5104 스킨케어·5178 클렌징/필링·5223 마스크/팩·5297 선케어(각 50건 · 추가 4요청 · 최대 200)
 * · 지그재그: 카테고리 436 아우터·547 팬츠 2개 추가(최대 100 · 국내 IP 전용 · curl 폴백 그대로)
 * · ABC마트 성별 코드 3분할(총 7요청 · 200) · 뉴발란스 cIdx 4개 추가(총 7요청 · 130) · 신세계라이브쇼핑 AJAX 5페이지까지(110) */

export const NIKE_WALL_URL = 'https://api.nike.com/discover/product_wall/v1/marketplace/KR/language/ko/consumerChannelId/d9a5bc42-4b9c-4976-858a-f159cf99c647?path=%2Fkr%2Fw%2Fbest-sellers-76m50&attributeIds=a49f8e69-ff9c-4356-89d8-d4a098fc02c2&queryType=PRODUCTS&anchor=0&count=100';
const NIKE_WALL_HEADERS = { Accept: 'application/json', 'nike-api-caller-id': 'nike:dotcom:browse:wall.d', Referer: 'https://www.nike.com/kr/w/best-sellers-76m50' };
export const NIKE_MAX_PAGES = 4; // count=100 × 최대 4요청 = 400건 (중복 정리 후 약 300)
export async function loadNike({ getTextFn = getText } = {}) {
  const cap = capForSite('nike');
  const out = [];
  const seen = new Set();
  let next = NIKE_WALL_URL;
  for (let page = 1; page <= NIKE_MAX_PAGES && next && out.length < cap; page++) {
    if (page > 1) await sleep(DELAY_MS);
    let r = null;
    try { r = await getTextFn(next.startsWith('http') ? next : `https://api.nike.com${next}`, NIKE_WALL_HEADERS); } catch { break; }
    if (!r || r.status !== 200) break;
    let d = null;
    try { d = JSON.parse(r.text); } catch { break; }
    const items = nikeRowsFromWall(d);
    if (page === 1 && !items.length) break;
    let added = 0;
    for (const it of items) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); added += 1; }
    if (!added) break;
    next = d?.pages?.next || null;
  }
  if (out.length) return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
  // wall API 실패 → 기존 HTML(/kr/w/best-sellers-76m50) 폴백
  const r = await getTextFn('https://www.nike.com/kr/w/best-sellers-76m50', { Accept: 'text/html,application/xhtml+xml' });
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  const htmlItems = parseNike(r.text);
  if (!htmlItems.length) throw new Error('파싱 결과 0건');
  return htmlItems.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

/* ── SSG닷컴 랭킹 HTML → frontapi /v2/page/area 페이지 분할 ── */
export const SSG_RANKING_URL = 'https://www.ssg.com/page/pc/ranking.ssg';
export const SSG_AREA_URL = 'https://frontapi.ssg.com/dp/api/v2/page/area';
export const SSG_MAX_PAGES = 5; // HTML 1페이지(40) + area 2~5페이지 (약 40씩 → 최대 196)
function ssgTs(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
/** 랭킹 HTML __NEXT_DATA__ → frontapi /v2/page/area 에 넘길 상품 영역 메타(pageId·pageSetId·pageCmptId·dispCtgId·state) */
export function ssgRankingMeta(html) {
  try {
    const d = extractNextData(html);
    const qs = d?.props?.pageProps?.dehydratedState?.queries || [];
    const q = qs.find((x) => JSON.stringify(x?.queryKey || '').includes('fetchModuleShopPage'));
    for (const pg of q?.state?.data?.pages || []) {
      for (const row of pg?.areaList || []) {
        for (const a of row || []) {
          if (a && Array.isArray(a.itemList) && a.pageId && a.pageSetId) {
            return {
              pageId: String(a.pageId), pageSetId: String(a.pageSetId), pageCmptId: String(a.pageCmptId || ''),
              dispCtgId: a.defaultAreaFilters?.dispCtgId ? String(a.defaultAreaFilters.dispCtgId) : '',
              state: typeof pg.state === 'string' ? pg.state : '{}',
            };
          }
        }
      }
    }
  } catch { /* 구조가 바뀌면 null → 1페이지 40건만 유지 */ }
  return null;
}
/** frontapi /v2/page/area 응답(2페이지 이상 상품 모양: itemNm·displayPrc·strikeOutPrc·brandNm·dispRankOrdr) → 상품 배열 */
export function parseSsgArea(text) {
  let d;
  try { d = JSON.parse(text); } catch { return { items: [], state: '{}' }; }
  const rows = [];
  for (const row of d?.data?.areaList || []) for (const a of row || []) if (a && Array.isArray(a.itemList)) rows.push(...a.itemList);
  const items = rows.map((it, i) => {
    const pi = it?.priceInfo || {};
    const raw = pi.raw || {};
    const price = toNum(it.displayPrc) || toNum(raw.displayPrc) || toNum(it.salePrice) || toNum(pi.rawPrimaryPrice);
    const orig = toNum(it.strikeOutPrc) || toNum(raw.strikeOutPrc) || toNum(raw.strikeOutPrice);
    const rate = intOrNull(raw.discountRate) || intOrNull(String(pi.discountRate || '').replace('%', '')) || (orig > price ? Math.round((1 - price / orig) * 100) : 0);
    const name = stripTags(it.itemNm || it.itemName || '');
    const img = String(it.itemImgUrl || '').trim();
    const link = String(it.itemLnkd || it.itemUrl || it.itemDetailLink || '').trim();
    return {
      id: String(it.itemId || ''),
      rank: intOrNull(it.dispRankOrdr) || intOrNull(it.rankIndex) || i + 1,
      brand: String(it.brandNm || it.brandName || '').trim(),
      name, price,
      originalPrice: orig > price ? orig : null,
      discountRate: rate > 0 ? Math.min(99, rate) : 0,
      image: img,
      url: link || (it.itemId ? `https://www.ssg.com/item/itemView.ssg?itemId=${it.itemId}` : ''),
      reviewCount: intOrNull(it.reviewCount),
      rating: floatOrNull(it.reviewScore),
      siteCategory: null,
    };
  }).filter((x) => x.id && x.name && x.price > 0);
  return { items, state: typeof d?.data?.state === 'string' ? d.data.state : '{}' };
}
export async function loadSsgPaged({ getTextFn = getText } = {}) {
  const cap = capForSite('ssg');
  const r = await getTextFn(SSG_RANKING_URL, { Accept: 'text/html' });
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  const first = parseSsg(r.text);
  if (!first.length) throw new Error('파싱 결과 0건');
  const out = [];
  const seen = new Set();
  for (const it of first) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); }
  const meta = ssgRankingMeta(r.text);
  if (meta && meta.pageId && meta.pageSetId) {
    let state = meta.state || '{}';
    for (let page = 2; page <= SSG_MAX_PAGES && out.length < cap; page++) {
      await sleep(DELAY_MS);
      const body = JSON.stringify({
        common: { aplVer: '', osCd: '', ts: ssgTs(), mobilAppNo: '99', dispDvicDivCd: '10', viewSiteNo: '6005' },
        params: { page: String(page), state, dispCtgId: meta.dispCtgId, pageId: meta.pageId, pageSetId: meta.pageSetId, pageCmptId: meta.pageCmptId },
      });
      let rr = null;
      try {
        rr = await getTextFn(SSG_AREA_URL, { 'Content-Type': 'application/json; charset=UTF-8', Origin: 'https://www.ssg.com', Referer: SSG_RANKING_URL, Accept: 'application/json' }, 'POST', body);
      } catch { break; }
      if (!rr || rr.status !== 200) break;
      const res = parseSsgArea(rr.text);
      if (!res.items.length) break;
      let added = 0;
      for (const it of res.items) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); added += 1; }
      if (!added) break;
      if (res.state) state = res.state;
    }
  }
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

/* ── 현대Hmall 주간베스트 API (listSize=300 1요청) ── */
export const HMALL_BEST_URL = 'https://www.hmall.com/md/api/cache?url=/api/hf/dp/v1/wk-best/wk-best-disp-new&sectId=&sectIdArr=&listSize=300&mode=real&deviceInfo=pc';
export function parseHmallBest(text) {
  let d;
  try { d = JSON.parse(text); } catch { return []; }
  const list = d?.respData?.bestList || d?.bestList || [];
  const out = [];
  const seen = new Set();
  for (const it of list) {
    if (!it?.slitmCd || seen.has(it.slitmCd)) continue;
    const price = toNum(it.sellPrc);
    if (!it.slitmNm || !(price > 0)) continue;
    seen.add(it.slitmCd);
    out.push({
      id: String(it.slitmCd),
      rank: intOrNull(it.qryRank) || out.length + 1,
      brand: it.brndNm || '',
      name: it.slitmNm,
      price,
      originalPrice: null,
      discountRate: 0,
      image: hmallImageUrl(it.slitmCd, it.itemBaseImgNm || it.orglImgNm || ''),
      url: `https://www.hmall.com/md/pda/itemPtc?slitmCd=${it.slitmCd}`,
      reviewCount: intOrNull(it.itemEvalCnt),
      rating: floatOrNull(it.itemEvalEvgScrg),
      siteCategory: null,
    });
  }
  return out;
}
export async function loadHmallBest({ getTextFn = getText } = {}) {
  const cap = capForSite('hmall');
  try {
    const r = await getTextFn(HMALL_BEST_URL, { Accept: 'application/json', Referer: 'https://www.hmall.com/md/dpa/searchSectItem?sectId=2838312' });
    if (r?.status === 200) {
      const items = parseHmallBest(r.text);
      if (items.length) return items.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
    }
  } catch { /* HTML 폴백 */ }
  const r = await getTextFn('https://www.hmall.com/md/dpa/searchSectItem?sectId=2838312', { Accept: 'text/html' });
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  const items = parseHmall(r.text);
  if (!items.length) throw new Error('파싱 결과 0건');
  return items.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

/* ── 화해 gateway 랭킹 detail 분할 (전체 + 카테고리 4개 · 각 50건 · 최대 200) ── */
export const HWAHAE_RANKING_IDS = ['5102', '5104', '5178', '5223', '5297']; // 전체 · 스킨케어 전체 · 클렌징/필링 전체 · 마스크/팩 전체 · 선케어 전체
export async function loadHwahaePaged({ getTextFn = getText } = {}) {
  const cap = capForSite('hwahae');
  const out = [];
  const seen = new Set();
  for (let i = 0; i < HWAHAE_RANKING_IDS.length; i++) {
    if (i > 0) await sleep(DELAY_MS);
    const url = `https://gateway.hwahae.co.kr/v14/rankings/${HWAHAE_RANKING_IDS[i]}/details?page=1&page_size=50`;
    let r = null;
    try {
      r = await getTextFn(url, { Referer: 'https://www.hwahae.co.kr/rankings', Origin: 'https://www.hwahae.co.kr', Accept: 'application/json' });
    } catch (e) { if (i === 0) throw e; continue; }
    if (!r || r.status !== 200) { if (i === 0) throw new Error(`HTTP ${r?.status || 0}`); continue; }
    const items = parseHwahaeRanking(r.text);
    if (i === 0 && !items.length) throw new Error('파싱 결과 0건');
    for (const it of items) { if (seen.has(it.id)) continue; seen.add(it.id); out.push(it); }
    if (out.length >= cap) break;
  }
  if (!out.length) throw new Error('파싱 결과 0건');
  return out.slice(0, cap).map((it, i) => ({ ...it, rank: i + 1 }));
}

export const SITES = [
  {
    id: 'musinsa', name: '무신사', group: '패션',
    // v1.5.1: 1페이지 + link.next 2페이지 = 최대 3요청 (약 100 → 300건)
    async load() { return loadMusinsaPaged('musinsa', 'musinsa'); },
  },
  {
    id: 'musinsa_beauty', name: '무신사 뷰티', group: '뷰티',
    async load() { return loadMusinsaPaged('beauty', 'musinsa_beauty'); },
  },
  {
    id: '29cm', name: '29CM', group: '패션',
    // v1.5.2: 전체 베스트 + 여성가방(269100100) · 여성슈즈(270100100) · 뷰티(266100100) · 주방/생활(292100100) — 5요청 · 중복 제거 · 최대 480건
    async load() { return load29cmPaged(); },
  },
  {
    id: 'wconcept', name: 'W컨셉', group: '패션',
    // v1.5.2: dateType 일간·주간·월간·실시간 4요청 (200건씩 · 중복 제거 약 388건 · 최대 400건)
    async load() { return loadWconceptPaged(); },
  },
  {
    id: 'nike', name: '나이키', group: '패션',
    // v1.5.3: 공개 wall API count=100 × 최대 4요청 (24 → 400 · 실패 시 HTML 폴백)
    async load() { return loadNike(); },
  },
  {
    id: 'abcmart', name: 'ABC마트', group: '패션',
    // v1.5.3: 실시간(R/V) + 주간(W/P) + 월간(M/P) + 실시간 판매(R/S) + 성별 코드 3분할 — 7요청 · 중복 제거 약 176건 · 최대 200건
    async load() { return loadAbcmartPaged(); },
  },
  {
    id: 'ssf', name: 'SSF샵', group: '패션',
    // v1.5.1: 여성 클릭랭킹 60 + 여성 판매랭킹 60 + 남성 클릭랭킹 60 (3요청 · 180건)
    async load() { return loadSsfPaged(); },
  },
  {
    id: 'ssg', name: 'SSG닷컴', group: '종합',
    // v1.5.3: 랭킹 HTML 40 + frontapi /v2/page/area 2~5페이지 (최대 200건)
    async load() { return loadSsgPaged(); },
  },
  {
    id: 'kurly', name: '컬리', group: '식품·생활',
    // v1.5.1: per_page=96 페이지 1~3 (3요청 · 최대 288건)
    async load() { return loadKurlyPaged(); },
  },
  {
    id: 'daiso', name: '다이소몰', group: '식품·생활',
    async load() {
      // v1.5.1: cntPerPage 30 → 500 (한 번의 응답으로 500건 · 추가 요청 없음)
      const r = await getText('https://www.daisomall.co.kr/ssn/search/GoodsBestSale?period=D&pageNum=1&cntPerPage=500&largeExhCtgrNo=&isCategory=0&soldOutYn=N', { Referer: 'https://www.daisomall.co.kr/ds/rank/C105', Origin: 'https://www.daisomall.co.kr', Accept: 'application/json' });
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      return parseDaiso(r.text).slice(0, capForSite('daiso'));
    },
  },
  {
    id: 'hmall', name: '현대Hmall', group: '종합',
    // v1.5.3: 주간베스트 API listSize=300 1요청 (30 → 300 · 실패 시 HTML 폴백)
    async load() { return loadHmallBest(); },
  },
  {
    id: 'cjonstyle', name: 'CJ온스타일', group: '종합',
    async load() {
      // v1.5.1: size 50 → 400 (서버가 돌려주는 만큼 최대 300건 · 추가 요청 없음)
      const r = await getText('https://display-frontapi.cjonstyle.com/rank/list?isEmployee=false&ctgId=G00011&rankTpCd=c016&size=400&pmType=PC', { Referer: 'https://display.cjonstyle.com/', Origin: 'https://display.cjonstyle.com', Accept: 'application/json' });
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      return parseCjonstyle(r.text).slice(0, capForSite('cjonstyle'));
    },
  },
  {
    id: 'hwahae', name: '화해', group: '뷰티',
    async load() {
      // v1.5.3: gateway 랭킹 detail 5개(전체 5102 + 스킨케어·클렌징/필링·마스크/팩·선케어 5104·5178·5223·5297 · 각 50건 · 최대 200건). 실패 시 기존 HTML 20건으로 폴백
      try { return await loadHwahaePaged(); } catch { /* 아래 HTML 폴백 */ }
      const r = await getText('https://www.hwahae.co.kr/rankings', { Accept: 'text/html' });
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      return parseHwahae(r.text).slice(0, capForSite('hwahae'));
    },
  },
  {
    id: 'halfclub', name: '하프클럽', group: '종합',
    async load() {
      const r = await getText('https://www.halfclub.com/best', { Accept: 'text/html' });
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      return parseHalfclub(r.text);
    },
  },
  /* ── v1.3.1 신규 7곳 (2026-12-26 실측 통과 · 몰당 최대 100건) ── */
  {
    id: 'eql', name: 'EQL', group: '패션',
    // v1.5.1: WOMEN 신상품 30 + MEN 신상품 30 (2요청 · 60건)
    async load() { return loadEqlPaged(); },
  },
  {
    id: 'gsshop', name: 'GS샵', group: '종합',
    async load() {
      // v1.5.1: cap 100 → 200 (1회 응답에 이미 200건 · 추가 요청 없음)
      const r = await getText('https://with.gsshop.com/main/V2/ranking?mseq=W00656', { Accept: 'text/html' });
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      return parseGsshop(r.text).slice(0, capForSite('gsshop'));
    },
  },
  {
    id: 'shinsegae', name: '신세계라이브쇼핑', group: '종합',
    // v1.5.1: 초기 30건 + AJAX 랭킹 2~4페이지 (최대 90건)
    async load() { return loadShinsegaePaged(); },
  },
  {
    id: 'nbkorea', name: '뉴발란스', group: '패션',
    // v1.5.1: featuredList cIdx 1385 + 1386 + 1387 (3요청 · 최대 84건)
    async load() { return loadNbkoreaPaged(); },
  },
  {
    id: 'kolonmall', name: '코오롱몰', group: '패션',
    // v1.5.2: 공개 GraphQL bestItems resultSize=300 1요청 (290건 전부) · 실패 시 기존 /View/Best HTML 폴백
    async load() { return loadKolonmallBest(); },
  },
  {
    id: 'folderstyle', name: '폴더', group: '패션',
    // v1.7.4: 페이지당 20건 — 8페이지(최대 160건) · 페이지별 1회 재시도(간헐 fetch failed 대응) · 10페이지 이상 연속 호출 금지
    async load() { return loadFolderstyle(); },
  },
  {
    id: 'auction', name: '옥션', group: '종합',
    async load() {
      // 옥션 랭킹 페이지는 EUC-KR(ks_c_5601-1987) — getText 가 content-type 을 보고 디코드한다
      // v1.5.1: cap 100 → 200 (1회 응답에 이미 200건 · 추가 요청 없음)
      const r = await getText('https://corners.auction.co.kr/corner/categorybest.aspx', { Accept: 'text/html' });
      if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
      return parseAuction(r.text).slice(0, capForSite('auction'));
    },
  },
  /* ── v1.4 신규: 지그재그 — Node fetch 가 0B(undici TLS 지문)면 curl 폴백 1회(v1.4.2), 그래도 0B(해외 IP)면 skip(직전 목록 유지) ── */
  {
    id: 'zigzag', name: '지그재그', group: '패션',
    async load() {
      // v1.5.3: 기본 상의 랭킹 20건 + 가방(623)·스커트(560)·아우터(436)·팬츠(547) 카테고리 20건씩 (최대 100건 · 5요청)
      return loadZigzag({ extraCategories: ZIGZAG_EXTRA_CATEGORIES });
    },
  },
];

/* ───────────── 수집 실행 ───────────── */

function kstIso(d = new Date()) {
  const t = new Date(d.getTime() + 9 * 3600 * 1000);
  return t.toISOString().replace(/\.\d+Z$/, '+09:00');
}

/* ───────────── 브랜드 추출 · 피드 정리 ───────────── */

/** 정가·할인율 정규화 — 정가가 없으면 할인율 0 (화면에 할인율을 띄우지 않게) */
export function normalizeDiscount(price, originalPrice, discountRate) {
  const orig = Number(originalPrice) > Number(price) ? Math.round(Number(originalPrice)) : null;
  if (!orig) return { originalPrice: null, discountRate: 0 };
  let rate = Number(discountRate) || Math.round((1 - Number(price) / orig) * 100);
  if (rate < 1) rate = 0;
  if (rate > 99) rate = 99;
  return { originalPrice: orig, discountRate: rate };
}

/** 상품명 앞 [브랜드]가 있고 brand 필드가 비었을 때만 안전하게 뽑는다 (기획·가격·옵션 문구는 제외) */
const BRAND_SKIP_RE = /(단독|세일|특가|최초|최저|기획|정품|공식|한정|신상|리오더|베스트|추천|런칭|쿠폰|무료|당일|예약|핫|hot|best|new|sale|md|ssg|이마트|냉동|냉장|상온|당도|특등급|햅쌀|수산|축산|농산|가공|간편|프리미엄|프리|도착|보장|역대|1위|행사|할인|신규|출시|오늘|지금|최대|연합전|모음전|컬래버|크리스마스|새해|신년|겨울|가을|봄|여름|시즌오프|정가|set|pack|증정|사은|선물|기프트|상품권|교환권|와인|맥주|생수|음료|과일|채소|정육|국산|수입|즉석|조리|리필|벌크|묶음|세트|실속|초특가|미친)/i;
export function extractBrandFromName(name) {
  const m = String(name || '').match(/^\s*\[([^\[\]]{1,20})\]\s*/);
  if (!m) return null;
  const cand = m[1].trim();
  if (cand.length < 2 || cand.length > 16) return null;
  if (/\s/.test(cand)) return null;
  if (/[^가-힣A-Za-z0-9&'.\-]/.test(cand)) return null;   // %, ,, /, + 등 포함 시 기획 문구
  if (!/^[가-힣A-Za-z]/.test(cand)) return null;
  if (BRAND_SKIP_RE.test(cand)) return null;
  return cand;
}

function toFeedProduct(site, raw, siteTotal) {
  let name = String(raw.name || '').trim();
  let brand = raw.brand || '';
  if (!brand) {
    const b = extractBrandFromName(name);
    if (b) {
      const stripped = name.replace(/^\s*\[[^\[\]]{1,20}\]\s*/, '').trim();
      if (stripped) { brand = b; name = stripped; }
    }
  }
  // 정가(originalPrice)가 없으면 할인율은 신뢰할 수 없다 → 0으로 두고 화면에도 띄우지 않는다
  const { originalPrice, discountRate } = normalizeDiscount(raw.price, raw.originalPrice, raw.discountRate);
  const p = {
    id: `${site.id}:${raw.id}`,
    site: site.id,
    siteName: site.name,
    rank: raw.rank,
    siteTotal,
    brand,
    name,
    price: raw.price,
    originalPrice,
    discountRate,
    image: raw.image || '',
    url: raw.url || '',
    category: classify({ name, brand, siteCategory: raw.siteCategory, site: site.id }),
    reviewCount: typeof raw.reviewCount === 'number' ? raw.reviewCount : null,
    rating: typeof raw.rating === 'number' ? raw.rating : null,
    crossCount: 1,
    crossSites: [],
    pct: 0,
    score: 0,
    hot: false,
    bundle: isBundleName(name),
  };
  return p;
}

/** 직전 피드에서 그대로 이어받은 상품 — 피드에는 몰 안 백분위(pct)만 남으므로 순위(rank)·몰 전체 건수(siteTotal)를 되살린다 (점수·급상승 재계산용) */
export function restoreCarriedRank(items) {
  const total = items.length;
  for (const p of items) {
    if (typeof p.rank === 'number' && p.rank >= 1 && p.siteTotal > 0) continue;
    const raw = Number(p.pct);
    const pct = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
    p.siteTotal = total;
    p.rank = total > 1 ? Math.min(total, Math.max(1, Math.round(total - pct * (total - 1)))) : 1;
  }
  return items;
}

export async function collect({ only = null, prevFeed = null, log = console.log } = {}) {
  const startedAt = Date.now();
  const prevSites = new Map((prevFeed?.sites || []).map((s) => [s.id, s]));
  const prevProductsBySite = new Map();
  for (const p of prevFeed?.products || []) {
    if (!prevProductsBySite.has(p.site)) prevProductsBySite.set(p.site, []);
    prevProductsBySite.get(p.site).push(p);
  }

  const siteReports = [];
  const products = [];
  let siteIdx = 0;
  for (const site of SITES) {
    siteIdx += 1;
    if (only && !only.includes(site.id)) {
      // 이번에 다시 긁지 않은 몰: 직전 feed.json 데이터 그대로 유지
      const old = prevProductsBySite.get(site.id) || [];
      const ps = prevSites.get(site.id);
      if (old.length) {
        products.push(...restoreCarriedRank(old));
        siteReports.push({ id: site.id, name: site.name, group: site.group, ok: ps?.ok ?? true, status: ps?.status ?? 200, count: old.length, ms: ps?.ms ?? 0, error: ps?.error ?? null, stale: !!ps?.stale, carried: true, fetchedAt: ps?.fetchedAt || null });
      }
      continue;
    }
    const t0 = Date.now();
    try {
      const raw = await site.load();
      // v1.5.1: 몰별 상한은 여기서 한 곳으로 모아 적용한다 (로더가 더 돌려줘도 SITE_CAPS 를 넘지 않는다)
      const items = raw.filter((x) => x && x.name && x.price > 0 && x.id).slice(0, capForSite(site.id));
      const total = items.length;
      for (const it of items) products.push(toFeedProduct(site, it, total));
      siteReports.push({ id: site.id, name: site.name, group: site.group, ok: total > 0, status: 200, count: total, ms: Date.now() - t0, error: total > 0 ? null : '파싱 결과 0건', stale: false, carried: false, fetchedAt: kstIso() });
      log(`  ✓ ${site.name.padEnd(10)} ${String(total).padStart(4)}건  ${String(Date.now() - t0).padStart(5)}ms`);
    } catch (e) {
      const old = prevProductsBySite.get(site.id) || [];
      const err = String(e?.message || e);
      const skipped = e?.skip === true; // 해외 IP 0B 처럼 '이번만 건너뜀' — 실패로 세지 않고 직전 목록을 유지한다
      if (old.length) products.push(...restoreCarriedRank(old)); // 직전 정상 유지
      const kept = skipped && old.length > 0;
      siteReports.push({ id: site.id, name: site.name, group: site.group, ok: kept, status: e?.status || 0, count: old.length, ms: Date.now() - t0, error: kept ? null : err, stale: old.length > 0, carried: old.length > 0, ...(skipped ? { skipped: true } : {}), fetchedAt: prevSites.get(site.id)?.fetchedAt || null });
      log(`  ${skipped ? '↷' : '✗'} ${site.name.padEnd(10)} ${skipped ? '건너뜀' : '실패'}: ${err}${old.length ? ` → 직전 ${old.length}건 유지` : ' → 0건(숨김)'}`);
    }
    if (siteIdx < SITES.length) await sleep(DELAY_MS);
  }

  // 중복 제거 ① 같은 몰·같은 상품 id ② 같은 URL · 같은 몰 옵션/색상 중복
  const uniq = [];
  const seen = new Set();
  for (const p of products) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    uniq.push(p);
  }
  const deduped = dedupeProducts(uniq);
  const dupRemoved = uniq.length - deduped.length;
  if (dupRemoved > 0) log(`  · 중복 정리 ${dupRemoved}건 제거 (${uniq.length} → ${deduped.length})`);

  markCross(deduped);
  computeScores(deduped);
  // v1.3 급상승 — 직전 feed.json 과 '몰 안 순위'를 비교해 상승 자리 수(rd)를 넣는다 (네트워크 요청 추가 없음)
  const deltaInfo = attachRankDeltas(deduped, prevFeed, new Map(siteReports.map((s) => [s.id, Number(s.count) || 0])));
  if (prevFeed) log(`  · 급상승 비교 ${deltaInfo.matched}건 (직전 ${deltaInfo.prevAt ? kstIso(new Date(deltaInfo.prevAt)).slice(11, 16) : '?'} 대비 · 신규 진입 ${deduped.length - deltaInfo.matched}건)`);
  deduped.sort((a, b) => b.score - a.score || b.pct - a.pct || String(a.id).localeCompare(String(b.id)));

  // v1.5.1 전체 상한 — 몰별 상한 합계(약 3,600건)로 보통은 걸리지 않지만, 직전 피드 이어받기 등으로 5,000건을 넘으면 종합 점수 상위 5,000건만 남긴다
  if (deduped.length > TOTAL_CAP) {
    const removed = deduped.length - TOTAL_CAP;
    deduped.splice(TOTAL_CAP);
    const keptBySite = new Map();
    for (const p of deduped) keptBySite.set(p.site, (keptBySite.get(p.site) || 0) + 1);
    for (const s of siteReports) s.count = keptBySite.get(s.id) || 0;
    log(`  · 전체 상한 ${TOTAL_CAP}건 초과 → 상위 ${TOTAL_CAP}건만 유지 (${removed}건 제외)`);
  }

  const categories = visibleCategories(deduped);
  const okSites = siteReports.filter((s) => s.ok).length;
  const failSites = siteReports.length - okSites;
  const feed = {
    app: '오늘의쇼핑',
    version: '1.5.1',
    generatedAt: kstIso(),
    generatedAtMs: Date.now(),
    prevAt: deltaInfo.prevAt,
    totals: {
      products: deduped.length,
      sitesTotal: siteReports.length,
      sitesOk: okSites,
      sitesFail: failSites,
      sample: 0,
    },
    categories,
    sites: siteReports,
    products: deduped,
  };

  const sampleLeft = deduped.filter((p) => p.sample === true || String(p.id).startsWith('sample')).length;
  feed.totals.sample = sampleLeft;
  log(`총 ${deduped.length}건 · ${okSites}/${siteReports.length}곳 성공 · ${((Date.now() - startedAt) / 1000).toFixed(1)}초 · 샘플 ${sampleLeft}건`);
  return feed;
}

/* ───────────── 피드 저장 형식 (v1.1: 가벼운 열 기반 JSON) ───────────── */

// 상품 1건을 배열 한 줄로 — 키 이름 반복을 없애 feed.json을 500KB → 260KB대로 줄인다.
// v1.3: 맨 끝에 rd(직전 대비 몰 안 순위 상승 자리 수 · null=신규 진입) 한 열만 추가한다.
export const FEED_COLS = ['id', 'site', 'brand', 'name', 'price', 'orig', 'disc', 'img', 'url', 'cat', 'cross', 'pct', 'score', 'hot', 'bundle', 'rd'];

export function encodeFeed(feed) {
  const siteIdx = new Map((feed.sites || []).map((s, i) => [s.id, i]));
  const rows = (feed.products || []).map((p) => {
    const prefix = `${p.site}:`;
    const rawId = String(p.id || '').startsWith(prefix) ? String(p.id).slice(prefix.length) : String(p.id || '');
    return [
      rawId,
      siteIdx.has(p.site) ? siteIdx.get(p.site) : p.site,
      p.brand || '',
      p.name,
      p.price,
      p.originalPrice || 0,
      p.discountRate || 0,
      p.image || '',
      p.url || '',
      p.category || 'other',
      p.crossCount || 1,
      p.pct || 0,
      p.score || 0,
      p.hot ? 1 : 0,
      p.bundle ? 1 : 0,
      typeof p.rankDelta === 'number' ? p.rankDelta : null,
    ];
  });
  const { guide, weights, ...rest } = feed;
  return { ...rest, cols: FEED_COLS, products: rows };
}

export function decodeFeed(data) {
  if (!data || !Array.isArray(data.cols) || !Array.isArray(data.products)) return data;
  if (!data.products.length || !Array.isArray(data.products[0])) return data; // 이미 객체 배열
  const sites = data.sites || [];
  const products = data.products.map((r) => {
    const o = {};
    data.cols.forEach((c, i) => { o[c] = r[i]; });
    const s = typeof o.site === 'number' ? sites[o.site] : null;
    const siteId = s ? s.id : String(o.site);
    return {
      id: `${siteId}:${o.id}`,
      site: siteId,
      siteName: s ? s.name : siteId,
      brand: o.brand || '',
      name: o.name,
      price: o.price,
      originalPrice: o.orig || null,
      discountRate: o.disc || 0,
      image: o.img || '',
      url: o.url || '',
      category: o.cat || 'other',
      crossCount: o.cross || 1,
      crossSites: [],
      pct: o.pct ?? 0,
      score: o.score ?? 0,
      hot: !!o.hot,
      bundle: !!o.bundle,
      // v1.3: rd 열이 없는 구버전 피드는 undefined(비교 정보 없음), null 은 신규 진입
      rankDelta: data.cols.includes('rd') ? (o.rd ?? null) : undefined,
    };
  });
  const { cols, ...rest } = data;
  return { ...rest, products };
}

/* ───────────── CLI ───────────── */

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const a = args.find((x) => x.startsWith(`--${name}=`));
    return a ? a.slice(name.length + 3) : null;
  };
  const only = opt('only') ? opt('only').split(',').map((s) => s.trim()).filter(Boolean) : null;
  const out = opt('out') ? path.resolve(opt('out')) : DEFAULT_OUT;
  const dry = args.includes('--dry');

  let prevFeed = null;
  if (fs.existsSync(out)) {
    try { prevFeed = decodeFeed(JSON.parse(fs.readFileSync(out, 'utf8'))); } catch { prevFeed = null; }
  }

  console.log(`오늘의쇼핑 수집 시작 ${kstIso()}${only ? ` (일부: ${only.join(', ')})` : ` (${SITES.length}곳 전부)`}`);
  const feed = await collect({ only, prevFeed });
  for (const c of feed.categories) console.log(`  · ${c.label.padEnd(4)} ${c.count}`);
  if (!dry) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(encodeFeed(feed)));
    console.log(`저장: ${out} (${fs.statSync(out).size.toLocaleString()} bytes)`);
  } else {
    console.log('--dry: 파일 저장 생략');
  }
}
