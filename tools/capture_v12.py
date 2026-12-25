#!/usr/bin/env python3
"""오늘의쇼핑 v1.2.1 검증 + 스크린샷.

- 히어로 캐러셀 3장(종합 1위 · 최고 할인 특가 · N곳 동시 인기/2위) · 수동 스와이프 · 점 3개 · 화살표
- v1.2.1: 히어로 1번 슬라이드 상품은 그리드에서 빠지고 그리드는 2위부터 (1개 결과면 1위 그대로)
- 3:4 사진 카드 그리드 (390 2열 · 768 3열 · 1280 4열) · 스켈레톤/contain 자동
- 하단 독 랭킹·카테고리·저장함·설정 + 2단 카테고리 시트 + 상단 가로 칩
- 기존 정렬·필터·저장함·공유·설정 회귀

실행: LD_LIBRARY_PATH=... python3 tools/capture_v12.py
출력: downloads/oneulshopping_v121_light_390.png · _dark_390.png · _tablet_768.png · _category_390.png · _desktop_1280.png
"""
import functools
import http.server
import json
import os
import socketserver
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8812

FEED = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
SITES = FEED["sites"]
COLS = FEED["cols"]
PRODUCTS = []
for r in FEED["products"]:
    o = dict(zip(COLS, r))
    s = SITES[o["site"]] if isinstance(o["site"], int) else None
    sid = s["id"] if s else str(o["site"])
    PRODUCTS.append({
        "id": f"{sid}:{o['id']}", "site": sid, "name": o["name"], "price": o["price"],
        "orig": o.get("orig") or 0, "disc": o.get("disc") or 0, "cat": o.get("cat") or "other",
        "cross": o.get("cross") or 1, "score": o.get("score") or 0, "pct": o.get("pct") or 0,
        "bundle": bool(o.get("bundle")), "hot": bool(o.get("hot")),
    })
BY_ID = {p["id"]: p for p in PRODUCTS}
CAT_COUNTS = {}
for p in PRODUCTS:
    CAT_COUNTS[p["cat"]] = CAT_COUNTS.get(p["cat"], 0) + 1
CAT_LABEL = {"padding": "패딩", "outer": "아우터", "knit": "니트", "longsleeve": "긴팔", "pants": "바지", "shoes": "신발", "other": "기타", "beauty": "뷰티", "living": "리빙", "food": "식품"}
TOTAL = len(PRODUCTS)

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []


def check(name, cond, detail=""):
    RESULTS.append((bool(cond), name, detail))
    print(("  OK  " if cond else " FAIL ") + name + (f"  — {detail}" if detail else ""))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd


WAIT_IMGS_JS = """() => new Promise((res) => {
  const imgs = [...document.querySelectorAll('.thumb img')].filter((i) => {
    const r = i.getBoundingClientRect();
    return r.top < innerHeight + 900 && r.bottom > -300 && r.width > 0;
  });
  const pending = () => imgs.filter((i) => !i.complete).length;
  if (!pending()) return res(true);
  const t0 = Date.now();
  const iv = setInterval(() => {
    if (pending() === 0 || Date.now() - t0 > 7000) { clearInterval(iv); res(pending() === 0); }
  }, 120);
})"""


def wait_images(page):
    try:
        page.evaluate(WAIT_IMGS_JS)
    except Exception:
        pass
    page.wait_for_timeout(250)


def new_page(browser, w, h, scheme="light", mobile=False, scale=1):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=scale, color_scheme=scheme, locale="ko-KR", is_mobile=mobile, has_touch=mobile)
    # 외부 쇼핑몰으로 나가는 '문서 이동'만 가짜 200으로 받아 팝업 테스트를 빠르게 (이미지 CDN은 그대로 통과)
    def _route(route):
        req = route.request
        if req.resource_type == "document" and not req.url.startswith(f"http://127.0.0.1:{PORT}"):
            route.fulfill(status=200, content_type="text/html; charset=utf-8", body="<!doctype html><h1>external</h1>")
        else:
            route.continue_()
    ctx.route("**/*", _route)
    page = ctx.new_page()
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)
    return ctx, page


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    httpd = serve()
    url = f"http://127.0.0.1:{PORT}/index.html"

    with sync_playwright() as p:
        # ═════════ 1) 모바일 390×844 · 라이트 ═════════
        print("\n[1] 모바일 390×844 · 라이트")
        b = p.chromium.launch()
        ctx, page = new_page(b, 390, 844, "light", True, 2)
        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".hero-slide", timeout=15000)
        wait_images(page)

        info = page.evaluate("""() => {
          const cols = getComputedStyle(document.querySelector('.list')).gridTemplateColumns.split(' ').filter(Boolean);
          const rail = document.querySelector('#heroRail');
          const slides = [...document.querySelectorAll('.hero-slide')];
          const firstCard = document.querySelector('.card');
          const media = firstCard.querySelector('.card-media');
          const img = media.querySelector('img');
          const cs = getComputedStyle(media);
          const nameCs = getComputedStyle(firstCard.querySelector('.card-name'));
          return {
            theme: document.documentElement.dataset.theme,
            stats: document.querySelector('#statLine').textContent,
            statClipped: document.querySelector('#statLine').scrollWidth > document.querySelector('#statLine').clientWidth + 1,
            chips: [...document.querySelectorAll('#catChips .chip')].map(c => c.textContent.trim()),
            allOn: document.querySelector('#allChip').classList.contains('is-on'),
            tabs: [...document.querySelectorAll('#tabbar .tab')].map(t => t.dataset.tab + ':' + t.querySelector('.tab-label').textContent),
            activeTab: document.querySelector('#tabbar .tab.is-active')?.dataset.tab,
            cols: cols.length,
            cards: document.querySelectorAll('.card').length,
            gridTitle: document.querySelector('.feed-title').textContent.trim(),
            sub: document.querySelector('.feed-sub').textContent,
            railSnap: getComputedStyle(rail).scrollSnapType,
            railTouch: getComputedStyle(rail).touchAction,
            railOverflow: getComputedStyle(rail).overflowX,
            slides: slides.map(s => ({
              kind: s.dataset.kind,
              badge: s.querySelector('.hero-badge')?.textContent,
              kicker: s.querySelector('.hero-kicker')?.textContent,
              name: s.querySelector('.hero-name')?.textContent,
              price: s.querySelector('.price')?.textContent,
              orig: s.querySelector('.orig')?.textContent || null,
              disc: s.querySelector('.disc')?.textContent || null,
              diff: s.querySelector('.diff-chip')?.textContent || null,
              score: s.querySelector('.score-chip')?.textContent || null,
              link: s.querySelector('.hero-link')?.getAttribute('href'),
              open: s.querySelector('[data-open]')?.dataset.open,
            })),
            dots: document.querySelectorAll('.hero-dot').length,
            dotsOn: [...document.querySelectorAll('.hero-dot')].findIndex(d => d.classList.contains('is-on')),
            heroTopOpen: slides[0]?.querySelector('.hero-link')?.dataset.open,
            gridHasTop: [...document.querySelectorAll('.card')].some(c => c.dataset.id === (slides[0]?.querySelector('.hero-link')?.dataset.open)),
            firstRanks: [...document.querySelectorAll('.rank-chip')].slice(0, 4).map(x => x.textContent),
            arrowDisplay: getComputedStyle(document.querySelector('.hero-arrow')).display,
            mediaRatio: +(media.getBoundingClientRect().width / media.getBoundingClientRect().height).toFixed(3),
            mediaBg: cs.backgroundColor,
            mediaRadius: cs.borderTopLeftRadius,
            mediaBorder: cs.borderTopWidth,
            mediaImgFit: getComputedStyle(img).objectFit,
            mediaImgPos: getComputedStyle(img).objectPosition,
            loaded: document.querySelectorAll('.card-media.is-loaded').length,
            contain: document.querySelectorAll('.card-media.is-contain').length,
            containFit: document.querySelector('.card-media.is-contain img') ? getComputedStyle(document.querySelector('.card-media.is-contain img')).objectFit : null,
            containPad: document.querySelector('.card-media.is-contain img') ? getComputedStyle(document.querySelector('.card-media.is-contain img')).paddingTop : null,
            loadingSkel: document.querySelectorAll('.card-media.is-loading').length,
            firstCard: {
              id: firstCard.dataset.id,
              rank: firstCard.querySelector('.rank-chip')?.textContent,
              rankTop: firstCard.querySelector('.rank-chip')?.classList.contains('top'),
              mall: firstCard.querySelector('.card-mall')?.textContent,
              name: firstCard.querySelector('.card-name')?.textContent,
              price: firstCard.querySelector('.card-prices .price')?.textContent,
              orig: firstCard.querySelector('.card-prices .orig')?.textContent || null,
              discCount: firstCard.querySelectorAll('.card-disc').length,
              discInMedia: (() => { const d = firstCard.querySelector('.card-disc'); if (!d) return null; const dr = d.getBoundingClientRect(); const mr = media.getBoundingClientRect(); return { inside: dr.left >= mr.left && dr.right <= mr.right && dr.bottom <= mr.bottom && dr.top >= mr.top, bottomGap: Math.round(mr.bottom - dr.bottom), leftGap: Math.round(dr.left - mr.left) }; })(),
              save: !!firstCard.querySelector('.card-save'),
              savePos: (() => { const r = firstCard.querySelector('.card-save').getBoundingClientRect(); const m = media.getBoundingClientRect(); return { right: Math.round(m.right - r.right), top: Math.round(r.top - m.top) }; })(),
              hasCross: !!firstCard.querySelector('.cross'),
              hasBundle: !!firstCard.querySelector('.bundle-tag'),
              hasScore: !!firstCard.querySelector('.score-chip'),
              hasBrand: !!firstCard.querySelector('.brand'),
              nameClamp: nameCs.webkitLineClamp,
              nameLines: Math.round(firstCard.querySelector('.card-name').getBoundingClientRect().height / parseFloat(nameCs.lineHeight)),
            },
            heroImgLoaded: document.querySelectorAll('.hero-thumb.is-loaded').length,
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            fontOk: document.fonts.check('16px Pretendard'),
          };
        }""")
        print("   ", json.dumps({k: info[k] for k in ["cols", "cards", "chips", "tabs", "slides", "dots", "contain", "overflow"]}, ensure_ascii=False)[:600])

        check("390: 라이트 테마", info["theme"] == "light", info["theme"])
        check("390: 하단 독 4탭 랭킹·카테고리·저장함·설정", info["tabs"] == ["rank:랭킹", "category:카테고리", "saved:저장함", "settings:설정"], str(info["tabs"]))
        check("390: 모바일 2열 그리드", info["cols"] == 2, str(info["cols"]))
        check("390: 그리드 카드 60개(첫 페이지)", info["cards"] == 60, str(info["cards"]))
        check("390: 상단 칩 = 전체 + 전체 중분류 10개(기타 포함)", info["chips"] == ["패딩", "아우터", "니트", "긴팔", "바지", "신발", "기타", "뷰티", "리빙", "식품"], str(info["chips"]))
        check("390: 히어로 슬라이드 3장", len(info["slides"]) == 3, str([s["kind"] for s in info["slides"]]))
        kinds = [s["kind"] for s in info["slides"]]
        check("390: 슬라이드 구성 = 1위 · 최고 할인 · (교차 인기 또는 2위)", kinds[0] == "top" and kinds[1] == "deal" and kinds[2] in ("cross", "second"), str(kinds))
        s1 = info["slides"][0]
        check("390: 슬라이드 1 배지 '전체 1위' · kicker", s1["badge"] == "전체 1위" and "잘나가는" in (s1["kicker"] or ""), f"{s1['badge']} / {s1['kicker']}")
        # 기대값: 종합 1위 / 실제 할인율 1위 단품
        ord_score = sorted(PRODUCTS, key=lambda x: (-x["score"], -x["pct"], -x["disc"], x["id"]))
        exp_top = ord_score[0]
        exp_top2 = ord_score[1]
        deals = [x for x in PRODUCTS if not x["bundle"] and x["orig"] > x["price"] and x["disc"] > 0 and x["id"] != exp_top["id"]]
        exp_deal = sorted(deals, key=lambda x: (-x["disc"], -x["score"], x["id"]))[0]
        check("390: 슬라이드 1 = 데이터상 종합 1위 상품", s1["open"] == exp_top["id"], f"{s1['name'][:28]} / {s1['badge']}")
        check("390: 그리드 첫 카드 = 종합 2위 · 순위칩 '2' · 2·3·4 연속", info["firstCard"]["id"] == exp_top2["id"] and info["firstCard"]["rank"] == "2" and info["firstRanks"][:3] == ["2", "3", "4"] and info["heroTopOpen"] == exp_top["id"], f"{info['firstCard']['name'][:26]} / ranks {info['firstRanks']}")
        check("390: 히어로 1위 상품은 그리드에 중복 없음", info["gridHasTop"] is False, str(info["gridHasTop"]))
        s2 = info["slides"][1]
        check("390: 슬라이드 2 배지 '오늘 최고 할인' + 정가 대비 차액 + 할인율", s2["badge"] == "오늘 최고 할인" and (s2["diff"] or "").startswith("정가 대비 -") and (s2["disc"] or "").endswith("%"), f"{s2['badge']} / {s2['disc']} / {s2['diff']}")
        check("390: 슬라이드 2 = 실제 정가 대비 할인율 1위 단품(기획전 제외)", s2["open"] == exp_deal["id"] and s2["disc"] == f"{exp_deal['disc']}%", f"{s2['name'][:28]} / {exp_deal['id']}")
        s3 = info["slides"][2]
        if kinds[2] == "cross":
            c3 = BY_ID[s3["open"]]
            check("390: 슬라이드 3 = N곳 동시 인기 1위", c3["cross"] >= 2 and s3["badge"] == f"{c3['cross']}곳 동시 인기 1위", f"{s3['badge']} / {s3['name'][:26]}")
        else:
            check("390: 슬라이드 3 = 교차 인기 없어 종합 2위 대체", "2위" in (s3["badge"] or ""), s3["badge"])
        check("390: 점 인디케이터 3개 · 첫 점 활성", info["dots"] == 3 and info["dotsOn"] == 0, f"{info['dots']} / {info['dotsOn']}")
        check("390: 모바일 좌우 화살표 숨김", info["arrowDisplay"] == "none", info["arrowDisplay"])
        check("390: scroll-snap x mandatory", info["railSnap"] == "x mandatory", info["railSnap"])
        check("390: touch-action pan-x pinch-zoom", info["railTouch"] == "pan-x pinch-zoom", info["railTouch"])
        check("390: 3:4 프레임 비율(0.75)", abs(info["mediaRatio"] - 0.75) <= 0.02, str(info["mediaRatio"]))
        check("390: 라이트 프레임 배경 #F5F4F1", info["mediaBg"] == "rgb(245, 244, 241)", info["mediaBg"])
        check("390: 프레임 라운드 12px · 1px 테두리", info["mediaRadius"] == "12px" and info["mediaBorder"] == "1px", f"{info['mediaRadius']} {info['mediaBorder']}")
        check("390: 기본 사진 cover · top center", info["mediaImgFit"] == "cover" and info["mediaImgPos"].startswith("50% 0%"), f"{info['mediaImgFit']} {info['mediaImgPos']}")
        # (contain 자동 감지는 이 목록의 유일한 가로 이미지 상품으로 아래에서 따로 검증)
        check("390: 기본 카드 프레임은 cover 유지(가로 이미지 없음)", info["contain"] == 0, str(info["contain"]))
        check("390: 이미지 로딩 후 is-loaded 적용 · 스켈레톤 해제", info["loaded"] >= 20, f"loaded {info['loaded']} loading {info['loadingSkel']}")
        fc = info["firstCard"]
        check("390: 카드 정보 = 몰·상품명·현재가·정가취소선", bool(fc["mall"]) and bool(fc["name"]) and fc["price"].endswith("원") and fc["orig"] is not None, f"{fc['mall']} / {fc['price']} / {fc['orig']}")
        check("390: 카드 순위 칩(2위 top) · 우상단 저장 · 할인 배지 최대 1개", fc["rank"] == "2" and fc["rankTop"] and fc["save"] and fc["discCount"] <= 1, json.dumps(fc["savePos"]))
        check("390: 할인 배지가 썸네일 좌하단 안(8px)에 위치", fc["discInMedia"] is not None and fc["discInMedia"]["inside"] and fc["discInMedia"]["bottomGap"] in (8, 9) and fc["discInMedia"]["leftGap"] in (8, 9), json.dumps(fc["discInMedia"]))
        check("390: 카드에서 교차/기획전/점수/브랜드 배지 제거", not fc["hasCross"] and not fc["hasBundle"] and not fc["hasScore"] and not fc["hasBrand"], "")
        check("390: 상품명 2줄 말줄임", fc["nameClamp"] == "2" and fc["nameLines"] <= 2, f"clamp {fc['nameClamp']} lines {fc['nameLines']}")
        check("390: 가로 넘침 없음", info["overflow"] <= 0, str(info["overflow"]))
        check("390: 상태줄 한 줄 안 잘림", (not info["statClipped"]) and "건" in info["stats"], info["stats"])
        check("390: Pretendard 로드", info["fontOk"])
        check("390: 히어로 이미지 3장 로드", info["heroImgLoaded"] == 3, str(info["heroImgLoaded"]))

        # 자동 슬라이드 없음 — 4초 지켜도 0
        page.wait_for_timeout(4000)
        sl = page.evaluate("() => document.querySelector('#heroRail').scrollLeft")
        check("390: 자동 슬라이드 없음(4초 후에도 0)", sl == 0, str(sl))

        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(150)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v121_light_390.png"))

        # 캐러셀 수동 조작 — 점 클릭 → 2번째, 화살표(숨김 상태여도 click()로) 
        page.evaluate("() => document.querySelector('[data-hero-dot=\"1\"]').click()")
        page.wait_for_timeout(700)
        sw = page.evaluate("""() => ({ left: Math.round(document.querySelector('#heroRail').scrollLeft), on: [...document.querySelectorAll('.hero-dot')].findIndex(d => d.classList.contains('is-on')), w: Math.round(document.querySelector('.hero-slide').getBoundingClientRect().width) })""")
        check("390: 점 클릭 → 2번째 슬라이드로 스와이프 · 점 활성 이동", sw["left"] > 100 and sw["on"] == 1, json.dumps(sw))
        page.evaluate("() => document.querySelector('[data-hero-dot=\"2\"]').click()")
        page.wait_for_timeout(700)
        sw2 = page.evaluate("() => [...document.querySelectorAll('.hero-dot')].findIndex(d => d.classList.contains('is-on'))")
        check("390: 점 클릭 → 3번째 슬라이드", sw2 == 2, str(sw2))
        page.evaluate("() => document.querySelector('[data-hero-dot=\"0\"]').click()")
        page.wait_for_timeout(600)

        # 가로로 긴 이미지(가로/세로 > 1.25) → onLoad 자동 contain + padding 10px
        # (피드 데이터에 가로 이미지 상품이 있고 없고와 무관하게 검증하도록 2:1 이미지를 실제 카드 img에 주입)
        wide_js = """() => {
          const card = document.querySelector('.card');
          const media = card.querySelector('.card-media');
          const img = media.querySelector('img');
          const cs = getComputedStyle(img);
          const m = media.getBoundingClientRect();
          return { contain: media.classList.contains('is-contain'), loaded: media.classList.contains('is-loaded'), fit: cs.objectFit, pad: cs.paddingTop, nw: img.naturalWidth, nh: img.naturalHeight, ratio: +(m.width / m.height).toFixed(3) };
        }"""
        page.evaluate("""() => {
          const img = document.querySelector('.card .card-media img');
          window.__origSrc = img.getAttribute('src');
          window.__origData = img.dataset.src || null;
          img.loading = 'eager';
          img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="#d8c7b6"/></svg>');
        }""")
        page.wait_for_timeout(500)
        wide = page.evaluate(wide_js)
        print("   가로 이미지 주입 카드:", json.dumps(wide, ensure_ascii=False))
        check("가로로 긴 이미지 자동 contain + padding 10px (naturalWidth/naturalHeight>1.25)", wide["loaded"] and wide["nw"] / wide["nh"] > 1.25 and wide["contain"] and wide["fit"] == "contain" and wide["pad"] == "10px" and abs(wide["ratio"] - 0.75) <= 0.02, json.dumps(wide))
        # 원래 이미지로 되돌리면 contain 해제
        page.evaluate("""() => { const img = document.querySelector('.card .card-media img'); img.src = window.__origSrc; }""")
        page.wait_for_timeout(600)
        backw = page.evaluate(wide_js)
        check("세로·정사각 이미지로 돌아오면 contain 해제(cover)", (not backw["contain"]) and backw["fit"] == "cover", json.dumps(backw))
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(200)

        # ═════════ 2) 2단 카테고리 시트 (390 라이트) ═════════
        print("\n[2] 2단 카테고리 시트 · 390 라이트")
        page.click('#tabbar .tab[data-tab="category"]')
        page.wait_for_selector('#catSheet:not([hidden])')
        page.wait_for_timeout(450)
        cs = page.evaluate("""() => ({
          title: document.querySelector('#catSheetTitle').textContent,
          majors: [...document.querySelectorAll('.cat-major-btn')].map(b => ({ id: b.dataset.major, label: b.querySelector('.cat-major-label').textContent, count: b.querySelector('.cat-major-count').textContent.replace(/,/g,''), on: b.classList.contains('is-on') })),
          minors: [...document.querySelectorAll('.cat-minor-btn')].map(b => ({ id: b.dataset.cat, label: b.querySelector('.cat-minor-label').textContent, count: b.querySelector('.cat-minor-count').textContent.replace(/[^0-9]/g,''), on: b.classList.contains('is-on') })),
          groups: [...document.querySelectorAll('.cat-group-cap')].map(g => g.textContent),
          activeTab: document.querySelector('#tabbar .tab.is-active')?.dataset.tab,
          pill: document.querySelector('#dockPill').style.transform,
          resetHidden: document.querySelector('#catResetBtn').hidden,
          panesCols: getComputedStyle(document.querySelector('.cat-panes')).gridTemplateColumns,
        })""")
        print("   ", json.dumps({k: cs[k] for k in ["majors", "minors"]}, ensure_ascii=False)[:500])
        check("시트: 왼쪽 대분류 = 전체·패션·뷰티·라이프·푸드", [m["label"] for m in cs["majors"]] == ["전체", "패션", "뷰티", "라이프·푸드"], str([m["label"] for m in cs["majors"]]))
        exp_fashion = sum(CAT_COUNTS[c] for c in ["padding", "outer", "knit", "longsleeve", "pants", "shoes", "other"])
        exp_life = CAT_COUNTS["living"] + CAT_COUNTS["food"]
        check("시트: 대분류 상품 수 = 실제 데이터 합계", [int(m["count"]) for m in cs["majors"]] == [TOTAL, exp_fashion, CAT_COUNTS["beauty"], exp_life], str([m["count"] for m in cs["majors"]]))
        check("시트: 왼쪽 '전체' 기본 선택 · 독 카테고리 탭 활성 · 알약 이동", cs["majors"][0]["on"] and cs["activeTab"] == "category" and cs["pill"] == "translateX(100%)", f"{cs['activeTab']} {cs['pill']}")
        check("시트: 왼쪽 2단(대분류/중분류) 그리드", len(cs["panesCols"].split(" ")) == 2, cs["panesCols"])
        exp_minors = ["padding", "outer", "knit", "longsleeve", "pants", "shoes", "other", "beauty", "living", "food"]
        check("시트: 전체 중분류 10개 = feed.json 실제 카테고리 1:1", [m["id"] for m in cs["minors"]] == exp_minors, str([m["id"] for m in cs["minors"]]))
        check("시트: 중분류마다 실제 상품 수 표시", all(int(m["count"]) == CAT_COUNTS[m["id"]] for m in cs["minors"]), str([(m["id"], m["count"]) for m in cs["minors"]][:4]))
        check("시트: 중분류 라벨 한글 매핑", [m["label"] for m in cs["minors"]] == [CAT_LABEL[c] for c in exp_minors], str([m["label"] for m in cs["minors"]]))
        check("시트: 전체는 대분류 묶음 캡션(패션·뷰티·라이프·푸드)", cs["groups"] == ["패션", "뷰티", "라이프·푸드"], str(cs["groups"]))
        check("시트: 전체 상태에선 초기화 버튼 숨김", cs["resetHidden"], str(cs["resetHidden"]))

        page.click('.cat-major-btn[data-major="fashion"]')
        page.wait_for_timeout(200)
        fm = page.evaluate("() => ({ on: document.querySelector('.cat-major-btn.is-on')?.dataset.major, minors: [...document.querySelectorAll('.cat-minor-btn')].map(b => b.dataset.cat), caps: document.querySelectorAll('.cat-group-cap').length })")
        check("시트: 패션 → 패딩·아우터·니트·긴팔·바지·신발·기타", fm["on"] == "fashion" and fm["minors"] == ["padding", "outer", "knit", "longsleeve", "pants", "shoes", "other"] and fm["caps"] == 0, json.dumps(fm))

        page.click('.cat-major-btn[data-major="beauty"]')
        page.wait_for_timeout(200)
        bm = page.evaluate("() => [...document.querySelectorAll('.cat-minor-btn')].map(b => [b.dataset.cat, b.querySelector('.cat-minor-label').textContent, b.querySelector('.cat-minor-count').textContent])")
        check("시트: 뷰티 → 실제 데이터의 '뷰티' 중분류 1:1 (없는 세부분류를 지어내지 않음)", len(bm) == 1 and bm[0][0] == "beauty" and bm[0][1] == "뷰티" and bm[0][2] == f"{CAT_COUNTS['beauty']}개", json.dumps(bm, ensure_ascii=False))

        page.click('.cat-major-btn[data-major="life"]')
        page.wait_for_timeout(200)
        lm = page.evaluate("() => [...document.querySelectorAll('.cat-minor-btn')].map(b => b.dataset.cat)")
        check("시트: 라이프·푸드 → 리빙·식품", lm == ["living", "food"], str(lm))

        page.click('.cat-major-btn[data-major="all"]')
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v12_category_390.png"))

        page.click('.cat-major-btn[data-major="fashion"]')
        page.wait_for_timeout(200)
        page.click('.cat-minor-btn[data-cat="padding"]')
        page.wait_for_timeout(500)
        ap = page.evaluate("""() => ({
          sheetHidden: document.querySelector('#catSheet').hidden,
          title: document.querySelector('.feed-title').textContent.trim(),
          sub: document.querySelector('.feed-sub').textContent,
          chips: [...document.querySelectorAll('#catChips .chip')].map(c => c.textContent.trim()),
          chipOn: document.querySelector('#catChips .chip.is-on')?.dataset.cat,
          allOn: document.querySelector('#allChip').classList.contains('is-on'),
          activeTab: document.querySelector('#tabbar .tab.is-active')?.dataset.tab,
          ids: [...document.querySelectorAll('.card')].map(c => c.dataset.id),
          hero: [...document.querySelectorAll('.hero-slide')].map(s => s.querySelector('.hero-badge')?.textContent),
        })""")
        check("시트: 패딩 선택 → 시트 닫힘 · '패딩 랭킹' · 랭킹 탭 활성", ap["sheetHidden"] and "패딩" in ap["title"] and ap["activeTab"] == "rank", f"{ap['title']} / {ap['activeTab']}")
        check("시트: 패딩 선택 → 상품 수 = 실제 패딩 수", ap["sub"] == f"{CAT_COUNTS['padding']}개" and all(BY_ID[i]["cat"] == "padding" for i in ap["ids"]), f"{ap['sub']} / 카드 {len(ap['ids'])}")
        check("시트: 패딩 선택 → 상단 칩이 패션 중분류로 전환 · 패딩 on", ap["chips"] == ["패딩", "아우터", "니트", "긴팔", "바지", "신발", "기타"] and ap["chipOn"] == "padding" and not ap["allOn"], str(ap["chips"]))
        check("패딩 랭킹: 히어로 1번 슬라이드 배지 '패딩 1위'", ap["hero"][0] == "패딩 1위", str(ap["hero"]))

        # 다시 시트 열면 현재 카테고리의 대분류가 선택돼 있고 패딩에 체크
        page.click('#tabbar .tab[data-tab="category"]')
        page.wait_for_selector('#catSheet:not([hidden])')
        page.wait_for_timeout(350)
        re = page.evaluate("() => ({ major: document.querySelector('.cat-major-btn.is-on')?.dataset.major, minorOn: document.querySelector('.cat-minor-btn.is-on')?.dataset.cat, resetHidden: document.querySelector('#catResetBtn').hidden })")
        check("시트 다시 열기: 패션 선택 · 패딩 체크 · 초기화 버튼 표시", re["major"] == "fashion" and re["minorOn"] == "padding" and re["resetHidden"] is False, json.dumps(re))
        page.click('#catResetBtn')
        page.wait_for_timeout(450)
        rs = page.evaluate("() => ({ title: document.querySelector('.feed-title').textContent.trim(), sub: document.querySelector('.feed-sub').textContent, chips: document.querySelectorAll('#catChips .chip').length, allOn: document.querySelector('#allChip').classList.contains('is-on'), sheetHidden: document.querySelector('#catSheet').hidden })")
        check("시트: '전체 상품 보기' → 전체 복귀", rs["sheetHidden"] and "전체" in rs["title"] and rs["sub"] == f"{TOTAL}개" and rs["chips"] == 10 and rs["allOn"], json.dumps(rs, ensure_ascii=False))

        # Escape / backdrop 닫기
        page.click('#tabbar .tab[data-tab="category"]')
        page.wait_for_selector('#catSheet:not([hidden])')
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        esc_closed = page.evaluate("() => document.querySelector('#catSheet').hidden && document.querySelector('#tabbar .tab.is-active')?.dataset.tab")
        check("시트: Escape 닫기 → 랭킹 탭 복귀", esc_closed == "rank", str(esc_closed))
        page.click('#tabbar .tab[data-tab="category"]')
        page.wait_for_selector('#catSheet:not([hidden])')
        page.mouse.click(10, 60)
        page.wait_for_timeout(250)
        bd_closed = page.evaluate("() => document.querySelector('#catSheet').hidden")
        check("시트: 바깥(배경) 탭으로 닫기", bd_closed, "")

        # 상단 칩으로 중분류 빠른 이동
        page.click('#catChips .chip[data-cat="outer"]')
        page.wait_for_timeout(450)
        oc = page.evaluate("() => ({ title: document.querySelector('.feed-title').textContent.trim(), sub: document.querySelector('.feed-sub').textContent, chipOn: document.querySelector('#catChips .chip.is-on')?.dataset.cat, heroBadge: document.querySelector('.hero-badge')?.textContent, ids: [...document.querySelectorAll('.card')].map(c => c.dataset.id) })")
        check("상단 칩: 아우터 → 아우터 랭킹 · 실제 아우터만", "아우터" in oc["title"] and oc["sub"] == f"{CAT_COUNTS['outer']}개" and oc["chipOn"] == "outer" and oc["heroBadge"] == "아우터 1위" and all(BY_ID[i]["cat"] == "outer" for i in oc["ids"]), f"{oc['sub']} / {oc['heroBadge']}")
        page.click('#allChip')
        page.wait_for_timeout(400)
        allback = page.evaluate("() => ({ sub: document.querySelector('.feed-sub').textContent, chips: document.querySelectorAll('#catChips .chip').length, allOn: document.querySelector('#allChip').classList.contains('is-on') })")
        check("상단 칩: 전체 → 전체 10개 칩 복귀", allback["sub"] == f"{TOTAL}개" and allback["chips"] == 10 and allback["allOn"], json.dumps(allback, ensure_ascii=False))

        # ═════════ 3) 정렬·필터 회귀 ═════════
        print("\n[3] 정렬 · 필터 회귀 (390 라이트)")
        page.click('#sortSeg .seg-btn[data-sort="discount"]')
        page.wait_for_timeout(450)
        ds = page.evaluate("""() => ({ guide: document.querySelector('#guideLine').textContent, badge: document.querySelector('.hero-slide .hero-badge')?.textContent, kicker: document.querySelector('.hero-slide .hero-kicker')?.textContent, diff: document.querySelector('.hero-slide .diff-chip')?.textContent, name: document.querySelector('.hero-slide .hero-name')?.textContent, bundle: !!document.querySelector('.hero-slide .bundle-tag'), slideOpen: document.querySelector('.hero-slide .hero-link')?.dataset.open, first: document.querySelector('.card')?.dataset.id, firstRank: document.querySelector('.card .rank-chip')?.textContent })""")
        disc_sorted = sorted(PRODUCTS, key=lambda x: (1 if x["bundle"] else 0, -x["disc"], -x["score"], x["id"]))
        exp_disc, exp_disc2 = disc_sorted[0], disc_sorted[1]
        check("할인순: 가이드 문구 전환", ds["guide"] == "정가 대비 할인율 높은 순 (기획전 제외 우선)", ds["guide"])
        check("할인순: 히어로 1번 배지 '할인 1위' · 정가 대비 차액", ds["badge"] == "할인 1위" and (ds["diff"] or "").startswith("정가 대비 -") and not ds["bundle"], f"{ds['badge']} / {ds['diff']}")
        check("할인순: 1위가 묶음 상품이 아님 · 히어로 1번 = 할인 1위", ds["slideOpen"] == exp_disc["id"] and not exp_disc["bundle"], f"{ds['name'][:30]}")
        check("할인순: 그리드 첫 카드 = 할인 2위 · 순위칩 '2'", ds["first"] == exp_disc2["id"] and ds["firstRank"] == "2", f"{ds['first']} / rank {ds['firstRank']}")

        page.click('#sortSeg .seg-btn[data-sort="popular"]')
        page.wait_for_timeout(400)
        ps = page.evaluate("() => ({ guide: document.querySelector('#guideLine').textContent, badge: document.querySelector('.hero-slide .hero-badge')?.textContent, kicker: document.querySelector('.hero-slide .hero-kicker')?.textContent, slideOpen: document.querySelector('.hero-slide .hero-link')?.dataset.open, first: document.querySelector('.card')?.dataset.id, firstRank: document.querySelector('.card .rank-chip')?.textContent })")
        pop_sorted = sorted(PRODUCTS, key=lambda x: (-x["pct"], -x["score"], x["id"]))
        exp_pop, exp_pop2 = pop_sorted[0], pop_sorted[1]
        check("인기순: 가이드 · 배지 '인기 1위' · 히어로 1번 = 인기 1위", ps["guide"] == "14곳 쇼핑몰 실시간 인기 순위 기준" and ps["badge"] == "인기 1위" and ps["slideOpen"] == exp_pop["id"], f"{ps['badge']} / {ps['slideOpen']}")
        check("인기순: 그리드 첫 카드 = 인기 2위 · 순위칩 '2'", ps["first"] == exp_pop2["id"] and ps["firstRank"] == "2", f"{ps['first']} / rank {ps['firstRank']}")

        page.click('#sortSeg .seg-btn[data-sort="score"]')
        page.wait_for_timeout(400)
        sc = page.evaluate("() => ({ guide: document.querySelector('#guideLine').textContent, badge: document.querySelector('.hero-slide .hero-badge')?.textContent, score: document.querySelector('.hero-slide .score-chip')?.textContent, cardScore: !!document.querySelector('.card .score-chip') })")
        exp_score = sorted(PRODUCTS, key=lambda x: (-x["score"], -x["pct"], -x["disc"], x["id"]))[0]
        check("종합: 가이드 · 배지 '전체 1위' · 점수 칩은 히어로에만", sc["guide"] == "인기 순위 62% + 할인율 18% + 리뷰 10% + 동시 인기 10%" and sc["badge"] == "전체 1위" and sc["score"] == f"종합 {exp_score['score']:.1f}점" and not sc["cardScore"], f"{sc['badge']} / {sc['score']}")

        page.click('#hotChip')
        page.wait_for_timeout(450)
        hot = page.evaluate("() => ({ sub: document.querySelector('.feed-sub').textContent, badge: document.querySelector('.hero-slide .hero-badge')?.textContent, title: document.querySelector('.feed-title').textContent.trim(), ids: [...document.querySelectorAll('.card')].map(c => c.dataset.id) })")
        exp_hot = [x for x in PRODUCTS if x["hot"]]
        check("지금 화제: 필터 · 개수 · 배지 '지금 화제 1위' · 전부 hot 상품", hot["sub"] == f"{len(exp_hot)}개" and hot["badge"] == "지금 화제 1위" and "화제" in hot["title"] and all(BY_ID[i]["hot"] for i in hot["ids"]), f"{hot['sub']} / {hot['badge']}")
        page.click('#hotChip')
        page.wait_for_timeout(350)

        page.click('#crossChip')
        page.wait_for_timeout(450)
        cross = page.evaluate("() => ({ sub: document.querySelector('.feed-sub').textContent, badge: document.querySelector('.hero-slide .hero-badge')?.textContent, guide: document.querySelector('#guideLine').textContent, ids: [...document.querySelectorAll('.card')].map(c => c.dataset.id), heroCross: document.querySelector('.hero-slide .cross')?.textContent || '' })")
        exp_cross = [x for x in PRODUCTS if x["cross"] >= 2]
        check("N곳 인기: 교차 상품만 · 입력한 개수 · 배지 '교차 1위' · 가이드", cross["sub"] == f"{len(exp_cross)}개" and cross["badge"] == "교차 1위" and cross["guide"] == "같은 브랜드·상품이 2곳 이상 동시 인기" and all(BY_ID[i]["cross"] >= 2 for i in cross["ids"]) and "곳 인기" in cross["heroCross"], f"{cross['sub']} / {cross['badge']}")
        page.click('#crossChip')
        page.wait_for_timeout(350)

        # 더 보기
        page.evaluate("() => window.scrollTo(0, document.documentElement.scrollHeight)")
        page.wait_for_timeout(300)
        page.click('[data-more]')
        page.wait_for_timeout(600)
        more = page.evaluate("() => ({ cards: document.querySelectorAll('.card').length, more: !!document.querySelector('[data-more]') })")
        check("더 보기: 60 → 120개", more["cards"] == 120 and more["more"], json.dumps(more))
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(300)

        # ═════════ 3-1) 몰별 가격 비교 시트 (N곳 인기 교차 상품) ═════════
        print("\n[3-1] 몰별 가격 비교 시트 · 390 라이트")
        page.click('#crossChip')
        page.wait_for_timeout(500)
        cross_ids = page.evaluate("() => [...document.querySelectorAll('.card')].map(c => c.dataset.id)")
        first_cross = cross_ids[0]
        fc_p = BY_ID[first_cross]
        check("교차 필터: 첫 카드가 실제 교차 상품(cross≥2)", fc_p["cross"] >= 2, f"{fc_p['name'][:30]} / cross {fc_p['cross']}")
        url_before = page.url
        pages_before = len(ctx.pages)
        page.click('.card .card-link')
        page.wait_for_timeout(600)
        cmpo = page.evaluate("""() => {
          const sheet = document.querySelector('#cmpSheet');
          const rows = [...document.querySelectorAll('#cmpList .cmp-row')];
          const head = document.querySelector('#cmpHead');
          return {
            sheetOpen: !sheet.hidden,
            title: document.querySelector('#cmpTitle').textContent,
            count: head.querySelector('.cmp-count')?.textContent,
            low: head.querySelector('.cmp-low')?.textContent,
            name: head.querySelector('.cmp-name')?.textContent,
            sub: head.querySelector('.cmp-sub')?.textContent,
            thumb: !!head.querySelector('.cmp-thumb img'),
            rows: rows.map(r => ({
              rank: r.querySelector('.cmp-rank')?.textContent,
              mall: r.querySelector('.cmp-mall')?.textContent,
              name: r.querySelector('.cmp-row-name')?.textContent,
              price: r.querySelector('.cmp-price')?.textContent,
              best: r.classList.contains('is-best'),
              bestBadge: r.querySelector('.cmp-best-badge')?.textContent || null,
              cur: r.querySelector('.cmp-cur-tag')?.textContent || null,
              go: r.querySelector('.cmp-go')?.textContent.trim(),
              href: r.getAttribute('href'),
              target: r.getAttribute('target'),
              rel: r.getAttribute('rel'),
              open: r.dataset.open,
            })),
            tabs: document.querySelector('#tabbar .tab.is-active')?.dataset.tab,
            bodyOpen: document.body.classList.contains('sheet-open'),
            toast: document.querySelector('#toast').textContent,
          };
        }""")
        prices = [int(r["price"].replace("원", "").replace(",", "")) for r in cmpo["rows"]]
        malls = [r["mall"] for r in cmpo["rows"]]
        print("   ", json.dumps({k: cmpo[k] for k in ["count", "low", "sub", "title"]}, ensure_ascii=False), "rows", len(cmpo["rows"]), malls)
        check("교차 상품 클릭: 외부로 튕기지 않고 몰별 가격 비교 시트 오픈", cmpo["sheetOpen"] and page.url == url_before and len(ctx.pages) == pages_before and cmpo["bodyOpen"], f"open={cmpo['sheetOpen']} pages={len(ctx.pages)}")
        check("비교 시트: 상단 대표 이미지 + 상품명 + 'N곳 최저가' 요약", cmpo["thumb"] and cmpo["name"] == fc_p["name"] and cmpo["count"] == f"{len(set(malls))}곳 최저가" and len(set(malls)) == fc_p["cross"] and cmpo["low"] == f"{prices[0]:,}원", f"{cmpo['count']} / {cmpo['low']} / {cmpo['name'][:24]}")
        check("비교 시트: 행이 가격 낮은 순 정렬", prices == sorted(prices) and len(prices) >= 2, str(prices))
        check("비교 시트: 1위 행 최저가 강조 배지 · 1번 순위", cmpo["rows"][0]["best"] and cmpo["rows"][0]["bestBadge"] == "최저가" and cmpo["rows"][0]["rank"] == "1" and all(not r["best"] and r["bestBadge"] is None for r in cmpo["rows"][1:]), json.dumps(cmpo["rows"][0], ensure_ascii=False)[:120])
        check("비교 시트: 각 행 몰 이름 · 가격 · 오른쪽 '바로가기' · 새 탭 링크", all(r["mall"] and r["price"].endswith("원") and r["go"] == "바로가기" and r["href"].startswith("http") and r["target"] == "_blank" and "noopener" in (r["rel"] or "") for r in cmpo["rows"]), str([(r["mall"], r["price"]) for r in cmpo["rows"]][:3]))
        check("비교 시트: 행 가격·링크가 실제 상품 데이터와 일치", all(BY_ID[r["open"]]["price"] == int(r["price"].replace("원", "").replace(",", "")) and r["mall"] == next((s["name"] for s in SITES if s["id"] == BY_ID[r["open"]]["site"]), None) for r in cmpo["rows"]), "")
        fc_site_name = next((s["name"] for s in SITES if s["id"] == fc_p["site"]), None)
        check("비교 시트: 내가 누른 상품의 몰 행에 '보던 상품' 표시", any(r["cur"] == "보던 상품" and r["mall"] == fc_site_name for r in cmpo["rows"]), f"{fc_site_name} / {[r['cur'] for r in cmpo['rows']]}")
        check("비교 시트: 최저가·최고가 차이 요약", "최고가" in (cmpo["sub"] or "") and "차이" in (cmpo["sub"] or ""), cmpo["sub"])
        rec = page.evaluate("() => JSON.parse(localStorage.getItem('osho.recent.v1') || '[]')")
        check("교차 상품 클릭도 최근 본 상품에 기록", rec and rec[0] == first_cross, str(rec[:2]))
        page.wait_for_timeout(150)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v12_compare_390.png"))

        # 바로가기 → 새 탭 이동 + 시트 닫힘
        go_row = next((r for r in cmpo["rows"] if not r["cur"]), cmpo["rows"][0])
        with ctx.expect_page() as pinfo:
            page.click('.cmp-row[data-open="%s"] .cmp-go' % go_row["open"])
        pop = pinfo.value
        page.wait_for_timeout(400)
        pop_url = pop.url
        pop.close()
        closed = page.evaluate("() => ({ hidden: document.querySelector('#cmpSheet').hidden, bodyOpen: document.body.classList.contains('sheet-open'), recent: JSON.parse(localStorage.getItem('osho.recent.v1') || '[]')[0] })")
        check("비교 시트: '바로가기' → 해당 몰 링크 새 탭 열림 · 시트 닫힘", pop_url == go_row["href"] and closed["hidden"] and not closed["bodyOpen"] and closed["recent"] == go_row["open"], f"{pop_url[:50]} / {closed}")

        # Escape · 배경 닫기
        page.click('.card .card-link')
        page.wait_for_timeout(400)
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        esc_cmp = page.evaluate("() => document.querySelector('#cmpSheet').hidden")
        check("비교 시트: Escape 닫기", esc_cmp, "")
        page.click('.card .card-link')
        page.wait_for_timeout(400)
        page.mouse.click(8, 30)
        page.wait_for_timeout(250)
        bd_cmp = page.evaluate("() => document.querySelector('#cmpSheet').hidden")
        check("비교 시트: 배경 탭으로 닫기", bd_cmp, "")

        page.click('#crossChip')
        page.wait_for_timeout(400)

        # 일반 단품 클릭 → 시트 없이 바로 새 탭 이동 (판매처 1곳인 상품을 골라서)
        ids = page.evaluate("() => [...document.querySelectorAll('.card')].map(c => c.dataset.id)")
        single_id = next(i for i in ids if BY_ID[i]["cross"] == 1)
        single_p = BY_ID[single_id]
        page.evaluate("(id) => document.querySelector(`.card[data-id=\"${id}\"]`)?.scrollIntoView({ block: 'center' })", single_id)
        page.wait_for_timeout(300)
        with ctx.expect_page() as pinfo2:
            page.click(f'.card[data-id="{single_id}"] .card-link')
        pop2 = pinfo2.value
        page.wait_for_timeout(300)
        pop2_url = pop2.url
        pop2.close()
        single_after = page.evaluate("() => ({ cmpHidden: document.querySelector('#cmpSheet').hidden, recent: JSON.parse(localStorage.getItem('osho.recent.v1') || '[]')[0] })")
        check("일반 단품 클릭: 시트 없이 해당 몰 링크로 바로 이동", single_p["cross"] == 1 and pop2_url.startswith("http") and single_after["cmpHidden"] and single_after["recent"] == single_id, f"cross {single_p['cross']} / {pop2_url[:45]}")

        # 쇼핑몰 시트
        page.click('#mallSheetBtn')
        page.wait_for_selector('#mallSheet:not([hidden])')
        page.wait_for_timeout(350)
        malls = page.evaluate("() => ({ btns: document.querySelectorAll('#mallGrid .mall-btn').length, names: [...document.querySelectorAll('#mallGrid .mall-btn-name')].slice(0, 4).map(x => x.textContent) })")
        check("쇼핑몰 시트: 전체 + 14곳 = 15개", malls["btns"] == 15 and malls["names"][0] == "전체 쇼핑몰", str(malls))
        page.click('#mallGrid .mall-btn[data-mall="musinsa"]')
        page.wait_for_timeout(250)
        page.click('#mallApplyBtn')
        page.wait_for_timeout(450)
        ms = page.evaluate("() => ({ title: document.querySelector('.feed-title').textContent.trim(), sub: document.querySelector('.feed-sub').textContent, ids: [...document.querySelectorAll('.card')].map(c => c.dataset.id), hasFilter: document.querySelector('#mallSheetBtn').classList.contains('has-filter') })")
        exp_site = [x for x in PRODUCTS if x["site"] == "musinsa"]
        check("쇼핑몰 필터: 무신사만 · 개수 일치 · 제목", "무신사" in ms["title"] and ms["sub"] == f"{len(exp_site)}개" and all(BY_ID[i]["site"] == "musinsa" for i in ms["ids"]) and ms["hasFilter"], f"{ms['title']} / {ms['sub']}")
        page.click('#mallSheetBtn')
        page.wait_for_timeout(250)
        page.click('#mallResetBtn')
        page.click('#mallApplyBtn')
        page.wait_for_timeout(400)
        mr = page.evaluate("() => document.querySelector('.feed-sub').textContent")
        check("쇼핑몰 필터 초기화 → 전체 복귀", mr == f"{TOTAL}개", mr)

        # 필터 결과가 1개뿐일 때: 히어로 1위를 그리드에서 빼면 빈 화면이 되므로 1위 그대로 표시
        print("\n[3-1] 필터 결과 1개일 때 1위 그대로 표시 · 390 라이트")
        combo_map = {}
        for prod in PRODUCTS:
            combo_map.setdefault((prod["site"], prod["cat"]), []).append(prod)
        single_key, single_items = next(((k, v) for k, v in combo_map.items() if len(v) == 1), (None, None))
        if single_key:
            site_id, cat_id = single_key
            only_p = single_items[0]
            page.click('#mallSheetBtn')
            page.wait_for_selector('#mallSheet:not([hidden])')
            page.wait_for_timeout(250)
            page.click(f'#mallGrid .mall-btn[data-mall="{site_id}"]')
            page.wait_for_timeout(200)
            page.click('#mallApplyBtn')
            page.wait_for_timeout(300)
            page.click(f'#catChips .chip[data-cat="{cat_id}"]')
            page.wait_for_timeout(450)
            one = page.evaluate("""() => ({
              sub: document.querySelector('.feed-sub').textContent,
              slides: document.querySelectorAll('.hero-slide').length,
              slideOpen: document.querySelector('.hero-slide .hero-link')?.dataset.open,
              badge: document.querySelector('.hero-slide .hero-badge')?.textContent,
              cards: document.querySelectorAll('.card').length,
              cardId: document.querySelector('.card')?.dataset.id,
              rank: document.querySelector('.card .rank-chip')?.textContent,
              more: !!document.querySelector('[data-more]'),
              empty: !!document.querySelector('.empty'),
            })""")
            check("1개 결과: 히어로 1장 + 그리드에도 1위 카드 1장(빈 화면 없음)", one["sub"] == "1개" and one["slides"] == 1 and one["cards"] == 1 and one["cardId"] == only_p["id"] and one["rank"] == "1" and one["slideOpen"] == only_p["id"] and not one["more"] and not one["empty"], json.dumps(one, ensure_ascii=False))
            check("1개 결과: 히어로 배지 = '{품목} 1위'", one["badge"] == f"{CAT_LABEL[cat_id]} 1위", str(one["badge"]))
            page.click('#mallSheetBtn')
            page.wait_for_timeout(250)
            page.click('#mallResetBtn')
            page.click('#mallApplyBtn')
            page.wait_for_timeout(250)
            page.click('#allChip')
            page.wait_for_timeout(400)
            reset2 = page.evaluate("() => ({ sub: document.querySelector('.feed-sub').textContent, slides: document.querySelectorAll('.hero-slide').length, cardCount: document.querySelectorAll('.card').length, rank: document.querySelector('.card .rank-chip')?.textContent })")
            check("1개 결과 확인 후 전체 복귀 · 그리드 다시 2위부터", reset2["sub"] == f"{TOTAL}개" and reset2["slides"] == 3 and reset2["rank"] == "2" and reset2["cardCount"] == 60, json.dumps(reset2, ensure_ascii=False))
        else:
            check("1개 결과 조합(쇼핑몰×품목) 존재", False, "현재 피드에 결과 1개인 조합 없음")

        # 한 몰에 오퍼가 여러 개인 교차 상품 → 몰별로 1행(그 몰 최저가)만
        page.click('#mallSheetBtn')
        page.wait_for_timeout(250)
        page.click('#mallGrid .mall-btn[data-mall="hwahae"]')
        page.wait_for_timeout(200)
        page.click('#mallApplyBtn')
        page.wait_for_timeout(500)
        hw = page.evaluate("""() => {
          const el = [...document.querySelectorAll('.card, .hero-slide')].find(x => (x.querySelector('.card-name') || x.querySelector('.hero-name'))?.textContent === '아토베리어365 크림');
          if (!el) return null;
          const hero = el.classList.contains('hero-slide');
          return { id: hero ? el.querySelector('.hero-link')?.dataset.open : el.dataset.id, hero };
        }""")
        hw_id = hw["id"] if hw else None
        check("화해 필터: '아토베리어365 크림' 카드 발견(히어로 1위 포함)", bool(hw_id), str(hw))
        if hw and hw["hero"]:
            page.evaluate("() => window.scrollTo(0, 0)")
            page.wait_for_timeout(200)
            page.click('.hero-slide .hero-link')
        else:
            page.evaluate("(id) => document.querySelector(`.card[data-id=\"${id}\"]`)?.scrollIntoView({ block: 'center' })", hw_id)
            page.wait_for_timeout(400)
            page.click(f'.card[data-id="{hw_id}"] .card-link')
        page.wait_for_timeout(500)
        mc = page.evaluate("""() => ({
          open: !document.querySelector('#cmpSheet').hidden,
          count: document.querySelector('#cmpHead .cmp-count')?.textContent,
          low: document.querySelector('#cmpHead .cmp-low')?.textContent,
          sub: document.querySelector('#cmpHead .cmp-sub')?.textContent,
          rows: [...document.querySelectorAll('#cmpList .cmp-row')].map(r => ({ mall: r.querySelector('.cmp-mall')?.textContent, price: r.querySelector('.cmp-price')?.textContent, name: r.querySelector('.cmp-row-name')?.textContent, cur: r.querySelector('.cmp-cur-tag')?.textContent || null, best: r.classList.contains('is-best') })),
        })""")
        print("   한 몰 다중 오퍼 클러스터:", json.dumps(mc, ensure_ascii=False))
        check("몰별 비교: 같은 몰 여러 오퍼는 가장 싼 1행만 (2곳 → 2행)", mc["open"] and len(mc["rows"]) == 2 and [r["mall"] for r in mc["rows"]] == ["무신사 뷰티", "화해"] and mc["count"] == "2곳 최저가", str([r["mall"] for r in mc["rows"]]))
        check("몰별 비교: 최저가 17,940원(무신사 뷰티) · 보던 상품 표시는 화해 행", mc["low"] == "17,940원" and mc["rows"][0]["best"] and mc["rows"][1]["cur"] == "보던 상품" and mc["rows"][0]["cur"] is None, json.dumps([(r["mall"], r["price"], r["cur"]) for r in mc["rows"]], ensure_ascii=False))
        page.keyboard.press("Escape")
        page.wait_for_timeout(250)
        page.click('#mallSheetBtn')
        page.wait_for_timeout(250)
        page.click('#mallResetBtn')
        page.click('#mallApplyBtn')
        page.wait_for_timeout(400)

        # 저장 · 공유
        page.evaluate("""() => {
          window.__copied = null;
          try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch {}
          try { Object.defineProperty(navigator.clipboard, 'writeText', { value: async (t) => { window.__copied = t; }, configurable: true }); } catch {}
        }""")
        page.click('.card .card-save')
        page.wait_for_timeout(300)
        sv = page.evaluate("() => ({ badge: document.querySelector('#savedBadge').textContent, hidden: document.querySelector('#savedBadge').hidden, on: document.querySelector('.card .card-save').classList.contains('is-on'), pressed: document.querySelector('.card .card-save').getAttribute('aria-pressed') })")
        check("저장: 카드 북마크 → 배지 1 · is-on · aria-pressed", sv["badge"] == "1" and not sv["hidden"] and sv["on"] and sv["pressed"] == "true", json.dumps(sv))
        first_saved_id = page.evaluate("() => document.querySelector('.card').dataset.id")
        page.evaluate("() => document.querySelector('.hero-slide [data-share]').click()")
        page.wait_for_timeout(350)
        sh = page.evaluate("() => ({ copied: window.__copied, toast: document.querySelector('#toast').textContent })")
        check("공유: 링크 복사 폴백 · 토스트", bool(sh["copied"]) and "복사" in sh["toast"], f"{sh['toast']} / {str(sh['copied'])[:40]}")
        page.wait_for_timeout(1800)

        page.click('#tabbar .tab[data-tab="saved"]')
        page.wait_for_timeout(450)
        saved = page.evaluate("() => ({ h: document.querySelector('.panel-h')?.textContent, cards: document.querySelectorAll('.card').length, firstId: document.querySelector('.card')?.dataset.id, mediaRatio: (() => { const m = document.querySelector('.card-media').getBoundingClientRect(); return +(m.width / m.height).toFixed(3); })(), cols: getComputedStyle(document.querySelector('.list')).gridTemplateColumns.split(' ').filter(Boolean).length, chipsHidden: document.querySelector('#chipsWrap').hidden, sortHidden: document.querySelector('#sortBar').hidden })")
        check("저장함: 저장한 상품 1개 · 같은 3:4 그리드 카드 · 랭킹 컨트롤 숨김", saved["h"] == "저장함" and saved["cards"] == 1 and saved["firstId"] == first_saved_id and abs(saved["mediaRatio"] - 0.75) <= 0.02 and saved["cols"] == 2 and saved["chipsHidden"] and saved["sortHidden"], json.dumps(saved))
        page.click('.card .card-save')
        page.wait_for_timeout(350)
        saved2 = page.evaluate("() => ({ cards: document.querySelectorAll('.card').length, empty: document.querySelector('.empty strong')?.textContent })")
        check("저장함: 카드 북마크 해제 → 빈 상태", saved2["cards"] == 0 and "저장한 상품이 없어요" in (saved2["empty"] or ""), json.dumps(saved2, ensure_ascii=False))

        # 설정
        page.click('#tabbar .tab[data-tab="settings"]')
        page.wait_for_timeout(450)
        st = page.evaluate("""() => ({ h: document.querySelector('.panel-h')?.textContent, src: document.querySelectorAll('.src-row').length, links: [...document.querySelectorAll('.link-row a')].map(a => a.getAttribute('href')), weights: document.querySelectorAll('.weight-list li').length, foot: document.querySelector('.foot-note')?.textContent, text: document.querySelector('#feed').textContent.replace(/\\s+/g, ' ') })""")
        check("설정: 출처 14곳 · 가중치 4 · 약관 링크 · v1.2.1 표기", st["h"] == "설정" and st["src"] == 14 and st["weights"] == 4 and "./privacy.html" in st["links"] and st["foot"].startswith("오늘의쇼핑 v1.2.1"), f"{st['src']} / {st['foot'][:40]}")
        check("설정: 소비자 문구 유지", ("방금 확인 · 정상" in st["text"]) and ("약 1시간마다" in st["text"]), "")
        # 다크 모드 전환 (설정 화면)
        page.click('[data-theme-opt="dark"]')
        page.wait_for_timeout(350)
        dk = page.evaluate("() => ({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor, pillW: document.querySelector('#themeSeg .seg-pill').style.width })")
        check("설정: 다크 모드 전환", dk["theme"] == "dark" and dk["bg"] == "rgb(11, 14, 22)" and dk["pillW"] not in ("", "0px"), json.dumps(dk))
        page.click('[data-theme-opt="light"]')
        page.wait_for_timeout(200)
        page.click('#tabbar .tab[data-tab="rank"]')
        page.wait_for_timeout(400)
        ctx.close()
        b.close()

        # ═════════ 4) 모바일 390×844 · 다크 ═════════
        print("\n[4] 모바일 390×844 · 다크")
        b = p.chromium.launch()
        ctx, page = new_page(b, 390, 844, "dark", True, 2)
        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".hero-slide", timeout=15000)
        wait_images(page)
        dark = page.evaluate("""() => {
          const media = document.querySelector('.card-media');
          const cs = getComputedStyle(media);
          const hero = document.querySelector('.hero-slide');
          const hcs = getComputedStyle(hero);
          return {
            theme: document.documentElement.dataset.theme,
            bg: getComputedStyle(document.body).backgroundColor,
            mediaBg: cs.backgroundColor,
            mediaBorder: cs.borderTopColor,
            rankChipBg: getComputedStyle(document.querySelector('.rank-chip')).backgroundColor,
            saveBg: getComputedStyle(document.querySelector('.card-save')).backgroundColor,
            discBg: document.querySelector('.card-disc') ? getComputedStyle(document.querySelector('.card-disc')).backgroundColor : null,
            heroBg: hcs.backgroundImage.slice(0, 60),
            heroBorder: hcs.borderTopColor,
            cardName: getComputedStyle(document.querySelector('.card-name')).color,
            price: getComputedStyle(document.querySelector('.card-prices .price')).color,
            mall: getComputedStyle(document.querySelector('.card-mall')).color,
            heroBadgeColor: getComputedStyle(document.querySelector('.hero-badge')).color,
            dotsBg: getComputedStyle(document.querySelector('.hero-dot.is-on')).backgroundColor,
            cols: getComputedStyle(document.querySelector('.list')).gridTemplateColumns.split(' ').filter(Boolean).length,
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            contain: document.querySelectorAll('.card-media.is-contain').length,
            loaded: document.querySelectorAll('.card-media.is-loaded').length,
          };
        }""")
        print("   ", json.dumps(dark, ensure_ascii=False))
        check("390 다크: 다크 테마 · 배경 #0B0E16", dark["theme"] == "dark" and dark["bg"] == "rgb(11, 14, 22)", f"{dark['theme']} {dark['bg']}")
        check("390 다크: 프레임 배경 #1E2025", dark["mediaBg"] == "rgb(30, 32, 37)", dark["mediaBg"])
        check("390 다크: 히어로 다크 그라데이션", "#18" in dark["heroBg"] or "24, 33, 58" in dark["heroBg"] or "rgb(24, 33, 58)" in dark["heroBg"], dark["heroBg"])
        check("390 다크: 2열 그리드 · 가로 넘침 없음", dark["cols"] == 2 and dark["overflow"] <= 0, f"{dark['cols']} / {dark['overflow']}")
        check("390 다크: 이미지 로드", dark["loaded"] >= 20, str(dark["loaded"]))
        page.wait_for_timeout(1700)  # ↓ 플로팅 버튼 자동 숨김 뒤 깔끔한 캡처
        # 다크에서도 가로 이미지 contain 확인
        page.evaluate("""() => {
          const img = document.querySelector('.card .card-media img');
          img.loading = 'eager';
          img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="#d8c7b6"/></svg>');
        }""")
        page.wait_for_timeout(500)
        wdark = page.evaluate(wide_js)
        check("390 다크: 가로 이미지 contain + 프레임 다크 배경 유지", wdark["contain"] and wdark["fit"] == "contain" and wdark["pad"] == "10px" and dark["mediaBg"] == "rgb(30, 32, 37)", json.dumps(wdark))
        page.reload(wait_until="networkidle")
        page.wait_for_selector(".hero-slide", timeout=15000)
        wait_images(page)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(1700)  # ↓ 플로팅 버튼 자동 숨김 뒤 깔끔한 캡처
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v12_dark_390.png"))

        # 다크 비교 시트 톤온톤 확인
        page.click('#crossChip')
        page.wait_for_timeout(500)
        page.click('.card .card-link')
        page.wait_for_timeout(500)
        dcmp = page.evaluate("""() => {
          const row = document.querySelector('.cmp-row.is-best');
          const sheet = document.querySelector('.sheet-cmp');
          return {
            open: !document.querySelector('#cmpSheet').hidden,
            rowBg: getComputedStyle(row).backgroundColor,
            rowBorder: getComputedStyle(row).borderTopColor,
            sheetBg: getComputedStyle(sheet).backgroundColor,
            countBg: getComputedStyle(document.querySelector('.cmp-count')).backgroundColor,
            goBg: getComputedStyle(row.querySelector('.cmp-go')).backgroundColor,
            bestPrice: getComputedStyle(row.querySelector('.cmp-price')).color,
            mall: getComputedStyle(document.querySelector('.cmp-mall')).color,
          };
        }""")
        print("   다크 비교시트:", json.dumps(dcmp, ensure_ascii=False))
        check("390 다크: 비교 시트 다크 톤온톤(카드 배경·강조 알약·글자색)", dcmp["open"] and dcmp["sheetBg"] == "rgb(21, 26, 40)" and dcmp["rowBg"] != "rgb(240, 241, 245)" and dcmp["mall"] == "rgb(243, 245, 249)", f"{dcmp['sheetBg']} / {dcmp['rowBg']}")
        page.wait_for_timeout(150)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v12_compare_dark_390.png"))
        page.keyboard.press("Escape")
        ctx.close()
        b.close()

        # ═════════ 5) 폴드/태블릿 768×1024 · 라이트 ═════════
        print("\n[5] 폴드/태블릿 768×1024 · 라이트")
        b = p.chromium.launch()
        ctx, page = new_page(b, 768, 1024, "light", False, 2)
        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".hero-slide", timeout=15000)
        wait_images(page)
        tab = page.evaluate("""() => {
          const list = document.querySelector('.list');
          const cols = getComputedStyle(list).gridTemplateColumns.split(' ').filter(Boolean).map(x => Math.round(parseFloat(x)));
          const arrow = document.querySelector('.hero-arrow.next');
          const acs = getComputedStyle(arrow);
          const app = document.querySelector('.app').getBoundingClientRect();
          const media = document.querySelector('.card-media').getBoundingClientRect();
          const rail = document.querySelector('#heroRail');
          return {
            cols: cols.length, colW: cols[0], appW: Math.round(app.width),
            arrowDisplay: acs.display, arrowW: Math.round(parseFloat(acs.width)),
            nextDisabled: document.querySelector('.hero-arrow.next').disabled,
            prevDisabled: document.querySelector('.hero-arrow.prev').disabled,
            dots: document.querySelectorAll('.hero-dot').length,
            mediaW: Math.round(media.width), mediaH: Math.round(media.height), ratio: +(media.width / media.height).toFixed(3),
            stats: document.querySelector('#statLine').textContent,
            overflow: document.documentElement.scrollWidth - innerWidth,
            slideW: Math.round(document.querySelector('.hero-slide').getBoundingClientRect().width),
            railW: Math.round(rail.getBoundingClientRect().width),
            savedBtn: getComputedStyle(document.querySelector('#savedBtn')).display,
          };
        }""")
        print("   ", json.dumps(tab, ensure_ascii=False))
        check("768: 3열 그리드", tab["cols"] == 3, f"{tab['cols']}열 · 카드폭 {tab['colW']}px")
        check("768: 3:4 카드 비율 유지", abs(tab["ratio"] - 0.75) <= 0.02, f"{tab['mediaW']}×{tab['mediaH']}")
        check("768: 좌우 화살표 표시(grid) · 첫 슬라이드에서 이전 비활성", tab["arrowDisplay"] != "none" and tab["arrowW"] >= 30 and tab["prevDisabled"] and not tab["nextDisabled"], f"{tab['arrowDisplay']} {tab['arrowW']} prev={tab['prevDisabled']} next={tab['nextDisabled']}")
        check("768: 가로 넘침 없음 · 점 3개 · 넓은 상태줄", tab["overflow"] <= 0 and tab["dots"] == 3 and "개 상품" in tab["stats"], tab["stats"])
        page.wait_for_timeout(1700)  # ↓ 플로팅 버튼 자동 숨김 뒤 깔끔한 캡처
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(150)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v12_tablet_768.png"))

        # 화살표 클릭 → 다음 슬라이드 · 점 이동
        page.click('.hero-arrow.next')
        page.wait_for_timeout(800)
        ar = page.evaluate("() => ({ left: Math.round(document.querySelector('#heroRail').scrollLeft), on: [...document.querySelectorAll('.hero-dot')].findIndex(d => d.classList.contains('is-on')), prevDisabled: document.querySelector('.hero-arrow.prev').disabled, nextDisabled: document.querySelector('.hero-arrow.next').disabled })")
        check("768: 다음 화살표 → 2번째 슬라이드 · 이전 활성", ar["left"] > 100 and ar["on"] == 1 and not ar["prevDisabled"], json.dumps(ar))
        page.click('.hero-arrow.next')
        page.wait_for_timeout(800)
        ar2 = page.evaluate("() => ({ on: [...document.querySelectorAll('.hero-dot')].findIndex(d => d.classList.contains('is-on')), nextDisabled: document.querySelector('.hero-arrow.next').disabled })")
        check("768: 다음 화살표 → 3번째 · 다음 비활성", ar2["on"] == 2 and ar2["nextDisabled"], json.dumps(ar2))

        # 시트 넓은 화면 확인
        page.click('#tabbar .tab[data-tab="category"]')
        page.wait_for_selector('#catSheet:not([hidden])')
        page.wait_for_timeout(400)
        wsheet = page.evaluate("() => { const r = document.querySelector('.sheet-cat').getBoundingClientRect(); return { w: Math.round(r.width), centered: Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 2, panes: getComputedStyle(document.querySelector('.cat-panes')).gridTemplateColumns }; }")
        check("768: 카테고리 시트 중앙 정렬 · 2단 펼침", wsheet["w"] >= 500 and wsheet["centered"] and len(wsheet["panes"].split(" ")) == 2, json.dumps(wsheet))
        page.keyboard.press("Escape")
        page.wait_for_timeout(200)
        ctx.close()
        b.close()

        # ═════════ 6) PC 1280×900 · 라이트 (4열) ═════════
        print("\n[6] PC 1280×900 · 라이트 (4열)")
        b = p.chromium.launch()
        ctx, page = new_page(b, 1280, 900, "light", False, 1)
        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".hero-slide", timeout=15000)
        wait_images(page)
        pc = page.evaluate("""() => {
          const cols = getComputedStyle(document.querySelector('.list')).gridTemplateColumns.split(' ').filter(Boolean);
          const app = document.querySelector('.app').getBoundingClientRect();
          return {
            cols: cols.length, colW: Math.round(parseFloat(cols[0])), appW: Math.round(app.width),
            savedBtn: getComputedStyle(document.querySelector('#savedBtn')).display,
            arrowDisplay: getComputedStyle(document.querySelector('.hero-arrow')).display,
            overflow: document.documentElement.scrollWidth - innerWidth,
            cards: document.querySelectorAll('.card').length,
            heroThumbW: Math.round(document.querySelector('.hero-thumb').getBoundingClientRect().width),
            stats: document.querySelector('#statLine').textContent,
            dockW: Math.round(document.querySelector('.tabbar').getBoundingClientRect().width),
          };
        }""")
        print("   ", json.dumps(pc, ensure_ascii=False))
        check("1280: PC 4열 그리드", pc["cols"] == 4, f"{pc['cols']}열 · 카드폭 {pc['colW']}px · 앱폭 {pc['appW']}px")
        check("1280: 데스크톱 헤더 저장함 버튼 · 화살표 · 가로 넘침 없음", pc["savedBtn"] != "none" and pc["arrowDisplay"] != "none" and pc["overflow"] <= 0, f"{pc['savedBtn']} {pc['arrowDisplay']} {pc['overflow']}")
        check("1280: 히어로 큰 사진(≥160px) · 하단 독 캡슐 유지", pc["heroThumbW"] >= 160 and 340 <= pc["dockW"] <= 440, f"{pc['heroThumbW']}px / {pc['dockW']}px")
        page.wait_for_timeout(1700)  # ↓ 플로팅 버튼 자동 숨김 뒤 깔끔한 캡처
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(150)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v12_desktop_1280.png"))
        ctx.close()
        b.close()

    httpd.shutdown()

    print("\n==============================")
    ok = sum(1 for r in RESULTS if r[0])
    print(f"검증 {ok}/{len(RESULTS)} 통과 · pageerror {len(PAGE_ERRORS)} · console error {len(CONSOLE_ERRORS)}")
    for r in RESULTS:
        if not r[0]:
            print(" FAIL:", r[1], r[2])
    for e in PAGE_ERRORS[:10]:
        print(" PAGEERROR:", e)
    for e in CONSOLE_ERRORS[:10]:
        print(" CONSOLE:", e)
    print("스크린샷:", OUT_DIR)
    return 0 if ok == len(RESULTS) and not PAGE_ERRORS and not CONSOLE_ERRORS else 1


if __name__ == "__main__":
    raise SystemExit(main())
