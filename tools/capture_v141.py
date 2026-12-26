#!/usr/bin/env python3
"""오늘의쇼핑 v1.4.1 검증 + 스크린샷 (교차 프로모 필 · OG 메타 · 딥링크 ?cat=·?sort=).

검증 항목:
  1) OpenGraph · Twitter 카드 메타 12개 (og:image·og:url 절대 HTTPS · 로컬 icon-512.png 200)
  2) 교차 프로모 필(오늘의탑 인기글 →) — 390px에서 보임 · 부제 숨김 · 링크/속성/위치 · 가로 넘침 0
  3) 저장함·설정 탭에서는 필 숨김 · 랭킹 탭에서 다시 보임
  4) 네이티브 앱(html.os-app)에서는 CSS로 숨김
  5) 데스크톱 1280px — 부제 보임 · 피드 내용과 왼쪽 정렬 · 가로 넘침 0
  6) 딥링크 ?cat= · ?sort= · #cat=·#sort= (초기 로드 · 유효하지 않은 값 무시 · 세션 품목보다 우선 · localStorage 정렬 설정 보존)
  7) 콘솔·페이지 에러 0

실행: LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v141.py
출력: downloads/oneulshopping_v141_cross_390.png · oneulshopping_v141_cross_1280.png · oneulshopping_v141_deeplink_390.png
"""
import functools
import http.server
import json
import os
import re
import socketserver
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8815
BASE = f"http://127.0.0.1:{PORT}/index.html"

FEED = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
COLS = FEED["cols"]
SITES = FEED["sites"]
PRODUCTS = []
for r in FEED["products"]:
    o = dict(zip(COLS, r))
    s = SITES[o["site"]] if isinstance(o["site"], int) else None
    sid = s["id"] if s else str(o["site"])
    PRODUCTS.append({
        "id": f"{sid}:{o['id']}", "site": sid, "name": o["name"], "cat": o.get("cat") or "other",
        "disc": o.get("disc") or 0, "score": o.get("score") or 0, "bundle": bool(o.get("bundle")),
    })
CAT_COUNTS = {}
for p in PRODUCTS:
    CAT_COUNTS[p["cat"]] = CAT_COUNTS.get(p["cat"], 0) + 1
CAT_LABEL = {"padding": "패딩", "outer": "아우터", "knit": "니트", "longsleeve": "긴팔", "pants": "바지", "shoes": "신발", "other": "기타", "beauty": "뷰티", "living": "리빙", "food": "식품"}
BEAUTY_IDS = {p["id"] for p in PRODUCTS if p["cat"] == "beauty"}
SHOES_IDS = {p["id"] for p in PRODUCTS if p["cat"] == "shoes"}
KNIT_IDS = {p["id"] for p in PRODUCTS if p["cat"] == "knit"}
PANTS_IDS = {p["id"] for p in PRODUCTS if p["cat"] == "pants"}
TOP_DISCOUNT_BEAUTY = sorted([p for p in PRODUCTS if p["cat"] == "beauty"], key=lambda p: (1 if p["bundle"] else 0, -(p["disc"] or 0), -(p["score"] or 0), p["id"]))[0]
APP_SRC = open(os.path.join(ROOT, "js", "app.js"), encoding="utf-8").read()
VERSION = re.search(r"APP_VERSION\s*=\s*'([^']+)'", APP_SRC).group(1)
GUIDE_DISCOUNT = re.search(r"discount: '([^']+)'", APP_SRC).group(1)
GUIDE_SCORE = re.search(r"score: '([^']+)'", APP_SRC).group(1)

RESULTS = []
PAGE_ERRORS = []
CONSOLE_ERRORS = []
CDN_IMAGE_NOISE = []


def is_cdn_image_noise(text):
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
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def new_page(browser, w, h, scheme="light", mobile=False, scale=1, init_js=None):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=scale, color_scheme=scheme, locale="ko-KR", is_mobile=mobile, has_touch=mobile)
    if init_js:
        ctx.add_init_script(init_js)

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


def wait_feed(page):
    page.wait_for_selector(".hero-slide", timeout=15000)
    page.wait_for_timeout(450)


STATE_JS = """() => {
  const q = (s) => document.querySelector(s);
  const wrap = q('#crossWrap');
  const a = q('#crossRibbon');
  const wr = wrap ? wrap.getBoundingClientRect() : null;
  const ar = a ? a.getBoundingClientRect() : null;
  const hd = q('#header').getBoundingClientRect();
  const sub = q('.cross-ribbon-sub');
  const chips = [...document.querySelectorAll('#catChips .chip')].map((c) => ({ cat: c.dataset.cat, on: c.classList.contains('is-on') }));
  return {
    cross: wrap ? {
      hidden: wrap.hidden,
      display: getComputedStyle(wrap).display,
      inHeader: !!wrap.closest('.header'),
      wrapTop: Math.round(wr.top), wrapLeft: Math.round(wr.left), wrapRight: Math.round(wr.right), wrapW: Math.round(wr.width),
      aLeft: Math.round(ar.left), aW: Math.round(ar.width), aH: Math.round(ar.height), aTop: Math.round(ar.top), aBottom: Math.round(ar.bottom),
      headerBottom: Math.round(hd.bottom),
      href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel'),
      text: a.textContent.replace(/\\s+/g, ' ').trim(),
      subShown: sub ? getComputedStyle(sub).display !== 'none' : null,
    } : null,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    allOn: q('#allChip').classList.contains('is-on'),
    chips,
    sortOn: [...document.querySelectorAll('#sortSeg .seg-btn.is-on')].map((b) => b.dataset.sort),
    guide: q('#guideLine').textContent,
    title: q('.feed-title') ? q('.feed-title').textContent.trim() : '',
    sub: q('.feed-sub') ? q('.feed-sub').textContent.trim() : '',
    cardIds: [...document.querySelectorAll('.card')].map((c) => c.dataset.id),
    heroFirst: (q('.hero-slide .hero-link') || {}).dataset ? q('.hero-slide .hero-link').dataset.open : null,
    feedLeft: Math.round(q('.feed-head').getBoundingClientRect().left),
    scrollY: Math.round(window.scrollY || 0),
    appVersion: (q('.foot-note') || {}).textContent || '',
  };
}"""


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    httpd = serve()

    with sync_playwright() as p:
        b = p.chromium.launch()

        # ═════════ 1) OG · Twitter 메타 ═════════
        print("\n[1] OpenGraph · Twitter 카드 메타")
        ctx, page = new_page(b, 390, 844, "light", True, 2)
        page.goto(BASE + "?v=141", wait_until="networkidle")
        wait_feed(page)
        meta = page.evaluate("""() => {
          const out = {};
          for (const m of document.querySelectorAll('meta[property], meta[name]')) {
            const k = m.getAttribute('property') || m.getAttribute('name');
            if (/^(og:|twitter:)/.test(k)) out[k] = m.getAttribute('content');
          }
          const img = new Image();
          return new Promise((res) => { out.__title = document.title; res(out); });
        }""")
        need = ["og:type", "og:title", "og:description", "og:url", "og:image", "og:image:width", "og:image:height", "og:image:alt", "twitter:card", "twitter:title", "twitter:description", "twitter:image"]
        missing = [k for k in need if not meta.get(k)]
        check("OG·Twitter 메타 12개 모두 존재", not missing, f"missing={missing}")
        check("og:image·og:url·twitter:image 절대 HTTPS + 배포 도메인",
              meta.get("og:image") == "https://oneulshopping-app.vercel.app/icons/icon-512.png"
              and meta.get("twitter:image") == meta.get("og:image")
              and meta.get("og:url") == "https://oneulshopping-app.vercel.app/"
              and meta.get("og:title") == meta.get("__title") and meta.get("og:title") == meta.get("twitter:title")
              and meta.get("og:description") == meta.get("twitter:description")
              and len(meta.get("og:description", "")) >= 40 and len(meta.get("og:description", "")) <= 220,
              f"{meta.get('og:title')} / desc {len(meta.get('og:description',''))}자 / card={meta.get('twitter:card')}")
        # 로컬 서버에서 OG 이미지 파일이 실제로 200 인지 (배포본은 같은 경로가 이미 HTTP 200 확인됨)
        r = page.request.get(f"http://127.0.0.1:{PORT}/icons/icon-512.png")
        body = r.body()
        check("og:image 경로(/icons/icon-512.png) 200 · image/png · 512×512", r.status == 200 and r.headers.get("content-type", "").startswith("image/png") and body[:8] == b"\x89PNG\r\n\x1a\n" and body[16:24] == bytes([0, 0, 2, 0, 0, 0, 2, 0]),
              f"status={r.status} type={r.headers.get('content-type')} bytes={len(body)}")

        # ═════════ 2) 390px 교차 프로모 필 ═════════
        print("\n[2] 모바일 390px — 교차 프로모 필")
        s = page.evaluate(STATE_JS)
        c = s["cross"]
        check("필 존재 · 링크 https://oneultop.vercel.app/?utm_source=oneulshopping&utm_medium=cross_ribbon · target=_blank · rel=noopener",
              c and c["href"] == "https://oneultop.vercel.app/?utm_source=oneulshopping&utm_medium=cross_ribbon" and c["target"] == "_blank" and "noopener" in (c["rel"] or ""),
              f"{c['href'] if c else None}")
        check("390: 필이 보이고(부제 숨김) · 헤더 밖(스크롤과 함께 올라감) · 헤더 아래 · 높이 34px · 화면 안 · 가로 넘침 0",
              c and not c["hidden"] and c["display"] == "flex" and not c["inHeader"] and c["subShown"] is False
              and c["aTop"] >= c["headerBottom"] - 1 and 30 <= c["aH"] <= 36 and c["aLeft"] >= 0 and c["wrapRight"] <= 390 and s["overflow"] <= 0,
              f"text='{c['text'] if c else ''}' a={c['aW']}x{c['aH']} top={c['aTop']} hdBot={c['headerBottom']} over={s['overflow']}")
        check("390: 필 문구에 🔥 오늘의탑 인기글 → 포함", c and "오늘의탑 인기글" in c["text"] and "🔥" in c["text"] and "→" in c["text"], c["text"] if c else "")
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v141_cross_390.png"))

        # ═════════ 3) 다른 탭에서는 숨김 ═════════
        print("\n[3] 탭 전환 — 랭킹 탭에서만 표시")
        page.click('#tabbar .tab[data-tab="saved"]')
        page.wait_for_timeout(350)
        hidden_saved = page.evaluate("() => ({ hidden: document.querySelector('#crossWrap').hidden, disp: getComputedStyle(document.querySelector('#crossWrap')).display })")
        page.click('#tabbar .tab[data-tab="rank"]')
        page.wait_for_timeout(350)
        back_rank = page.evaluate("() => ({ hidden: document.querySelector('#crossWrap').hidden, disp: getComputedStyle(document.querySelector('#crossWrap')).display })")
        check("저장함 탭: 필 숨김 · 랭킹 탭 복귀: 다시 표시", hidden_saved["hidden"] and hidden_saved["disp"] == "none" and not back_rank["hidden"] and back_rank["disp"] == "flex",
              f"{hidden_saved} → {back_rank}")

        # ═════════ 4) 네이티브 앱(os-app) 숨김 ═════════
        print("\n[4] 네이티브 앱(html.os-app) 숨김")
        page.evaluate("() => document.documentElement.classList.add('os-app')")
        os_disp = page.evaluate("() => getComputedStyle(document.querySelector('#crossWrap')).display")
        page.evaluate("() => document.documentElement.classList.remove('os-app')")
        os_disp2 = page.evaluate("() => getComputedStyle(document.querySelector('#crossWrap')).display")
        check("html.os-app 이면 display none · 해제하면 flex", os_disp == "none" and os_disp2 == "flex", f"{os_disp} → {os_disp2}")
        ctx.close()

        # ═════════ 5) 데스크톱 1280px ═════════
        print("\n[5] 데스크톱 1280px")
        ctx, page = new_page(b, 1280, 900, "light", False, 1)
        page.goto(BASE + "?v=141", wait_until="networkidle")
        wait_feed(page)
        s = page.evaluate(STATE_JS)
        c = s["cross"]
        check("1280: 필 보임 · 부제 보임 · 필 왼쪽 = 피드 내용 왼쪽 · 가로 넘침 0",
              c and not c["hidden"] and c["subShown"] is True and abs(c["aLeft"] - s["feedLeft"]) <= 1 and s["overflow"] <= 0,
              f"aLeft={c['aLeft']} feedLeft={s['feedLeft']} aW={c['aW']} over={s['overflow']} text='{c['text']}'")
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v141_cross_1280.png"))
        ctx.close()

        # ═════════ 6) 딥링크 ?cat= · ?sort= ═════════
        print("\n[6] 딥링크 — ?cat= · ?sort= · #cat=")
        ctx, page = new_page(b, 390, 844, "light", True, 2)
        page.goto(BASE + "?cat=beauty&sort=discount", wait_until="networkidle")
        wait_feed(page)
        s = page.evaluate(STATE_JS)
        on_chips = [x["cat"] for x in s["chips"] if x["on"]]
        check("?cat=beauty&sort=discount → 뷰티 칩 선택 · 제목 '뷰티' · 개수 일치 · 카드 전부 뷰티",
              on_chips == ["beauty"] and not s["allOn"] and "뷰티" in s["title"] and s["sub"] == f"{CAT_COUNTS['beauty']:,}개"
              and len(s["cardIds"]) > 0 and all(i in BEAUTY_IDS for i in s["cardIds"]),
              f"chips={on_chips} title='{s['title']}' sub={s['sub']} / {CAT_COUNTS['beauty']} cards={len(s['cardIds'])}")
        check("?sort=discount → 할인순 세그 활성 · 안내 문구 할인순 · 히어로 1위 = 할인순 1위 · 그리드 1번 카드는 2위(중복 제거)",
              s["sortOn"] == ["discount"] and s["guide"] == GUIDE_DISCOUNT and s["heroFirst"] == TOP_DISCOUNT_BEAUTY["id"] and s["cardIds"][0] != TOP_DISCOUNT_BEAUTY["id"],
              f"sort={s['sortOn']} guide='{s['guide']}' hero={s['heroFirst']} exp={TOP_DISCOUNT_BEAUTY['id']} ({TOP_DISCOUNT_BEAUTY['name'][:24]})")
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v141_deeplink_390.png"))
        ctx.close()

        def dl(q, expect_fn, name):
            ctx2, pg = new_page(b, 390, 844, "light", True, 1)
            pg.goto(BASE + q, wait_until="networkidle")
            wait_feed(pg)
            st = pg.evaluate(STATE_JS)
            ok, detail = expect_fn(st)
            check(name, ok, detail)
            ctx2.close()

        dl("?cat=shoes",
           lambda st: ([x["cat"] for x in st["chips"] if x["on"]] == ["shoes"] and "신발" in st["title"] and st["sub"] == f"{CAT_COUNTS['shoes']:,}개" and all(i in SHOES_IDS for i in st["cardIds"]) and st["sortOn"] == ["score"],
                       f"title='{st['title']}' sub={st['sub']} sort={st['sortOn']}"),
           "?cat=shoes → 신발 품목 · 정렬은 기본 종합")
        dl("?cat=fashion",
           lambda st: (st["allOn"] and [x["cat"] for x in st["chips"]] == ["padding", "outer", "knit", "longsleeve", "pants", "shoes"] and st["title"].startswith("전체"),
                       f"chips={[x['cat'] for x in st['chips']]} title='{st['title']}'"),
           "?cat=fashion(대분류) → 전체 품목 + 패션 중분류 6칩")
        dl("#cat=knit&sort=rising",
           lambda st: ([x["cat"] for x in st["chips"] if x["on"]] == ["knit"] and "니트" in st["title"] and st["sortOn"] == ["rising"] and ("대비" in st["guide"] or "이전 수집" in st["guide"]) and all(i in KNIT_IDS for i in st["cardIds"]),
                       f"title='{st['title']}' sort={st['sortOn']} guide='{st['guide']}'"),
           "#cat=knit&sort=rising(해시) → 니트 품목 · 급상승 정렬")
        dl("?cat=nope&sort=weird",
           lambda st: (st["allOn"] and st["sortOn"] == ["score"] and st["guide"] == GUIDE_SCORE and st["sub"] == f"{len(PRODUCTS):,}개",
                       f"sort={st['sortOn']} sub={st['sub']}"),
           "?cat=nope&sort=weird(잘못된 값) → 전체 · 종합으로 안전 폴백")
        dl("?sort=popular",
           lambda st: (st["sortOn"] == ["popular"] and st["allOn"] and "인기" in st["guide"] and st["sub"] == f"{len(PRODUCTS):,}개",
                       f"sort={st['sortOn']} guide='{st['guide']}'"),
           "?sort=popular(품목 없이) → 인기순 · 전체")

        # 세션 품목보다 링크 우선
        seed = "try { sessionStorage.setItem('osho.sess.v1', JSON.stringify({ cat: 'pants', major: 'fashion', scrollY: 600, tray: [] })); } catch (e) {}"
        ctx2, pg = new_page(b, 390, 844, "light", True, 1, init_js=seed)
        pg.goto(BASE + "?cat=beauty", wait_until="networkidle")
        wait_feed(pg)
        st = pg.evaluate(STATE_JS)
        check("세션 품목(바지·스크롤 600) 있음 + ?cat=beauty → 링크 우선(뷰티) · 맨 위부터",
              [x["cat"] for x in st["chips"] if x["on"]] == ["beauty"] and "뷰티" in st["title"] and st["scrollY"] < 60,
              f"title='{st['title']}' scrollY={st['scrollY']}")
        ctx2.close()

        ctx2, pg = new_page(b, 390, 844, "light", True, 1, init_js=seed)
        pg.goto(BASE + "?sort=discount", wait_until="networkidle")
        wait_feed(pg)
        st = pg.evaluate(STATE_JS)
        check("세션 품목(바지) + ?sort=discount(품목 없음) → 세션 품목 유지(바지) · 할인순 적용",
              [x["cat"] for x in st["chips"] if x["on"]] == ["pants"] and "바지" in st["title"] and st["sortOn"] == ["discount"] and all(i in PANTS_IDS for i in st["cardIds"]),
              f"title='{st['title']}' sort={st['sortOn']} scrollY={st['scrollY']}")
        ctx2.close()

        # localStorage 정렬 설정은 링크가 덮어쓰지 않는다
        ctx2, pg = new_page(b, 390, 844, "light", True, 1)
        pg.goto(BASE, wait_until="networkidle")
        wait_feed(pg)
        pg.evaluate("() => localStorage.setItem('osho.sort.v1', JSON.stringify('rising'))")
        pg.goto(BASE + "?sort=discount", wait_until="networkidle")
        wait_feed(pg)
        st1 = pg.evaluate(STATE_JS)
        ls_after = pg.evaluate("() => localStorage.getItem('osho.sort.v1')")
        pg.goto(BASE, wait_until="networkidle")
        wait_feed(pg)
        st2 = pg.evaluate(STATE_JS)
        check("?sort=discount 링크는 localStorage 정렬 설정(rising)을 덮어쓰지 않음 · 저장된 설정 복원 유지",
              st1["sortOn"] == ["discount"] and ls_after == json.dumps("rising") and st2["sortOn"] == ["rising"],
              f"link={st1['sortOn']} ls={ls_after} saved={st2['sortOn']}")
        ctx2.close()

        # 버전 표기
        ctx2, pg = new_page(b, 390, 844, "light", True, 1)
        pg.goto(BASE, wait_until="networkidle")
        wait_feed(pg)
        pg.click('#tabbar .tab[data-tab="settings"]')
        pg.wait_for_timeout(350)
        foot = pg.evaluate("() => (document.querySelector('.foot-note') || {}).textContent || ''")
        check(f"설정 푸터 버전 표기 v{VERSION}", foot.startswith(f"오늘의쇼핑 v{VERSION}"), foot[:40])
        ctx2.close()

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
