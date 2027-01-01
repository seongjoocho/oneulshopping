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
  parseEql, parseGsshop, parseShinsegae, parseNbkorea, parseKolonmall, parseFolderstyle, parseAuction,
  parseZigzag, zigzagDiagnostics, restoreCarriedRank, collect,
  loadZigzag, fetchZigzagText, curlGetZigzag, parseZigzagCurlOutput,
  decodeBody, SITES, SITE_CAPS, TOTAL_CAP, capForSite,
  parseHwahaeRanking, parseShinsegaeList, ZIGZAG_EXTRA_CATEGORIES,
  extractBrandFromName, normalizeDiscount, encodeFeed, decodeFeed,
  parseKolonmallGraphql, load29cmPaged, loadWconceptPaged, loadKolonmallBest, loadAbcmartPaged,
  CM29_CATEGORIES, WCONCEPT_DATE_TYPES, ABCMART_RANK_TABS, KOLONMALL_BEST_QUERY, KOLONMALL_GRAPHQL_URL,
  parseNikeWall, loadNike, NIKE_WALL_URL, NIKE_MAX_PAGES, ssgRankingMeta, parseSsgArea, loadSsgPaged,
  SSG_RANKING_URL, SSG_AREA_URL, SSG_MAX_PAGES, parseHmallBest, loadHmallBest, HMALL_BEST_URL,
  loadHwahaePaged, HWAHAE_RANKING_IDS,
  loadNbkoreaPaged, isNbkoreaOverseasBlock, decodeHtmlEntities,
  loadFolderstyle, folderstylePageUrl, FOLDERSTYLE_PAGE_SIZE, FOLDERSTYLE_MAX_PAGES,
} from './collect.mjs';
import { classify, visibleCategories, CATEGORY_IDS } from './classify.mjs';
import {
  percentile, reviewNorm, discountNorm, crossNorm, scoreProduct, computeScores, isHot,
  markCross, sortProducts, brandKey, nameTokens, dedupeProducts, isBundleName, colorFreeName, BUNDLE_PENALTY,
  attachRankDeltas, riseRatio,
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
  ['eql', 'eql.html', parseEql, 4, 'RANGE', 1, 'https://www.eqlstore.com/product/'],
  ['gsshop', 'gsshop.html', parseGsshop, 3, '보리담은', 1, 'https://with.gsshop.com/prd/prd.gs?prdid='],
  ['shinsegae', 'shinsegae.html', parseShinsegae, 4, '카라', 1, 'https://m.shinsegaetvshopping.com/display/detail/'],
  ['nbkorea', 'nbkorea.html', parseNbkorea, 3, '뉴발란스', 1, 'https://www.nbkorea.com/product/productDetail.action?styleCode='],
  ['kolonmall', 'kolonmall.html', parseKolonmall, 3, '커스텀멜로우', 1, 'https://www.kolonmall.com/Product/'],
  ['folderstyle', 'folderstyle.html', parseFolderstyle, 3, '크록스', 1, 'https://www.folderstyle.com/shop/shopdetail.html?branduid='],
  ['zigzag', 'zigzag.html', parseZigzag, 3, '스파오', 1, 'https://zigzag.kr/catalog/products/'],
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

/* ───────────── v1.3.1 신규 7곳 파서 ───────────── */

test('eql: 주석 처리된 가격은 무시 · 정가/할인율/현재가 · 순번 연속', () => {
  const items = parseEql(fx('eql.html'));
  assert.equal(items.length, 4);
  assert.equal(items[0].price, 101760);
  assert.equal(items[0].originalPrice, 159000);
  assert.equal(items[0].discountRate, 36);
  assert.equal(items[0].brand, 'RANGE');
  assert.equal(items[0].url, 'https://www.eqlstore.com/product/GR8I26101516573/detail');
  assert.ok(items[0].image.startsWith('https://cdn.eqlstore.com/'));
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3, 4]);
});

test('gsshop: 원가 없는 상품은 할인율 0 · 평점/상품평 · rank 링크', () => {
  const items = parseGsshop(fx('gsshop.html'));
  assert.equal(items.length, 3);
  assert.equal(items[0].price, 20610);
  assert.equal(items[0].originalPrice, 22900);
  assert.equal(items[0].discountRate, 10);
  assert.equal(items[0].rating, 4.7);
  assert.equal(items[0].reviewCount, 102);
  const noOrig = items[2];
  assert.equal(noOrig.originalPrice, null);
  assert.equal(noOrig.discountRate, 0);
  assert.equal(noOrig.price, 9900);
  assert.equal(noOrig.reviewCount, 4794);
  assert.ok(noOrig.url.includes('prdid=1013850847'));
});

test('shinsegae: 할인·원가 없는 상품(null) · 브랜드 · 랭킹 번호', () => {
  const items = parseShinsegae(fx('shinsegae.html'));
  assert.equal(items.length, 4);
  assert.equal(items[0].name, '카라 오버핏 핸드메이드코트YMSH23FW953');
  assert.equal(items[0].price, 112620);
  assert.equal(items[0].originalPrice, 119800);
  assert.equal(items[0].discountRate, 6);
  assert.equal(items[2].brand, '페이지플린');
  const noDisc = items[3];
  assert.equal(noDisc.rank, 7);
  assert.equal(noDisc.originalPrice, null);
  assert.equal(noDisc.discountRate, 0);
  assert.equal(noDisc.price, 27900);
  assert.ok(noDisc.url.endsWith('/display/detail/1005197287'));
});

test('nbkorea: style-color id · data-src 이미지 · 상세 링크', () => {
  const items = parseNbkorea(fx('nbkorea.html'));
  assert.equal(items.length, 3);
  assert.equal(items[0].id, 'NBPFZX102K-19');
  assert.equal(items[0].brand, '뉴발란스');
  assert.equal(items[0].name, 'W480SK5 (4E)');
  assert.equal(items[0].price, 99000);
  assert.equal(items[0].url, 'https://www.nbkorea.com/product/productDetail.action?styleCode=NBPFZX102K&colCode=19&cIdx=1385');
  assert.ok(items[0].image.startsWith('https://image.nbkorea.com/NBRB_Product/'));
});

test('kolonmall: Next RSC flight 안 bestItems.results JSON 을 꺼낸다', () => {
  const items = parseKolonmall(fx('kolonmall.html'));
  assert.equal(items.length, 3);
  assert.equal(items[0].id, 'CQCAW25714BKX');
  assert.equal(items[0].brand, '커스텀멜로우');
  assert.equal(items[0].price, 148490);
  assert.equal(items[0].originalPrice, 479000);
  assert.equal(items[0].discountRate, 69);
  assert.equal(items[1].id, 'CWUAW25911BKX');
  assert.ok(items[0].image.startsWith('https://images.kolonmall.com/'));
  assert.equal(items[0].url, 'https://www.kolonmall.com/Product/CQCAW25714BKX');
});

test('folderstyle: 상대 이미지 → 절대 URL · 할인율 [62%] · branduid 링크', () => {
  const items = parseFolderstyle(fx('folderstyle.html'));
  assert.equal(items.length, 3);
  assert.equal(items[0].id, '1100282508');
  assert.equal(items[0].price, 19000);
  assert.equal(items[0].originalPrice, 49900);
  assert.equal(items[0].discountRate, 62);
  assert.equal(items[0].image, 'https://www.folderstyle.com/shopimages/abcfolder/0040040002482.jpg?1795415412');
  assert.equal(items[0].url, 'https://www.folderstyle.com/shop/shopdetail.html?branduid=1100282508');
});

test('auction: EUC-KR(ks_c_5601-1987) 본문을 디코드해야 한글이 깨지지 않는다', () => {
  const bytes = fs.readFileSync(path.join(DIR, 'fixtures', 'auction.html'));
  const html = decodeBody(bytes, 'text/html; charset=ks_c_5601-1987');
  const items = parseAuction(html);
  assert.equal(items.length, 3);
  assert.equal(items[0].name, '더 시에나 리조트(제주 호텔/서귀포/서귀포시)');
  assert.equal(items[0].price, 559650);
  assert.equal(items[0].image, 'https://image.auction.co.kr/itemimage/50/94/42/50944210b3.jpg');
  assert.equal(items[0].url, 'https://itempage3.auction.co.kr/detailview.aspx?ItemNo=D550274406');
  assert.equal(items[2].originalPrice, 44660);
  assert.equal(items[2].discountRate, 69);
  assert.equal(items[2].price, 13400);
  // UTF-8 로 잘못 디코드했을 때와 다른 한글 (깨짐 방지 회귀)
  const wrong = decodeBody(bytes, 'text/html; charset=utf-8');
  assert.ok(!parseAuction(wrong).some((x) => x.name === items[0].name));
});

/* ───────────── v1.6.3: HTML 엔티티 디코딩 보강 ───────────── */

test('v1.6.3 decodeHtmlEntities: named 기본 · &#숫자; · &#xhex; (옥션 &#183; → ·)', () => {
  assert.equal(decodeHtmlEntities('A &amp; B &lt;c&gt; &quot;d&quot; &#39;e&#x27; &apos;f&apos;'), 'A & B <c> "d" \'e\' \'f\'');
  assert.equal(decodeHtmlEntities('나이키 &#183; 에어포스'), '나이키 · 에어포스');
  assert.equal(decodeHtmlEntities('&middot; &hellip; &ndash; &mdash; &nbsp;x &frasl;'), '· … – —  x /');
  assert.equal(decodeHtmlEntities('&#x2013; &#8211; &#x1F600;'), '– – 😀');
  // 이중 인코딩은 한 번만 풀린다(알 수 없는 엔티티·범위 밖 코드는 그대로)
  assert.equal(decodeHtmlEntities('&amp;lt; &amp;quot;'), '&lt; &quot;');
  assert.equal(decodeHtmlEntities('&unknown; &#0; &#x110000; &#99999999;'), '&unknown; &#0; &#x110000; &#99999999;');
  assert.equal(decodeHtmlEntities(''), '');
  assert.equal(decodeHtmlEntities(null), '');
});

test('v1.6.3 auction: 상품명 안의 &#183; 같은 숫자 엔티티도 사람이 읽는 글자로 나온다', () => {
  const html = `<ul class="list__best-items"><li class="box_best-item-wrap" data-id="A1">
<div class="rank">1</div>
<h4 class="text__item-title"><a href="#">나이키 &#183; 에어포스 &amp; 더블 &#x27;테스트&#39;</a></h4>
<strong class="text__normal-price">99,000</strong>
<img src="//image.auction.co.kr/a.jpg">
</li></ul>`;
  const items = parseAuction(html);
  assert.equal(items.length, 1);
  assert.equal(items[0].name, "나이키 · 에어포스 & 더블 '테스트'");
  assert.equal(items[0].image, 'https://image.auction.co.kr/a.jpg');
});

test('v1.3.1: 신규 7곳이 SITES 에 들어 있다 (전체 22곳은 아래 v1.4 테스트)', () => {
  for (const id of ['eql', 'gsshop', 'shinsegae', 'nbkorea', 'kolonmall', 'folderstyle', 'auction']) {
    assert.ok(SITES.some((s) => s.id === id), id);
  }
});

/* ───────────── v1.4: 22번째 지그재그 ───────────── */

test('v1.4: 수집 대상 22곳 — 신규 7곳 + 22번째 지그재그가 SITES 끝에 들어 있다', () => {
  assert.equal(SITES.length, 22);
  const zz = SITES[SITES.length - 1];
  assert.equal(zz.id, 'zigzag');
  assert.equal(zz.name, '지그재그');
  assert.equal(zz.group, '패션');
});

test('zigzag: CnvProductCard JSON — 상품명·판매가·정가·할인율·리뷰·샵·이미지·URL (실측 HTML 픽스처)', () => {
  const items = parseZigzag(fx('zigzag.html'));
  assert.equal(items.length, 3);
  const [a, b, c] = items;
  assert.equal(a.id, '171834823');
  assert.equal(a.rank, 1);
  assert.equal(a.name, '[백지헌PICK/신규컬러💖][소프트얀] 딥 브이넥 니트_SPKWG49G01');
  assert.equal(a.brand, '스파오');                    // shop.name
  assert.equal(a.price, 19430);                        // final_price
  assert.equal(a.originalPrice, 29900);                // max_price
  assert.equal(a.discountRate, 35);                    // final_price_discount_rate
  assert.equal(a.reviewCount, 3559);                   // "3,559"
  assert.equal(a.rating, 4.9);
  assert.equal(a.image, 'https://cf.product-image.s.zigzag.kr/original/d/2026/12/7/25938_202612070817330382_10929.gif?width=400&height=400&quality=80&format=webp');
  assert.ok(!a.image.includes('/cms/'), '배지 이미지가 아니라 상품 이미지');
  assert.equal(a.url, 'https://zigzag.kr/catalog/products/171834823');
  // \u0026 이스케이프가 & 로 풀리고, 리뷰 없음(null)은 null 로 남는다
  assert.equal(b.name, '[울] 브이넥&꽈배기 머핀 울 브이넥 니트 (3사이즈 제작/연말/여행)');
  assert.equal(b.brand, '유라타임');
  assert.equal(b.price, 18560);
  assert.equal(b.originalPrice, 25700);
  assert.equal(b.discountRate, 28);
  assert.equal(b.reviewCount, 4317);
  assert.equal(b.rating, 4.7);
  assert.equal(c.id, '174244410');
  assert.equal(c.brand, '히니크');
  assert.equal(c.price, 26190);
  assert.equal(c.originalPrice, 40000);
  assert.equal(c.discountRate, 35);
  assert.equal(c.reviewCount, null);
  assert.equal(c.rating, null);
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3]);
  // 같은 페이지를 두 번 붙여도 같은 상품 id 는 1건만
  assert.equal(parseZigzag(fx('zigzag.html') + fx('zigzag.html')).length, 3);
});

test('zigzag: Next.js RSC flight 처럼 따옴표가 이스케이프돼 있어도 같은 결과', () => {
  const html = fx('zigzag.html');
  const escaped = html.replace(/"/g, '\\"'); // flight 문자열 안에 박힌 모양
  assert.ok(zigzagDiagnostics(escaped).escaped);
  assert.equal(zigzagDiagnostics(escaped).finalPrice, 0);
  const items = parseZigzag(escaped);
  assert.equal(items.length, 3);
  assert.equal(items[0].id, '171834823');
  assert.equal(items[0].price, 19430);
  assert.equal(items[0].brand, '스파오');
  assert.equal(items[0].reviewCount, 3559);
  assert.equal(items[0].image, parseZigzag(html)[0].image);
  assert.deepEqual(items.map((x) => x.id), ['171834823', '166884106', '174244410']);
});

test('zigzag: JSON 경계가 깨져도 final_price 주변 글자에서 정규식으로 건져 낸다', () => {
  const broken = fx('zigzag.html').replaceAll('"color_option_list":null', '"color_option_list":undefined');
  const items = parseZigzag(broken);
  assert.equal(items.length, 3);
  assert.equal(items[0].price, 19430);
  assert.equal(items[0].brand, '스파오');
  assert.equal(items[0].reviewCount, 3559);
  assert.equal(items[2].reviewCount, null);
});

test('zigzag: 해외 IP CloudFront 0B 응답은 빈 배열 — 예외 없이 건너뛴다', () => {
  assert.deepEqual(parseZigzag(''), []);
  assert.deepEqual(parseZigzag('   \n'), []);
  assert.deepEqual(parseZigzag('Just a moment...'), []);
  const d = zigzagDiagnostics('');
  assert.equal(d.bytes, 0);
  assert.equal(d.cardPrice, 0);
  assert.equal(d.finalPrice, 0);
  assert.equal(d.escaped, false);
  // 211KB 급 HTML 인데 상품 카드가 하나도 없으면 0건 + 진단 카운트
  const noCard = '<html><body>' + 'x'.repeat(500) + '</body></html>';
  assert.deepEqual(parseZigzag(noCard), []);
  assert.equal(zigzagDiagnostics(noCard).bytes > 500, true);
});

test('v1.4 이어받은 상품: pct → rank·siteTotal 복원 (이어받아도 점수가 0으로 무너지지 않는다)', () => {
  const items = [{ pct: 1 }, { pct: 0.5 }, { pct: 0 }];
  restoreCarriedRank(items);
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3]);
  assert.deepEqual(items.map((x) => x.siteTotal), [3, 3, 3]);
  const single = [{ pct: 0 }];
  restoreCarriedRank(single);
  assert.equal(single[0].rank, 1);
  assert.equal(single[0].siteTotal, 1);
});

test('zigzag: 0B(건너뜀)면 collect 가 직전 피드의 지그재그 상품을 지키고 전체 수집을 깨지 않는다', async () => {
  const zz = SITES.find((s) => s.id === 'zigzag');
  const origLoad = zz.load;
  zz.load = async () => {
    const e = new Error('빈 응답(0B · HTTP 200) — 해외 IP CloudFront 차단 · 국내 IP(갤럭시북)만 수집');
    e.skip = true;
    e.status = 200;
    throw e;
  };
  const base = { originalPrice: null, discountRate: 0, image: '', url: '', category: 'other', reviewCount: null, rating: null, crossCount: 1, crossSites: [], hot: false, bundle: false, rankDelta: null };
  const prevFeed = {
    generatedAtMs: 1700000000000,
    sites: [
      { id: 'musinsa', name: '무신사', group: '패션', ok: true, count: 1 },
      { id: 'zigzag', name: '지그재그', group: '패션', ok: true, count: 2 },
    ],
    products: [
      { ...base, id: 'musinsa:1', site: 'musinsa', siteName: '무신사', brand: '나이키', name: '나이키 에어 맥스 엑시', price: 83000, url: 'https://www.musinsa.com/products/1', category: 'shoes', pct: 1, score: 80 },
      { ...base, id: 'zigzag:169746777', site: 'zigzag', siteName: '지그재그', brand: '메이빈스', name: '라미 쉬폰 미니 원피스', price: 19430, originalPrice: 29900, discountRate: 35, image: 'https://cf.image-farm.s.zigzag.kr/a.png', url: 'https://zigzag.kr/catalog/products/169746777', pct: 1, score: 90, hot: true },
      { ...base, id: 'zigzag:161109256', site: 'zigzag', siteName: '지그재그', brand: '슬로우앤드', name: '[단독] 웜기모 와플 와이드 슬랙스', price: 22900, originalPrice: 30500, discountRate: 25, image: 'https://cf.image-farm.s.zigzag.kr/b.png', url: 'https://zigzag.kr/catalog/products/161109256', pct: 0, score: 60 },
    ],
  };
  try {
    const feed = await collect({ only: ['zigzag'], prevFeed, log: () => {} });
    const report = feed.sites.find((s) => s.id === 'zigzag');
    assert.equal(report.ok, true);          // 실패가 아니라 '건너뜀'
    assert.equal(report.skipped, true);
    assert.equal(report.stale, true);       // 직전 목록 유지
    assert.equal(report.carried, true);
    assert.equal(report.count, 2);
    assert.equal(report.error, null);
    const kept = feed.products.filter((p) => p.site === 'zigzag');
    assert.equal(kept.length, 2);
    assert.deepEqual(kept.map((p) => p.id).sort(), ['zigzag:161109256', 'zigzag:169746777']);
    assert.equal(kept.find((p) => p.id === 'zigzag:169746777').pct, 1); // 점수·순위가 0으로 무너지지 않는다
    assert.ok(kept.find((p) => p.id === 'zigzag:169746777').score > 50);
    assert.equal(feed.totals.sitesFail, 0); // 전체 수집은 정상
    assert.equal(feed.totals.sitesOk, 2);
  } finally {
    zz.load = origLoad;
  }
});

test('zigzag: 직전 피드에 지그재그가 없고 0B 면 실패로 기록하고 나머지는 그대로 수집한다', async () => {
  const zz = SITES.find((s) => s.id === 'zigzag');
  const origLoad = zz.load;
  zz.load = async () => { const e = new Error('빈 응답(0B · HTTP 200)'); e.skip = true; e.status = 200; throw e; };
  try {
    const feed = await collect({ only: ['zigzag'], prevFeed: null, log: () => {} });
    const report = feed.sites.find((s) => s.id === 'zigzag');
    assert.equal(report.ok, false);
    assert.equal(report.skipped, true);
    assert.equal(report.count, 0);
    assert.ok(String(report.error).includes('0B'));
    assert.equal(feed.totals.products, 0);
  } finally {
    zz.load = origLoad;
  }
});

/* ───────────── v1.4.2: 지그재그 curl 폴백 (Node fetch 0B → curl.exe) ───────────── */

test('v1.4.2 zigzag: Node fetch 가 0B(HTTP 200)면 curl 폴백을 딱 1회 불러 실측 HTML 을 받아 파싱한다', async () => {
  const html = fx('zigzag.html');
  let curlCalls = 0;
  const items = await loadZigzag({
    getTextFn: async () => ({ status: 200, text: '' }),
    curlFn: (url, opts) => {
      curlCalls += 1;
      assert.equal(url, 'https://zigzag.kr/categories/-1');
      assert.equal(opts.headers.Accept, 'text/html,application/xhtml+xml');
      return { status: 200, text: html, bytes: Buffer.byteLength(html), via: 'curl' };
    },
  });
  assert.equal(curlCalls, 1);
  assert.equal(items.length, 3);
  assert.equal(items[0].id, '171834823');
  assert.equal(items[0].price, 19430);
});

test('v1.4.2 zigzag: 정상 응답(HTTP 200 · 1,000자 이상)이면 curl 은 부르지 않는다', async () => {
  const html = fx('zigzag.html');
  assert.ok(html.trim().length >= 1000, '픽스처가 폴백 임계값보다 커야 한다');
  let curlCalls = 0;
  const r = await fetchZigzagText({
    getTextFn: async () => ({ status: 200, text: html }),
    curlFn: () => { curlCalls += 1; return { status: 200, text: '' }; },
  });
  assert.equal(curlCalls, 0);
  assert.equal(r.via, 'fetch');
  assert.equal(r.status, 200);
  assert.equal(parseZigzag(r.text).length, 3);
});

test('v1.4.2 zigzag: 1,000자 미만 응답도 curl 로 폴백하고, curl 이 더 길지 않으면 원래 fetch 응답을 유지한다', async () => {
  let curlCalls = 0;
  const r = await fetchZigzagText({
    getTextFn: async () => ({ status: 200, text: 'short' }),
    curlFn: () => { curlCalls += 1; return { status: 200, text: '' }; },
  });
  assert.equal(curlCalls, 1);
  assert.equal(r.via, 'fetch');
  assert.equal(r.status, 200);
  assert.equal(r.text, 'short');
});

test('v1.4.2 zigzag: fetch 가 던진 네트워크 오류는 curl 이 채우지 못하면 그대로 다시 던진다', async () => {
  let curlCalls = 0;
  await assert.rejects(
    () => loadZigzag({
      getTextFn: async () => { throw new Error('fetch failed'); },
      curlFn: () => { curlCalls += 1; throw new Error('curl 없음'); },
    }),
    /fetch failed/,
  );
  assert.equal(curlCalls, 1);
});

test('v1.4.2 zigzag: fetch·curl 모두 0B 면 기존 e.skip(직전 목록 유지)으로 건너뛴다', async () => {
  let curlCalls = 0;
  await assert.rejects(
    () => loadZigzag({
      getTextFn: async () => ({ status: 200, text: '' }),
      curlFn: () => { curlCalls += 1; return { status: 200, text: '', bytes: 0, via: 'curl' }; },
    }),
    (e) => {
      assert.equal(e.skip, true);
      assert.equal(e.status, 200);
      assert.ok(String(e.message).includes('0B'), e.message);
      return true;
    },
  );
  assert.equal(curlCalls, 1);
});

test('v1.4.2 zigzag: curl 도 403 차단 페이지를 주면 채택하지 않고 기존처럼 0B skip(직전 목록 유지) 으로 남긴다', async () => {
  await assert.rejects(
    () => loadZigzag({
      getTextFn: async () => ({ status: 200, text: '' }),
      curlFn: () => ({ status: 403, text: '<html>Request blocked</html>', bytes: 30, via: 'curl' }),
    }),
    (e) => {
      assert.equal(e.skip, true);
      assert.equal(e.status, 200);
      assert.ok(String(e.message).includes('0B'), e.message);
      return true;
    },
  );
});

test('v1.4.2 zigzag: curlGetZigzag 는 curl.exe(win32)·-sS -L -m 20·UA·헤더로 실행하고 -w 상태 마커로 본문과 HTTP 상태를 분리한다', () => {
  const html = '<html>' + '가'.repeat(40) + '</html>';
  let seen = null;
  const r = curlGetZigzag('https://zigzag.kr/categories/-1', {
    bin: 'curl.exe',
    exec: (bin, args, opts) => {
      seen = { bin, args, opts };
      return Buffer.concat([Buffer.from(html, 'utf8'), Buffer.from('\n__ZIGZAG_HTTP__200')]);
    },
  });
  assert.equal(seen.bin, 'curl.exe');
  assert.equal(seen.args[0], '-sS');
  assert.equal(seen.args[2], '-m');
  assert.equal(seen.args[3], '20');
  assert.equal(seen.args[4], '-A');
  assert.ok(String(seen.args[5]).startsWith('Mozilla/5.0'));
  assert.ok(seen.args.includes('Accept-Language: ko-KR,ko;q=0.9'));
  assert.ok(seen.args.includes('Accept: text/html,application/xhtml+xml'));
  assert.ok(seen.args.includes('Referer: https://zigzag.kr/'));
  assert.ok(seen.args.includes('-w'));
  assert.ok(seen.args.includes('-w') && seen.args[seen.args.indexOf('-w') + 1].endsWith('__ZIGZAG_HTTP__%{http_code}'));
  assert.equal(seen.args[seen.args.length - 1], 'https://zigzag.kr/categories/-1');
  assert.ok(seen.opts.maxBuffer >= 8 * 1024 * 1024);
  assert.equal(r.status, 200);
  assert.equal(r.via, 'curl');
  assert.equal(r.text, html);
  assert.equal(r.bytes, Buffer.byteLength(html));
});

test('v1.4.2 zigzag: parseZigzagCurlOutput — 마커가 없거나 상태 코드가 없으면 null, 본문 끝 개행 하나만 떼어낸다', () => {
  assert.equal(parseZigzagCurlOutput('no marker here'), null);
  assert.equal(parseZigzagCurlOutput('x__ZIGZAG_HTTP__abc'), null);
  assert.deepEqual(parseZigzagCurlOutput('abc\n__ZIGZAG_HTTP__403'), { status: 403, text: 'abc', bytes: 3 });
  assert.deepEqual(parseZigzagCurlOutput('abc\n\n__ZIGZAG_HTTP__200'), { status: 200, text: 'abc\n', bytes: 4 });
});

test('v1.3.1 분류: 뉴발란스 모델코드·폴더(신발 랭킹) — 신발이 아우터·패딩으로 새지 않는다', () => {
  assert.equal(C('W480SK5 (4E)', '뉴발란스'), 'shoes');
  assert.equal(C('MT410GC5 (2E)', '뉴발란스'), 'shoes');
  assert.equal(C('ML2002R0', '뉴발란스'), 'shoes');
  assert.equal(C('M1906RER', '뉴발란스'), 'shoes');
  assert.equal(C('U74096I', '뉴발란스'), 'shoes');
  assert.equal(C('U992GY (GREY)', '뉴발란스'), 'shoes');
  // 폴더 랭킹은 siteCategory '신발' — '코트'·'다운'이 들어간 신발도 신발
  assert.equal(C('나이키 코트 비전 로우 P NB', '', '신발', 'folderstyle'), 'shoes');
  assert.equal(C('나이키 다운시프터 14', '', '신발', 'folderstyle'), 'shoes');
  assert.equal(C('아디다스 그랜드 코트 컴포트', '', '신발', 'folderstyle'), 'shoes');
  // 뉴발란스라도 의류는 그대로 의류
  assert.equal(C('UNI 에센셜 클래식 기모 와이드 팬츠', '뉴발란스'), 'pants');
});

/* ───────────── 분류기 ───────────── */

test('classify: 상품명·몰 카테고리로 품목 + other (v1.1 아우터 분리)', () => {
  const c = (name, siteCategory, site) => classify({ name, brand: '', siteCategory, site });
  assert.equal(c('노스페이스 하이브리드 다운'), 'padding');
  assert.equal(c('아크테릭스 세륨 후디 남성'), 'padding');
  assert.equal(c('91 SHEARLING JACKET', '여성의류 아우터'), 'outer');
  assert.equal(c('PWC RIBBED TEE', '여성의류 상의'), 'longsleeve');
  assert.equal(c('플라워 그래픽 테디플리스 점퍼'), 'outer');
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
  assert.equal(c('한정수량 [BOSE] 보스 QC 헤드폰', '컴퓨터/디지털 음향기기'), 'other');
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

/* ═════════════ v1.1 회귀 — 교차 QA 치명·권장 케이스 전수 ═════════════ */

const C = (name, brand = '', siteCategory = '', site = '') => classify({ name, brand, siteCategory, site });

test('v1.1 분류: 아우터 탭 분리 — 코트·자켓·점퍼·무스탕·시어링·플리스는 긴팔/패딩이 아니다', () => {
  assert.equal(C('캐시미어 블렌드 오버사이즈 미니멀 발마칸 코트 [헤더 브라운]'), 'outer');
  assert.equal(C('26FW [HIS] 발마칸 코트 - 블랙 HRCO6F802BK', '헤지스', '남성의류 코트'), 'outer');
  assert.equal(C('[아르노] WOMAN 리버시블 무스탕 더플 코트 [BLACK]'), 'outer');
  assert.equal(C('칼라넥 미디 무스탕 - 브라운', '8 seconds'), 'outer');
  assert.equal(C('더플 무스탕 - 아이보리', '8 seconds'), 'outer');
  assert.equal(C('UNISEX REVERSIBLE SHEARLING JACKET LIGHT BEIGE_UDJU5D121I1', '던스트'), 'outer');
  assert.equal(C('FOX FUR HOODED GOOSE DOWN JACKET [3COLORS]', '하시에'), 'padding');
  assert.equal(C('플라워 그래픽 테디플리스 점퍼 - 브라운', '8 seconds'), 'outer');
  assert.equal(C('후리스 반집업 탑_셋업 - 애쉬', '8 seconds'), 'outer');
  assert.equal(C('남성 페이크 무스탕 자켓_AAG4FP1106', '지오지아'), 'outer');
  assert.equal(C('여성 롱기장 발마칸 핸드메이드 코트 BF607E-56N', 'LACOSTE'), 'outer');
});

test('v1.1 분류: 패딩/바지/신발 우선순위 — 패딩팬츠·구스다운 팬츠→바지, 패딩 슬립온·방한화→신발', () => {
  assert.equal(C('메시제이 26FW 커브드 퀼팅 퍼 패딩팬츠 3종', '메시제이'), 'pants');
  assert.equal(C('26FW신상 여성 구스다운 컴포터블 팬츠_블랙_HD5WLPT962', '데니스골프'), 'pants');
  assert.equal(C('르까프 26FW 이지스텝 패딩 슬립온 여성용', '르까프'), 'shoes');
  assert.equal(C('패딩 방한화(여) 스노우히트', '월드컵'), 'shoes');
  assert.equal(C('푸퍼 버클 슬립 온', '휠라'), 'shoes');
  assert.equal(C('FOX FUR BELTED GOOSE DOWN [3COLORS]', '하시에'), 'padding');
  assert.equal(C('[빙빙 PICK] (1차 리오더) COLLARLESS QUILTED PADDING JACKET [CREAM]', '하시에'), 'padding');
  assert.equal(C('Fur collar long padding_2 Colors', '슬로우롤리'), 'padding');
  // 알파카의 '파카'는 파카가 아니다
  assert.equal(C('알파카 블렌드 하이넥 싱글 맥코트_C264MSG365', '씨씨콜렉트'), 'outer');
  assert.equal(C('소프트 알파카 헨리넥 니트_블루', '케리두'), 'knit');
});

test('v1.1 분류: 니트 오염 차단 — 캐시미어 코트→아우터, 캐시미어 팬츠→바지, 캐시미어 머플러·니트 장갑→기타', () => {
  assert.equal(C('캐시미어 코트'), 'outer');
  assert.equal(C('CASHMERE 100 맥코트 - 차콜 그레이 HRCO6F803CG', '헤지스'), 'outer');
  assert.equal(C('캐시미어 블렌드 플레어 기모코듀로이 팬츠', '지스튜디오'), 'pants');
  assert.equal(C('100% 캐시미어 숄 머플러 Muffler Shawl LARGO (4color)', '프레조'), 'other');
  assert.equal(C('PURE CASHMERE MUFFLER [BLUE]', '르셉템버'), 'other');
  assert.equal(C('니트 시그니처 장갑 - 블랙 HFWW801CGLBLK', '헌터'), 'other');
  assert.equal(C('pendant knit gloves_16colors', '마스마룰즈'), 'other');
  assert.equal(C('알파카 블렌드 리브드 비니 HT8210 6컬러', '타티아나'), 'other');
  assert.equal(C('울 버튼 니트 케이블 바라클라바', '누아트스튜디오'), 'other');
  assert.equal(C('ALPACA SLIM KNIT LONG SKIRT (5COLOR)', '에브모우'), 'other');
  assert.equal(C('MJ Pom-Pom Trim Knit Muffler / IVORY', '문선 아카이브'), 'other');
  assert.equal(C('스카프 세트 카디건 - 그레이', '8 seconds'), 'knit');
  assert.equal(C('라운드 스카프 니트 차콜 VW858', '브아빗포우먼'), 'knit');
});

test('v1.1 분류: 긴팔 탭에서 수트·원피스·스커트·코트·점퍼·반팔·민소매 제외', () => {
  for (const name of [
    '새틴 배색 재킷 플레어 원피스 JSAB0OP811',
    'ONE BUTTON DETAIL SLEEVELESS DRESS [BLACK]',
    '울 혼방 플리츠 스커트 - 애쉬',
    '남성 수트 이탈리아 울 100% 까노니코 네이비',
    '핸드메이드 하이넥 미디 코트 - 애쉬',
    '캐시미어 블렌디드 하이넥 롱 코트 - 애쉬',
    '울 부클 볼륨 블루종 점퍼 - 애쉬',
    '네이린 반팔 퍼프 블라우스[charcoal]',
    'PWC RIBBED EVERYDAY SHORT SLEEVE TEE_12COLOR',
    'ONE BUTTON DETAIL SLEEVELESS TOP',
  ]) {
    assert.notEqual(C(name), 'longsleeve', `${name} → longsleeve 금지`);
  }
  assert.equal(C('새틴 배색 재킷 플레어 원피스 JSAB0OP811'), 'other');
  assert.equal(C('울 혼방 플리츠 스커트 - 애쉬'), 'other');
  assert.equal(C('남성 수트 이탈리아 울 100% 까노니코 네이비'), 'other');
  assert.equal(C('네이린 반팔 퍼프 블라우스[charcoal]', '하우투러브미'), 'other');
  assert.equal(C('PWC RIBBED EVERYDAY SHORT SLEEVE TEE_12COLOR', '파르티멘토 우먼'), 'other');
});

test('v1.1 분류: 브랜드명·[대괄호] 오매칭 차단 — 망고(식품)·스킨(뷰티)·보충제', () => {
  // W컨셉 [망고매니플리즈] … 가 '망고'로 식품에 가던 버그
  assert.equal(C('[단독][NEW컬러 발매] BELLO WOOL COAT_3COLORS', '망고매니플리즈'), 'outer');
  assert.equal(C('[단독]HARNEY FUR VEST_CREAM', '망고매니플리즈'), 'outer');
  // W컨셉 [디자인스킨] … 소파 가 '스킨'으로 뷰티에 가던 버그
  assert.equal(C('플레이 테이블 소파(미끄럼틀+계단)', '디자인스킨'), 'living');
  // 보충제는 무신사 뷰티에 있어도 식품
  assert.equal(C('[신제품+휴대용2포증정] 고함량 bcaa 7000mg 엑스텐드 제로슈가 레몬맛 50회분', '엑스텐드', '', 'musinsa_beauty'), 'food');
  assert.equal(C('저스트 크레아틴 모노 하이드레이트 대용량 1.2kg 400회분', '잠백이', '', 'musinsa_beauty'), 'food');
  assert.equal(C('[36팩] 더단백 드링크 8종 택2 골라담기', '빙그레', '', 'musinsa_beauty'), 'food');
  // 단, 무신사 뷰티의 스킨케어는 식품 키워드(글루타치온 등)가 있어도 뷰티
  assert.equal(C('글루타치온샷 비쓰리 맑은 톤 토너', '잇츠스킨', '', 'hwahae'), 'beauty');
  assert.equal(C('아쿠아 시카 부스터 바디미스트 150ml', '에스네이처', '', 'musinsa_beauty'), 'beauty');
});

test('v1.1 분류: 뷰티←식품 오매칭 차단 — 삼립호빵(립)·크림 짬뽕·바다포도·젤리 스킨팩', () => {
  assert.equal(C('[삼립호빵] 호호 불어먹는 호빵 5종, 택1', '', '', 'kurly'), 'food');
  assert.equal(C('[니뽕내뽕] 크뽕 (크림 짬뽕)', '', '', 'kurly'), 'food');
  assert.equal(C('[니뽕내뽕] 맵크뽕 (매운 크림 짬뽕)', '', '', 'kurly'), 'food');
  assert.equal(C('[KF365] 오리지널 바베큐폭립 2종', '', '', 'kurly'), 'food');
  assert.equal(C('[미즈컨테이너] 시그니처 메뉴 4종 (택1)', '', '', 'kurly'), 'food');
  assert.equal(C('[스킨팩 1위] [화잘먹/80매]마미케어 바다포도 스킨팩', '마미케어', '패드', 'daiso'), 'beauty');
  assert.equal(C('[신상 스킨팩 1위] [화잘먹치트키]VT PDRN 톤온 젤리 스킨팩 60매입', 'VT', '패드', 'daiso'), 'beauty');
  assert.equal(C('생기 립밤 3g', '비레디', '', 'musinsa_beauty'), 'beauty');
  assert.equal(C('립 슬리핑 마스크 20g', '라네즈', '', 'musinsa_beauty'), 'beauty');
});

test('v1.1 분류: 신발←바지 오매칭 차단 — 부츠컷은 바지', () => {
  assert.equal(C('부츠컷 기모데님 - 스카이 블루', '8 seconds'), 'pants');
  assert.equal(C('[겨울ver.]부츠컷 밴딩 슬랙스(숏,롱, 4size)', '아키타이프'), 'pants');
  assert.equal(C('코듀로이 밍크기모 부츠컷팬츠 (Brown)'), 'pants');
  assert.equal(C('Ankle Boots_Lana R2768b_3.5cm', '레이첼콕스'), 'shoes');
  assert.equal(C('미들 부츠(4cm)_VAFL01(M)', '벨브'), 'shoes');
});

test('v1.1 분류: 리빙 오염·기타 누락 회수 — 골드바·18K 주얼리→기타, 컬리 식품, 크리넥스 비데→리빙', () => {
  assert.equal(C('피주얼리(주)  순금 골드바 3.75g 24k 99.9%'), 'other');
  assert.equal(C('한국금거래소 골드바 11.25g'), 'other');
  assert.equal(C('(골든클레프) 18K 선셋 목걸이'), 'other');
  assert.equal(C('(실로) 18K 투톤 피가로 브레이슬릿'), 'other');
  assert.equal(C('(블루오로) 18K 스파이럴 메쉬 오픈링'), 'other');
  assert.equal(C('layered slender ring,실반지,레이어드 링(silver 925)'), 'other');
  assert.equal(C('(실버925) 모이사나이트 0.25캐럿 목걸이 DN0008', '타티아나'), 'other');
  assert.equal(C('(반지 괄사)', '하우아', '', 'musinsa_beauty'), 'beauty');
  assert.equal(C('울트라클린 화이트 비데 3겹 33M*30롤', '크리넥스'), 'living');
  assert.equal(C('3겹 천연펄프 화장지 (27m X 30롤)', '', '', 'kurly'), 'living');
  assert.equal(C('[프로그] 고무장갑 컴포트 퍼플 3개입', '', '', 'kurly'), 'living');
  assert.equal(C('이맛란 30구 (XL, 1800g)', '', '', 'ssg'), 'food');
  assert.equal(C('[일상식탁] 부산식 얼큰 낙곱새', '', '', 'kurly'), 'food');
  assert.equal(C('[호주산 소고기 목초육 치마살 구이용 300g', '', '', 'kurly'), 'food');
  assert.equal(C('[도량] 철가방요리사 임태훈 셰프의 짬뽕 2인분', '', '', 'kurly'), 'food');
  assert.equal(C('18K 스파이럴 메쉬 오픈링'), 'other');
  // 기타(other) 누락 회수
  assert.equal(C('[WOMEN] 타즈먼 II_Tasman II_1174470-CHE', '어그'), 'shoes');
  assert.equal(C('[MEN] 타즈먼 가드 GTX - 체스넛 / 1180497-CHE', '어그', '', 'musinsa'), 'shoes');
  assert.equal(C('[21차 리오더][기장선택가능][기모버전선택가능] US105 레귤러 플레어진 (블랙)', '어스'), 'pants');
  assert.equal(C('에어 맥스 모토 2K W - 블랙:아이언 그레이 / HQ2056-012', '나이키'), 'shoes');
  assert.equal(C('NBPDGF717B / U530JPB (BLACK)', '뉴발란스'), 'shoes');
  assert.equal(C('NBNPG41033 / UNI 플라잉77 슈퍼라이트 후드형 헤비 구스다운 (5컬러)', '뉴발란스'), 'padding');
  assert.equal(C('XA 프로 3D ALPINE ECHOES_L49187300', '살로몬'), 'shoes');
  assert.equal(C('MIZUNO SKY PRIME_J1GM2650', '미즈노'), 'shoes');
  assert.equal(C('Kora K400835-001', '캠퍼'), 'shoes');
  assert.equal(C('내추럴 커버 파운데이션 PRO + 올인원 쿨 픽싱 미스트 30ml', '오브제', '', 'musinsa_beauty'), 'beauty');
  assert.equal(C('아쿠아 오아시스 토너', '에스네이처', '', 'hwahae'), 'beauty');
});

test('v1.1 분류: 몰 카테고리 "신발"은 이름보다 먼저 — 나이키 코트 헤리티지·코트 레거시는 신발', () => {
  assert.equal(C('나이키 코트 헤리티지 MS', '나이키', '신발', 'abcmart'), 'shoes');
  assert.equal(C('나이키 코트 레거시 리프트 VS', '나이키', '신발', 'abcmart'), 'shoes');
  assert.equal(C('조던 코트 커넥트 로우', '조던', '신발', 'abcmart'), 'shoes');
  assert.equal(C('코트 버로우 로우 리크래프트 보이그레이드', '나이키', '신발', 'abcmart'), 'shoes');
  assert.equal(C('에어포스 1 로우 플랙스 위트 된장', '나이키', '스포츠 스포츠슈즈', 'halfclub'), 'shoes');
  // 반대로 신발 카테고리가 아니면 이름이 신발이어도 신발 규칙을 따른다
  assert.equal(C('캐시미어 핸드메이드 롱코트', '텐먼스', '여성의류 코트', 'halfclub'), 'outer');
  // 골프/아웃도어 의류 카테고리는 이름 규칙이 우선
  assert.equal(C('여성 다운 후드 니트 가디건 TSN-82HG31-199', '테일러메이드', '골프 여성의류', 'halfclub'), 'padding');
  assert.equal(C('더블 웜 플리스 후드 코트', '데일리블루', '여성의류 패딩/다운', 'halfclub'), 'outer');
});

test('v1.1 분류: 신발/니트 기타 케이스 — 슬라이드 지퍼백(living), 브라클라바 파카(outer), 벨트 디테일 코트(outer)', () => {
  assert.equal(C('[열탕 소독] 슬라이드 실리콘 지퍼백 1.5 L', '', '저장용기', 'daiso'), 'living');
  assert.equal(C('[시티 레저] 우먼즈 그리드 폴라 플리스 바라클라바 후디드 집업 [블랙]', '무신사 스탠다드 우먼'), 'outer');
  assert.equal(C('시그니처 벨트 디테일 미디 코트 - 애쉬', 'kuho plus'), 'outer');
  assert.equal(C('HANDMADE MUFFLER LAYERED COAT PALE BEIGE (W24CT1011PE)', '와이씨에이치'), 'outer');
  assert.equal(C('레이스 레이어링 니트 아이보리 C205', '쎄씨'), 'knit');
  assert.equal(C('데님 레이어드 크롭 니트 풀오버 [차콜]', '알리스'), 'knit');
  assert.equal(C('[MAXZA] 여성 워싱 데님 카라 포켓 니트 가디건', '마쟈'), 'knit');
  assert.equal(C('SIOT4220 페이크 양털 하이넥 집업_Black', '시야쥬'), 'outer');
  assert.equal(C('[BEIGE] SHEY HALF FUR_GREIGE', '토와브'), 'outer');
  assert.equal(C('여성 모달 (w) Basil Pajama Set', '조스라운지'), 'other');
  assert.equal(C('(uni)도미토리 아코디언 파자마 밀크소다', '오끼뜨'), 'other');
});

test('v1.1 정가 없음 → 할인율 0 (화면에 할인율을 띄우지 않는다)', () => {
  assert.deepEqual(normalizeDiscount(99000, null, 20), { originalPrice: null, discountRate: 0 });
  assert.deepEqual(normalizeDiscount(99000, 0, 30), { originalPrice: null, discountRate: 0 });
  assert.deepEqual(normalizeDiscount(9900, 9000, 5), { originalPrice: null, discountRate: 0 });
  assert.deepEqual(normalizeDiscount(9900, 99000, 90), { originalPrice: 99000, discountRate: 90 });
  assert.deepEqual(normalizeDiscount(50000, 100000, 0), { originalPrice: 100000, discountRate: 50 });
  assert.deepEqual(normalizeDiscount(5000, 5400, 20), { originalPrice: 5400, discountRate: 20 });
});

test('v1.1 브랜드 추출: brand가 비었을 때 상품명 앞 [브랜드]만 안전하게 — 기획·가격·옵션 문구는 공란 유지', () => {
  assert.equal(extractBrandFromName('[나이키] 에어맥스 모토 2K (여성) HQ2056-007'), '나이키');
  assert.equal(extractBrandFromName('[르베리나] 호리 웜 데일리 허리스트링 퀄팅 롱 패딩원피스'), '르베리나');
  assert.equal(extractBrandFromName('[에이스침대]BMA 1139-E CA2등급/LQ(퀸사이즈)'), '에이스침대');
  assert.equal(extractBrandFromName('[삼립호빵] 호호 불어먹는 호빵 5종, 택1'), '삼립호빵');
  assert.equal(extractBrandFromName('[KF365] 무항생제 1등급 닭 다리살 400g'), 'KF365');
  assert.equal(extractBrandFromName('[TEDDY CREW] 테디크루 26FW 신클라우드 여성 패딩재킷 1종'), null);
  assert.equal(extractBrandFromName('[최초가 399000원] 리오벨 26 FW 호주산 울 캐시미어 브러쉬드 보머 코트'), null);
  assert.equal(extractBrandFromName('[SSG단독]더 리얼 피터루거소스 바베큐 폭립 450g'), null);
  assert.equal(extractBrandFromName('[냉동][페루] 킹 칵테일 새우살 (26-30)'), null);
  assert.equal(extractBrandFromName('[수산대전20%쿠폰]제주 토막은갈치 특대 300g'), null);
  assert.equal(extractBrandFromName('[신세계상품권] 500,000원권 / 이마트, 신세계백화점 선택 교환'), null);
  assert.equal(extractBrandFromName('[열탕 소독] 슬라이드 실리콘 지퍼백 1.5 L'), null);
  assert.equal(extractBrandFromName('에어 맥스 엑시'), null);
});

test('v1.1 중복 제거: 같은 URL(무신사·무신사 뷰티)은 순위 높은 쪽 1건만', () => {
  const list = [
    { id: 'musinsa:7408394', site: 'musinsa', siteName: '무신사', brand: '무신사 스탠다드 뷰티', name: '[AAKAM 컬래버] DÉJÀ VU(데자뷔) EDP 50ml + 비니 1EA', price: 70900, url: 'https://www.musinsa.com/products/7408394', rank: 52, siteTotal: 101 },
    { id: 'musinsa_beauty:7408394', site: 'musinsa_beauty', siteName: '무신사 뷰티', brand: '무신사 스탠다드 뷰티', name: '[AAKAM 컬래버] DÉJÀ VU(데자뷔) EDP 50ml + 비니 1EA', price: 70900, url: 'https://www.musinsa.com/products/7408394', rank: 1, siteTotal: 102 },
  ];
  const out = dedupeProducts(list);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'musinsa_beauty:7408394');
});

test('v1.1 중복 제거: 같은 몰 같은 상품(색상·옵션·가격 차이 포함) 1건만, 다른 상품은 유지', () => {
  const base = { site: 'abcmart', siteName: 'ABC마트', brand: '나이키' };
  const list = [
    { ...base, id: 'abcmart:1', name: '나이키 에어 맥스 엑시', price: 83000, url: 'https://abcmart.a-rt.com/product?prdtNo=1', rank: 12, siteTotal: 40 },
    { ...base, id: 'abcmart:2', name: '나이키 에어 맥스 엑시', price: 83000, url: 'https://abcmart.a-rt.com/product?prdtNo=2', rank: 23, siteTotal: 40 },
    // 제목은 같고 색상별 가격만 다른 ABC마트 옵션 중복
    { ...base, id: 'abcmart:3', name: '나이키 코트 헤리티지 MS', price: 59000, url: 'https://abcmart.a-rt.com/product?prdtNo=3', rank: 11, siteTotal: 40 },
    { ...base, id: 'abcmart:4', name: '나이키 코트 헤리티지 MS', price: 54000, url: 'https://abcmart.a-rt.com/product?prdtNo=4', rank: 10, siteTotal: 40 },
    { ...base, id: 'abcmart:5', name: '에어 조던 스카이라인 로우 LE', price: 83000, url: 'https://abcmart.a-rt.com/product?prdtNo=5', rank: 9, siteTotal: 40, brand: '조던' },
    { ...base, id: 'abcmart:6', name: '에어 조던 스카이라인 로우 LE', price: 90000, url: 'https://abcmart.a-rt.com/product?prdtNo=6', rank: 27, siteTotal: 40, brand: '조던' },
    { ...base, id: 'abcmart:7', name: '푸마 태클', price: 65000, url: 'https://abcmart.a-rt.com/product?prdtNo=7', rank: 14, siteTotal: 40, brand: '푸마' },
    { ...base, id: 'abcmart:8', name: '푸마 태클', price: 79000, url: 'https://abcmart.a-rt.com/product?prdtNo=8', rank: 24, siteTotal: 40, brand: '푸마' },
    // 같은 몰 옵션(색상) 같은 가격 — 대괄호만 다름
    { ...base, id: 'w:1', site: 'wconcept', siteName: 'W컨셉', brand: '하우투러브미', name: '알마 하이넥 캐시미어 핸드메이드 코트[gray]', price: 325000, url: 'https://m.wconcept.co.kr/Product/1', rank: 3, siteTotal: 200 },
    { ...base, id: 'w:2', site: 'wconcept', siteName: 'W컨셉', brand: '하우투러브미', name: '알마 하이넥 캐시미어 핸드메이드 코트[brown]', price: 325000, url: 'https://m.wconcept.co.kr/Product/2', rank: 20, siteTotal: 200 },
    // 다른 상품(1pack 9,200원 vs [2pack] 17,500원)은 둘 다 유지
    { ...base, id: 'm:1', site: 'musinsa_beauty', siteName: '무신사 뷰티', brand: '투쿨포스쿨', name: '아트클래스 스머징 트임 라이너 (+클렌징패드)', price: 9200, url: 'https://www.musinsa.com/products/3776118', rank: 84, siteTotal: 102 },
    { ...base, id: 'm:2', site: 'musinsa_beauty', siteName: '무신사 뷰티', brand: '투쿨포스쿨', name: '[2pack] 아트클래스 스머징 트임 라이너 (+클렌징패드/파우치/엣지라이너)', price: 17500, url: 'https://www.musinsa.com/products/3776129', rank: 90, siteTotal: 102 },
    // 남성/여성 표기만 다른 같은 모델(같은 가격) → 1건
    { ...base, id: 'n:1', site: 'nike', siteName: '나이키', brand: '나이키', name: '나이키 마인드 001 남성 프리게임 뮬', price: 119000, url: 'https://www.nike.com/kr/t/1', rank: 1, siteTotal: 24 },
    { ...base, id: 'n:2', site: 'nike', siteName: '나이키', brand: '나이키', name: '나이키 마인드 001 여성 프리게임 뮬', price: 119000, url: 'https://www.nike.com/kr/t/2', rank: 4, siteTotal: 24 },
  ];
  const out = dedupeProducts(list);
  const ids = out.map((x) => x.id).sort();
  assert.deepEqual(ids, ['abcmart:1', 'abcmart:4', 'abcmart:5', 'abcmart:7', 'm:1', 'm:2', 'n:1', 'w:1']);
});

test('v1.1 교차 매칭: 다른 브랜드(람 vs 8 seconds)는 절대 묶지 않는다', () => {
  const list = [
    { id: 'w:1', site: 'wconcept', siteName: 'W컨셉', brand: '람', name: '코듀로이 스트레이트 팬츠_Navy' },
    { id: 's:1', site: 'ssf', siteName: 'SSF샵', brand: '8 seconds', name: '코듀로이 스트레이트 팬츠 - 아이보리' },
    { id: 'w:2', site: 'wconcept', siteName: 'W컨셉', brand: '람', name: '코듀로이 스트레이트 팬츠_아이보리' },
    { id: 's:2', site: 'ssf', siteName: 'SSF샵', brand: '8 seconds', name: '코듀로이 스트레이트 팬츠 - 아이보리' },
  ];
  markCross(list);
  assert.equal(list[0].crossCount, 1);
  assert.equal(list[1].crossCount, 1);
  assert.equal(list[3].crossCount, 1);
});

test('v1.1 교차 매칭: 같은 브랜드라도 상품이 다르면 묶지 않는다 (에어 맥스 엑시 vs 에어 포스, 타즈먼 vs 타즈먼 가드)', () => {
  const list = [
    { id: 'a:1', site: 'abcmart', siteName: 'ABC마트', brand: '나이키', name: '나이키 에어 맥스 엑시' },
    { id: 'b:1', site: 'nike', siteName: '나이키', brand: '나이키', name: "나이키 에어 포스 1 '07 WB 남성 신발" },
    { id: 'c:1', site: 'wconcept', siteName: 'W컨셉', brand: '어그', name: '[WOMEN] 타즈먼 II_Tasman II_1174470-CHE' },
    { id: 'd:1', site: 'musinsa', siteName: '무신사', brand: '어그', name: '[MEN] 타즈먼 가드 GTX - 체스넛 / 1180497-CHE' },
    { id: 'e:1', site: '29cm', siteName: '29CM', brand: '수아레 우먼', name: '(우먼)파인 메리노 울 100 브이넥 니트 멜란지' },
    { id: 'f:1', site: 'wconcept', siteName: 'W컨셉', brand: '수아레 우먼', name: '(우먼)파인 메리노 울 100 라운드 니트 - 10 COLOR' },
    { id: 'g:1', site: 'abcmart', siteName: 'ABC마트', brand: '나이키', name: '나이키 V5 RNR' },
    { id: 'h:1', site: 'nike', siteName: '나이키', brand: '나이키', name: '나이키 V5 RNR 주니어 신발' },
  ];
  markCross(list);
  for (const p of list) assert.equal(p.crossCount, 1, `${p.id} ${p.name}`);
});

test('v1.1 교차 매칭: 같은 브랜드 + 핵심 토큰 유사(클로브·슬로우롤리·에퓨레·아토베리어·웰라쥬)는 묶는다', () => {
  const list = [
    { id: 'a:1', site: '29cm', siteName: '29CM', brand: '클로브', name: '[셀럽 착용] Striped Fleece High-Neck Jacket (Camel)' },
    { id: 'a:2', site: 'wconcept', siteName: 'W컨셉', brand: '클로브', name: '[6차리오더/셀럽] Striped Fleece High-Neck Jacket (Camel)' },
    { id: 'b:1', site: 'wconcept', siteName: 'W컨셉', brand: '슬로우롤리', name: '[Beige단독][5차][현지 PICK] Fur collar long padding_2 Colors' },
    { id: 'b:2', site: '29cm', siteName: '29CM', brand: '슬로우롤리', name: '[5차][현지 PICK] Fur collar long padding_2 Colors' },
    { id: 'c:1', site: 'wconcept', siteName: 'W컨셉', brand: '에퓨레', name: 'ROBE Square Pumps (2color)' },
    { id: 'c:2', site: '29cm', siteName: '29CM', brand: '에퓨레', name: 'ROBE Square Pumps (2color)' },
    { id: 'd:1', site: 'musinsa_beauty', siteName: '무신사 뷰티', brand: '에스트라', name: '아토베리어365 크림 80ml 3개' },
    { id: 'd:2', site: 'hwahae', siteName: '화해', brand: '에스트라', name: '아토베리어365 크림' },
    { id: 'e:1', site: 'musinsa_beauty', siteName: '무신사 뷰티', brand: '웰라쥬', name: '리얼 히알루로닉 블루 100 앰플 60ml 2개 (+수딩크림 20ml 추가 증정)' },
    { id: 'e:2', site: 'hwahae', siteName: '화해', brand: '웰라쥬', name: '리얼 히알루로닉 블루 100 앰플' },
    { id: 'f:1', site: 'musinsa_beauty', siteName: '무신사 뷰티', brand: '비플레인', name: '녹두 약산성 클렌징 폼 160ml X 2개 (증정:블레미쉬 패드 10매)' },
    { id: 'f:2', site: 'hwahae', siteName: '화해', brand: '비플레인', name: '녹두 약산성 클렌징폼' },
  ];
  markCross(list);
  assert.equal(list[0].crossCount, 2);
  assert.deepEqual(list[0].crossSites.sort(), ['29CM', 'W컨셉']);
  assert.equal(list[2].crossCount, 2);
  assert.equal(list[4].crossCount, 2);
  assert.equal(list[6].crossCount, 2);
  assert.equal(list[8].crossCount, 2);
  assert.equal(list[10].crossCount, 2);
  assert.equal(list[11].crossCount, 2);
});

test('v1.1 할인순: 연합전·기획전·모음전 묶음 상품은 뒤로 (할인순 1위 왜곡 방지)', () => {
  assert.equal(isBundleName('까스텔바작 남성 울캐시 니트 연합전'), true);
  assert.equal(isBundleName('[uni] 티세르 FW 신상 피치기모 긴팔 잠옷 파자마 모음전 16colors'), true);
  assert.equal(isBundleName('남성 울캐시 하이넥 니트'), false);
  const list = [
    { id: 'bundle', rank: 1, siteTotal: 100, discountRate: 91, score: 84.3, bundle: true },
    { id: 'normal', rank: 2, siteTotal: 50, discountRate: 90, score: 87.9, bundle: false },
    { id: 'normal2', rank: 5, siteTotal: 50, discountRate: 60, score: 60, bundle: false },
  ];
  assert.deepEqual(sortProducts(list, 'discount').map((x) => x.id), ['normal', 'normal2', 'bundle']);
});

test('v1.1 가벼운 피드 형식: encodeFeed → cols 배열 한 줄 → decodeFeed 복원 라운드트립', () => {
  const feed = {
    app: '오늘의쇼핑', version: '1.1.0', generatedAt: '2026-12-25T09:00:00+09:00', generatedAtMs: 1,
    guide: 'x', weights: {},
    totals: { products: 1, sitesTotal: 1, sitesOk: 1, sitesFail: 0, sample: 0 },
    categories: [{ id: 'all', label: '전체', count: 1 }],
    sites: [{ id: 'musinsa', name: '무신사', ok: true, count: 1 }],
    products: [{
      id: 'musinsa:123', site: 'musinsa', siteName: '무신사', rank: 1, siteTotal: 10, brand: '나이키', name: '나이키 에어 맥스 엑시',
      price: 83000, originalPrice: 129000, discountRate: 35, image: 'https://img/1.jpg', url: 'https://www.musinsa.com/products/123',
      category: 'shoes', reviewCount: 5, rating: 4.5, crossCount: 2, crossSites: ['a', 'b'], pct: 1, score: 88.8, hot: true, bundle: false,
    }],
  };
  const enc = encodeFeed(feed);
  assert.ok(Array.isArray(enc.cols));
  assert.ok(Array.isArray(enc.products[0]));
  assert.equal(enc.guide, undefined); // 피드에서 불필요한 안내문·가중치 제거
  const compactBytes = Buffer.byteLength(JSON.stringify(enc), 'utf8');
  const objBytes = Buffer.byteLength(JSON.stringify(feed), 'utf8');
  assert.ok(compactBytes < objBytes, `compact ${compactBytes} < ${objBytes}`);
  const dec = decodeFeed(JSON.parse(JSON.stringify(enc)));
  const p = dec.products[0];
  assert.equal(p.id, 'musinsa:123');
  assert.equal(p.site, 'musinsa');
  assert.equal(p.siteName, '무신사');
  assert.equal(p.brand, '나이키');
  assert.equal(p.name, '나이키 에어 맥스 엑시');
  assert.equal(p.price, 83000);
  assert.equal(p.originalPrice, 129000);
  assert.equal(p.discountRate, 35);
  assert.equal(p.image, 'https://img/1.jpg');
  assert.equal(p.url, 'https://www.musinsa.com/products/123');
  assert.equal(p.category, 'shoes');
  assert.equal(p.crossCount, 2);
  assert.equal(p.score, 88.8);
  assert.equal(p.hot, true);
  assert.equal(p.bundle, false);
  // 이미 객체 배열이면 그대로 반환
  assert.equal(decodeFeed(feed), feed);
});

/* ═════════════ v1.1.1 회귀 — 2차 재검수 잔여 결함 ═════════════ */

test('v1.1.1 분류: 잔여 오분류 — 발마칸(단독)·토륨/세륨·후드집업·잠옷/파자마·헤드폰/시계', () => {
  // 발마칸은 코트 단어가 없어도 아우터 (니트로 새지 않는다)
  assert.equal(C('울캐시미어 핸드메이드 발마칸 - 블랙', 'BEANPOLE LADIES'), 'outer');
  assert.equal(C('울캐시 발마칸 코트 - 블랙', 'BEANPOLE LADIES'), 'outer');
  // 토륨 후디·세륨·Thorium 등 다운 패딩
  assert.equal(C('토륨 후디 남성 - SEA SALT / AJQFM10657', '아크테릭스'), 'padding');
  assert.equal(C('Thorium Hoody Men', '아크테릭스'), 'padding');
  assert.equal(C('세륨 후디 남성', '아크테릭스'), 'padding');
  // 후드집업은 아우터 (긴팔·니트 아님)
  assert.equal(C('[2차] 파인 후드집업 니트_3color', '그레이룸'), 'outer');
  assert.equal(C('Wappen Graphic Motorcycle Hoodie Zip-Up Black', '피뎁트 모터사이클'), 'outer');
  assert.equal(C('오버핏 Zip-Up Hoodie Black'), 'outer');
  assert.equal(C('슬리데린 후디드 스웨트 집업 [앰비션 그린]', '슬리데린'), 'outer');
  // 잠옷·파자마·슬립웨어는 기타 (긴팔 아님)
  assert.equal(C('[uni] 티세르 FW 신상 피치기모 긴팔 잠옷 파자마 모음전 16colors', '티세르'), 'other');
  assert.equal(C('[MD추천] 루베리 플라워 여성 잠옷 세트 홈웨어 파자마', '코즈넉'), 'other');
  assert.equal(C('실크핏 클로에 긴팔 키즈 잠옷 세트', '도씨'), 'other');
  assert.equal(C('Holiday Blur Pajama Set Brown', '테켓'), 'other');
  assert.equal(C('Four Season Pajama Pants 08 (5 options)', '조스라운지'), 'other');
  assert.equal(C('고급 슬립웨어 세트'), 'other');
  // 헤드폰·이어폰·시계·BOSE는 리빙이 아니라 기타
  assert.equal(C('한정수량 [BOSE] 보스 QC 헤드폰', '보스', '컴퓨터/디지털 음향기기'), 'other');
  assert.equal(C('어썸 오벌 시계 블랙 크로크 LL2G25803XGB', '로이드'), 'other');
  assert.equal(C('로이드 시계 실버'), 'other');
  assert.equal(C('무선 이어폰 프로'), 'other');
  assert.equal(C('손목시계 클래식'), 'other');
  assert.equal(C('스마트워치 밴드'), 'other');
  assert.equal(C('BOSE 사운드링크 미니'), 'other');
  // 리빙에 남는 것은 그대로 리빙
  assert.equal(C('접이식 수납 바구니'), 'living');
  assert.equal(C('[열탕 소독] 슬라이드 실리콘 지퍼백 1.5 L', '', '저장용기', 'daiso'), 'living');
});

test('v1.1.1 분류: 패딩·퀼팅 코트 7건→아우터, 점퍼·자켓·숏패딩·롱패딩·푸퍼·토륨 후디는 패딩 유지', () => {
  for (const name of [
    '26FW 알파카 블렌드 구스 하프코트',
    '남성 라이트브라운 프리미엄 충전재 패딩 트렌치 코트 DMTR4DN44W1',
    '퍼트리밍 하이넥 다운 패딩 코트_M6W1CT1631',
    '[최초가159,000]26FW 울캐시 블렌디드 패딩 코트',
    '[최초가239,000원]26FW 윈터 아르젠토 헤링본 퀼팅코트',
    '하이넥 헤비 퀼팅 롱 야상 코트 - 블랙',
    '[2만원인하]26FW 올데이코어 울블렌드 체크 보이핏 패딩코트',
  ]) {
    assert.equal(C(name), 'outer', `${name} → outer`);
  }
  // 점퍼·자켓·숏패딩·롱패딩·푸퍼·토륨 후디는 패딩 유지
  assert.equal(C('페이크 퍼 카라 트렌치 덕다운 점퍼_BK', '시슬리'), 'padding');
  assert.equal(C('구스다운 밍크 칼라 트렌치 점퍼 BRAA2PD331'), 'padding');
  assert.equal(C('여성 폭스 퍼 트렌치 벨티드 덕다운 롱 패딩', '쉬즈미스'), 'padding');
  assert.equal(C('여성 베이지 덕다운 트렌치형 벨티드 롱 중량다운 패딩 WSJU4D922CM', '헤지스레이디스'), 'padding');
  assert.equal(C('여성 블랙 탈착 후드 덕다운 롱패딩 WWJU4D942BK', '헤지스골프'), 'padding');
  assert.equal(C('남성 포켓 포인트 후드 구스 다운 점퍼', '팬텀'), 'padding');
  assert.equal(C('지센 맥시 야상 패딩 LFFCPB02_BK', '지센'), 'padding');
  assert.equal(C('토륨 후디 남성 - SEA SALT / AJQFM10657', '아크테릭스'), 'padding');
  assert.equal(C('숏 푸퍼 자켓'), 'padding');
});

test('v1.1.1 중복 제거: 같은 몰 색상 접미사·리퍼브 표기만 다른 상품 1건만 (순위 높은 쪽, 리퍼브보다 정품 우선)', () => {
  // 색상 접미사 비교용 핵심명
  assert.equal(colorFreeName('플라워 그래픽 테디플리스 점퍼 - 브라운'), colorFreeName('플라워 그래픽 테디플리스 점퍼 - 아이보리'));
  assert.equal(colorFreeName('26FW [HIS] 발마칸 코트 - 블랙 HRCO6F802BK'), colorFreeName('26FW [HIS] 발마칸 코트 - 네이비 HRCO6F802N2'));
  assert.equal(colorFreeName('[나야와시 PICK] 폭닥 반터틀풀오버 - 아이보리'), colorFreeName('폭닥 반터틀풀오버 - 그레이'));
  assert.equal(colorFreeName('[리퍼브] FOX FUR HOODED GOOSE DOWN JACKET [3COLORS]'), colorFreeName('FOX FUR HOODED GOOSE DOWN JACKET [3COLORS]'));
  assert.equal(colorFreeName('무스탕 - 스카이 블루'), '무스탕');
  assert.equal(colorFreeName('베른 숄 카라 후드 다운 (black)'), colorFreeName('베른 숄 카라 후드 다운 (camel beige)'));
  assert.equal(colorFreeName('베른 숄 카라 후드 다운 (black)'), '베른 숄 카라 후드 다운');
  assert.notEqual(colorFreeName('리버시블 하이넥 숏 무스탕 - 베이지'), colorFreeName('리버시블 하이넥 미디 무스탕 - 베이지'));

  const ssf = { site: 'ssf', siteName: 'SSF샵', brand: '8 seconds' };
  const wc = { site: 'wconcept', siteName: 'W컨셉', brand: '하시에' };
  const list = [
    { ...ssf, id: 'ssf:1', name: '플라워 그래픽 테디플리스 점퍼 - 브라운', price: 29900, url: 'u1', rank: 5, siteTotal: 100 },
    { ...ssf, id: 'ssf:2', name: '플라워 그래픽 테디플리스 점퍼 - 아이보리', price: 29900, url: 'u2', rank: 12, siteTotal: 100 },
    { ...ssf, id: 'ssf:3', name: '[나야와시 PICK] 폭닥 반터틀풀오버 - 아이보리', price: 39900, url: 'u3', rank: 4, siteTotal: 100 },
    { ...ssf, id: 'ssf:4', name: '폭닥 반터틀풀오버 - 그레이', price: 39900, url: 'u4', rank: 30, siteTotal: 100 },
    { ...ssf, id: 'ssf:5', name: '폭닥 반터틀풀오버 - 브라운', price: 39900, url: 'u5', rank: 80, siteTotal: 100 },
    // 하프클럽: 색상 뒤에 모델코드가 붙어도 같은 상품
    { site: 'halfclub', siteName: '하프클럽', brand: '헤지스', id: 'halfclub:1', name: '26FW [HIS] 발마칸 코트 - 블랙 HRCO6F802BK', price: 251400, url: 'u6', rank: 10, siteTotal: 100 },
    { site: 'halfclub', siteName: '하프클럽', brand: '헤지스', id: 'halfclub:2', name: '26FW [HIS] 발마칸 코트 - 네이비 HRCO6F802N2', price: 251400, url: 'u7', rank: 30, siteTotal: 100 },
    // W컨셉: 리퍼브가 더 높은 순위여도 정품 우선
    { ...wc, id: 'wc:1', name: 'FOX FUR HOODED GOOSE DOWN JACKET [3COLORS]', price: 90720, url: 'u8', rank: 6, siteTotal: 200 },
    { ...wc, id: 'wc:2', name: '[리퍼브] FOX FUR HOODED GOOSE DOWN JACKET [3COLORS]', price: 108000, url: 'u9', rank: 1, siteTotal: 200 },
    // W컨셉: 괄호 색상만 다른 같은 상품
    { site: 'wconcept', siteName: 'W컨셉', brand: '앳모어', id: 'wc:3', name: '베른 숄 카라 후드 다운 (black)', price: 271225, url: 'u12', rank: 20, siteTotal: 200 },
    { site: 'wconcept', siteName: 'W컨셉', brand: '앳모어', id: 'wc:4', name: '베른 숄 카라 후드 다운 (camel beige)', price: 275500, url: 'u13', rank: 40, siteTotal: 200 },
    // 다른 상품은 유지
    { ...ssf, id: 'ssf:9', name: '리버시블 하이넥 숏 무스탕 - 베이지', price: 99900, url: 'u10', rank: 70, siteTotal: 100 },
    { ...ssf, id: 'ssf:10', name: '기모 헤어리 롱스커트 - 라이트 그레이', price: 29900, url: 'u11', rank: 92, siteTotal: 100 },
  ];
  const out = dedupeProducts(list);
  assert.deepEqual(out.map((x) => x.id).sort(), ['halfclub:1', 'ssf:1', 'ssf:10', 'ssf:3', 'ssf:9', 'wc:1', 'wc:3']);
});

test('v1.1.1 종합 점수: 묶음 상품(연합전·기획전·모음전)은 -12점 감점 → 일반 단품이 1위', () => {
  const base = { rank: 1, siteTotal: 100, discountRate: 69, crossCount: 1 };
  const normal = { ...base, id: 'n', name: '남성 울캐시 하이넥 니트' };
  const bundle = { ...base, id: 'b', name: '[uni] 티세르 FW 신상 피치기모 긴팔 잠옷 파자마 모음전 16colors' };
  const list = [bundle, normal];
  computeScores(list);
  assert.equal(bundle.bundle, true);
  assert.equal(normal.bundle, false);
  assert.equal(Math.round((normal.score - bundle.score) * 10) / 10, BUNDLE_PENALTY);
  assert.equal(scoreProduct({ ...base, bundle: true }), scoreProduct({ ...base, bundle: false }) - BUNDLE_PENALTY);
  assert.deepEqual(sortProducts(list, 'score').map((x) => x.id), ['n', 'b']);
});

/* ═════════════ v1.3 회귀 — 급상승(직전 스냅샷 대비 몰 안 순위 변화) ═════════════ */

test('v1.3 급상승: 직전 대비 몰 안 순위 상승/하락/그대로/신규 진입을 pct 로 역산한다', () => {
  // 몰 전체 100건: 1위 pct=1.0 · 11위 pct=0.898… · 61위 pct=0.394
  const prevFeed = {
    generatedAtMs: 1000,
    sites: [{ id: 'musinsa', count: 100 }, { id: 'wconcept', count: 200 }],
    products: [
      { id: 'musinsa:a', pct: 0.394 },   // 직전 61위
      { id: 'musinsa:b', pct: 0.9 },     // 직전 11위
      { id: 'musinsa:c', pct: 0.5 },     // 직전 51위 → 그대로
      { id: 'wconcept:w', pct: 0.0 },    // 직전 200위
    ],
  };
  const products = [
    { id: 'musinsa:a', site: 'musinsa', siteTotal: 100, pct: 0.9 },     // 11위로 상승 ▲50
    { id: 'musinsa:b', site: 'musinsa', siteTotal: 100, pct: 0.394 },   // 61위로 하락 ▼50
    { id: 'musinsa:c', site: 'musinsa', siteTotal: 100, pct: 0.5 },     // 그대로
    { id: 'musinsa:new', site: 'musinsa', siteTotal: 100, pct: 0.99 },  // 직전에 없음 → null
    { id: 'wconcept:w', site: 'wconcept', siteTotal: 200, pct: 1.0 },   // 200위 → 1위 ▲199
  ];
  const info = attachRankDeltas(products, prevFeed);
  assert.equal(info.matched, 4);
  assert.equal(info.prevAt, 1000);
  assert.equal(products[0].rankDelta, 50);
  assert.equal(products[1].rankDelta, -50);
  assert.equal(products[2].rankDelta, 0);
  assert.equal(products[3].rankDelta, null);
  assert.equal(products[4].rankDelta, 199);
});

test('v1.3 급상승: 직전 스냅샷이 없으면 모두 null(신규) · riseRatio 는 몰 규모와 무관한 비율', () => {
  const products = [{ id: 'musinsa:a', site: 'musinsa', siteTotal: 100, pct: 0.9 }];
  const info = attachRankDeltas(products, null);
  assert.equal(info.matched, 0);
  assert.equal(info.prevAt, null);
  assert.equal(products[0].rankDelta, null);
  // 11위→1위(89자리/99) vs 200위→100위(100자리/199) — 비율로 비교하면 89자리 쪽이 더 큰 상승
  const small = { rankDelta: 89, siteTotal: 100 };
  const big = { rankDelta: 100, siteTotal: 200 };
  assert.ok(riseRatio(small) > riseRatio(big));
  assert.equal(riseRatio({ rankDelta: -10, siteTotal: 100 }), 0);
  assert.equal(riseRatio({ rankDelta: null, siteTotal: 100 }), 0);
});

test('v1.3 피드 형식: rd(상승 자리 수)·prevAt 이 encode/decode 라운드트립 · rd 열 없는 구버전 피드는 undefined', () => {
  const feed = {
    app: '오늘의쇼핑', version: '1.3.0', generatedAtMs: 2, prevAt: 1,
    totals: { products: 3, sitesTotal: 1, sitesOk: 1, sitesFail: 0, sample: 0 },
    categories: [{ id: 'all', label: '전체', count: 3 }],
    sites: [{ id: 'musinsa', name: '무신사', ok: true, count: 10 }],
    products: [
      { id: 'musinsa:1', site: 'musinsa', siteName: '무신사', brand: '', name: 'A', price: 1000, originalPrice: null, discountRate: 0, image: '', url: 'u1', category: 'knit', crossCount: 1, pct: 1, score: 90, hot: false, bundle: false, rankDelta: 12 },
      { id: 'musinsa:2', site: 'musinsa', siteName: '무신사', brand: '', name: 'B', price: 1000, originalPrice: null, discountRate: 0, image: '', url: 'u2', category: 'knit', crossCount: 1, pct: 0.5, score: 80, hot: false, bundle: false, rankDelta: null },
      { id: 'musinsa:3', site: 'musinsa', siteName: '무신사', brand: '', name: 'C', price: 1000, originalPrice: null, discountRate: 0, image: '', url: 'u3', category: 'knit', crossCount: 1, pct: 0.2, score: 70, hot: false, bundle: false, rankDelta: -3 },
    ],
  };
  const enc = encodeFeed(feed);
  assert.equal(enc.cols[enc.cols.length - 1], 'rd');
  assert.equal(enc.cols.length, 16);
  assert.deepEqual(enc.products.map((r) => r[15]), [12, null, -3]);
  assert.equal(enc.prevAt, 1);
  const dec = decodeFeed(JSON.parse(JSON.stringify(enc)));
  assert.equal(dec.prevAt, 1);
  assert.deepEqual(dec.products.map((p) => p.rankDelta), [12, null, -3]);
  // rd 열이 없는 v1.1·v1.2 피드 → undefined (비교 정보 자체가 없음 · 앱은 인기 기준 대체)
  const old = JSON.parse(JSON.stringify(enc));
  old.cols = old.cols.slice(0, 15);
  old.products = old.products.map((r) => r.slice(0, 15));
  const oldDec = decodeFeed(old);
  assert.equal(oldDec.products[0].rankDelta, undefined);
});

/* ───────────── v1.5.1: 몰별 상한 확장 + 대량 수집 보호 ───────────── */

test('v1.5.1 수집 상한: 몰별 SITE_CAPS 합계가 TOTAL_CAP 이하이고 주요 몰 상한이 늘었다', () => {
  const sum = Object.values(SITE_CAPS).reduce((a, b) => a + b, 0);
  assert.ok(sum <= TOTAL_CAP, `${sum} <= ${TOTAL_CAP}`);
  assert.equal(TOTAL_CAP, 6000); // v1.5.3: 5,000 → 6,000 (SITE_CAPS 합계 5,440)
  assert.ok(SITE_CAPS.gsshop >= 200 && SITE_CAPS.auction >= 200 && SITE_CAPS.cjonstyle >= 300);
  assert.ok(SITE_CAPS.daiso >= 500 && SITE_CAPS.musinsa >= 300 && SITE_CAPS.musinsa_beauty >= 300);
  assert.ok(SITE_CAPS.kurly >= 300 && SITE_CAPS.ssf >= 180 && SITE_CAPS.zigzag >= 60);
  assert.ok(SITE_CAPS.hwahae >= 50 && SITE_CAPS.shinsegae >= 90 && SITE_CAPS.eql >= 60);
  assert.equal(capForSite('zigzag'), SITE_CAPS.zigzag);
  assert.equal(capForSite('알수없는몰'), 200);
  assert.deepEqual(ZIGZAG_EXTRA_CATEGORIES, ['623', '560', '436', '547']);
});

test('v1.5.1 화해 gateway 랭킹 JSON 파서: details → 상품 (goods 없으면 product.price)', () => {
  const payload = {
    meta: { pagination: { total_count: 50, page: 1, page_size: 50, count: 2 } },
    data: { meta: {}, details: [
      { product: { id: 1, name: '아쿠아 토너', image_url: 'https://img/1.jpg', price: 18000, review_count: 12, review_rating: 4.5 },
        brand: { name: '브랜드A' }, goods: { id: 101, price: 16900, discount_rate: 10, image_url: 'https://img/g1.jpg' } },
      { product: { id: 2, name: '세럼', image_url: 'https://img/2.jpg', price: 9900, review_count: 3, review_rating: 4.0 },
        brand: { name: '브랜드B' }, goods: null },
      { product: { id: 3, name: '', price: 1000 }, brand: {}, goods: null },
    ] },
  };
  const items = parseHwahaeRanking(JSON.stringify(payload));
  assert.equal(items.length, 2);
  assert.equal(items[0].id, '1');
  assert.equal(items[0].price, 16900);
  assert.equal(items[0].originalPrice, Math.round(16900 / 0.9));
  assert.equal(items[0].discountRate, 10);
  assert.equal(items[0].url, 'https://www.hwahae.co.kr/goods/101');
  assert.equal(items[0].brand, '브랜드A');
  assert.equal(items[1].id, '2');
  assert.equal(items[1].price, 9900);
  assert.equal(items[1].url, 'https://www.hwahae.co.kr/products/2');
  assert.deepEqual(items.map((x) => x.rank), [1, 2]);
});

test('v1.5.1 신세계라이브쇼핑 AJAX 랭킹 조각 파서: data-gtm-item-* 속성 → 상품', () => {
  const html = `<input class="rankingPageInfo" data-current-page="2" data-total-page="5"><li>
    <div class="goods_wrap gtm_list_item" data-gtm-item-id="1003446499" data-gtm-item-name="26FW 리버시블 플리스 집업 점퍼" data-gtm-item-brand="블루핏" data-gtm-item-index="21" data-gtm-item-price="79000.0">
      <div class="goods_img"><a onclick="goPage('/display/detail/1003446499', this);"><img class="lazy" data-original="https://img.shinsegaetvshopping.com/1.png"></a></div>
      <div class="goods_price"><span class="price"><em>79,000</em><i>원</i></span></div>
    </div>
  </li><li>
    <div class="goods_wrap gtm_list_item" data-gtm-item-id="1007400607" data-gtm-item-name="두 번째 상품" data-gtm-item-brand="브랜드B" data-gtm-item-index="22" data-gtm-item-price="10000">
      <div class="goods_price"><span class="price"><em>10,000</em><i>원</i></span></div>
    </div>
  </li>`;
  const items = parseShinsegaeList(html);
  assert.equal(items.length, 2);
  assert.equal(items[0].id, '1003446499');
  assert.equal(items[0].rank, 21);
  assert.equal(items[0].price, 79000);
  assert.equal(items[0].brand, '블루핏');
  assert.equal(items[0].name, '26FW 리버시블 플리스 집업 점퍼');
  assert.equal(items[0].image, 'https://img.shinsegaetvshopping.com/1.png');
  assert.equal(items[0].url, 'https://m.shinsegaetvshopping.com/display/detail/1003446499');
  assert.equal(items[1].id, '1007400607');
  assert.equal(items[1].price, 10000);
  assert.deepEqual(parseShinsegaeList('<ul></ul>'), []);
});

test('v1.5.1 지그재그 extraCategories: 카테고리 페이지를 같은 폴백 규칙으로 추가 수집하고 중복을 지운다', async () => {
  const base = fx('zigzag.html');
  const extra = base.replaceAll('171834823', '999000111');
  const seen = [];
  const items = await loadZigzag({
    extraCategories: ['623'],
    getTextFn: async (url) => { seen.push(url); return { status: 200, text: url.endsWith('/623') ? extra : base }; },
  });
  assert.deepEqual(seen, ['https://zigzag.kr/categories/-1', 'https://zigzag.kr/categories/623']);
  assert.equal(items.length, 4);
  assert.equal(items[0].id, '171834823');
  assert.ok(items.some((x) => x.id === '999000111'));
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3, 4]);
  // 추가 카테고리가 0B 면 그 카테고리만 건너뛰고 기본 20건(픽스처 3건)은 그대로
  const fallback = await loadZigzag({
    extraCategories: ['623'],
    getTextFn: async (url) => (url.endsWith('/623') ? { status: 200, text: '' } : { status: 200, text: base }),
    curlFn: () => ({ status: 200, text: '', bytes: 0 }),
  });
  assert.equal(fallback.length, 3);
  assert.equal(fallback[0].id, '171834823');
});

/* ───────────── v1.5.2: 4개 몰 카테고리·기간·탭 분할 (29CM · W컨셉 · 코오롱몰 · ABC마트) ───────────── */

test('v1.5.2 4개 몰 분할 상한: SITE_CAPS 가 늘었고 합계는 TOTAL_CAP(5,000) 이하 · 분할 파라미터 목록', () => {
  const sum = Object.values(SITE_CAPS).reduce((a, b) => a + b, 0);
  assert.ok(sum <= TOTAL_CAP, `${sum} <= ${TOTAL_CAP}`);
  assert.ok(SITE_CAPS['29cm'] >= 400 && SITE_CAPS.wconcept >= 400 && SITE_CAPS.kolonmall >= 290 && SITE_CAPS.abcmart >= 160);
  assert.equal(capForSite('29cm'), SITE_CAPS['29cm']);
  assert.equal(capForSite('abcmart'), SITE_CAPS.abcmart);
  assert.equal(capForSite('kolonmall'), SITE_CAPS.kolonmall);
  assert.deepEqual(CM29_CATEGORIES, ['100100100', '269100100', '270100100', '266100100', '292100100']);
  assert.deepEqual(WCONCEPT_DATE_TYPES, ['daily', 'weekly', 'monthly', 'realtime']);
  // v1.5.3: 4탭 + 성별 코드 3분할 = 7조합
  assert.deepEqual(ABCMART_RANK_TABS.map(([tab, type]) => `${tab}/${type}`).slice(0, 4), ['R/V', 'W/P', 'M/P', 'R/S']);
  assert.equal(ABCMART_RANK_TABS.length, 7);
});

test('v1.5.2 29CM 카테고리 분할 로더: 카테고리 코드를 차례로 1회씩 호출 · 중복 제거 · 순번 재계산', async () => {
  const base = JSON.parse(fx('29cm.json'));
  const calls = [];
  const getTextFn = async (url) => {
    calls.push(url);
    const idx = CM29_CATEGORIES.indexOf(new URL(url).searchParams.get('categoryList'));
    const j = JSON.parse(JSON.stringify(base));
    j.data.content.forEach((it, i) => { it.itemNo = 900000 + idx * 10 + i; });
    if (idx > 0) j.data.content[0].itemNo = 900000; // 0번 카테고리 첫 상품과 겹침 → 중복 제거 확인
    return { status: 200, text: JSON.stringify(j) };
  };
  const items = await load29cmPaged({ getTextFn });
  assert.equal(calls.length, CM29_CATEGORIES.length);
  assert.deepEqual(calls.map((u) => new URL(u).searchParams.get('categoryList')), CM29_CATEGORIES);
  assert.ok(calls.every((u) => u.includes('periodSort=NOW') && u.includes('limit=100') && u.includes('offset=0')));
  assert.equal(items.length, 11); // 3건 × 5카테고리 = 15 − 중복 4건
  assert.equal(new Set(items.map((x) => x.id)).size, 11);
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test('v1.5.2 W컨셉 기간 분할 로더: dateType 을 daily→weekly→monthly→realtime 으로 POST · 중복 제거', async () => {
  const base = JSON.parse(fx('wconcept.json'));
  const calls = [];
  const getTextFn = async (url, headers, method, body) => {
    const b = JSON.parse(body);
    calls.push({ url, method, dateType: b.dateType, key: headers['DISPLAY-API-KEY'], pageSize: b.pageSize });
    const idx = WCONCEPT_DATE_TYPES.indexOf(b.dateType);
    const j = JSON.parse(JSON.stringify(base));
    j.data.content.forEach((it, i) => { it.itemCd = String(700000000 + idx * 10 + i); });
    if (idx > 0) j.data.content[1].itemCd = '700000000'; // 0번 기간 첫 상품과 겹침
    return { status: 200, text: JSON.stringify(j) };
  };
  const items = await loadWconceptPaged({ getTextFn });
  assert.equal(calls.length, WCONCEPT_DATE_TYPES.length);
  assert.deepEqual(calls.map((c) => c.dateType), WCONCEPT_DATE_TYPES);
  assert.ok(calls.every((c) => c.method === 'POST' && c.key && c.pageSize === 200));
  assert.equal(items.length, 9); // 3건 × 4기간 = 12 − 중복 3건
  assert.equal(new Set(items.map((x) => x.id)).size, 9);
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('v1.5.2 코오롱몰 GraphQL 파서: bestItems.results → 상품 (가격 0 제외)·사이트 카테고리·URL', () => {
  const payload = { data: { bestItems: { page: { totalCount: 2, currentPage: 1, perPage: 300 }, results: [
    { code: 'CQCAW25714BKX', name: '커스텀멜로우 코트', supplierBrandName: '커스텀멜로우', representationImage: 'https://images.kolonmall.com/1.jpg', price: { discountRate: 20, price: 152000, wishPrice: 190000 }, stdCategoryLevel1: '여성', stdCategoryLevel2: '아우터', stdCategoryLevel3: '코트' },
    { code: 'BAD0', name: '가격 없음', supplierBrandName: '', representationImage: '', price: { discountRate: 0, price: 0, wishPrice: 0 } },
  ] } } };
  const items = parseKolonmallGraphql(JSON.stringify(payload));
  assert.equal(items.length, 1);
  assert.equal(items[0].rank, 1);
  assert.equal(items[0].id, 'CQCAW25714BKX');
  assert.equal(items[0].brand, '커스텀멜로우');
  assert.equal(items[0].price, 152000);
  assert.equal(items[0].originalPrice, 190000);
  assert.equal(items[0].discountRate, 20);
  assert.equal(items[0].siteCategory, '여성 아우터 코트');
  assert.equal(items[0].url, 'https://www.kolonmall.com/Product/CQCAW25714BKX');
  assert.deepEqual(parseKolonmallGraphql('{"data":{"bestItems":{"results":[]}}}'), []);
  assert.deepEqual(parseKolonmallGraphql('{"errors":[{"message":"x"}]}'), []);
});

test('v1.5.2 코오롱몰 로더: 공개 GraphQL 1요청(pageSize=300) → 실패하면 /View/Best HTML 폴백', async () => {
  const payload = JSON.stringify({ data: { bestItems: { page: { totalCount: 1, currentPage: 1, perPage: 300 }, results: [
    { code: 'CQCAW25714BKX', name: '커스텀멜로우 코트', supplierBrandName: '커스텀멜로우', representationImage: 'https://images.kolonmall.com/1.jpg', price: { discountRate: 20, price: 152000, wishPrice: 190000 } },
  ] } } });
  const calls = [];
  const ok = await loadKolonmallBest({ getTextFn: async (url, headers, method, body) => {
    calls.push({ url, method, body: body ? JSON.parse(body) : null });
    return { status: 200, text: payload };
  } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, KOLONMALL_GRAPHQL_URL);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].body.operationName, 'bestItems');
  assert.deepEqual(calls[0].body.variables, { page: 1, pageSize: 300 });
  assert.equal(calls[0].body.query, KOLONMALL_BEST_QUERY);
  assert.equal(ok.length, 1);
  assert.equal(ok[0].rank, 1);

  const fb = [];
  const items = await loadKolonmallBest({ getTextFn: async (url) => {
    fb.push(url);
    if (url === KOLONMALL_GRAPHQL_URL) return { status: 500, text: '' };
    return { status: 200, text: fx('kolonmall.html') };
  } });
  assert.deepEqual(fb, [KOLONMALL_GRAPHQL_URL, 'https://www.kolonmall.com/View/Best']);
  assert.ok(items.length >= 3);
  assert.equal(items[0].url, 'https://www.kolonmall.com/Product/CQCAW25714BKX');
});

test('v1.5.2 ABC마트 실시간 판매 랭킹 마크업: prod-name 뒤 stock-disp-yn span·공백 가격도 파싱', () => {
  const html = `<ul><li class="col-list-item prod-item smart-search-product-item sold-out" data-product-no="1010118313">
      <span class="prod-brand">나이키</span> <span class="prod-name"><span class="badge-gender" aria-label="키즈">키즈</span>나이키 스텔라 라이드</span>
      <span class="stock-disp-yn"></span>
      <span class="prod-price"> <span class="price-normal-cost">79,000</span> <span class="price-cost"> 29,000 </span> <span class="price-unit">원</span> <span class="price-sale-percent">[63%]</span> </span>
      <a href="/product?prdtNo=1010118313" class="prod-link" id="prod-link-1010118313"></a></li></ul>`;
  const [it] = parseAbcmart(html);
  assert.equal(it.id, '1010118313');
  assert.equal(it.name, '나이키 스텔라 라이드');
  assert.equal(it.brand, '나이키');
  assert.equal(it.price, 29000);
  assert.equal(it.originalPrice, 79000);
  assert.equal(it.discountRate, 63);
  assert.equal(it.url, 'https://abcmart.a-rt.com/product?prdtNo=1010118313');
  assert.equal(it.siteCategory, '신발');
});

test('v1.5.2 ABC마트 랭킹 탭 분할 로더: tabGbn·searchType 4조합 호출 · 중복 제거 · 순번 재계산', async () => {
  const block = (no, name, price) => `<ul><li class="col-list-item prod-item" data-product-no="${no}"><span class="prod-brand">나이키</span> <span class="prod-name">${name}</span> <span class="prod-price"><span class="price-normal-cost">${price}</span><span class="price-cost">${price}</span></span><a href="/product?prdtNo=${no}" class="prod-link"></a></li></ul>`;
  const pages = {
    'R/V/': block(1, '상품A', '10,000') + block(2, '상품B', '20,000'),
    'W/P/': block(2, '상품B', '20,000') + block(3, '상품C', '30,000'),
    'M/P/': block(3, '상품C', '30,000') + block(4, '상품D', '40,000'),
    'R/S/': block(4, '상품D', '40,000') + block(5, '상품E', '50,000'),
    'R/V/10001': block(5, '상품E', '50,000') + block(6, '상품F', '60,000'),
    'R/V/10002': block(6, '상품F', '60,000') + block(7, '상품G', '70,000'),
    'R/V/10003': block(7, '상품G', '70,000') + block(8, '상품H', '80,000'),
  };
  const calls = [];
  const getTextFn = async (url) => {
    calls.push(url);
    const u = new URL(url);
    return { status: 200, text: pages[`${u.searchParams.get('tabGbn')}/${u.searchParams.get('searchType')}/${u.searchParams.get('genderGbnCode')}`] || '' };
  };
  const items = await loadAbcmartPaged({ getTextFn });
  assert.equal(calls.length, 7);
  assert.deepEqual(calls.map((x) => { const u = new URL(x); return `${u.searchParams.get('tabGbn')}/${u.searchParams.get('searchType')}/${u.searchParams.get('genderGbnCode')}`; }), ['R/V/', 'W/P/', 'M/P/', 'R/S/', 'R/V/10001', 'R/V/10002', 'R/V/10003']);
  assert.ok(calls.every((x) => x.includes('searchChnnlNo=10001') && x.includes('rowsPerPage=40')));
  assert.deepEqual(items.map((x) => x.id), ['1', '2', '3', '4', '5', '6', '7', '8']);
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3, 4, 5, 6, 7, 8]);
});

/* ───────────── v1.5.3: 하위 몰 수집량 확장 (나이키·SSG·현대Hmall·화해·지그재그·ABC마트·뉴발란스·신세계라이브쇼핑) ───────────── */

test('v1.5.3 상한: 하위 몰 SITE_CAPS 가 늘었고 합계는 TOTAL_CAP(6,000) 이하 · 분할 파라미터 목록', () => {
  const sum = Object.values(SITE_CAPS).reduce((a, b) => a + b, 0);
  assert.ok(sum <= TOTAL_CAP, `${sum} <= ${TOTAL_CAP}`);
  assert.ok(SITE_CAPS.nike >= 400 && SITE_CAPS.ssg >= 200 && SITE_CAPS.hmall >= 300 && SITE_CAPS.hwahae >= 200);
  assert.ok(SITE_CAPS.zigzag >= 100 && SITE_CAPS.nbkorea >= 130 && SITE_CAPS.shinsegae >= 110);
  assert.equal(capForSite('nike'), SITE_CAPS.nike);
  assert.equal(capForSite('ssg'), SITE_CAPS.ssg);
  assert.equal(capForSite('hmall'), SITE_CAPS.hmall);
  assert.equal(capForSite('hwahae'), SITE_CAPS.hwahae);
  assert.deepEqual(HWAHAE_RANKING_IDS, ['5102', '5104', '5178', '5223', '5297']);
  assert.deepEqual(ZIGZAG_EXTRA_CATEGORIES, ['623', '560', '436', '547']);
  assert.deepEqual(ABCMART_RANK_TABS.map(([tab, type, g]) => `${tab}/${type}/${g}`), ['R/V/', 'W/P/', 'M/P/', 'R/S/', 'R/V/10001', 'R/V/10002', 'R/V/10003']);
  assert.equal(NIKE_MAX_PAGES, 4);
  assert.equal(SSG_MAX_PAGES, 5);
});

test('v1.5.3 나이키 wall API 파서: productGroupings JSON → HTML __NEXT_DATA__ 과 같은 상품 모양', () => {
  const items = parseNikeWall(fx('nike_wall.json'));
  assert.equal(items.length, 5);
  assert.equal(items[0].id, 'HQ4307-001');
  assert.equal(items[0].brand, '나이키');
  assert.equal(items[0].name, '나이키 마인드 001 남성 프리게임 뮬');
  assert.equal(items[0].price, 119000);
  assert.equal(items[0].originalPrice, null);
  assert.equal(items[0].discountRate, 0);
  assert.equal(items[0].siteCategory, '신발');
  assert.match(items[0].image, /^https:\/\/static\.nike\.com\//);
  assert.ok(items[0].url.startsWith('https://www.nike.com/kr/t/'));
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3, 4, 5]);
  assert.deepEqual(parseNikeWall('not json'), []);
  assert.deepEqual(parseNikeWall('{"productGroupings":[]}'), []);
});

test('v1.5.3 나이키 로더: wall API count=100 · pages.next 로 다음 페이지를 이어 받고 · 실패하면 HTML 폴백', async () => {
  const wall = JSON.parse(fx('nike_wall.json'));
  const calls = [];
  const getTextFn = async (url, headers) => {
    calls.push({ url, caller: headers['nike-api-caller-id'] });
    if (url.startsWith('https://api.nike.com/discover/product_wall')) {
      const anchor = new URL(url).searchParams.get('anchor');
      const j = JSON.parse(JSON.stringify(wall));
      if (anchor === '100') {
        j.productGroupings.forEach((g) => g.products.forEach((p) => { p.productCode = `${p.productCode}B`; }));
        j.pages = { next: null, totalPages: 1, totalResources: 10 };
      } else {
        j.pages.next = '/discover/product_wall/v1/marketplace/KR/language/ko/consumerChannelId/x?anchor=100&count=100';
      }
      return { status: 200, text: JSON.stringify(j) };
    }
    return { status: 200, text: fx('nike.html') };
  };
  const items = await loadNike({ getTextFn });
  assert.equal(calls.length, 2);
  assert.ok(calls.every((c) => c.caller === 'nike:dotcom:browse:wall.d'));
  assert.equal(calls[0].url, NIKE_WALL_URL);
  assert.ok(calls[0].url.includes('count=100') && calls[0].url.includes('anchor=0'));
  assert.equal(calls[1].url, 'https://api.nike.com/discover/product_wall/v1/marketplace/KR/language/ko/consumerChannelId/x?anchor=100&count=100');
  assert.equal(items.length, 10);
  assert.equal(items[0].id, 'HQ4307-001');
  assert.equal(items[5].id, 'HQ4307-001B');
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  // wall API 실패 → 기존 HTML 폴백
  const fb = [];
  const fallback = await loadNike({ getTextFn: async (url) => { fb.push(url); return url.startsWith('https://api.nike.com') ? { status: 500, text: '' } : { status: 200, text: fx('nike.html') }; } });
  assert.deepEqual(fb, [NIKE_WALL_URL, 'https://www.nike.com/kr/w/best-sellers-76m50']);
  assert.ok(fallback.length >= 3);
  assert.equal(fallback[0].url.startsWith('https://www.nike.com/'), true);
});

test('v1.5.3 SSG닷컴 frontapi area 파서: itemNm·displayPrc·strikeOutPrc·dispRankOrdr → 상품', () => {
  const res = parseSsgArea(fx('ssg_area.json'));
  assert.equal(res.items.length, 3);
  assert.equal(res.items[0].id, '1000039045635');
  assert.equal(res.items[0].rank, 41);
  assert.equal(res.items[0].name, '소소한하루 양파');
  assert.equal(res.items[0].price, 990);
  assert.equal(res.items[0].originalPrice, null);
  assert.equal(res.items[1].id, '1000632836194');
  assert.equal(res.items[1].price, 3984);
  assert.equal(res.items[1].originalPrice, 4980);
  assert.equal(res.items[1].discountRate, 20);
  assert.equal(res.items[2].brand, 'LG');
  assert.equal(res.items[2].price, 686210);
  assert.ok(res.items[2].url.startsWith('https://www.ssg.com/item/itemView.ssg?itemId='));
  assert.ok(res.items[2].image.startsWith('https://sitem.ssgcdn.com/'));
  assert.equal(res.state, '{}');
  assert.deepEqual(parseSsgArea('not json'), { items: [], state: '{}' });
});

test('v1.5.3 SSG닷컴 로더: 랭킹 HTML + frontapi /v2/page/area 2~5페이지 POST · 메타 추출 · 실패 시 1페이지 유지', async () => {
  const nextData = { props: { pageProps: { dehydratedState: { queries: [
    { queryKey: ['moduleshop', 'fetchModuleShopPage', { path: 'pc/ranking', viewSiteNo: '6005' }], state: { data: { pages: [{ state: '{}', hasNext: false, areaList: [
      [{ dataType: 'CORNR_AUTO_CATEGORY' }],
      [{ dataType: 'CORNR_ITEM', pageId: '100000007532', pageSetId: '2', pageCmptId: '4', defaultAreaFilters: { dispCtgId: '5000016005' }, itemList: [
        { itemId: '1000000000001', itemName: '첫 상품', brandName: '브랜드A', rankIndex: 1, reviewCount: '10', reviewScore: '4.5', itemImgUrl: 'https://sitem.ssgcdn.com/1.jpg', itemUrl: 'https://www.ssg.com/item/itemView.ssg?itemId=1000000000001', priceInfo: { rawPrimaryPrice: '10000', discountRate: '10%', strikeOutPrice: '11,111원' } },
        { itemId: '1000000000002', itemName: '둘째 상품', brandName: '브랜드B', rankIndex: 2, reviewCount: '5', reviewScore: '4.8', itemImgUrl: 'https://sitem.ssgcdn.com/2.jpg', itemUrl: 'https://www.ssg.com/item/itemView.ssg?itemId=1000000000002', priceInfo: { rawPrimaryPrice: '20000', discountRate: '0%' } },
      ] }],
    ] }] } } },
  ] } } } };
  const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></body></html>`;
  const meta = ssgRankingMeta(html);
  assert.deepEqual(meta, { pageId: '100000007532', pageSetId: '2', pageCmptId: '4', dispCtgId: '5000016005', state: '{}' });
  assert.equal(ssgRankingMeta(fx('ssg.html')), null);
  const calls = [];
  const getTextFn = async (url, headers, method, body) => {
    calls.push({ url, method, body: body ? JSON.parse(body) : null, referer: headers.Referer });
    if (url === SSG_RANKING_URL) return { status: 200, text: html };
    if (url === SSG_AREA_URL) return { status: 200, text: fx('ssg_area.json') };
    return { status: 500, text: '' };
  };
  const items = await loadSsgPaged({ getTextFn });
  assert.equal(calls[0].url, SSG_RANKING_URL);
  assert.equal(calls[0].method, undefined);
  // 2페이지: 새 3건 추가 · 3페이지: 같은 3건이라 중복 → 중단
  assert.equal(calls.length, 3);
  assert.equal(calls[1].method, 'POST');
  assert.equal(calls[1].referer, SSG_RANKING_URL);
  assert.equal(calls[1].body.common.viewSiteNo, '6005');
  assert.equal(calls[1].body.params.page, '2');
  assert.equal(calls[1].body.params.pageId, '100000007532');
  assert.equal(calls[1].body.params.pageSetId, '2');
  assert.equal(calls[1].body.params.pageCmptId, '4');
  assert.equal(calls[1].body.params.dispCtgId, '5000016005');
  assert.equal(calls[2].body.params.page, '3');
  assert.deepEqual(items.map((x) => x.id), ['1000000000001', '1000000000002', '1000039045635', '1000632836194', '1000801680907']);
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3, 4, 5]);
  // area 2페이지 실패 → 1페이지 2건 유지
  const onlyFirst = await loadSsgPaged({ getTextFn: async (url) => (url === SSG_RANKING_URL ? { status: 200, text: html } : { status: 500, text: '' }) });
  assert.equal(onlyFirst.length, 2);
  // 메타가 없는 HTML(기존 픽스처) → parseSsg 결과만
  const noMeta = await loadSsgPaged({ getTextFn: async () => ({ status: 200, text: fx('ssg.html') }) });
  assert.equal(noMeta.length, 3);
});

test('v1.5.3 현대Hmall 주간베스트 API 파서·로더: bestList → 상품 · 실패 시 searchSectItem HTML 폴백', async () => {
  const items = parseHmallBest(fx('hmall_best.json'));
  assert.equal(items.length, 3);
  assert.equal(items[0].id, '2244844792');
  assert.ok(items[0].name.includes('양말세트'));
  assert.equal(items[0].price, 9900);
  assert.equal(items[0].brand, '할인바이할인');
  assert.equal(items[0].image, 'https://image.hmall.com/static/7/4/84/44/2244844792_0.jpg');
  assert.equal(items[0].url, 'https://www.hmall.com/md/pda/itemPtc?slitmCd=2244844792');
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3]);
  assert.deepEqual(parseHmallBest('not json'), []);
  const seen = [];
  const ok = await loadHmallBest({ getTextFn: async (url) => { seen.push(url); return { status: 200, text: fx('hmall_best.json') }; } });
  assert.deepEqual(seen, [HMALL_BEST_URL]);
  assert.equal(ok.length, 3);
  const fb = [];
  const fallback = await loadHmallBest({ getTextFn: async (url) => { fb.push(url); return url === HMALL_BEST_URL ? { status: 500, text: '' } : { status: 200, text: fx('hmall.html') }; } });
  assert.equal(fb.length, 2);
  assert.ok(fallback.length >= 3);
  assert.ok(fallback[0].url.startsWith('https://www.hmall.com/md/pda/itemPtc?slitmCd='));
});

test('v1.5.3 화해 랭킹 분할 로더: ranking detail 5개를 차례로 호출 · 중복 제거 · 실패한 카테고리는 건너뜀', async () => {
  const base = JSON.parse(fx('hwahae_5104.json'));
  const calls = [];
  const getTextFn = async (url) => {
    calls.push(url);
    const id = url.match(/rankings\/(\d+)\/details/)[1];
    if (id === '5223') return { status: 500, text: '' }; // 이 카테고리만 실패 → 건너뜀
    const j = JSON.parse(JSON.stringify(base));
    j.data.details.forEach((d, i) => { d.product.id = 800000 + HWAHAE_RANKING_IDS.indexOf(id) * 10 + i; });
    if (id === '5104') j.data.details[0].product.id = 800000; // 5102 첫 상품과 겹침 → 중복 제거
    return { status: 200, text: JSON.stringify(j) };
  };
  const items = await loadHwahaePaged({ getTextFn });
  assert.equal(calls.length, 5);
  assert.deepEqual(calls.map((u) => u.match(/rankings\/(\d+)/)[1]), HWAHAE_RANKING_IDS);
  assert.ok(calls.every((u) => u.includes('page=1&page_size=50')));
  assert.equal(items.length, 11); // 3건 × 4성공 = 12 − 중복 1건
  assert.equal(new Set(items.map((x) => x.id)).size, 11);
  assert.deepEqual(items.map((x) => x.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  // 첫 요청(5102 전체)이 실패하면 던진다 → SITES 화해 로더가 HTML 폴백
  await assert.rejects(() => loadHwahaePaged({ getTextFn: async () => ({ status: 500, text: '' }) }));
});

/* ───────────── 뉴발란스 해외 IP(GitHub Actions) HTTP 403 → skip(직전 목록 유지) ───────────── */

test('nbkorea: 해외 IP(GitHub Actions) HTTP 403 은 실패가 아니라 skip(직전 목록 유지) — 국내 IP 403 은 그대로 실패', async () => {
  // 판정 헬퍼: GITHUB_ACTIONS=true + 403 일 때만 건너뜀
  assert.equal(isNbkoreaOverseasBlock(403, { GITHUB_ACTIONS: 'true' }), true);
  assert.equal(isNbkoreaOverseasBlock(403, {}), false);
  assert.equal(isNbkoreaOverseasBlock(403, { GITHUB_ACTIONS: 'false' }), false);
  assert.equal(isNbkoreaOverseasBlock(500, { GITHUB_ACTIONS: 'true' }), false);

  const seen = [];
  const get403 = async (url) => { seen.push(url); return { status: 403, text: '<html>403 Forbidden</html>' }; };
  // GitHub Actions(해외 IP): 첫 요청 403 → e.skip = true · e.status = 403
  await assert.rejects(
    () => loadNbkoreaPaged({ getTextFn: get403, env: { GITHUB_ACTIONS: 'true' } }),
    (e) => {
      assert.equal(e.skip, true);
      assert.equal(e.status, 403);
      assert.ok(String(e.message).includes('403'), e.message);
      return true;
    },
  );
  assert.equal(seen.length, 1);
  assert.ok(seen[0].startsWith('https://www.nbkorea.com/product/featuredList.action?cIdx=1385'));
  // 국내 IP(갤럭시북): 같은 403 도 skip 없이 일반 실패
  await assert.rejects(
    () => loadNbkoreaPaged({ getTextFn: get403, env: {} }),
    (e) => {
      assert.equal(e.skip, undefined);
      assert.equal(e.message, 'HTTP 403');
      return true;
    },
  );

  // collect(): skip 이면 직전 뉴발란스 상품을 지키고 빨간 실패로 세지 않는다
  const nb = SITES.find((s) => s.id === 'nbkorea');
  const origLoad = nb.load;
  nb.load = () => loadNbkoreaPaged({ getTextFn: get403, env: { GITHUB_ACTIONS: 'true' } });
  const base = { originalPrice: null, discountRate: 0, image: '', url: '', category: 'other', reviewCount: null, rating: null, crossCount: 1, crossSites: [], hot: false, bundle: false, rankDelta: null };
  const prevFeed = {
    generatedAtMs: 1700000000000,
    sites: [{ id: 'nbkorea', name: '뉴발란스', group: '패션', ok: true, status: 200, count: 2 }],
    products: [
      { ...base, id: 'nbkorea:NBPFZX102K-19', site: 'nbkorea', siteName: '뉴발란스', brand: '뉴발란스', name: '뉴발란스 530', price: 139000, url: 'https://www.nbkorea.com/product/productDetail.action?styleCode=NBPFZX102K&colCode=19&cIdx=1385', category: 'shoes', pct: 1, score: 90 },
      { ...base, id: 'nbkorea:M990GL5-10', site: 'nbkorea', siteName: '뉴발란스', brand: '뉴발란스', name: '뉴발란스 990', price: 259000, url: 'https://www.nbkorea.com/product/productDetail.action?styleCode=M990GL5&colCode=10&cIdx=1385', category: 'shoes', pct: 0, score: 60 },
    ],
  };
  try {
    const feed = await collect({ only: ['nbkorea'], prevFeed, log: () => {} });
    const report = feed.sites.find((s) => s.id === 'nbkorea');
    assert.equal(report.ok, true); // 실패(빨간불)가 아니라 '직전'(주황불)
    assert.equal(report.skipped, true);
    assert.equal(report.stale, true);
    assert.equal(report.carried, true);
    assert.equal(report.status, 403);
    assert.equal(report.count, 2);
    assert.equal(report.error, null);
    const kept = feed.products.filter((p) => p.site === 'nbkorea');
    assert.equal(kept.length, 2);
    assert.deepEqual(kept.map((p) => p.id).sort(), ['nbkorea:M990GL5-10', 'nbkorea:NBPFZX102K-19']);
    assert.equal(kept.find((p) => p.id === 'nbkorea:NBPFZX102K-19').pct, 1); // 점수·순위가 0으로 무너지지 않는다
    assert.equal(feed.totals.sitesFail, 0);
  } finally {
    nb.load = origLoad;
  }
});

/* ───────────── v1.7.4 폴더(folderstyle): 간헐 `fetch failed` 재시도 ───────────── */

function folderPage(page, count = FOLDERSTYLE_PAGE_SIZE) {
  let html = '<ul class="shopbrand_item_wrap">';
  for (let i = 1; i <= count; i++) {
    const id = String(page * 1000 + i);
    html += `<li class="item_list w25p" data-index="${(page - 1) * FOLDERSTYLE_PAGE_SIZE + i}">`
      + `<div class="tumb"><a href="/shop/shopdetail.html?branduid=${id}"><img class="MS_prod_img_m" src="/shopimages/a${id}.jpg"></a></div>`
      + `<div class="info"><p class="prdname">폴더 신발 ${page}-${i}</p><p class="prdprice"><span class="price">${10000 + i * 100}원</span></p></div></li>`;
  }
  return html + '</ul>';
}
const noSleep = async () => {};

test('folderstyle 로더: 페이지를 이어 받아 합치고 순위를 1..160 으로 매긴다', async () => {
  const calls = [];
  const getTextFn = async (url) => {
    calls.push(url);
    const page = Number(new URL(url).searchParams.get('page'));
    return { status: 200, text: folderPage(page) };
  };
  const items = await loadFolderstyle({ getTextFn, sleepFn: noSleep });
  assert.equal(FOLDERSTYLE_MAX_PAGES, 8);
  assert.equal(calls.length, 8);
  assert.equal(calls[0], folderstylePageUrl(1));
  assert.equal(items.length, 160);
  assert.equal(items[0].id, '1001');
  assert.equal(items[0].rank, 1);
  assert.equal(items[159].id, '8020');
  assert.equal(items[159].rank, 160);
  assert.equal(new Set(items.map((x) => x.id)).size, 160);
});

test('folderstyle 로더: 간헐 fetch failed 는 같은 페이지를 1회 재시도해 이어 받는다', async () => {
  const calls = [];
  let failedOnce = false;
  const getTextFn = async (url) => {
    const page = Number(new URL(url).searchParams.get('page'));
    calls.push(page);
    if (page === 2 && !failedOnce) { failedOnce = true; throw new TypeError('fetch failed'); }
    return { status: 200, text: folderPage(page) };
  };
  const items = await loadFolderstyle({ getTextFn, sleepFn: noSleep });
  assert.equal(items.length, 160);
  assert.equal(calls.filter((p) => p === 2).length, 2); // 2페이지를 한 번 더 요청
  assert.equal(calls.length, 9);
  assert.ok(items.some((x) => x.id === '2001')); // 실패했던 페이지 상품도 들어 있다
});

test('folderstyle 로더: 1페이지가 간헐 실패해도 재시도로 산다', async () => {
  let first = true;
  const getTextFn = async (url) => {
    const page = Number(new URL(url).searchParams.get('page'));
    if (page === 1 && first) { first = false; throw new TypeError('fetch failed'); }
    return { status: 200, text: folderPage(page, page === 1 ? 20 : 2) };
  };
  const items = await loadFolderstyle({ getTextFn, sleepFn: noSleep });
  assert.ok(items.length >= 20);
  assert.equal(items[0].id, '1001');
});

test('folderstyle 로더: 2페이지가 두 번 다 실패하면 이미 받은 1페이지로 마무리한다(전체 실패 아님)', async () => {
  const calls = [];
  const getTextFn = async (url) => {
    const page = Number(new URL(url).searchParams.get('page'));
    calls.push(page);
    if (page === 2) throw new TypeError('fetch failed');
    return { status: 200, text: folderPage(page) };
  };
  const items = await loadFolderstyle({ getTextFn, sleepFn: noSleep });
  assert.equal(calls.length, 3); // 1페이지 + 2페이지 2회 시도
  assert.equal(items.length, 20);
  assert.equal(items[19].rank, 20);
});

test('folderstyle 로더: 1페이지가 두 번 다 실패하면 사이트 실패로 던진다', async () => {
  const calls = [];
  const getTextFn = async (url) => { calls.push(url); throw new TypeError('fetch failed'); };
  await assert.rejects(() => loadFolderstyle({ getTextFn, sleepFn: noSleep }), /fetch failed/);
  assert.equal(calls.length, 2);
});

test('folderstyle 로더: 20건 미만 마지막 페이지(현재 5페이지 2건 = 82건)에서 멈춘다', async () => {
  const calls = [];
  const getTextFn = async (url) => {
    const page = Number(new URL(url).searchParams.get('page'));
    calls.push(page);
    return { status: 200, text: folderPage(page, page === 5 ? 2 : 20) };
  };
  const items = await loadFolderstyle({ getTextFn, sleepFn: noSleep });
  assert.equal(calls.length, 5);
  assert.equal(items.length, 82);
  assert.equal(items[81].rank, 82);
});
