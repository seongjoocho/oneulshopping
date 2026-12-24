// 오늘의쇼핑 수집기 단위 테스트 — node --test collector/
// 실행: node --test collector/parsers.test.mjs   (또는 node collector/parsers.test.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseMusinsa, parse29cm, parseWconcept, parseNike, parseAbcmart, parseSsf, parseSsg, parseKurly,
  parseDaiso, parseHmall, parseCjonstyle, parseHwahae, parseHalfclub, decodeDevalue, hmallImageUrl,
} from './collect.mjs';
import { classify, visibleCategories, CATEGORY_IDS } from './classify.mjs';
import {
  percentile, reviewNorm, discountNorm, crossNorm, scoreProduct, computeScores, isHot,
  markCross, sortProducts, brandKey, nameTokens,
} from './ranking.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const fx = (name) => fs.readFileSync(path.join(DIR, 'fixtures', name), 'utf8');

/* ───────────── 14곳 파서 ───────────── */

const PARSER_CASES = [
  ['musinsa', 'musinsa.json', parseMusinsa, 3, '코오롱스포츠', 1, 'https://www.musinsa.com/products/'],
  ['musinsa_beauty', 'musinsa_beauty.json', parseMusinsa, 3, '클레어스', 1, 'https://www.musinsa.com/products/'],
  ['29cm', '29cm.json', parse29cm, 3, '보스', 1, 'https://www.29cm.co.kr/products/'],
  ['wconcept', 'wconcept.json', parseWconcept, 3, '하시에', 1, 'https://m.wconcept.co.kr/Product/'],
  ['nike', 'nike.html', parseNike, 3, '나이키', 1, 'https://www.nike.com/'],
  ['abcmart', 'abcmart.html', parseAbcmart, 2, '뉴발란스', 1, 'https://abcmart.a-rt.com/product?prdtNo='],
  ['ssf', 'ssf.html', parseSsf, 2, '8 seconds', 1, 'https://www.ssfshop.com/'],
  ['ssg', 'ssg.html', parseSsg, 3, '파머스픽', 1, 'https://www.ssg.com/item/'],
  ['kurly', 'kurly.json', parseKurly, 3, '압구정주꾸미', 1, 'https://www.kurly.com/goods/'],
  ['daiso', 'daiso.json', parseDaiso, 3, '마미케어', 1, 'https://www.daisomall.co.kr/pd/pdr/SCR_PDR_0001?pdNo='],
  ['hmall', 'hmall.html', parseHmall, 4, '테디크루', 1, 'https://www.hmall.com/md/pda/itemPtc?slitmCd='],
  ['cjonstyle', 'cjonstyle.json', parseCjonstyle, 3, '채컬렉티브', 1, 'https://display.cjonstyle.com/p/item/'],
  ['hwahae', 'hwahae.html', parseHwahae, 3, '잇츠스킨', 1, 'https://www.hwahae.co.kr/'],
  ['halfclub', 'halfclub.html', parseHalfclub, 100, '그레인온', 1, 'https://m.halfclub.com/product/'],
];

for (const [id, file, fn, minCount, firstBrand, firstRank, urlPrefix] of PARSER_CASES) {
  test(`parser ${id}: 상품을 뽑고 필수 필드가 모두 유효하다`, () => {
    const items = fn(fx(file));
    assert.ok(items.length >= minCount, `${id} 개수 ${items.length} < ${minCount}`);
    for (const it of items) {
      assert.ok(it.id, 'id');
      assert.ok(it.name && it.name.length > 1, `name ${it.name}`);
      assert.ok(Number.isFinite(it.price) && it.price > 0, `price ${it.price}`);
      assert.ok(Number.isFinite(it.rank) && it.rank >= 1, `rank ${it.rank}`);
      assert.match(it.image, /^https?:\/\//, `image ${it.image}`);
      assert.ok(it.url.startsWith(urlPrefix), `url ${it.url}`);
      if (it.originalPrice != null) assert.ok(it.originalPrice >= it.price, 'originalPrice >= price');
      assert.ok(it.discountRate >= 0 && it.discountRate <= 100, `discountRate ${it.discountRate}`);
    }
    const first = items[0];
    assert.equal(first.rank, firstRank);
    assert.ok(first.name.includes(String(firstBrand).slice(0, 2)) || first.brand.includes(firstBrand), `${id} 1위 브랜드: ${first.brand}`);
    // 순번이 겹치지 않는다
    const ranks = new Set(items.map((x) => x.rank));
    assert.equal(ranks.size, items.length, `${id} 순번 중복`);
  });
}

test('musinsa: 무신사 뷰티(storeCode=beauty)도 같은 파서로 뽑힌다 · 할인율→원가 역산', () => {
  const items = parseMusinsa(fx('musinsa_beauty.json'));
  assert.ok(items.length >= 2);
  const d = items.find((x) => x.discountRate > 0 && x.originalPrice);
  if (d) assert.ok(Math.abs(d.originalPrice * (1 - d.discountRate / 100) - d.price) <= Math.max(2, d.price * 0.01));
});

test('29cm: 카테고리 문자열과 이미지 도메인이 붙는다', () => {
  const [it] = parse29cm(fx('29cm.json'));
  assert.equal(it.siteCategory, '컴퓨터/디지털 음향기기');
  assert.ok(it.image.startsWith('https://img.29cm.co.kr/'));
  assert.equal(it.rating, 4.5);
  assert.equal(it.reviewCount, 6);
});

test('wconcept: reviewScore·reviewCnt 정규화', () => {
  const [it] = parseWconcept(fx('wconcept.json'));
  assert.equal(it.price, 90720);
  assert.equal(it.originalPrice, 432000);
  assert.equal(it.discountRate, 79);
  assert.ok(it.rating > 4 && it.rating <= 5);
  assert.equal(it.reviewCount, 235);
});

test('nike: FOOTWEAR → 신발 힌트, 가격·이미지·pdpUrl', () => {
  const items = parseNike(fx('nike.html'));
  assert.equal(items[0].siteCategory, '신발');
  assert.equal(items[0].brand, '나이키');
  assert.ok(items[0].url.includes('nike.com/kr/'));
});

test('abcmart: 성별 배지 span을 빼고 상품명만 남긴다', () => {
  const items = parseAbcmart(fx('abcmart.html'));
  assert.equal(items[0].name, 'CM878MC1');
  assert.equal(items[0].brand, '뉴발란스');
  assert.equal(items[0].price, 103000);
  assert.equal(items[0].originalPrice, 149000);
  assert.equal(items[0].discountRate, 30);
  assert.equal(items[0].siteCategory, '신발');
});

test('ssf: del(원가)·sale(할인율)·판매가 분리', () => {
  const items = parseSsf(fx('ssf.html'));
  assert.equal(items[0].price, 29900);
  assert.equal(items[0].originalPrice, 89900);
  assert.equal(items[0].discountRate, 67);
  assert.equal(items[0].brand, '8 seconds');
  assert.equal(items[0].rating, 4.5);
  assert.equal(items[0].reviewCount, 13);
});

test('ssg: __NEXT_DATA__ 의 itemList 40건 구조에서 상품을 찾는다', () => {
  const items = parseSsg(fx('ssg.html'));
  assert.equal(items[0].name, '당도선별 감귤 3kg/박스');
  assert.equal(items[0].price, 15980);
  assert.equal(items[0].reviewCount, 18455);
  assert.equal(items[0].rating, 4.6);
});

test('kurly: review_count "9,999+" → 9999', () => {
  const [it] = parseKurly(fx('kurly.json'));
  assert.equal(it.price, 6900);
  assert.equal(it.originalPrice, 9900);
  assert.equal(it.discountRate, 30);
  assert.equal(it.reviewCount, 9999);
});

test('daiso: 이미지 cdn 도메인, NOW_RANK 순번, 소분류 카테고리', () => {
  const [it] = parseDaiso(fx('daiso.json'));
  assert.ok(it.image.startsWith('https://cdn.daisomall.co.kr/file/PD/'));
  assert.equal(it.rank, 1);
  assert.equal(it.price, 5000);
  assert.equal(it.reviewCount, 33045);
  assert.equal(it.rating, 4.9);
  assert.equal(it.siteCategory, '패드');
});

test('hmall: 이미지 주소 규칙(10자리 코드 → static/x/y/zz/ww) · 리뷰·평점', () => {
  assert.equal(hmallImageUrl('2229195715', '2229195715_0.jpg'), 'https://image.hmall.com/static/7/5/19/29/2229195715_0.jpg');
  assert.equal(hmallImageUrl('2248157742', '2248157742_0.jpg'), 'https://image.hmall.com/static/7/7/15/48/2248157742_0.jpg');
  assert.equal(hmallImageUrl('2255229890', '2255229890_0.jpg'), 'https://image.hmall.com/static/8/9/22/55/2255229890_0.jpg');
  const items = parseHmall(fx('hmall.html'));
  assert.ok(items[0].image.startsWith('https://image.hmall.com/static/'));
  assert.equal(items[0].rating, 4.8);
  assert.equal(items[0].reviewCount, 167);
});

test('cjonstyle: hpSalePrice 대비 할인율 계산 · 프로토콜 상대 이미지', () => {
  const [it] = parseCjonstyle(fx('cjonstyle.json'));
  assert.equal(it.price, 9900);
  assert.equal(it.originalPrice, 99000);
  assert.equal(it.discountRate, 90);
  assert.ok(it.image.startsWith('https://image.cjonstyle.net/'));
  assert.equal(it.reviewCount, 1385);
  assert.equal(it.rating, 4.6);
});

test('hwahae: goods가 있으면 /goods/ 링크와 할인가 사용', () => {
  const items = parseHwahae(fx('hwahae.html'));
  assert.equal(items[0].url, 'https://www.hwahae.co.kr/products/2147732');
  const withGoods = items.find((x) => x.url.includes('/goods/'));
  assert.ok(withGoods, 'goods 상품 존재');
  assert.equal(withGoods.price, 10900);
  assert.equal(withGoods.discountRate, 27);
});

test('halfclub: devalue 평탄 배열 디코딩 · 최종가/원가/할인율', () => {
  const root = decodeDevalue(JSON.parse(fx('halfclub.html').match(/id="__NUXT_DATA__">([\s\S]*?)<\/script>/)[1]));
  assert.ok(Array.isArray(root.pinia.meta.bestProductData.data));
  const [it] = parseHalfclub(fx('halfclub.html'));
  assert.equal(it.id, '436818776');
  assert.equal(it.price, 192280); // dcPrcPc(PC 할인가)
  assert.equal(it.originalPrice, 209000);
  assert.equal(it.discountRate, 8);
  assert.ok(it.image.startsWith('https://cdn2.halfclub.com/cdn/product/'));
  assert.equal(it.siteCategory, '식품 건강식품');
});

/* ───────────── 분류기 ───────────── */

test('classify: 상품명·몰 카테고리로 8개 품목 + other', () => {
  const c = (name, siteCategory, site) => classify({ name, brand: '', siteCategory, site });
  assert.equal(c('노스페이스 하이브리드 다운'), 'padding');
  assert.equal(c('아크테릭스 세륨 후디 남성'), 'longsleeve');
  assert.equal(c('91 SHEARLING JACKET', '여성의류 아우터'), 'longsleeve');
  assert.equal(c('PWC RIBBED TEE', '여성의류 상의'), 'longsleeve');
  assert.equal(c('플라워 그래픽 테디플리스 점퍼'), 'longsleeve');
  assert.equal(c('캐시미어100 루즈핏 브이넥 풀오버'), 'knit');
  assert.equal(c('울혼방 반넥 풀오버'), 'knit');
  assert.equal(c('25FW 라이크라 핀턱 와이드 슬랙스 데님'), 'pants');
  assert.equal(c('뉴발란스 CM878MC1', '신발'), 'shoes');
  assert.equal(c('닥터세이버스 세럼 [비피다실키]'), 'beauty');
  assert.equal(c('바다포도 스킨팩 80매'), 'beauty');
  assert.equal(c('당도선별 감귤 3kg/박스'), 'food');
  assert.equal(c('[압구정주꾸미] 주꾸미 볶음 2종, 택1'), 'food');
  assert.equal(c('미네랄워터 2L*6'), 'food');
  assert.equal(c('접이식 수납 바구니'), 'living');
  assert.equal(c('요석 석회 강력 제거제 500 ml', '특수세정제'), 'living');
  assert.equal(c('한정수량 [BOSE] 보스 QC 헤드폰', '컴퓨터/디지털 음향기기'), 'living');
  assert.equal(c('알수없는상품명XYZ'), 'other');
  assert.equal(c('무엇이든', null, 'hwahae'), 'beauty');
  assert.equal(c('무엇이든', null, 'musinsa_beauty'), 'beauty');
});

test('visibleCategories: 0건 카테고리는 숨기고 전체는 항상 맨 앞', () => {
  const products = [
    { category: 'padding' }, { category: 'padding' }, { category: 'beauty' }, { category: 'other' },
  ];
  const cats = visibleCategories(products);
  assert.equal(cats[0].id, 'all');
  assert.equal(cats[0].count, 4);
  assert.deepEqual(cats.map((c) => c.id), ['all', 'padding', 'beauty']);
  assert.equal(cats.find((c) => c.id === 'padding').count, 2);
  // 모든 카테고리 id 는 정의된 9개 안에 있다
  for (const c of cats) assert.ok(CATEGORY_IDS.includes(c.id));
});

/* ───────────── 공정 순위 ───────────── */

const P = (o) => ({ site: 'a', siteName: 'A', rank: 1, siteTotal: 10, discountRate: 0, crossCount: 1, ...o });

test('percentile: 1위=1, 꼴찌=0, 중간은 선형', () => {
  assert.equal(percentile(1, 10), 1);
  assert.equal(percentile(10, 10), 0);
  assert.equal(percentile(5, 9), 0.5);
  assert.equal(percentile(1, 1), 1);
});

test('reviewNorm: 리뷰 데이터 없으면 null, 4.5·5000개 이상은 만점', () => {
  assert.equal(reviewNorm(null, null), null);
  assert.equal(reviewNorm(undefined, undefined), null);
  assert.equal(reviewNorm(5000, 5), 1);
  assert.ok(reviewNorm(5000, 4.5) > 0.8 && reviewNorm(5000, 4.5) < 1);
  assert.ok(reviewNorm(0, 3.0) === 0);
  const mid = reviewNorm(50, 4.0);
  assert.ok(mid > 0 && mid < 1);
});

test('scoreProduct: 순위가 높을수록·할인이 클수록·동시 인기일수록 높다', () => {
  const base = P({ rank: 5 });
  const top = P({ rank: 1 });
  assert.ok(scoreProduct(top) > scoreProduct(base));
  assert.ok(scoreProduct(P({ rank: 5, discountRate: 40 })) > scoreProduct(base));
  assert.ok(scoreProduct(P({ rank: 5, crossCount: 3 })) > scoreProduct(base));
  // 리뷰 신호가 있으면 가중 평균이 다시 정규화된다 (있을 때 보너스)
  const withReview = scoreProduct(P({ rank: 5, rating: 4.8, reviewCount: 3000 }));
  const noReview = scoreProduct(base);
  assert.ok(Math.abs(withReview - noReview) < 20);
  assert.equal(crossNorm(1), 0);
  assert.equal(crossNorm(2), 0.5);
  assert.equal(crossNorm(3), 1);
  assert.equal(discountNorm(50), 1);
  assert.equal(discountNorm(80), 1);
});

test('computeScores: pct·score·hot 를 채운다', () => {
  const list = [P({ id: 'a', rank: 1 }), P({ id: 'b', rank: 10, discountRate: 50 }), P({ id: 'c', rank: 4, discountRate: 45 })];
  computeScores(list);
  for (const p of list) {
    assert.ok(p.score >= 0 && p.score <= 100);
    assert.equal(typeof p.hot, 'boolean');
  }
  assert.ok(isHot(P({ rank: 4, discountRate: 45 })));
  assert.ok(isHot(P({ rank: 9, crossCount: 2 })));
  assert.ok(!isHot(P({ rank: 9, discountRate: 5 })));
});

test('교차 매칭: 같은 상품이 다른 몰에 있으면 crossCount 2 · 같은 몰끼리는 제외', () => {
  const list = [
    { id: 'a:1', site: 'a', siteName: 'A', brand: '노스페이스', name: '노스페이스 1996 눕시 패딩 블랙' },
    { id: 'b:9', site: 'b', siteName: 'B', brand: '노스페이스', name: '[정품] 노스페이스 1996 눕시 패딩 BLACK' },
    { id: 'a:2', site: 'a', siteName: 'A', brand: '노스페이스', name: '노스페이스 1996 눕시 패딩 블랙' },
    { id: 'c:3', site: 'c', siteName: 'C', brand: '아크테릭스', name: '아크테릭스 아톰 SV 후디' },
  ];
  markCross(list);
  assert.equal(list[0].crossCount, 2);
  assert.equal(list[1].crossCount, 2);
  assert.deepEqual(list[0].crossSites.sort(), ['A', 'B']);
  assert.equal(list[3].crossCount, 1);
  assert.deepEqual(list[3].crossSites, []);
});

test('교차 매칭: 브랜드가 달라도 이름이 거의 같으면 같은 상품으로 묶는다', () => {
  const list = [
    { id: 'a:1', site: 'a', siteName: 'A', brand: '', name: '닥터세이버스 세럼 비피다실키 30ml' },
    { id: 'b:2', site: 'b', siteName: 'B', brand: '잇츠스킨', name: '닥터세이버스 세럼 비피다실키 30ml' },
  ];
  markCross(list);
  assert.equal(list[0].crossCount, 2);
});

test('교차 매칭: 서로 다른 상품은 묶지 않는다', () => {
  const list = [
    { id: 'a:1', site: 'a', siteName: 'A', brand: '노스페이스', name: '노스페이스 1996 눕시 패딩 블랙' },
    { id: 'b:2', site: 'b', siteName: 'B', brand: '노스페이스', name: '노스페이스 키즈 플리스 후디 그레이' },
  ];
  markCross(list);
  assert.equal(list[0].crossCount, 1);
  assert.equal(brandKey('노스페이스'), '노스페이스');
  assert.ok(nameTokens('[정품] 노스페이스 1996 눕시 패딩 BLACK').includes('1996'));
});

test('정렬: 종합 | 인기순 | 할인순', () => {
  const list = [
    P({ id: 'a', rank: 9, siteTotal: 10, discountRate: 60, score: 40, pct: 0.1 }),
    P({ id: 'b', rank: 1, siteTotal: 10, discountRate: 5, score: 70, pct: 1 }),
    P({ id: 'c', rank: 3, siteTotal: 10, discountRate: 30, score: 60, pct: 0.78 }),
  ];
  assert.deepEqual(sortProducts(list, 'score').map((x) => x.id), ['b', 'c', 'a']);
  assert.deepEqual(sortProducts(list, 'popular').map((x) => x.id), ['b', 'c', 'a']);
  assert.deepEqual(sortProducts(list, 'discount').map((x) => x.id), ['a', 'c', 'b']);
  // 원본 배열은 건드리지 않는다
  assert.equal(list[0].id, 'a');
});
