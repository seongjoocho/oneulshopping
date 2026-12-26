#!/usr/bin/env python3
"""오늘의쇼핑 v1.4.0 검증 + 스크린샷 (22곳 확장 + 라이브 피드).

- v1.4.0: 쇼핑몰 22곳(22번째 지그재그) · 쇼핑몰 시트 23개(전체 + 22곳) · 상태줄·제목 '22곳'(index.html) ·
        버전·곳 수는 app.js/feed.json 에서 읽음(하드코딩 제거)
- v1.3.2: 피드를 GitHub raw 라이브로 읽기(app.js) — 로컬 127.0.0.1 테스트는 ./data/feed.json 우선(data-feed-source="local") ·
        app/vercel.json ignoreCommand(피드만 바뀐 커밋은 Vercel 재배포 생략) · ?v=132
- v1.3.1: 쇼핑몰 21곳(EQL · GS샵 · 신세계라이브쇼핑 · 뉴발란스 · 코오롱몰 · 폴더 · 옥션 추가) ·
        옥션 EUC-KR 한글 정상 · 폴더 신발 분류 ·
        몰당 신규 상품 ≤ 100건(경량 유지) · 신규 7곳 필터 동작
- v1.3 회귀: 급상승 배지(▲N · NEW) + '급상승' 정렬(직전 수집 대비 몰 안 순위) · 카드 최저가·N몰 라벨 ·
        롱프레스(380ms) 빠른 비교 트레이 · 좌우 스와이프 품목 이동(히어로·칩바와 충돌 없음 · 세로 스크롤 락) ·
        카테고리 시트에서 기타 대분류 분리 · 세션 복원 · 비교 기록 없을 때 급상승 폴백
- v1.2 / v1.2.1 회귀: 히어로 수동 스와이프 캐러셀 3장 · 1위 그리드 중복 제거(skipFirst) · 3:4 사진 카드 그리드 ·
        스켈레톤/contain 자동 · 2단 카테고리 시트 · 몰별 가격 비교 시트 · 저장함·공유·설정

실행: python3 tools/capture_v131.py
출력: downloads/oneulshopping_v131_21malls_390.png · _auction_390.png · oneulshopping_v13_*.png
"""
import functools
import http.server
import json
import math
import os
import socketserver
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8814

FEED = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
SITES = FEED["sites"]
COLS = FEED["cols"]
HAS_RD_COL = "rd" in COLS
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
        "siteTotal": (s or {}).get("count") or 0,
        "rd": o.get("rd"),
        "url": o.get("url") or "",
    })
BY_ID = {p["id"]: p for p in PRODUCTS}
SITE_NAME = {s["id"]: s["name"] for s in SITES}
N_SITES = len(SITES)
import re as _re
_m = _re.search(r"APP_VERSION\s*=\s*'([^']+)'", open(os.path.join(ROOT, "js", "app.js"), encoding="utf-8").read())
VERSION = _m.group(1) if _m else "1.4.0"
for p in PRODUCTS:
    p["siteName"] = SITE_NAME[p["site"]]
HAS_DELTA = HAS_RD_COL and any(isinstance(p["rd"], (int, float)) and not isinstance(p["rd"], bool) for p in PRODUCTS)
PREV_AT = FEED.get("prevAt")
GUIDE_RISING_FALLBACK = "이전 수집 기록이 없어 여러 몰 동시 인기·상위권 기준"


def kst_hm(ms):
    import datetime
    d = datetime.datetime.fromtimestamp((ms + 9 * 3600 * 1000) / 1000, datetime.timezone.utc)
    return d.strftime("%H:%M")


def js_round(x):
    return math.floor(x + 0.5)


def mall_rank(p):
    t = p["siteTotal"]
    if not t or t < 2:
        return 0
    return js_round(t - p["pct"] * (t - 1))


def is_new_top(p):
    return HAS_RD_COL and p["rd"] is None and 0 < mall_rank(p) <= 10


def rise_score(p):
    """app.js riseScore() 와 같은 계산"""
    if HAS_DELTA:
        rd = p["rd"]
        if isinstance(rd, (int, float)) and not isinstance(rd, bool):
            return rd / (p["siteTotal"] - 1) if rd > 0 and p["siteTotal"] > 1 else 0.0
        if rd is None and is_new_top(p):
            return p["pct"] * 0.6
        return 0.0
    return (p["cross"] - 1) * 0.5 + p["pct"] * 0.5


def rise_badge_expected(p):
    if not HAS_RD_COL:
        return None
    rd = p["rd"]
    if isinstance(rd, (int, float)) and not isinstance(rd, bool):
        return f"▲{int(rd)}" if rd >= 3 else None
    if rd is None and is_new_top(p):
        return "NEW"
    return None


def rising_sorted():
    return sorted(PRODUCTS, key=lambda x: (-round(rise_score(x), 9), -x["score"], x["id"]))
CAT_COUNTS = {}
for p in PRODUCTS:
    CAT_COUNTS[p["cat"]] = CAT_COUNTS.get(p["cat"], 0) + 1
CAT_LABEL = {"padding": "패딩", "outer": "아우터", "knit": "니트", "longsleeve": "긴팔", "pants": "바지", "shoes": "신발", "other": "기타", "beauty": "뷰티", "living": "리빙", "food": "식품"}
TOTAL = len(PRODUCTS)

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []
CDN_IMAGE_NOISE = []


def is_cdn_image_noise(text):
    """컨테이너의 소켓·메모리 한계로 외부 이미지 CDN 핫링크가 드물게 끊기는 콘솔 메시지.
    앱 오류가 아니며(썸네일은 '오쇼' 폴백으로 처리) 따로 세서 보고한다."""
    if "Failed to load resource" in text and "ERR_INSUFFICIENT_RESOURCES" in text:
        CDN_IMAGE_NOISE.append(text)
        return True
    return False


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
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" and not is_cdn_image_noise(m.text) else None)
    return ctx, page


def cdp_touch(cdp, typ, pts):
    cdp.send("Input.dispatchTouchEvent", {"type": typ, "touchPoints": [{"x": x, "y": y, "id": 1} for x, y in pts]})


def touch_swipe(page, cdp, x0, y0, x1, y1, steps=8, dur=260):
    cdp_touch(cdp, "touchStart", [(x0, y0)])
    for i in range(1, steps + 1):
        page.wait_for_timeout(max(1, dur // steps))
        cdp_touch(cdp, "touchMove", [(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps)])
    page.wait_for_timeout(30)
    cdp_touch(cdp, "touchEnd", [])


def long_press_card(page, pid, hold_ms=430):
    """카드 중앙을 마우스 홤인터로 길게 누른다 (pointerdown → hold → pointerup). 누르고 있는 동안 is-pressing 인지 돌려준다."""
    page.evaluate("(id) => document.querySelector(`.card[data-id=\"${id}\"]`).scrollIntoView({ block: 'center' })", pid)
    page.wait_for_timeout(350)
    xy = page.evaluate("(id) => { const r = document.querySelector(`.card[data-id=\"${id}\"] .card-media`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }", pid)
    page.mouse.move(xy["x"], xy["y"])
    page.mouse.down()
    page.wait_for_timeout(120)
    pressing = page.evaluate("(id) => document.querySelector(`.card[data-id=\"${id}\"]`).classList.contains('is-pressing')", pid)
    page.wait_for_timeout(max(0, hold_ms - 120))
    page.mouse.up()
    page.wait_for_timeout(450)
    return pressing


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
            sortBtns: [...document.querySelectorAll('#sortSeg .seg-btn')].map(b => b.dataset.sort + ':' + b.textContent.trim()),
            sortSegW: Math.round(document.querySelector('#sortSeg').getBoundingClientRect().width),
            headerRowW: Math.round(document.querySelector('.header-inner').clientWidth),
            lowIds: [...document.querySelectorAll('.card')].filter(c => c.querySelector('.card-low')).map(c => c.dataset.id),
            lowTexts: [...document.querySelectorAll('.card .card-low')].map(x => x.textContent.replace(/\\s+/g, ' ').trim()),
            riseIds: [...document.querySelectorAll('.card')].filter(c => c.querySelector('.rise-badge')).map(c => c.dataset.id),
            riseTexts: [...document.querySelectorAll('.card .rise-badge')].map(x => x.textContent.trim()),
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

        # ── v1.3: 정렬 4단 · 급상승 배지 · 최저가·N몰 라벨 ──
        check("390: 정렬 4단 = 종합·인기순·할인순·급상승", info["sortBtns"] == ["score:종합", "popular:인기순", "discount:할인순", "rising:급상승"], str(info["sortBtns"]))
        check("390: 정렬 4단이 좁은 화면에서 한 줄 가득 · 가로 넘침 없음", info["sortSegW"] >= info["headerRowW"] - 40 and info["overflow"] <= 0, f"seg {info['sortSegW']} / header {info['headerRowW']}")
        exp_rise = {p["id"]: rise_badge_expected(p) for p in PRODUCTS}
        grid_ids = [p["id"] for p in ord_score[1:61]]  # 히어로 1위를 뺀 그리드 첫 페이지
        exp_badge_ids = [i for i in grid_ids if exp_rise.get(i)]
        check("390: 급상승 배지(▲N·NEW)는 기준(상승 3자리↑ · 몰 10위 안 신규) 상품에만", info["riseIds"] == exp_badge_ids, f"got {len(info['riseIds'])} / exp {len(exp_badge_ids)}")
        if HAS_DELTA:
            check("390: 배지 문구가 데이터와 일치(▲N · NEW)", all(exp_rise[i] == t for i, t in zip(info["riseIds"], info["riseTexts"])), str(list(zip(info["riseIds"], info["riseTexts"]))[:4]))
            check("390: 첫 페이지에 급상승 배지가 보인다", len(info["riseIds"]) >= 3, str(info["riseTexts"][:8]))
        else:
            check("390: 비교 기록 없는 피드에서는 급상승 배지를 숨긴다", len(info["riseIds"]) == 0, str(info["riseTexts"][:5]))
        cross_in_grid = [i for i in grid_ids if BY_ID[i]["cross"] >= 2]
        check("390: 최저가·N몰 라벨은 N곳 인기(교차) 상품에만", all(BY_ID[i]["cross"] >= 2 for i in info["lowIds"]), str(info["lowIds"]))
        check("390: 최저가·N몰 라벨 문구 = '최저가 · N몰' 또는 '최저 {원} · N몰'", len(info["lowTexts"]) > 0 and all(("최저가 · " in t or t.startswith("최저 ")) and t.endswith("몰") for t in info["lowTexts"]), str(info["lowTexts"][:4]))
        check("390: 교차 상품(첫 페이지)이면 최저가 라벨이 빠짐없이 붙는다", set(cross_in_grid) <= set(info["lowIds"]) and len(info["lowIds"]) == len(cross_in_grid), f"cross {len(cross_in_grid)} / labeled {len(info['lowIds'])}")

        # 자동 슬라이드 없음 — 4초 지켜도 0
        page.wait_for_timeout(4000)
        sl = page.evaluate("() => document.querySelector('#heroRail').scrollLeft")
        check("390: 자동 슬라이드 없음(4초 후에도 0)", sl == 0, str(sl))

        # 대표 스크린샷 — 최저가·N몰 라벨과 급상승 배지가 보이는 교차 카드를 헤더 아래에 둔다
        page.evaluate("""() => { const rb = document.querySelector('.card .rise-badge'); const el = rb ? rb : (document.querySelector('.card .card-low')?.closest('.card') || document.querySelector('.card')); window.scrollTo(0, Math.max(0, window.scrollY + el.getBoundingClientRect().top - 236)); }""")
        page.wait_for_timeout(1900)  # ↓ 플로팅 버튼 자동 숨김 뒤 깔끔한 캡처
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_light_390.png"))
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(250)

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

        # ═════════ 1-1) v1.3 롱프레스 → 빠른 비교 트레이 (390 라이트) ═════════
        print("\n[1-1] 롱프레스 → 빠른 비교 트레이 · 390 라이트")
        card_ids = page.evaluate("() => [...document.querySelectorAll('.card')].map(c => c.dataset.id)")
        pick1, pick2, pick3, pick4 = card_ids[0], card_ids[2], card_ids[4], card_ids[6]
        p1, p2 = BY_ID[pick1], BY_ID[pick2]
        pages_before = len(ctx.pages)
        pressing = long_press_card(page, pick1)
        t1 = page.evaluate("""() => ({
          hidden: document.querySelector('#tray').hidden,
          filled: document.querySelectorAll('.tray-slot:not(.is-empty)').length,
          empty: document.querySelectorAll('.tray-slot.is-empty').length,
          count: document.querySelector('#trayCount').textContent,
          picked: document.querySelectorAll('.card.is-picked').length,
          pickedId: document.querySelector('.card.is-picked')?.dataset.id || null,
          hasTray: document.body.classList.contains('has-tray'),
          cmpOpen: !document.querySelector('#cmpSheet').hidden,
          malls: [...document.querySelectorAll('.tray-mall')].map(x => x.textContent),
          prices: [...document.querySelectorAll('.tray-price')].map(x => x.textContent),
          discs: [...document.querySelectorAll('.tray-disc')].map(x => x.textContent),
          gos: [...document.querySelectorAll('.tray-go')].map(x => ({ text: x.textContent.trim(), href: x.getAttribute('href'), target: x.getAttribute('target'), rel: x.getAttribute('rel') })),
          thumbs: document.querySelectorAll('.tray-thumb img').length,
          thumbRatio: (() => { const r = document.querySelector('.tray-thumb').getBoundingClientRect(); return +(r.width / r.height).toFixed(2); })(),
          rect: (() => { const r = document.querySelector('#tray').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right) }; })(),
          dockTop: Math.round(document.querySelector('#dock').getBoundingClientRect().top),
          vw: innerWidth,
        })""")
        print("   ", json.dumps({k: t1[k] for k in ["filled", "empty", "count", "rect", "malls", "prices", "discs"]}, ensure_ascii=False))
        check("롱프레스: 누르는 동안 카드가 살짝 들어올려진다(is-pressing)", pressing, str(pressing))
        check("롱프레스: 손을 떼도 링크·비교 시트로 넘어가지 않고 트레이만 열린다", len(ctx.pages) == pages_before and t1["cmpOpen"] is False and t1["hidden"] is False, f"pages {len(ctx.pages)} cmp {t1['cmpOpen']} trayHidden {t1['hidden']}")
        check("트레이: 1개 선택 · 빈자리 2개 안내 · 1/3 카운트", t1["filled"] == 1 and t1["empty"] == 2 and t1["count"] == "1", f"{t1['filled']} / {t1['empty']} / {t1['count']}")
        check("트레이: 선택한 카드에 '비교 담김' 표시 · body.has-tray", t1["picked"] == 1 and t1["pickedId"] == pick1 and t1["hasTray"], f"picked {t1['picked']} id {t1['pickedId']}")
        check("트레이: 사진(4:5) · 몰 · 가격 · 할인율 · 바로가기 링크가 실제 상품과 일치", t1["thumbs"] == 1 and 0.78 <= t1["thumbRatio"] <= 0.82 and t1["malls"] == [p1["siteName"]] and t1["prices"] == [f"{p1['price']:,}원"] and t1["discs"] == ([f"{p1['disc']}%"] if p1["orig"] > p1["price"] and p1["disc"] > 0 else []) and t1["gos"][0]["text"].startswith("바로가기") and t1["gos"][0]["href"] == p1["url"] and t1["gos"][0]["target"] == "_blank" and "noopener" in (t1["gos"][0]["rel"] or ""), json.dumps({k: t1[k] for k in ["thumbs", "thumbRatio", "malls", "prices", "discs", "gos"]}, ensure_ascii=False)[:200])
        check("트레이: 하단 독 위에 떠 있고 화면 밖으로 넘치지 않는다", t1["rect"]["bottom"] <= t1["dockTop"] and t1["rect"]["left"] >= 0 and t1["rect"]["right"] <= t1["vw"] and t1["rect"]["top"] > 200, json.dumps(t1["rect"]))

        # 두 번째 카드 담기 → 2열 나란히 · 스크린샷
        long_press_card(page, pick2)
        t2 = page.evaluate("""() => ({
          filled: document.querySelectorAll('.tray-slot:not(.is-empty)').length,
          empty: document.querySelectorAll('.tray-slot.is-empty').length,
          count: document.querySelector('#trayCount').textContent,
          picked: document.querySelectorAll('.card.is-picked').length,
          malls: [...document.querySelectorAll('.tray-mall')].map(x => x.textContent),
          prices: [...document.querySelectorAll('.tray-price')].map(x => x.textContent),
          cols: getComputedStyle(document.querySelector('.tray-grid')).gridTemplateColumns.split(' ').filter(Boolean).length,
        })""")
        check("트레이: 두 번째 카드 롱프레스 → 2개 나란히(3열 그리드 · 빈자리 1) · 2/3", t2["filled"] == 2 and t2["empty"] == 1 and t2["count"] == "2" and t2["picked"] == 2 and t2["cols"] == 3 and t2["malls"] == [p1["siteName"], p2["siteName"]] and t2["prices"] == [f"{p1['price']:,}원", f"{p2['price']:,}원"], json.dumps(t2, ensure_ascii=False))
        page.wait_for_timeout(1100)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_tray_390.png"))

        # 세 번째 담기 · 네 번째는 최대 3개로 막고 토스트
        long_press_card(page, pick3)
        t3 = page.evaluate("() => ({ filled: document.querySelectorAll('.tray-slot:not(.is-empty)').length, count: document.querySelector('#trayCount').textContent, empty: document.querySelectorAll('.tray-slot.is-empty').length })")
        long_press_card(page, pick4)
        t4 = page.evaluate("() => ({ filled: document.querySelectorAll('.tray-slot:not(.is-empty)').length, count: document.querySelector('#trayCount').textContent, toast: document.querySelector('#toast').textContent, toastOn: document.querySelector('#toast').classList.contains('is-on'), picked: document.querySelectorAll('.card.is-picked').length })")
        check("트레이: 3개까지 나란히 (빈자리 없음)", t3["filled"] == 3 and t3["empty"] == 0 and t3["count"] == "3", json.dumps(t3))
        check("트레이: 4번째는 최대 3개 제한 · 토스트 안내", t4["filled"] == 3 and t4["count"] == "3" and t4["picked"] == 3 and "최대 3개" in t4["toast"] and t4["toastOn"], json.dumps(t4, ensure_ascii=False))
        page.wait_for_timeout(2000)

        # 같은 카드를 다시 롱프레스 → 토글 빼기 / X 버튼 / 비우기
        long_press_card(page, pick3)
        t5 = page.evaluate("() => ({ filled: document.querySelectorAll('.tray-slot:not(.is-empty)').length, count: document.querySelector('#trayCount').textContent, picked: document.querySelectorAll('.card.is-picked').length })")
        check("트레이: 같은 카드를 다시 길게 누르면 빠진다(토글)", t5["filled"] == 2 and t5["count"] == "2", json.dumps(t5))
        page.click('.tray-remove')
        page.wait_for_timeout(350)
        t6 = page.evaluate("() => ({ filled: document.querySelectorAll('.tray-slot:not(.is-empty)').length, count: document.querySelector('#trayCount').textContent, picked: document.querySelectorAll('.card.is-picked').length, hidden: document.querySelector('#tray').hidden })")
        check("트레이: X 버튼으로 한 개 빼기", t6["filled"] == 1 and t6["count"] == "1" and t6["picked"] == 1 and t6["hidden"] is False, json.dumps(t6))
        page.click('#trayClear')
        page.wait_for_timeout(400)
        t7 = page.evaluate("() => ({ hidden: document.querySelector('#tray').hidden, picked: document.querySelectorAll('.card.is-picked').length, hasTray: document.body.classList.contains('has-tray') })")
        check("트레이: '비우기' → 닫힘 · 선택 표시 해제", t7["hidden"] and t7["picked"] == 0 and t7["hasTray"] is False, json.dumps(t7))

        # 이동 > 8px 이면 롱프레스 취소 (터치) — 길게 눌러도 담기지 않는다
        cdp0 = ctx.new_cdp_session(page)
        page.evaluate("(id) => document.querySelector(`.card[data-id=\"${id}\"]`).scrollIntoView({ block: 'center' })", pick1)
        page.wait_for_timeout(350)
        xy0 = page.evaluate("(id) => { const r = document.querySelector(`.card[data-id=\"${id}\"] .card-media`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }", pick1)
        cdp_touch(cdp0, "touchStart", [(xy0["x"], xy0["y"])])
        page.wait_for_timeout(160)
        cdp_touch(cdp0, "touchMove", [(xy0["x"] + 22, xy0["y"] + 2)])
        page.wait_for_timeout(420)
        cdp_touch(cdp0, "touchEnd", [])
        page.wait_for_timeout(450)
        t8 = page.evaluate("() => ({ hidden: document.querySelector('#tray').hidden, picked: document.querySelectorAll('.card.is-picked').length })")
        check("롱프레스: 8px 넘게 움직이면 취소되어 담기지 않는다", t8["hidden"] and t8["picked"] == 0, json.dumps(t8))
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(250)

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
        check("시트: 왼쪽 대분류 = 전체·패션·뷰티·라이프·푸드·기타", [m["label"] for m in cs["majors"]] == ["전체", "패션", "뷰티", "라이프·푸드", "기타"], str([m["label"] for m in cs["majors"]]))
        exp_fashion = sum(CAT_COUNTS[c] for c in ["padding", "outer", "knit", "longsleeve", "pants", "shoes"])
        exp_life = CAT_COUNTS["living"] + CAT_COUNTS["food"]
        exp_etc = CAT_COUNTS["other"]
        check("시트: 대분류 상품 수 = 실제 데이터 합계", [int(m["count"]) for m in cs["majors"]] == [TOTAL, exp_fashion, CAT_COUNTS["beauty"], exp_life, exp_etc], str([m["count"] for m in cs["majors"]]))
        check("시트: 왼쪽 '전체' 기본 선택 · 독 카테고리 탭 활성 · 알약 이동", cs["majors"][0]["on"] and cs["activeTab"] == "category" and cs["pill"] == "translateX(100%)", f"{cs['activeTab']} {cs['pill']}")
        check("시트: 왼쪽 2단(대분류/중분류) 그리드", len(cs["panesCols"].split(" ")) == 2, cs["panesCols"])
        exp_minors = ["padding", "outer", "knit", "longsleeve", "pants", "shoes", "beauty", "living", "food", "other"]  # 대분류 묶음 순: 패션 → 뷰티 → 라이프·푸드 → 기타
        check("시트: 전체 중분류 10개 = feed.json 실제 카테고리 1:1", [m["id"] for m in cs["minors"]] == exp_minors, str([m["id"] for m in cs["minors"]]))
        check("시트: 중분류마다 실제 상품 수 표시", all(int(m["count"]) == CAT_COUNTS[m["id"]] for m in cs["minors"]), str([(m["id"], m["count"]) for m in cs["minors"]][:4]))
        check("시트: 중분류 라벨 한글 매핑", [m["label"] for m in cs["minors"]] == [CAT_LABEL[c] for c in exp_minors], str([m["label"] for m in cs["minors"]]))
        check("시트: 전체는 대분류 묶음 캡션(패션·뷰티·라이프·푸드·기타)", cs["groups"] == ["패션", "뷰티", "라이프·푸드", "기타"], str(cs["groups"]))
        check("시트: 전체 상태에선 초기화 버튼 숨김", cs["resetHidden"], str(cs["resetHidden"]))

        page.click('.cat-major-btn[data-major="fashion"]')
        page.wait_for_timeout(200)
        fm = page.evaluate("() => ({ on: document.querySelector('.cat-major-btn.is-on')?.dataset.major, minors: [...document.querySelectorAll('.cat-minor-btn')].map(b => b.dataset.cat), caps: document.querySelectorAll('.cat-group-cap').length })")
        check("시트: 패션 → 패딩·아우터·니트·긴팔·바지·신발 (v1.3: 기타 분리됨)", fm["on"] == "fashion" and fm["minors"] == ["padding", "outer", "knit", "longsleeve", "pants", "shoes"] and fm["caps"] == 0, json.dumps(fm))

        page.click('.cat-major-btn[data-major="etc"]')
        page.wait_for_timeout(250)
        em = page.evaluate("() => ({ on: document.querySelector('.cat-major-btn.is-on')?.dataset.major, minors: [...document.querySelectorAll('.cat-minor-btn')].map(b => b.dataset.cat), labels: [...document.querySelectorAll('.cat-minor-label')].map(b => b.textContent), count: document.querySelector('.cat-minor-count')?.textContent })")
        check("시트: 기타 대분류 → '기타'(other) 중분류만 따로", em["on"] == "etc" and em["minors"] == ["other"] and em["labels"] == ["기타"] and em["count"] == f"{exp_etc}개", json.dumps(em, ensure_ascii=False))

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
        # 기타 대분류가 패션에서 빠져 나온 모습이 보이도록 중분류 목록을 끝까지 내려서 캡처
        page.evaluate("() => { const m = document.querySelector('#catMinor'); m.scrollTop = m.scrollHeight; }")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_category_390.png"))
        cat_shot = page.evaluate("() => ({ cap: [...document.querySelectorAll('.cat-group-cap')].map(g => g.textContent), lastCap: [...document.querySelectorAll('.cat-group-cap')].pop()?.textContent, lastMinor: [...document.querySelectorAll('.cat-minor-label')].pop()?.textContent, scrollTop: Math.round(document.querySelector('#catMinor').scrollTop) })")
        check("카테고리 시트 캡처: 기타 묶음이 패션과 분리되어 보인다", cat_shot["lastCap"] == "기타" and cat_shot["lastMinor"] == "기타" and cat_shot["cap"] == ["패션", "뷰티", "라이프·푸드", "기타"], json.dumps(cat_shot, ensure_ascii=False))
        page.evaluate("() => { document.querySelector('#catMinor').scrollTop = 0; }")
        page.wait_for_timeout(150)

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
        check("시트: 패딩 선택 → 상단 칩이 패션 중분류로 전환 · 패딩 on", ap["chips"] == ["패딩", "아우터", "니트", "긴팔", "바지", "신발"] and ap["chipOn"] == "padding" and not ap["allOn"], str(ap["chips"]))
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
        check("시트: '전체 상품 보기' → 전체 복귀", rs["sheetHidden"] and "전체" in rs["title"] and rs["sub"] == f"{TOTAL:,}개" and rs["chips"] == 10 and rs["allOn"], json.dumps(rs, ensure_ascii=False))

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
        check("상단 칩: 전체 → 전체 10개 칩 복귀", allback["sub"] == f"{TOTAL:,}개" and allback["chips"] == 10 and allback["allOn"], json.dumps(allback, ensure_ascii=False))

        # ═════════ 2-1) v1.3 좌우 스와이프 품목 이동 · 세션 복원 (390 라이트) ═════════
        print("\n[2-1] 좌우 스와이프 품목 이동 · 세션 복원 · 390 라이트")
        ALL_CHIPS = ["패딩", "아우터", "니트", "긴팔", "바지", "신발", "기타", "뷰티", "리빙", "식품"]
        cdp = ctx.new_cdp_session(page)
        page.evaluate("window.scrollTo(0, 520)")
        page.wait_for_timeout(450)
        # 손가락을 누른 채 왼쪽으로 끌기 — 안내 알약·미리보기 이동 확인 (중간 캡처)
        cdp_touch(cdp, "touchStart", [(330, 600)])
        for i in range(1, 7):
            page.wait_for_timeout(30)
            cdp_touch(cdp, "touchMove", [(330 - i * 26, 602)])
        mid = page.evaluate("""() => ({
          title: document.querySelector('.feed-title').textContent.trim(),
          next: document.querySelector('#swipeNext').textContent,
          nextOn: document.querySelector('#swipeNext').classList.contains('is-on'),
          nextOp: +getComputedStyle(document.querySelector('#swipeNext')).opacity,
          prevOp: +getComputedStyle(document.querySelector('#swipePrev')).opacity,
          tf: document.querySelector('#feed').style.transform,
        })""")
        page.wait_for_timeout(120)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_swipe_390.png"))
        cdp_touch(cdp, "touchEnd", [])
        page.wait_for_timeout(800)
        s1 = page.evaluate("""() => ({
          title: document.querySelector('.feed-title').textContent.trim(),
          sub: document.querySelector('.feed-sub').textContent,
          chipOn: document.querySelector('#catChips .chip.is-on')?.dataset.cat,
          allOn: document.querySelector('#allChip').classList.contains('is-on'),
          tf: document.querySelector('#feed').style.transform,
          nextOp: +getComputedStyle(document.querySelector('#swipeNext')).opacity,
          scrollY: Math.round(window.scrollY),
          ids: [...document.querySelectorAll('.card')].map(c => c.dataset.id),
          chips: [...document.querySelectorAll('#catChips .chip')].map(c => c.textContent.trim()),
        })""")
        print("   중간 미리보기:", json.dumps(mid, ensure_ascii=False)[:220])
        print("   스와이프 후:", json.dumps({k: s1[k] for k in ["title", "sub", "chipOn", "tf", "scrollY"]}, ensure_ascii=False))
        check("스와이프 미리보기: 손가락을 따라 피드가 살짝 밀리고 '패딩 →' 알약이 뜬다", mid["title"].endswith("통합 랭킹") and mid["next"] == "패딩 →" and mid["nextOn"] and mid["nextOp"] > 0.5 and mid["prevOp"] == 0 and "-" in mid["tf"], json.dumps(mid, ensure_ascii=False)[:200])
        check("스와이프 왼쪽: 전체 → 패딩 (제목·개수·카드·칩 전환 · 칩 목록은 그대로)", s1["title"].startswith("패딩") and s1["sub"] == f"{CAT_COUNTS['padding']}개" and s1["chipOn"] == "padding" and not s1["allOn"] and all(BY_ID[i]["cat"] == "padding" for i in s1["ids"]) and s1["chips"] == ALL_CHIPS, f"{s1['title']} / {s1['sub']} / {len(s1['ids'])}")
        check("스와이프 후: 이동 변형과 안내 알약이 제자리로 돌아온다", s1["tf"] == "" and s1["nextOp"] == 0, f"tf={s1['tf']!r} op={s1['nextOp']}")
        check("스와이프 후: 보던 스크롤 위치 유지", s1["scrollY"] >= 500, str(s1["scrollY"]))

        touch_swipe(page, cdp, 330, 600, 70, 602, steps=8, dur=240)
        page.wait_for_timeout(700)
        s2 = page.evaluate("() => ({ title: document.querySelector('.feed-title').textContent.trim(), chipOn: document.querySelector('#catChips .chip.is-on')?.dataset.cat })")
        check("스와이프 왼쪽 한 번 더: 패딩 → 아우터", "아우터" in s2["title"] and s2["chipOn"] == "outer", json.dumps(s2, ensure_ascii=False))
        touch_swipe(page, cdp, 70, 600, 330, 598, steps=8, dur=240)
        page.wait_for_timeout(700)
        s3 = page.evaluate("() => ({ title: document.querySelector('.feed-title').textContent.trim(), chipOn: document.querySelector('#catChips .chip.is-on')?.dataset.cat })")
        check("스와이프 오른쪽: 아우터 → 패딩", "패딩" in s3["title"] and s3["chipOn"] == "padding", json.dumps(s3, ensure_ascii=False))

        # 세로 스와이프는 스크롤만 — 품목이 바뀌지 않는다
        page.evaluate("window.scrollTo(0, 400)")
        page.wait_for_timeout(350)
        y0 = page.evaluate("Math.round(window.scrollY)")
        touch_swipe(page, cdp, 200, 640, 206, 260, steps=8, dur=220)
        page.wait_for_timeout(650)
        sv = page.evaluate("() => ({ title: document.querySelector('.feed-title').textContent.trim(), y: Math.round(window.scrollY), tf: document.querySelector('#feed').style.transform })")
        check("세로 스와이프: 스크롤만 되고 품목은 그대로 (세로 스크롤 락)", "패딩" in sv["title"] and sv["y"] != y0 and sv["tf"] == "", f"y {y0}→{sv['y']} / {sv['title']}")

        # 히어로 캐러셀에서 시작한 스와이프는 히어로만 넘기고 품목은 그대로
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(400)
        page.click('#allChip')
        page.wait_for_timeout(500)
        hb = page.evaluate("() => { const r = document.querySelector('.hero-rail').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }")
        touch_swipe(page, cdp, hb["x"] + 110, hb["y"], hb["x"] - 130, hb["y"], steps=8, dur=240)
        page.wait_for_timeout(900)
        hw = page.evaluate("() => ({ title: document.querySelector('.feed-title').textContent.trim(), allOn: document.querySelector('#allChip').classList.contains('is-on'), dot: [...document.querySelectorAll('.hero-dot')].findIndex(d => d.classList.contains('is-on')), left: Math.round(document.querySelector('#heroRail').scrollLeft) })")
        check("히어로 캐러셀 스와이프: 히어로만 넘어가고 품목(전체)은 그대로", hw["dot"] == 1 and hw["left"] > 100 and hw["title"].endswith("통합 랭킹") and hw["allOn"], json.dumps(hw, ensure_ascii=False))
        page.evaluate("() => document.querySelector('[data-hero-dot=\"0\"]').click()")
        page.wait_for_timeout(650)

        # 상단 칩 바에서 시작한 가로 스와이프는 칩 스크롤만 — 품목은 그대로
        cb = page.evaluate("() => { const r = document.querySelector('#chipsWrap').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }")
        touch_swipe(page, cdp, cb["x"] + 60, cb["y"], cb["x"] - 100, cb["y"], steps=6, dur=200)
        page.wait_for_timeout(500)
        cw = page.evaluate("() => ({ title: document.querySelector('.feed-title').textContent.trim(), allOn: document.querySelector('#allChip').classList.contains('is-on'), tf: document.querySelector('#feed').style.transform })")
        check("칩 바 스와이프: 칩만 가로 스크롤되고 품목·피드는 그대로", cw["allOn"] and cw["title"].endswith("통합 랭킹") and cw["tf"] == "", json.dumps(cw, ensure_ascii=False))

        # 세션 복원 — 품목과 스크롤 위치가 새로고침 뒤에도 그대로
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.click('#catChips .chip[data-cat="outer"]')
        page.wait_for_timeout(600)
        page.evaluate("window.scrollTo(0, 760)")
        page.wait_for_timeout(500)
        before_reload = page.evaluate("() => ({ title: document.querySelector('.feed-title').textContent.trim(), y: Math.round(window.scrollY) })")
        page.reload(wait_until="networkidle")
        page.wait_for_selector(".hero-slide", timeout=15000)
        page.wait_for_timeout(900)
        after_reload = page.evaluate("() => ({ title: document.querySelector('.feed-title').textContent.trim(), chipOn: document.querySelector('#catChips .chip.is-on')?.dataset.cat, y: Math.round(window.scrollY), sub: document.querySelector('.feed-sub').textContent })")
        check("세션 복원: 새로고침 후 보던 품목(아우터)과 스크롤 위치가 그대로", after_reload["chipOn"] == "outer" and "아우터" in after_reload["title"] and after_reload["sub"] == f"{CAT_COUNTS['outer']}개" and abs(after_reload["y"] - before_reload["y"]) <= 60, f"before {before_reload['y']} → after {after_reload['y']} / {after_reload['title']}")
        # 다음 테스트를 위해 전체·맨 위로 되돌리고 세션 비우기
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        page.click('#allChip')
        page.wait_for_timeout(500)
        page.evaluate("sessionStorage.clear(); window.scrollTo(0, 0)")
        page.wait_for_timeout(300)

        # 긴 세션으로 렌더러 메모리가 쌓이지 않도록 정렬·필터 회귀는 새 브라우저 세션(같은 390 라이트 설정)에서 이어간다
        ctx.close()
        b.close()
        b = p.chromium.launch()
        ctx, page = new_page(b, 390, 844, "light", True, 2)
        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".hero-slide", timeout=15000)
        wait_images(page)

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
        check("인기순: 가이드 · 배지 '인기 1위' · 히어로 1번 = 인기 1위", ps["guide"] == f"{N_SITES}곳 쇼핑몰 실시간 인기 순위 기준" and ps["badge"] == "인기 1위" and ps["slideOpen"] == exp_pop["id"], f"{ps['badge']} / {ps['slideOpen']}")
        check("인기순: 그리드 첫 카드 = 인기 2위 · 순위칩 '2'", ps["first"] == exp_pop2["id"] and ps["firstRank"] == "2", f"{ps['first']} / rank {ps['firstRank']}")

        page.click('#sortSeg .seg-btn[data-sort="score"]')
        page.wait_for_timeout(400)
        sc = page.evaluate("() => ({ guide: document.querySelector('#guideLine').textContent, badge: document.querySelector('.hero-slide .hero-badge')?.textContent, score: document.querySelector('.hero-slide .score-chip')?.textContent, cardScore: !!document.querySelector('.card .score-chip') })")
        exp_score = sorted(PRODUCTS, key=lambda x: (-x["score"], -x["pct"], -x["disc"], x["id"]))[0]
        check("종합: 가이드 · 배지 '전체 1위' · 점수 칩은 히어로에만", sc["guide"] == "인기 순위 62% + 할인율 18% + 리뷰 10% + 동시 인기 10%" and sc["badge"] == "전체 1위" and sc["score"] == f"종합 {exp_score['score']:.1f}점" and not sc["cardScore"], f"{sc['badge']} / {sc['score']}")

        # ── v1.3 급상승 정렬 ──
        page.click('#sortSeg .seg-btn[data-sort="rising"]')
        page.wait_for_timeout(700)
        rs_ = page.evaluate("""() => ({
          guide: document.querySelector('#guideLine').textContent,
          badge: document.querySelector('.hero-slide .hero-badge')?.textContent,
          kicker: document.querySelector('.hero-slide .hero-kicker')?.textContent,
          riseChip: document.querySelector('.hero-slide .rise-chip')?.textContent || null,
          slideOpen: document.querySelector('.hero-slide .hero-link')?.dataset.open,
          first: document.querySelector('.card')?.dataset.id,
          firstRank: document.querySelector('.card .rank-chip')?.textContent,
          badgeOnSeg: document.querySelector('#sortSeg .seg-btn.is-on')?.dataset.sort,
          firstRiseBadges: [...document.querySelectorAll('.card .rise-badge')].slice(0, 5).map(x => x.textContent.trim()),
          riseCount: document.querySelectorAll('.card .rise-badge').length,
          sub: document.querySelector('.feed-sub').textContent,
        })""")
        exp_rise_order = rising_sorted()
        exp_r1, exp_r2 = exp_rise_order[0], exp_rise_order[1]
        if HAS_DELTA:
            exp_guide = (f"{kst_hm(PREV_AT)} 대비 몰 안 순위가 많이 오른 상품 순" if PREV_AT else "직전 수집 대비 몰 안 순위가 많이 오른 상품 순")
            check("급상승: 가이드 문구 = 직전 수집 시각 대비 몰 안 순위 상승 기준", rs_["guide"] == exp_guide, rs_["guide"])
            check("급상승: 히어로 배지 '급상승 1위' · kicker", rs_["badge"] == "급상승 1위" and rs_["kicker"] == "직전 수집 대비 가장 많이 오른 상품", f"{rs_['badge']} / {rs_['kicker']}")
            check("급상승: 1위 = 데이터상 상승 폭 1위 상품 · 히어로에 ▲N 상승 칩", rs_["slideOpen"] == exp_r1["id"] and rs_["riseChip"] is not None and ("상승" in rs_["riseChip"] or rs_["riseChip"].startswith("NEW")), f"{exp_r1['name'][:26]} / chip {rs_['riseChip']} / rd {exp_r1['rd']}")
        else:
            check("급상승(폴백): 비교 기록이 없으면 가이드가 대체 기준을 안내", rs_["guide"] == GUIDE_RISING_FALLBACK, rs_["guide"])
            check("급상승(폴백): 히어로 배지 '급상승 1위' · kicker", rs_["badge"] == "급상승 1위" and rs_["kicker"] == "여러 몰 동시 인기 · 상위권 상품", f"{rs_['badge']} / {rs_['kicker']}")
            check("급상승(폴백): 1위 = 교차 인기·백분위 기준 1위 상품", rs_["slideOpen"] == exp_r1["id"], f"{exp_r1['name'][:26]}")
        check("급상승: 그리드 첫 카드 = 2위 · 순위칩 '2'", rs_["first"] == exp_r2["id"] and rs_["firstRank"] == "2", f"{exp_r2['name'][:26]} / {rs_['firstRank']}")
        check("급상승: 정렬 버튼 활성 · 목록 개수 그대로 (비어 있지 않음)", rs_["badgeOnSeg"] == "rising" and rs_["sub"] == f"{TOTAL:,}개", f"{rs_['badgeOnSeg']} / {rs_['sub']}")
        print("   급상승 상위 카드 배지:", rs_["firstRiseBadges"])
        page.wait_for_timeout(1100)
        page.evaluate("""() => { const card = document.querySelector('.card'); window.scrollTo(0, Math.max(0, window.scrollY + card.getBoundingClientRect().top - 300)); }""")
        page.wait_for_timeout(1900)  # ↓ 플로팅 버튼 자동 숨김 뒤 깔끔한 캡처
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_rising_390.png"))
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(250)
        page.click('#sortSeg .seg-btn[data-sort="score"]')
        page.wait_for_timeout(500)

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
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_compare_390.png"))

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
        malls = page.evaluate("() => ({ btns: document.querySelectorAll('#mallGrid .mall-btn').length, names: [...document.querySelectorAll('#mallGrid .mall-btn-name')].map(x => x.textContent) })")
        check(f"쇼핑몰 시트: 전체 + {N_SITES}곳 = {N_SITES + 1}개", malls["btns"] == N_SITES + 1 and malls["names"][0] == "전체 쇼핑몰", f"{malls['btns']}개 / {malls['names'][:4]}")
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
        check("쇼핑몰 필터 초기화 → 전체 복귀", mr == f"{TOTAL:,}개", mr)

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
            check("1개 결과 확인 후 전체 복귀 · 그리드 다시 2위부터", reset2["sub"] == f"{TOTAL:,}개" and reset2["slides"] == 3 and reset2["rank"] == "2" and reset2["cardCount"] == 60, json.dumps(reset2, ensure_ascii=False))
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
        mc_prices = [int(r["price"].replace("원", "").replace(",", "")) for r in mc["rows"]]
        hw_mall = next((s["name"] for s in SITES if s["id"] == BY_ID[hw_id]["site"]), None)
        cur_rows = [r for r in mc["rows"] if r["cur"] == "보던 상품"]
        check("몰별 비교: 같은 몰 여러 오퍼는 가장 싼 1행만 (2곳 → 2행)", mc["open"] and len(mc["rows"]) == 2 and mc["count"] == "2곳 최저가" and mc["rows"][0]["mall"] == "무신사 뷰티" and mc["rows"][1]["mall"] == "화해", str([r["mall"] for r in mc["rows"]]))
        check("몰별 비교: 최저가 행 = 두 행 중 가장 싼 값 · '보던 상품' 표시는 누르던 화해 행", mc["low"] == f"{min(mc_prices):,}원" and mc_prices == sorted(mc_prices) and mc["rows"][0]["best"] and len(cur_rows) == 1 and cur_rows[0]["mall"] == hw_mall, json.dumps([(r["mall"], r["price"], r["cur"]) for r in mc["rows"]], ensure_ascii=False))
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
        check(f"설정: 출처 {N_SITES}곳 · 가중치 4 · 약관 링크 · v{VERSION} 표기", st["h"] == "설정" and st["src"] == N_SITES and st["weights"] == 4 and "./privacy.html" in st["links"] and st["foot"].startswith(f"오늘의쇼핑 v{VERSION}"), f"{st['src']} / {st['foot'][:40]}")
        check("설정: v1.3 기능 안내(급상승·길게 누르기·좌우 스와이프·최저가·N몰)", all(k in st["text"] for k in ["급상승", "길게 누르면 빠른 비교 트레이", "좌우로 밀면", "최저가 · N몰"]), "")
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
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_dark_390.png"))

        # v1.3 다크: 급상승 배지 · 빠른 비교 트레이 톤온톤
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        dark_v13 = page.evaluate("""() => {
          const rb = document.querySelector('.rise-badge');
          const lb = document.querySelector('.card-low');
          return {
            riseBg: rb ? getComputedStyle(rb).backgroundColor : null,
            riseColor: rb ? getComputedStyle(rb).color : null,
            lowColor: lb ? getComputedStyle(lb).color : null,
          };
        }""")
        print("   다크 v1.3 배지:", json.dumps(dark_v13, ensure_ascii=False))
        check("390 다크: 급상승 배지·최저가 라벨이 다크 톤 유지(밝은 색 글자)", dark_v13["riseBg"] not in (None, "rgb(255, 240, 234)") and dark_v13["riseColor"] == "rgb(255, 126, 77)", json.dumps(dark_v13, ensure_ascii=False))
        dark_cards = page.evaluate("() => [...document.querySelectorAll('.card')].map(c => c.dataset.id)")
        long_press_card(page, dark_cards[0])
        long_press_card(page, dark_cards[2])
        dtray = page.evaluate("""() => ({
          hidden: document.querySelector('#tray').hidden,
          filled: document.querySelectorAll('.tray-slot:not(.is-empty)').length,
          bg: getComputedStyle(document.querySelector('#tray')).backgroundColor,
          text: getComputedStyle(document.querySelector('.tray-price')).color,
        })""")
        check("390 다크: 빠른 비교 트레이 톤온톤(짙은 배경 · 밝은 글자) · 2개 담김", (not dtray["hidden"]) and dtray["filled"] == 2 and dtray["bg"] == "rgba(21, 26, 40, 0.93)" and dtray["text"] == "rgb(243, 245, 249)", json.dumps(dtray, ensure_ascii=False))
        page.wait_for_timeout(1100)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_tray_dark_390.png"))
        page.click('#trayClear')
        page.wait_for_timeout(400)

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
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_compare_dark_390.png"))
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
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_tablet_768.png"))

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
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_desktop_1280.png"))
        ctx.close()
        b.close()

        # ═════════ 7) v1.3 첫 배포 폴백 — 직전 비교 기록(rd)이 없는 피드 ═════════
        print("\n[7] 급상승 폴백 — rd 없는 피드 (첫 배포 직후)")
        b = p.chromium.launch()
        rd_idx = COLS.index("rd") if "rd" in COLS else None
        stripped = {
            "app": FEED.get("app"), "version": FEED.get("version"), "generatedAt": FEED.get("generatedAt"), "generatedAtMs": FEED.get("generatedAtMs"),
            "totals": FEED.get("totals"), "categories": FEED.get("categories"), "sites": FEED.get("sites"),
            "cols": [c for c in COLS if c != "rd"],
            "products": [[v for i, v in enumerate(r) if i != rd_idx] for r in FEED["products"]] if rd_idx is not None else FEED["products"],
        }
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, color_scheme="light", locale="ko-KR", is_mobile=True, has_touch=True)

        def _route_fb(route):
            req = route.request
            if req.url.split("?")[0].endswith("/data/feed.json"):
                route.fulfill(status=200, content_type="application/json", body=json.dumps(stripped, ensure_ascii=False))
            elif req.resource_type == "document" and not req.url.startswith(f"http://127.0.0.1:{PORT}"):
                route.fulfill(status=200, content_type="text/html; charset=utf-8", body="<!doctype html><h1>external</h1>")
            else:
                route.continue_()

        ctx.route("**/*", _route_fb)
        page = ctx.new_page()
        page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
        page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" and not is_cdn_image_noise(m.text) else None)
        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".hero-slide", timeout=15000)
        page.wait_for_timeout(600)
        fb0 = page.evaluate("() => ({ badges: document.querySelectorAll('.rise-badge').length, cards: document.querySelectorAll('.card').length })")
        check("폴백: rd 없는 피드에서도 급상승 배지는 숨고 그리드는 60개 그대로", fb0["badges"] == 0 and fb0["cards"] == 60, json.dumps(fb0))
        page.click('#sortSeg .seg-btn[data-sort="rising"]')
        page.wait_for_timeout(650)
        fb = page.evaluate("""() => ({
          guide: document.querySelector('#guideLine').textContent,
          badge: document.querySelector('.hero-slide .hero-badge')?.textContent,
          kicker: document.querySelector('.hero-slide .hero-kicker')?.textContent,
          slideOpen: document.querySelector('.hero-slide .hero-link')?.dataset.open,
          first: document.querySelector('.card')?.dataset.id,
          sub: document.querySelector('.feed-sub').textContent,
          cards: document.querySelectorAll('.card').length,
          empty: !!document.querySelector('.empty'),
        })""")
        fb_order = sorted(PRODUCTS, key=lambda x: (-round((x["cross"] - 1) * 0.5 + x["pct"] * 0.5, 9), -x["score"], x["id"]))
        check("폴백: 급상승 가이드가 대체 기준 안내 · 목록은 비지 않고 오류 없음", fb["guide"] == GUIDE_RISING_FALLBACK and fb["sub"] == f"{TOTAL:,}개" and fb["cards"] == 60 and not fb["empty"], f"{fb['guide']} / {fb['sub']}")
        check("폴백: 1위 = 교차 인기·상위권 기준 1위 · 히어로 '급상승 1위'", fb["slideOpen"] == fb_order[0]["id"] and fb["badge"] == "급상승 1위" and fb["kicker"] == "여러 몰 동시 인기 · 상위권 상품", f"{fb_order[0]['name'][:26]} / {fb['badge']}")
        check("폴백: 그리드 첫 카드 = 기준 2위 · 순위칩은 2부터", fb["first"] == fb_order[1]["id"], fb_order[1]["name"][:26])
        ctx.close()
        b.close()

        # ═════════ 8) v1.3.1 — 21곳 확장 검증 (신규 7곳) ═════════
        print("\n[8] v1.3.1 — 21곳 확장 · 신규 7곳 + v1.4.0 지그재그(22곳)")
        new_ids = ["eql", "gsshop", "shinsegae", "nbkorea", "kolonmall", "folderstyle", "auction"]
        new_names = {"eql": "EQL", "gsshop": "GS샵", "shinsegae": "신세계라이브쇼핑", "nbkorea": "뉴발란스",
                     "kolonmall": "코오롱몰", "folderstyle": "폴더", "auction": "옥션"}
        feed_sites = {s["id"]: s for s in SITES}
        check(f"피드: 사이트 {N_SITES}곳 · 신규 7곳 + 지그재그 포함 · 정상 {FEED['totals']['sitesOk']}/{N_SITES}",
              N_SITES == 22 and FEED["totals"]["sitesTotal"] == N_SITES and FEED["totals"]["sitesOk"] == N_SITES
              and all(i in feed_sites for i in new_ids + ["zigzag"])
              and feed_sites["zigzag"]["name"] == "지그재그",
              f"{FEED['totals']}")
        new_products = [x for x in PRODUCTS if x["site"] in new_ids]
        check("피드: 신규 7곳 상품이 목록에 편입 · 몰당 ≤100건(경량 유지)",
              len(new_products) >= 300 and all(feed_sites[i]["count"] <= 100 for i in new_ids),
              f"{len(new_products)}건 / " + ", ".join(f"{i}:{feed_sites[i]['count']}" for i in new_ids))
        auction_products = [x for x in PRODUCTS if x["site"] == "auction"]
        check("피드: 옥션 EUC-KR 한글 정상 디코드 (한글 상품명 · 깨짐 문자 0)",
              bool(auction_products) and all(
                  any("가" <= ch <= "힣" for ch in x["name"]) and "\ufffd" not in x["name"] and "Ã" not in x["name"]
                  for x in auction_products) and any("호텔" in x["name"] or "감귤" in x["name"] for x in auction_products),
              auction_products[0]["name"][:40] if auction_products else "none")
        folder_products = [x for x in PRODUCTS if x["site"] == "folderstyle"]
        check("피드: 폴더(신발 랭킹) 상품이 '신발'로 분류", len(folder_products) > 0 and all(x["cat"] == "shoes" for x in folder_products),
              f"{len(folder_products)}건")

        b = p.chromium.launch()
        ctx, page = new_page(b, 390, 844, "light", True, 2)
        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".hero-slide", timeout=15000)
        wait_images(page)
        v131 = page.evaluate("""() => ({
          stats: document.querySelector('#statLine').textContent,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          title: document.title,
          desc: document.querySelector('meta[name="description"]')?.content || '',
        })""")
        check(f"390: 상태줄·제목에 {N_SITES}곳 표시 · 가로 넘침 없음",
              f"{N_SITES}곳" in v131["stats"] and f"{N_SITES}곳" in v131["title"] and f"{N_SITES}곳" in v131["desc"] and v131["overflow"] <= 0,
              f"{v131['stats']} / {v131['title'][:40]}")
        page.click('#mallSheetBtn')
        page.wait_for_selector('#mallSheet:not([hidden])')
        page.wait_for_timeout(350)
        sheet = page.evaluate("""() => ({
          btns: document.querySelectorAll('#mallGrid .mall-btn').length,
          names: [...document.querySelectorAll('#mallGrid .mall-btn-name')].map(x => x.textContent),
        })""")
        check(f"쇼핑몰 시트: {N_SITES}곳 + 전체 = {N_SITES + 1}개 · 신규 7곳 이름이 모두 보인다 · 마지막은 지그재그",
              sheet["btns"] == N_SITES + 1 and all(sheet["names"][k] == new_names[i] for k, i in zip(range(15, 22), new_ids))
              and sheet["names"][-1] == "지그재그",
              f"{sheet['btns']}개 / {sheet['names'][14:23]}")
        # 시트를 맨 아래로 스크롤해 신규 7곳이 보이게 한 뒤 대표 스크린샷
        page.evaluate("() => { const s = document.querySelector('#mallSheet .sheet'); s.scrollTop = s.scrollHeight; }")
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v131_21malls_390.png"))

        # 옥션 필터 → 한글 상품명이 깨지지 않고 그려진다
        page.click('#mallGrid .mall-btn[data-mall="auction"]')
        page.wait_for_timeout(200)
        page.click('#mallApplyBtn')
        page.wait_for_timeout(500)
        au = page.evaluate("""() => ({
          title: document.querySelector('.feed-title').textContent.trim(),
          sub: document.querySelector('.feed-sub').textContent,
          cards: [...document.querySelectorAll('.card')].slice(0, 6).map(c => ({ id: c.dataset.id, name: c.querySelector('.card-name')?.textContent, mall: c.querySelector('.card-mall')?.textContent })),
        })""")
        exp_auction = [x for x in PRODUCTS if x["site"] == "auction"]
        check("옥션 필터: '옥션 랭킹' · 개수 일치 · 카드 전부 옥션 · 한글 정상",
              "옥션" in au["title"] and au["sub"] == f"{len(exp_auction)}개" and len(au["cards"]) > 0
              and all(c["mall"] == "옥션" and any("가" <= ch <= "힣" for ch in c["name"]) and "\ufffd" not in c["name"] for c in au["cards"]),
              f"{au['title']} / {au['sub']} / {au['cards'][0]['name'][:30] if au['cards'] else ''}")
        page.wait_for_timeout(1200)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v131_auction_390.png"))
        # 필터 초기화
        page.click('#mallSheetBtn')
        page.wait_for_timeout(250)
        page.click('#mallResetBtn')
        page.click('#mallApplyBtn')
        page.wait_for_timeout(350)
        reset31 = page.evaluate("() => document.querySelector('.feed-sub').textContent")
        check(f"{N_SITES}곳 필터 초기화 → 전체 복귀", reset31 == f"{TOTAL:,}개", reset31)
        ctx.close()
        b.close()

    httpd.shutdown()

    print("\n==============================")
    ok = sum(1 for r in RESULTS if r[0])
    print(f"검증 {ok}/{len(RESULTS)} 통과 · pageerror {len(PAGE_ERRORS)} · console error {len(CONSOLE_ERRORS)} · 외부 이미지 CDN 끊김(무시) {len(CDN_IMAGE_NOISE)}")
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
