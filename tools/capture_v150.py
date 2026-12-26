#!/usr/bin/env python3
"""오늘의쇼핑 v1.5.0 검증 + 스크린샷 (2단 카테고리 · 브랜드 필터 · 딥링크 ?brand=).

- 라이브 feed 브랜치(app/data/feed.json)를 실제로 받아, 배포본(oneulshopping-app.vercel.app)과 같은 조건으로
  브라우저를 띄워 검증한다(host-resolver 로 127.0.0.1 서버를 가리키고 GitHub raw 요청만 라이브 피드로 응답).
- 검증 항목:
  1) 라이브 feed 브랜치 로드 · 22/22곳 정상 · 최신 피드가 main 보다 새로워 feed 브랜치를 고른다
  2) 대분류 7개 → 소분류 확장(건수 >= 3 · 빈 칸 0 · 합계 = 대분류 건수) · 아우터 세부유형 8개
  3) 브랜드 칩 필터(다중 선택 · 해제 · 카테고리 연동 · 전체 초기화) · 브랜드 검색 시트(전체 브랜드 · 검색 · 노스페이스/나이키/8 seconds · 초기화)
  4) 2열 카테고리 시트(왼쪽 대분류 / 오른쪽 소분류 + 건수) · 시트에서 선택
  5) 딥링크 ?cat=outer&brand=… · ?cat=padding&brand=a,b · ?cat=beauty&sort=discount · ?brand= · #cat=knit&brand=
  6) 회귀: 히어로 3장 · 3:4 그리드 60 · skipFirst · 정렬 4단 · 화제/N곳 · 롱프레스 트레이 · 교차 프로모 필 · 설정(22/22곳) · 다크
  7) 390px 가로 넘침 0 · pageerror 0 · console error 0

실행: LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v150.py
출력: downloads/oneulshopping_v150_main_390.png · _sub_390.png · _catsheet_390.png · _brandsheet_390.png
"""
import collections
import functools
import http.server
import json
import os
import re
import socketserver
import threading
import time
import urllib.parse
import urllib.request

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8816
HOST = "oneulshopping-app.vercel.app"
BASE = f"http://{HOST}:{PORT}/index.html"

FEED_URL_FEED = "https://raw.githubusercontent.com/seongjoocho/oneulshopping/feed/app/data/feed.json"
FEED_URL_MAIN = "https://raw.githubusercontent.com/seongjoocho/oneulshopping/main/app/data/feed.json"

MAIN_FEED = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
MAIN_BODY = json.dumps(MAIN_FEED, ensure_ascii=False)

live_source = "remote"
try:
    req = urllib.request.Request(f"{FEED_URL_FEED}?v={int(time.time())}", headers={"User-Agent": "oneulshopping-qa"})
    with urllib.request.urlopen(req, timeout=25) as r:
        LIVE_FEED = json.loads(r.read().decode("utf-8"))
except Exception as e:  # 네트워크가 막히면 로컬 폴백으로라도 검증
    live_source = f"local-fallback ({e})"
    LIVE_FEED = MAIN_FEED
LIVE_BODY = json.dumps(LIVE_FEED, ensure_ascii=False)


def parse_feed(d):
    cols, sites = d["cols"], d["sites"]
    out = []
    for r in d["products"]:
        o = dict(zip(cols, r))
        s = sites[o["site"]] if isinstance(o["site"], int) else None
        sid = s["id"] if s else str(o["site"])
        out.append({
            "id": f"{sid}:{o['id']}", "site": sid, "brand": (o.get("brand") or "").strip(),
            "name": o.get("name") or "", "price": o.get("price") or 0, "orig": o.get("orig") or 0,
            "disc": o.get("disc") or 0, "cat": o.get("cat") or "other", "cross": o.get("cross") or 1,
            "score": o.get("score") or 0, "pct": o.get("pct") or 0, "hot": bool(o.get("hot")),
            "bundle": bool(o.get("bundle")), "url": o.get("url") or "",
        })
    return out


PRODUCTS = parse_feed(LIVE_FEED)
TOTAL = len(PRODUCTS)
SITES = LIVE_FEED["sites"]
SITE_NAMES = {s["id"]: s["name"] for s in SITES}
CAT_COUNTS = collections.Counter(p["cat"] for p in PRODUCTS)
OUTER_IDS = {p["id"] for p in PRODUCTS if p["cat"] in ("outer", "padding")}
BRAND_COUNTS = collections.Counter(p["brand"] for p in PRODUCTS if p["brand"])
BRAND_KEY = {b: re.sub(r"\s+", " ", b).strip().lower() for b in BRAND_COUNTS}
KEY_NAME = {v: k for k, v in BRAND_KEY.items()}
HOT_COUNT = sum(1 for p in PRODUCTS if p["hot"])
CROSS_COUNT = sum(1 for p in PRODUCTS if p["cross"] >= 2)
APP_SRC = open(os.path.join(ROOT, "js", "app.js"), encoding="utf-8").read()
VERSION = re.search(r"APP_VERSION\s*=\s*'([^']+)'", APP_SRC).group(1)
BRAND_NOTE = "브랜드 미표기 상품(폴더 등)은 필터에서 제외돼요"

MACRO_LABELS = ["전체", "의류", "슈즈", "가방·모자·잡화", "뷰티", "라이프·푸드", "기타"]
SUB_EXPECT = {
    "apparel": ["아우터", "니트", "상의", "바지", "스커트", "원피스", "홈웨어", "언더웨어"],
    "shoes": ["스니커즈", "부츠", "슬리퍼·샌들", "로퍼·구두", "기타"],
    "acc": ["가방", "모자", "액세서리"],
    "beauty": ["스킨케어", "메이크업", "클렌징", "프래그런스", "헤어·바디"],
    "life": ["리빙", "식품"],
}
TYPE_LABELS = ["패딩", "코트", "자켓", "점퍼", "플리스", "무스탕", "바람막이", "베스트"]
TYPE_CAT = {"패딩": "padding"}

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


def new_page(browser, w=390, h=844, scheme="light", mobile=True, scale=2, init_js=None):
    ctx = browser.new_context(
        viewport={"width": w, "height": h}, device_scale_factor=scale, color_scheme=scheme,
        locale="ko-KR", is_mobile=mobile, has_touch=mobile,
    )
    if init_js:
        ctx.add_init_script(init_js)

    def _route(route):
        r = route.request
        url = r.url
        if "raw.githubusercontent.com/seongjoocho/oneulshopping/feed/app/data/feed.json" in url:
            route.fulfill(status=200, content_type="application/json; charset=utf-8", body=LIVE_BODY)
            return
        if "raw.githubusercontent.com/seongjoocho/oneulshopping/main/app/data/feed.json" in url:
            route.fulfill(status=200, content_type="application/json; charset=utf-8", body=MAIN_BODY)
            return
        if r.resource_type == "document" and not url.startswith(f"http://{HOST}:{PORT}"):
            route.fulfill(status=200, content_type="text/html; charset=utf-8", body="<!doctype html><h1>external</h1>")
            return
        route.continue_()

    ctx.route("**/*", _route)
    page = ctx.new_page()
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" and not is_cdn_image_noise(m.text) else None)
    return ctx, page


WAIT_IMGS_JS = """() => new Promise((res) => {
  const imgs = [...document.querySelectorAll('.thumb img')].filter((i) => {
    const r = i.getBoundingClientRect();
    return r.top < innerHeight + 900 && r.bottom > -300 && r.width > 0;
  });
  const pending = () => imgs.filter((i) => !i.complete).length;
  if (!pending()) return res(true);
  const t0 = Date.now();
  const iv = setInterval(() => {
    if (pending() === 0 || Date.now() - t0 > 6000) { clearInterval(iv); res(pending() === 0); }
  }, 120);
})"""


def wait_images(page):
    try:
        page.evaluate(WAIT_IMGS_JS)
    except Exception:
        pass
    page.wait_for_timeout(200)


def wait_feed(page):
    page.wait_for_selector(".hero-slide", timeout=15000)
    page.wait_for_timeout(450)


def num(text):
    m = re.search(r"[\d,]+", text or "")
    return int(m.group(0).replace(",", "")) if m else -1


def feed_sub(page):
    return num(page.evaluate("() => document.querySelector('.feed-sub')?.textContent || ''"))


def overflow(page):
    return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")


def brand_chips(page):
    return page.evaluate("""() => [...document.querySelectorAll('#brandChips .brand-chip')].map((b) => ({
      key: b.dataset.brandKey, name: b.textContent.trim(), on: b.classList.contains('is-on') }))""")


def sub_chips(page):
    return page.evaluate("""() => [...document.querySelectorAll('#subChips .subchip')].map((b) => ({
      sub: b.dataset.sub || '', type: b.dataset.type || '', back: b.hasAttribute('data-sub-back'),
      text: b.textContent.replace(/\\s+/g, ' ').trim(), count: null, on: b.classList.contains('is-on'),
      label: b.querySelector('.cnt') ? b.textContent.replace(b.querySelector('.cnt').textContent, '').trim() : b.textContent.trim(),
      n: b.querySelector('.cnt') ? parseInt(b.querySelector('.cnt').textContent.replace(/[^0-9]/g, ''), 10) : null }))""")


def expected_brand_chips(products, min_n=5, top=40):
    c = collections.Counter(p["brand"] for p in products if p["brand"])
    keys = [(BRAND_KEY[b], n) for b, n in c.items() if n >= min_n]
    keys.sort(key=lambda x: (-x[1], x[0]))
    return keys[:top]


def long_press_card(page, pid, hold_ms=430):
    page.evaluate("(id) => document.querySelector(`.card[data-id=\"${id}\"]`)?.scrollIntoView({ block: 'center' })", pid)
    page.wait_for_timeout(350)
    xy = page.evaluate("""(id) => { const r = document.querySelector(`.card[data-id="${id}"] .card-media`).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }""", pid)
    page.mouse.move(xy["x"], xy["y"])
    page.mouse.down()
    page.wait_for_timeout(hold_ms)
    page.mouse.up()
    page.wait_for_timeout(450)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    print(f"LIVE feed: {live_source} · generatedAt={LIVE_FEED.get('generatedAt')} · "
          f"{TOTAL}건 · totals={LIVE_FEED.get('totals')} · 브랜드 {len(BRAND_COUNTS)}개")
    httpd = serve()

    with sync_playwright() as p:
        b = p.chromium.launch(args=[f"--host-resolver-rules=MAP {HOST} 127.0.0.1"])

        # ═════════ 1) 라이브 feed 브랜치 로드 · 390 홈 ═════════
        print("\n[1] 라이브 feed 브랜치 로드 · 22/22 · 390 홈")
        ctx, page = new_page(b)
        page.goto(BASE, wait_until="networkidle")
        wait_feed(page)
        wait_images(page)

        t = LIVE_FEED.get("totals") or {}
        check("라이브 피드: 22/22곳 정상(feed 브랜치 · sitesTotal=22 · sitesOk=22 · 사이트 22개)",
              t.get("sitesTotal") == 22 and t.get("sitesOk") == 22 and len(SITES) == 22 and len({s["id"] for s in SITES}) == 22,
              f"{t} / sites={len(SITES)}")
        check("라이브 피드: feed 브랜치가 main 보다 최신(generatedAt)", (LIVE_FEED.get("generatedAtMs") or 0) >= (MAIN_FEED.get("generatedAtMs") or 0),
              f"{LIVE_FEED.get('generatedAt')} >= {MAIN_FEED.get('generatedAt')}")

        info = page.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          const chips = [...document.querySelectorAll('#macroChips .chip')].map((c) => c.textContent.trim());
          return {
            source: document.documentElement.dataset.feedSource,
            branch: document.documentElement.dataset.feedBranch,
            stats: q('#statLine')?.textContent || '',
            title: q('.feed-title')?.textContent.trim(),
            sub: q('.feed-sub')?.textContent,
            allChip: q('#allChip')?.textContent.trim(), allOn: q('#allChip')?.classList.contains('is-on'),
            macros: chips,
            subHidden: q('#subChipsWrap')?.hidden,
            brandHidden: q('#brandBar')?.hidden,
            brandLead: q('#brandMoreBtn')?.textContent.trim(),
            morePill: q('#brandMorePill')?.textContent.trim(),
            noteHidden: q('#filterNote')?.hidden,
            heroSlides: document.querySelectorAll('.hero-slide').length,
            dots: document.querySelectorAll('.hero-dot').length,
            cards: document.querySelectorAll('.card').length,
            firstRank: q('.card .rank-chip')?.textContent,
            gridHasTop: [...document.querySelectorAll('.card')].some((c) => c.dataset.id === q('.hero-slide .hero-link')?.dataset.open),
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            css: q('link[rel="stylesheet"]')?.getAttribute('href'),
            js: q('script[src*="app.js"]')?.getAttribute('src'),
            fontOk: document.fonts.check('16px Pretendard'),
            sortBtns: [...document.querySelectorAll('#sortSeg .seg-btn')].map((b) => b.dataset.sort + ':' + b.textContent.trim()),
            crossRibbon: (() => { const a = q('#crossRibbon'); return a ? { href: a.getAttribute('href'), hidden: q('#crossWrap').hidden } : null; })(),
            og: { title: q('meta[property="og:title"]')?.content || '', desc: q('meta[property="og:description"]')?.content || '', image: q('meta[property="og:image"]')?.content || '', url: q('meta[property="og:url"]')?.content || '', twitter: q('meta[name="twitter:card"]')?.content || '' },
          };
        }""")
        print("   ", json.dumps({k: info[k] for k in ["source", "branch", "stats", "title", "sub", "macros", "brandHidden", "overflow"]}, ensure_ascii=False)[:520])
        check("라이브 피드: data-feed-source=remote · data-feed-branch=feed", info["source"] == "remote" and info["branch"] == "feed", f"{info['source']} / {info['branch']}")
        check("상태줄: 라이브 건수 · 22곳 표시", f"{TOTAL:,}건" in info["stats"] and "22곳" in info["stats"], info["stats"])
        check("홈: 피드 건수 = 라이브 피드와 일치", info["sub"] == f"{TOTAL:,}개", info["sub"])
        check("버전: v1.5.0 · ?v=150 (CSS · JS)", VERSION == "1.5.0" and "v=150" in (info["css"] or "") and "v=150" in (info["js"] or ""),
              f"{VERSION} · {info['css']} · {info['js']}")
        check("390: 대분류 칩 = 전체(고정) + 의류·슈즈·가방·모자·잡화·뷰티·라이프·푸드·기타",
              info["allChip"] == "전체" and info["allOn"] and info["macros"] == MACRO_LABELS[1:], f"{info['allChip']} | {info['macros']}")
        check("홈: 전체 선택 시 소분류 줄 숨김 · 브랜드 줄 표시", info["subHidden"] is True and info["brandHidden"] is False, f"subHidden={info['subHidden']} brandHidden={info['brandHidden']}")
        check("브랜드 줄: '브랜드 >' 리드 · '더보기' 버튼 · 필터 안내 숨김(초기)", "브랜드" in info["brandLead"] and info["morePill"] == "더보기" and info["noteHidden"] is True, f"{info['brandLead']} / {info['morePill']}")
        check("390: 홈 가로 넘침 0 · Pretendard 로드", info["overflow"] <= 0 and info["fontOk"], f"overflow {info['overflow']}")
        check("회귀: 히어로 3장 · 점 3개 · 그리드 60 · 1위 중복 없음(첫 카드 2위)",
              info["heroSlides"] == 3 and info["dots"] == 3 and info["cards"] == 60 and info["firstRank"] == "2" and info["gridHasTop"] is False,
              f"slides {info['heroSlides']} dots {info['dots']} cards {info['cards']} rank {info['firstRank']}")
        check("회귀: 정렬 4단(종합·인기순·할인순·급상승)", info["sortBtns"] == ["score:종합", "popular:인기순", "discount:할인순", "rising:급상승"], str(info["sortBtns"]))
        check("회귀: 교차 프로모 필(오늘의탑) 표시 · 링크", bool(info["crossRibbon"]) and not info["crossRibbon"]["hidden"] and "oneultop.vercel.app" in info["crossRibbon"]["href"], str(info["crossRibbon"]))
        og = info["og"]
        check("회귀: OG/Twitter 카드 메타 유지(og:title·description·image·url·twitter:card)",
              og["title"] == "오늘의쇼핑 — 22곳 인기 상품 품목별 랭킹" and bool(og["desc"]) and og["image"] == "https://oneulshopping-app.vercel.app/icons/icon-512.png"
              and og["url"] == "https://oneulshopping-app.vercel.app/" and og["twitter"] == "summary", json.dumps(og, ensure_ascii=False)[:160])

        # 브랜드 칩 (전체) — 실제 건수 5 이상 상위 40개
        bc = brand_chips(page)
        exp = expected_brand_chips(PRODUCTS)
        exp_keys = [k for k, _ in exp]
        bc_counts = [BRAND_COUNTS[KEY_NAME[c["key"]]] for c in bc]
        eligible = {BRAND_KEY[b] for b, n in BRAND_COUNTS.items() if n >= 5}
        check("브랜드 칩: 전체 기준 5건 이상 · 건수순 상위 40개",
              len(bc) == min(40, len(eligible)) and len(bc) == len(exp_keys) and {c["key"] for c in bc} <= eligible
              and all(n >= 5 for n in bc_counts) and all(bc_counts[i] >= bc_counts[i + 1] for i in range(len(bc_counts) - 1)),
              f"got {len(bc)} / exp {len(exp_keys)} / top {[c['name'] for c in bc[:5]]}")
        check("브랜드 칩: 노스페이스 · 나이키 · 8 seconds 포함", all(k in [c["key"] for c in bc] for k in ["노스페이스", "나이키", "8 seconds"]),
              str([c["name"] for c in bc[:12]]))
        check("브랜드 칩: 건수가 5건 미만인 브랜드는 없음", all(BRAND_COUNTS.get(KEY_NAME.get(c["key"], ""), 0) >= 5 for c in bc), "")

        # 대표 스크린샷 — 홈(대분류 + 브랜드 줄)
        page.wait_for_timeout(1500)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v150_main_390.png"))

        # ═════════ 2) 대분류 → 소분류 확장 (건수>=3 · 빈 칸 0) ═════════
        print("\n[2] 대분류 → 소분류 확장 · 아우터 세부유형")
        macro_totals = {}
        for mid, label in [("apparel", "의류"), ("shoes", "슈즈"), ("acc", "가방·모자·잡화"), ("beauty", "뷰티"), ("life", "라이프·푸드"), ("etc", "기타")]:
            page.evaluate("(id) => document.querySelector(`#macroChips .chip[data-macro=\"${id}\"]`).click()", mid)
            page.wait_for_timeout(380)
            st = page.evaluate("""() => ({
              title: document.querySelector('.feed-title')?.textContent.trim(),
              sub: document.querySelector('.feed-sub')?.textContent,
              badge: document.querySelector('.hero-slide .hero-badge')?.textContent,
              subHidden: document.querySelector('#subChipsWrap')?.hidden,
              onMacro: document.querySelector('#macroChips .chip.is-on')?.dataset.macro,
            })""")
            sc = sub_chips(page)
            m_total = num(st["sub"])
            macro_totals[mid] = m_total
            check(f"{label}: 대분류 칩 활성 · 제목 '{label} 랭킹' · 배지 '{label} 1위'",
                  st["onMacro"] == mid and st["title"] == f"{label} 랭킹" and st["badge"] == f"{label} 1위", f"{st['title']} / {st['badge']}")
            if mid == "etc":
                check("기타: 소분류 줄 없음(잡화 0~2건 칸을 만들지 않는다)", st["subHidden"] is True and len(sc) == 0, f"hidden={st['subHidden']} chips={len(sc)}")
                continue
            labels = [c["label"] for c in sc]
            exp_labels = SUB_EXPECT[mid]
            check(f"{label}: 소분류 칩 = {exp_labels}", labels == exp_labels, str(labels))
            check(f"{label}: 모든 소분류 칩 건수 >= 3 (빈 칸 0)", len(sc) > 0 and all(c["n"] is not None and c["n"] >= 3 for c in sc),
                  str([(c["label"], c["n"]) for c in sc]))
            ssum = sum(c["n"] for c in sc)
            if mid == "apparel":
                leaf_outer_n = next((c["n"] for c in sc if c["sub"] == "outer"), -1)
            if mid == "beauty":
                check(f"{label}: 소분류 합계 <= 대분류 ({ssum} / {m_total}) · 미분류 잔여는 5건 미만", ssum <= m_total and (m_total - ssum) < 5, f"diff {m_total - ssum}")
            else:
                check(f"{label}: 소분류 건수 합계 = 대분류 건수 ({ssum} / {m_total})", ssum == m_total, f"diff {m_total - ssum}")

        # 아우터 세부유형
        page.evaluate("() => document.querySelector('#macroChips .chip[data-macro=\"apparel\"]').click()")
        page.wait_for_timeout(350)
        page.evaluate("() => document.querySelector('#subChips .subchip[data-sub=\"outer\"]').click()")
        page.wait_for_timeout(450)
        tc = sub_chips(page)
        outer_total_chip = next((c for c in tc if not c["back"]), None)
        types = [c for c in tc if c["sub"] == "outer" and c["type"]]
        type_labels = [c["label"] for c in types]
        check("아우터: 2번째 줄이 세부유형 칩으로 전환(뒤로가기 + 아우터 전체 + 8개 유형)",
              bool(tc) and tc[0]["back"] is True and outer_total_chip is not None and outer_total_chip["on"] is True and type_labels == TYPE_LABELS,
              str(type_labels))
        check("아우터: 모든 세부유형 칩 건수 >= 3 (빈 칸 0)", all(c["n"] >= 3 for c in types), str([(c["label"], c["n"]) for c in types]))
        outer_total = outer_total_chip["n"] if outer_total_chip else -1
        check("아우터 전체 건수 = 의류 소분류 '아우터' 칩 건수", outer_total == leaf_outer_n, f"{outer_total} vs {leaf_outer_n}")
        tsum = sum(c["n"] for c in types)
        check(f"아우터: 세부유형 합계({tsum}) <= 아우터 전체({outer_total}) · 미분류 여유 <= 12", tsum <= outer_total and outer_total - tsum <= 12, f"diff {outer_total - tsum}")


        # 패딩 유형 선택 → 정확히 패딩 랭킹
        pad_chip = next(c for c in types if c["type"] == "padding")
        page.evaluate("() => document.querySelector('#subChips .subchip[data-type=\"padding\"]').click()")
        page.wait_for_timeout(480)
        ps = page.evaluate("""() => ({
          title: document.querySelector('.feed-title')?.textContent.trim(),
          sub: document.querySelector('.feed-sub')?.textContent,
          badge: document.querySelector('.hero-slide .hero-badge')?.textContent,
          heroOpen: document.querySelector('.hero-slide .hero-link')?.dataset.open,
          onChip: document.querySelector('#subChips .subchip.is-on')?.textContent.replace(/\\s+/g, ' ').trim(),
          noteHidden: document.querySelector('#filterNote')?.hidden,
          noteText: document.querySelector('#filterNoteText')?.textContent,
        })""")
        pad_sorted = sorted([p for p in PRODUCTS if p["cat"] == "padding"],
                            key=lambda x: (-x["score"], -x["pct"], -x["disc"], x["id"]))
        check("패딩 선택: 제목 '패딩 랭킹' · 배지 '패딩 1위' · 건수 = 패딩 칩 건수",
              ps["title"] == "패딩 랭킹" and ps["badge"] == "패딩 1위" and num(ps["sub"]) == pad_chip["n"] and num(ps["sub"]) == CAT_COUNTS["padding"],
              f"{ps['title']} / {ps['sub']} / {pad_chip['n']}")
        check("패딩 선택: 히어로 1위 = 데이터상 패딩 종합 1위", ps["heroOpen"] == pad_sorted[0]["id"], f"{pad_sorted[0]['name'][:28]}")
        check("패딩 선택: 활성 유형 칩 '패딩' · 안내 줄(전체 초기화) 표시", ps["onChip"] and ps["onChip"].startswith("패딩") and ps["noteHidden"] is False, f"{ps['onChip']} / {ps['noteText']}")

        # 대표 스크린샷 — 의류 → 아우터 (2번째 줄 세부유형 + 활성 브랜드)
        page.evaluate("() => document.querySelector('#subChips .subchip[data-type=\"\"]').click()")
        page.wait_for_timeout(350)
        page.evaluate("() => document.querySelector('#brandChips .brand-chip[data-brand-key=\"노스페이스\"]').click()")
        page.wait_for_timeout(500)
        wait_images(page)
        wait_images(page)
        sub_info = page.evaluate("""() => ({
          title: document.querySelector('.feed-title')?.textContent.trim(),
          sub: document.querySelector('.feed-sub')?.textContent,
          brandOn: [...document.querySelectorAll('#brandChips .brand-chip.is-on')].map((b) => b.textContent.trim()),
          note: document.querySelector('#filterNoteText')?.textContent,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          subs: [...document.querySelectorAll('#subChips .subchip')].map((c) => c.textContent.replace(/\\s+/g, ' ').trim()),
          heroSlides: document.querySelectorAll('.hero-slide').length,
        })""")
        print("   ", json.dumps(sub_info, ensure_ascii=False)[:420])
        exp_outer_ns = sum(1 for p in PRODUCTS if p["cat"] in ("outer", "padding") and p["brand"] == "노스페이스")
        check("의류→아우터 + 브랜드 노스페이스: 건수 일치 · 제목에 브랜드 1 · 미표기 안내 문구",
              num(sub_info["sub"]) == exp_outer_ns and "브랜드 1" in (sub_info["title"] or "") and sub_info["brandOn"] == ["노스페이스"] and sub_info["note"] == BRAND_NOTE,
              f"{sub_info['sub']} / {sub_info['title']} / {sub_info['brandOn']}")
        check("아우터 화면: 390 가로 넘침 0", sub_info["overflow"] <= 0, str(sub_info["overflow"]))
        page.wait_for_timeout(600)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v150_sub_390.png"))

        # 뒤로가기 → 소분류 목록 · 같은 소분류 다시 누르면 해제
        page.evaluate("() => document.querySelector('#subChips .subchip[data-sub-back]').click()")
        page.wait_for_timeout(400)
        back_state = page.evaluate("""() => ({ subs: [...document.querySelectorAll('#subChips .subchip')].map((c) => (c.dataset.sub || '')), on: document.querySelector('#subChips .subchip.is-on')?.dataset.sub || null, title: document.querySelector('.feed-title')?.textContent.trim() })""")
        check("뒤로가기: 의류 소분류 목록으로 복귀(아우터 아님)", back_state["subs"] == ["outer", "knit", "top", "pants", "skirt", "onepiece", "homewear", "underwear"] and back_state["on"] is None and back_state["title"].startswith("의류 랭킹"),
              f"{back_state['title']} / on={back_state['on']}")
        page.evaluate("() => document.querySelector('#macroChips .chip[data-macro=\"apparel\"]').click()")
        page.wait_for_timeout(350)
        page.evaluate("() => document.querySelector('#subChips .subchip[data-sub=\"knit\"]').click()")
        page.wait_for_timeout(350)
        page.evaluate("() => document.querySelector('#subChips .subchip[data-sub=\"knit\"]').click()")
        page.wait_for_timeout(350)
        off_state = page.evaluate("() => ({ title: document.querySelector('.feed-title')?.textContent.trim(), on: document.querySelector('#subChips .subchip.is-on')?.dataset.sub || null })")
        check("소분류 토글: 같은 칩을 다시 누르면 해제되어 '의류 랭킹'으로(브랜드 필터는 유지)", off_state["title"].startswith("의류 랭킹") and off_state["on"] is None, json.dumps(off_state, ensure_ascii=False))

        # 카테고리별 브랜드 칩 재계산 (아우터 = cat outer+padding 기준)
        page.evaluate("() => document.querySelector('#allChip').click()")
        page.wait_for_timeout(300)
        page.evaluate("() => { const b = document.querySelector('#filterResetBtn'); if (b && !document.querySelector('#filterNote').hidden) b.click(); }")
        page.wait_for_timeout(350)
        page.evaluate("() => document.querySelector('#macroChips .chip[data-macro=\"apparel\"]').click()")
        page.wait_for_timeout(300)
        page.evaluate("() => document.querySelector('#subChips .subchip[data-sub=\"outer\"]').click()")
        page.wait_for_timeout(400)
        bc2 = brand_chips(page)
        outer_products = [p for p in PRODUCTS if p["cat"] in ("outer", "padding")]
        exp2 = expected_brand_chips(outer_products)
        outer_brand_counts = collections.Counter(p["brand"] for p in outer_products if p["brand"])
        bc2_counts = [outer_brand_counts[KEY_NAME[c["key"]]] for c in bc2]
        exp2_set = {k for k, _ in exp2}
        check("아우터 카테고리에서 브랜드 칩 자동 재계산(5건 이상 상위 40 · 건수순)",
              len(bc2) == min(40, len({b for b, n in outer_brand_counts.items() if n >= 5})) and {c["key"] for c in bc2} <= exp2_set
              and all(c["key"] in exp2_set for c in bc2) and all(bc2_counts[i] >= bc2_counts[i + 1] for i in range(len(bc2_counts) - 1)),
              f"got {[c['name'] for c in bc2[:6]]} / exp {[KEY_NAME.get(k, k) for k, _ in exp2[:6]]}")

        # ═════════ 3) 브랜드 칩 필터 · 검색 시트 ═════════
        print("\n[3] 브랜드 필터 · 검색 시트")
        page.evaluate("() => document.querySelector('#allChip').click()")
        page.wait_for_timeout(350)
        # 멀티 선택: 8 seconds + 노스페이스
        page.evaluate("() => document.querySelector('#brandChips .brand-chip[data-brand-key=\"8 seconds\"]').click()")
        page.wait_for_timeout(380)
        one = page.evaluate("""() => ({ sub: document.querySelector('.feed-sub')?.textContent, title: document.querySelector('.feed-title')?.textContent.trim(), noteHidden: document.querySelector('#filterNote')?.hidden, note: document.querySelector('#filterNoteText')?.textContent, on: [...document.querySelectorAll('#brandChips .brand-chip.is-on')].map((b) => b.textContent.trim()) })""")
        check("브랜드 칩 1개(8 seconds): 건수 일치 · 활성 표시 · 미표기 제외 안내 + 전체 초기화",
              num(one["sub"]) == BRAND_COUNTS["8 seconds"] and "브랜드 1" in one["title"] and one["on"] == ["8 seconds"] and one["noteHidden"] is False and one["note"] == BRAND_NOTE,
              f"{one['sub']} / {one['title']} / {one['on']}")
        page.evaluate("() => document.querySelector('#brandChips .brand-chip[data-brand-key=\"노스페이스\"]').click()")
        page.wait_for_timeout(380)
        two = page.evaluate("""() => ({ sub: document.querySelector('.feed-sub')?.textContent, title: document.querySelector('.feed-title')?.textContent.trim(), on: [...document.querySelectorAll('#brandChips .brand-chip.is-on')].map((b) => b.textContent.trim()), cards: [...document.querySelectorAll('.card')].map((c) => c.dataset.id), heroOpen: document.querySelector('.hero-slide .hero-link')?.dataset.open })""")
        exp_two = BRAND_COUNTS["8 seconds"] + BRAND_COUNTS["노스페이스"]
        check("브랜드 다중 선택(8 seconds + 노스페이스): 건수 = 합계 · 칩 2개 활성",
              num(two["sub"]) == exp_two and "브랜드 2" in two["title"] and sorted(two["on"]) == sorted(["8 seconds", "노스페이스"]),
              f"{two['sub']} / exp {exp_two} / {two['on']}")
        ok_ids = {p["id"] for p in PRODUCTS if p["brand"] in ("8 seconds", "노스페이스")}
        check("브랜드 필터: 목록의 카드·히어로가 모두 선택한 브랜드 상품",
              all(c in ok_ids for c in two["cards"]) and two["heroOpen"] in ok_ids and len(two["cards"]) == min(60, max(0, exp_two - 1)),
              f"cards {len(two['cards'])} / ok")
        # 다시 누르면 해제
        page.evaluate("() => document.querySelector('#brandChips .brand-chip[data-brand-key=\"노스페이스\"]').click()")
        page.wait_for_timeout(350)
        off1 = page.evaluate("() => ({ sub: document.querySelector('.feed-sub')?.textContent, on: [...document.querySelectorAll('#brandChips .brand-chip.is-on')].map((b) => b.textContent.trim()) })")
        check("브랜드 칩 토글: 다시 누르면 해제 → 8 seconds만", num(off1["sub"]) == BRAND_COUNTS["8 seconds"] and off1["on"] == ["8 seconds"], json.dumps(off1, ensure_ascii=False))
        # 전체 초기화 1탭
        page.click("#filterResetBtn")
        page.wait_for_timeout(380)
        rst = page.evaluate("() => ({ sub: document.querySelector('.feed-sub')?.textContent, title: document.querySelector('.feed-title')?.textContent.trim(), onBrand: document.querySelectorAll('#brandChips .brand-chip.is-on').length, noteHidden: document.querySelector('#filterNote')?.hidden, allOn: document.querySelector('#allChip').classList.contains('is-on') })")
        check("전체 초기화 1탭: 전체 랭킹 복귀 · 브랜드 0 · 안내 줄 숨김",
              num(rst["sub"]) == TOTAL and rst["title"] == "전체 통합 랭킹" and rst["onBrand"] == 0 and rst["noteHidden"] is True and rst["allOn"],
              json.dumps(rst, ensure_ascii=False))

        # 브랜드 검색 시트
        page.click("#brandMorePill")
        page.wait_for_selector("#brandSheet:not([hidden])")
        page.wait_for_timeout(350)
        bs = page.evaluate("""() => ({
          open: !document.querySelector('#brandSheet').hidden,
          title: document.querySelector('#brandSheetTitle')?.textContent,
          desc: document.querySelector('#brandSheetDesc')?.textContent,
          rows: document.querySelectorAll('#brandList .brand-row').length,
          first: [...document.querySelectorAll('#brandList .brand-row')].slice(0, 3).map((r) => r.querySelector('.brand-row-name').textContent + '|' + r.querySelector('.brand-row-count').textContent),
          note: document.querySelector('.brand-sheet-note')?.textContent,
          apply: document.querySelector('#brandApplyBtn')?.textContent,
          resetDisabled: document.querySelector('#brandResetBtn')?.disabled,
          bodyOpen: document.body.classList.contains('sheet-open'),
          searchPlaceholder: document.querySelector('#brandSearch')?.getAttribute('placeholder'),
        })""")
        print("   ", json.dumps(bs, ensure_ascii=False)[:420])
        check("브랜드 시트: 열림 · 전체 브랜드 수 = 라이브 고유 브랜드 · 안내·초기화/적용 버튼",
              bs["open"] and bs["rows"] == len(BRAND_COUNTS) and f"{len(BRAND_COUNTS)}개 브랜드" in (bs["desc"] or "") and bs["note"] == BRAND_NOTE and bs["resetDisabled"] is True and "브랜드" in (bs["searchPlaceholder"] or ""),
              f"rows {bs['rows']} / unique {len(BRAND_COUNTS)} / {bs['desc']}")
        top_brand = BRAND_COUNTS.most_common(1)[0][0]
        check("브랜드 시트: 건수순 정렬(1번째 = 최다 브랜드) · 건수 배지",
              bs["first"][0].startswith(top_brand) and bs["first"][0].endswith(f"{BRAND_COUNTS.most_common(1)[0][1]}개"), str(bs["first"]))

        # 검색: 노스페이스 → 나이키 → 8 seconds
        for q, name in [("노스페이스", "노스페이스"), ("나이키", "나이키"), ("8 seconds", "8 seconds")]:
            page.fill("#brandSearch", q)
            page.wait_for_timeout(250)
            rows = page.evaluate("""() => [...document.querySelectorAll('#brandList .brand-row')].map((r) => ({ name: r.querySelector('.brand-row-name').textContent, count: r.querySelector('.brand-row-count').textContent, on: r.classList.contains('is-on') }))""")
            hit = [r for r in rows if r["name"] == name]
            check(f"브랜드 검색 '{q}': '{name}' 찾음 · 건수 {BRAND_COUNTS[name]}개", len(hit) == 1 and hit[0]["count"] == f"{BRAND_COUNTS[name]}개" and len(rows) <= 8, f"rows {len(rows)} / hit {hit[:1]}")
            page.evaluate("(n) => { const r = [...document.querySelectorAll('#brandList .brand-row')].find((x) => x.querySelector('.brand-row-name').textContent === n); r && r.click(); }", name)
            page.wait_for_timeout(200)
        apply_txt = page.evaluate("() => document.querySelector('#brandApplyBtn').textContent")
        check("브랜드 시트: 3개 체크 → '적용 (3)'", apply_txt == "적용 (3)", apply_txt)
        page.click("#brandApplyBtn")
        page.wait_for_timeout(450)
        ap = page.evaluate("""() => ({ sheetHidden: document.querySelector('#brandSheet').hidden, sub: document.querySelector('.feed-sub')?.textContent, title: document.querySelector('.feed-title')?.textContent.trim(), on: [...document.querySelectorAll('#brandChips .brand-chip.is-on')].map((b) => b.textContent.trim()), noteHidden: document.querySelector('#filterNote')?.hidden, note: document.querySelector('#filterNoteText')?.textContent, bodyOpen: document.body.classList.contains('sheet-open') })""")
        exp3 = sum(BRAND_COUNTS[n] for n in ["노스페이스", "나이키", "8 seconds"])
        check("브랜드 시트 적용: 시트 닫힘 · 3개 브랜드 합계 건수 · 칩 3개 활성 · 안내 문구",
              ap["sheetHidden"] and ap["bodyOpen"] is False and num(ap["sub"]) == exp3 and "브랜드 3" in ap["title"] and sorted(ap["on"]) == sorted(["노스페이스", "나이키", "8 seconds"]) and ap["noteHidden"] is False and ap["note"] == BRAND_NOTE,
              f"{ap['sub']} / exp {exp3} / {ap['on']}")

        # 시트 초기화 → 적용
        page.click("#brandMorePill")
        page.wait_for_selector("#brandSheet:not([hidden])")
        page.wait_for_timeout(300)
        page.click("#brandResetBtn")
        page.wait_for_timeout(350)
        rs0 = page.evaluate("() => ({ onRows: document.querySelectorAll('#brandList .brand-row.is-on').length, behindSub: document.querySelector('.feed-sub')?.textContent, resetDisabled: document.querySelector('#brandResetBtn')?.disabled, apply: document.querySelector('#brandApplyBtn')?.textContent })")
        page.click("#brandApplyBtn")
        page.wait_for_timeout(400)
        rs1 = page.evaluate("() => ({ sheetHidden: document.querySelector('#brandSheet').hidden, sub: document.querySelector('.feed-sub')?.textContent, title: document.querySelector('.feed-title')?.textContent.trim(), on: document.querySelectorAll('#brandChips .brand-chip.is-on').length, noteHidden: document.querySelector('#filterNote')?.hidden })")
        check("브랜드 시트 초기화 → 적용: 선택 해제 · 전체 랭킹 복귀 · 안내 줄 숨김",
              rs0["onRows"] == 0 and rs0["resetDisabled"] is True and num(rs0["behindSub"]) == TOTAL and rs1["sheetHidden"] and num(rs1["sub"]) == TOTAL and rs1["on"] == 0 and rs1["noteHidden"] is True,
              f"{json.dumps(rs0, ensure_ascii=False)} → {json.dumps(rs1, ensure_ascii=False)}")

        # 카테고리 밖 브랜드는 0개로 비활성(빈 필터 방지)
        page.evaluate("() => document.querySelector('#macroChips .chip[data-macro=\"apparel\"]').click()")
        page.wait_for_timeout(350)
        page.click("#brandMorePill")
        page.wait_for_selector("#brandSheet:not([hidden])")
        page.wait_for_timeout(350)
        page.fill("#brandSearch", "농심")
        page.wait_for_timeout(300)
        off_row = page.evaluate("""() => { const r = [...document.querySelectorAll('#brandList .brand-row')].find((x) => x.querySelector('.brand-row-name').textContent === '농심'); return r ? { off: r.classList.contains('is-off'), count: r.querySelector('.brand-row-count').textContent, aria: r.getAttribute('aria-disabled') } : null; }""")
        check("브랜드 시트: 현재 카테고리에 없는 브랜드는 '이 카테고리 0개'로 비활성", off_row is not None and off_row["off"] and off_row["count"] == "이 카테고리 0개" and off_row["aria"] == "true", str(off_row))
        page.click("#brandSheetClose")
        page.wait_for_timeout(250)

        # 대표 스크린샷 — 브랜드 검색 시트 (전체 목록)
        page.evaluate("() => document.querySelector('#allChip').click()")
        page.wait_for_timeout(300)
        page.click("#brandMorePill")
        page.wait_for_selector("#brandSheet:not([hidden])")
        page.wait_for_timeout(450)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v150_brandsheet_390.png"))
        page.click("#brandSheetClose")
        page.wait_for_timeout(250)

        # ═════════ 4) 2열 카테고리 시트 ═════════
        print("\n[4] 2열 카테고리 시트")
        page.click('#tabbar .tab[data-tab="category"]')
        page.wait_for_selector("#catSheet:not([hidden])")
        page.wait_for_timeout(400)
        cs = page.evaluate("""() => ({
          title: document.querySelector('#catSheetTitle')?.textContent,
          majors: [...document.querySelectorAll('.cat-major-btn')].map((b) => ({ id: b.dataset.major, label: b.querySelector('.cat-major-label').textContent, count: parseInt(b.querySelector('.cat-major-count').textContent.replace(/[^0-9]/g, ''), 10), on: b.classList.contains('is-on') })),
          minors: [...document.querySelectorAll('.cat-minor-btn')].map((b) => ({ macro: b.dataset.sheetMacro, sub: b.dataset.sheetSub || '', type: b.dataset.sheetType || '', label: b.querySelector('.cat-minor-label').textContent, count: parseInt(b.querySelector('.cat-minor-count').textContent.replace(/[^0-9]/g, ''), 10) })),
          caps: [...document.querySelectorAll('.cat-group-cap')].map((g) => g.textContent),
          activeTab: document.querySelector('#tabbar .tab.is-active')?.dataset.tab,
          panesCols: getComputedStyle(document.querySelector('.cat-panes')).gridTemplateColumns,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        })""")
        print("   ", json.dumps({"majors": cs["majors"], "caps": cs["caps"]}, ensure_ascii=False)[:520])
        check("카테고리 시트: 왼쪽 대분류 7개 = 전체·의류·슈즈·가방·모자·잡화·뷰티·라이프·푸드·기타", [m["label"] for m in cs["majors"]] == MACRO_LABELS, str([m["label"] for m in cs["majors"]]))
        check("카테고리 시트: 대분류 건수 합계 = 전체 건수 · 모든 대분류 > 0",
              cs["majors"][0]["count"] == TOTAL and sum(m["count"] for m in cs["majors"][1:]) == TOTAL and all(m["count"] > 0 for m in cs["majors"][1:]),
              str([(m["label"], m["count"]) for m in cs["majors"]]))
        check("카테고리 시트: 2열(왼쪽 대분류 / 오른쪽 소분류) · 카테고리 탭 활성",
              len(cs["panesCols"].split(" ")) == 2 and cs["activeTab"] == "category" and cs["majors"][0]["on"] is True, f"{cs['panesCols']} / {cs['activeTab']}")
        check("카테고리 시트(전체): 대분류별 묶음 6개 · 모든 소분류 행 건수 >= 3 (빈 칸 0)",
              cs["caps"] == ["의류", "슈즈", "가방·모자·잡화", "뷰티", "라이프·푸드", "기타"] and len(cs["minors"]) >= 20 and all(m["count"] >= 3 for m in cs["minors"]),
              f"caps {cs['caps']} / rows {len(cs['minors'])} / min {min(m['count'] for m in cs['minors'])}")

        page.click('.cat-major-btn[data-major="apparel"]')
        page.wait_for_timeout(350)
        cs2 = page.evaluate("""() => ({
          majorsOn: document.querySelector('.cat-major-btn.is-on')?.dataset.major,
          rows: [...document.querySelectorAll('.cat-minor-btn')].map((b) => ({ macro: b.dataset.sheetMacro, sub: b.dataset.sheetSub || '', type: b.dataset.sheetType || '', label: b.querySelector('.cat-minor-label').textContent, count: parseInt(b.querySelector('.cat-minor-count').textContent.replace(/[^0-9]/g, ''), 10) })),
          caps: [...document.querySelectorAll('.cat-group-cap')].map((g) => g.textContent),
        })""")
        rows = cs2["rows"]
        r_labels = [r["label"] for r in rows]
        t_labels = [r["label"] for r in rows if r["type"]]
        leaf_labels = [r["label"] for r in rows if r["sub"] and not r["type"] and r["label"] != "아우터 전체"]
        check("카테고리 시트(의류): 아우터 세부유형 8개 + 그 밖의 의류 7개 · 모든 행 건수 >= 3",
              cs2["majorsOn"] == "apparel" and t_labels == TYPE_LABELS and leaf_labels == SUB_EXPECT["apparel"][1:] and all(r["count"] >= 3 for r in rows),
              f"types {t_labels} / leaf {leaf_labels}")
        sum_leaf = sum(r["count"] for r in rows if r["sub"] and not r["type"])
        check("카테고리 시트(의류): '의류 전체' = 아우터 전체 + 7개 소분류 합계",
              rows[0]["label"] == "의류 전체" and rows[0]["count"] == sum_leaf and macro_totals.get("apparel") == sum_leaf,
              f"{rows[0]['count']} vs {sum_leaf}")

        # 대표 스크린샷 — 29CM식 2열 카테고리 시트 (의류 선택)
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v150_catsheet_390.png"))

        # 기타 대분류 안내
        page.click('.cat-major-btn[data-major="etc"]')
        page.wait_for_timeout(250)
        etc_rows = page.evaluate("""() => ({ rows: [...document.querySelectorAll('.cat-minor-btn')].map((b) => b.querySelector('.cat-minor-label').textContent), note: document.querySelector('.cat-sheet-note')?.textContent || '' })""")
        check("카테고리 시트(기타): '기타 전체' 1행 + 남은 상품 안내 (0~2건 칸 없음)", etc_rows["rows"] == ["기타 전체"] and "어느 분류에도 안 맞은" in etc_rows["note"], json.dumps(etc_rows, ensure_ascii=False))

        # 시트에서 '코트' 선택 → 시트 닫힘 · 코트 랭킹
        page.click('.cat-major-btn[data-major="apparel"]')
        page.wait_for_timeout(250)
        coat_count = next(r["count"] for r in rows if r["type"] == "coat")
        page.click('.cat-minor-btn[data-sheet-type="coat"]')
        page.wait_for_timeout(500)
        csel = page.evaluate("""() => ({
          sheetHidden: document.querySelector('#catSheet').hidden, title: document.querySelector('.feed-title')?.textContent.trim(),
          sub: document.querySelector('.feed-sub')?.textContent, badge: document.querySelector('.hero-slide .hero-badge')?.textContent,
          macroOn: document.querySelector('#macroChips .chip.is-on')?.dataset.macro,
          typeOn: document.querySelector('#subChips .subchip.is-on')?.textContent.replace(/\\s+/g, ' ').trim(),
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        })""")
        check("카테고리 시트에서 코트 선택: 시트 닫힘 · '코트 랭킹' · 배지 '코트 1위' · 의류 대분류 활성 · 유형 칩 코트 활성",
              csel["sheetHidden"] and csel["title"] == "코트 랭킹" and num(csel["sub"]) == coat_count and csel["badge"] == "코트 1위" and csel["macroOn"] == "apparel" and csel["typeOn"].startswith("코트"),
              json.dumps(csel, ensure_ascii=False))
        # 시트 다시 열면 현재 선택(의류·코트)이 체크 · '전체 상품 보기'로 초기화
        page.click('#tabbar .tab[data-tab="category"]')
        page.wait_for_selector("#catSheet:not([hidden])")
        page.wait_for_timeout(350)
        re_open = page.evaluate("""() => ({ major: document.querySelector('.cat-major-btn.is-on')?.dataset.major, on: [...document.querySelectorAll('.cat-minor-btn.is-on')].map((b) => b.querySelector('.cat-minor-label').textContent), resetHidden: document.querySelector('#catResetBtn').hidden })""")
        check("카테고리 시트 다시 열기: 의류 · 코트 체크 · 전체 상품 보기 버튼 표시", re_open["major"] == "apparel" and re_open["on"] == ["코트"] and re_open["resetHidden"] is False, json.dumps(re_open, ensure_ascii=False))
        page.click("#catResetBtn")
        page.wait_for_timeout(450)
        cr = page.evaluate("() => ({ sheetHidden: document.querySelector('#catSheet').hidden, title: document.querySelector('.feed-title')?.textContent.trim(), sub: document.querySelector('.feed-sub')?.textContent, allOn: document.querySelector('#allChip').classList.contains('is-on') })")
        check("카테고리 시트 '전체 상품 보기': 시트 닫힘 · 전체 랭킹 복귀", cr["sheetHidden"] and cr["title"] == "전체 통합 랭킹" and num(cr["sub"]) == TOTAL and cr["allOn"], json.dumps(cr, ensure_ascii=False))
        ctx.close()

        # ═════════ 5) 딥링크 ═════════
        print("\n[5] 딥링크 ?cat= · ?brand= · ?sort=")
        # 5-1) ?cat=outer&brand=노스페이스
        ctx, page = new_page(b)
        page.goto(f"{BASE}?cat=outer&brand=%EB%85%B8%EC%8A%A4%ED%8E%98%EC%9D%B4%EC%8A%A4", wait_until="networkidle")
        wait_feed(page)
        d1 = page.evaluate("""() => ({
          title: document.querySelector('.feed-title')?.textContent.trim(), sub: document.querySelector('.feed-sub')?.textContent,
          macroOn: document.querySelector('#macroChips .chip.is-on')?.dataset.macro,
          subOn: document.querySelector('#subChips .subchip.is-on')?.dataset.sub || null,
          brandOn: [...document.querySelectorAll('#brandChips .brand-chip.is-on')].map((b) => b.textContent.trim()),
          noteHidden: document.querySelector('#filterNote')?.hidden, note: document.querySelector('#filterNoteText')?.textContent,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        })""")
        exp_d1 = sum(1 for p in PRODUCTS if p["cat"] in ("outer", "padding") and p["brand"] == "노스페이스")
        check("딥링크 ?cat=outer&brand=노스페이스: 아우터·브랜드 필터 적용 · 건수 일치 · 제목",
              num(d1["sub"]) == exp_d1 and "브랜드 1" in d1["title"] and d1["macroOn"] == "apparel" and d1["subOn"] == "outer" and d1["brandOn"] == ["노스페이스"] and d1["noteHidden"] is False and d1["note"] == BRAND_NOTE,
              f"{d1['sub']} / exp {exp_d1} / {d1['title']}")
        check("딥링크 ?cat=outer&brand=노스페이스: 390 가로 넘침 0", d1["overflow"] <= 0, str(d1["overflow"]))
        ctx.close()

        # 5-2) ?cat=padding&brand=노스페이스,나이키 (쉼표 구분 · 유형까지)
        ctx, page = new_page(b)
        page.goto(f"{BASE}?cat=padding&brand=%EB%85%B8%EC%8A%A4%ED%8E%98%EC%9D%B4%EC%8A%A4%2C%EB%82%98%EC%9D%B4%ED%82%A4", wait_until="networkidle")
        wait_feed(page)
        d2 = page.evaluate("""() => ({
          title: document.querySelector('.feed-title')?.textContent.trim(), sub: document.querySelector('.feed-sub')?.textContent,
          typeOn: [...document.querySelectorAll('#subChips .subchip.is-on')].map((c) => c.dataset.type || ''),
          brandOn: [...document.querySelectorAll('#brandChips .brand-chip.is-on')].map((b) => b.textContent.trim()),
        })""")
        exp_d2 = sum(1 for p in PRODUCTS if p["cat"] == "padding" and p["brand"] in ("노스페이스", "나이키"))
        check("딥링크 ?cat=padding&brand=노스페이스,나이키: 패딩 유형 + 브랜드 2개(쉼표 구분) · 건수 일치",
              num(d2["sub"]) == exp_d2 and d2["typeOn"] == ["padding"] and sorted(d2["brandOn"]) == sorted(["노스페이스", "나이키"]) and "브랜드 2" in d2["title"],
              f"{d2['sub']} / exp {exp_d2} / {d2['title']} / {d2['typeOn']}")
        ctx.close()

        # 5-3) ?cat=beauty&sort=discount — localStorage 정렬 설정은 덮어쓰지 않는다
        init_js = "try { if (!sessionStorage.getItem('__qa_init')) { localStorage.setItem('osho.sort.v1', JSON.stringify('score')); sessionStorage.setItem('__qa_init', '1'); } } catch (e) {}"
        ctx, page = new_page(b, init_js=init_js)
        page.goto(f"{BASE}?cat=beauty&sort=discount", wait_until="networkidle")
        wait_feed(page)
        d3 = page.evaluate("""() => ({
          title: document.querySelector('.feed-title')?.textContent.trim(), sub: document.querySelector('.feed-sub')?.textContent,
          sortOn: document.querySelector('#sortSeg .seg-btn.is-on')?.dataset.sort,
          guide: document.querySelector('#guideLine')?.textContent,
          heroOpen: document.querySelector('.hero-slide .hero-link')?.dataset.open,
          lsSort: localStorage.getItem('osho.sort.v1'),
          macroOn: document.querySelector('#macroChips .chip.is-on')?.dataset.macro,
        })""")
        beauty_disc = sorted([p for p in PRODUCTS if p["cat"] == "beauty"], key=lambda x: (1 if x["bundle"] else 0, -x["disc"], -x["score"], x["id"]))
        check("딥링크 ?cat=beauty&sort=discount: 뷰티 랭킹 · 할인순 · 건수 = 뷰티",
              d3["title"] == "뷰티 랭킹" and num(d3["sub"]) == CAT_COUNTS["beauty"] and d3["sortOn"] == "discount" and d3["macroOn"] == "beauty", f"{d3['title']} / {d3['sub']} / {d3['sortOn']}")
        check("딥링크 ?sort=discount: 히어로 1위 = 데이터상 뷰티 최고 할인 단품", d3["heroOpen"] == beauty_disc[0]["id"], f"{beauty_disc[0]['name'][:28]}")
        check("딥링크: localStorage 정렬 설정('score')은 덮어쓰지 않는다", d3["lsSort"] == '"score"', str(d3["lsSort"]))
        ctx.close()

        # 5-4) ?brand=8 seconds 단독 · 해시 #cat=knit&brand=8 seconds
        ctx, page = new_page(b)
        page.goto(f"{BASE}?brand=8%20seconds", wait_until="networkidle")
        wait_feed(page)
        d4 = page.evaluate("() => ({ title: document.querySelector('.feed-title')?.textContent.trim(), sub: document.querySelector('.feed-sub')?.textContent, brandOn: [...document.querySelectorAll('#brandChips .brand-chip.is-on')].map((b) => b.textContent.trim()) })")
        check("딥링크 ?brand=8 seconds: 전체 카테고리 + 브랜드 1 · 건수 일치",
              num(d4["sub"]) == BRAND_COUNTS["8 seconds"] and d4["brandOn"] == ["8 seconds"] and "브랜드 1" in d4["title"], f"{d4['sub']} / {d4['title']}")
        ctx.close()

        ctx, page = new_page(b)
        page.goto(f"{BASE}#cat=knit&brand=8%20seconds", wait_until="networkidle")
        wait_feed(page)
        d5 = page.evaluate("() => ({ title: document.querySelector('.feed-title')?.textContent.trim(), sub: document.querySelector('.feed-sub')?.textContent, subOn: document.querySelector('#subChips .subchip.is-on')?.dataset.sub || null, brandOn: [...document.querySelectorAll('#brandChips .brand-chip.is-on')].map((b) => b.textContent.trim()) })")
        exp_d5 = sum(1 for p in PRODUCTS if p["cat"] == "knit" and p["brand"] == "8 seconds")
        check("딥링크 해시 #cat=knit&brand=8 seconds: 니트 + 브랜드 · 건수 일치",
              num(d5["sub"]) == exp_d5 and d5["subOn"] == "knit" and d5["brandOn"] == ["8 seconds"] and d5["title"].startswith("니트 랭킹"), f"{d5['sub']} / exp {exp_d5} / {d5['title']}")
        ctx.close()

        # 5-5) 알 수 없는 값 → 전체로 안전 폴백
        ctx, page = new_page(b)
        page.goto(f"{BASE}?cat=unknown&brand=%EC%97%86%EB%8A%94%EB%B8%8C%EB%9E%9C%EB%93%9C&sort=weird", wait_until="networkidle")
        wait_feed(page)
        d6 = page.evaluate("() => ({ title: document.querySelector('.feed-title')?.textContent.trim(), sub: document.querySelector('.feed-sub')?.textContent, sortOn: document.querySelector('#sortSeg .seg-btn.is-on')?.dataset.sort, brandOn: document.querySelectorAll('#brandChips .brand-chip.is-on').length })")
        check("딥링크: 알 수 없는 cat·brand·sort 는 무시하고 전체·종합으로 폴백",
              d6["title"] == "전체 통합 랭킹" and num(d6["sub"]) == TOTAL and d6["sortOn"] == "score" and d6["brandOn"] == 0, json.dumps(d6, ensure_ascii=False))
        ctx.close()

        # ═════════ 6) 회귀: 정렬 · 화제 · N곳 · 롱프레스 · 탭 · 다크 ═════════
        print("\n[6] 회귀 (v1.2~v1.4.1 기능)")
        ctx, page = new_page(b)
        page.goto(BASE, wait_until="networkidle")
        wait_feed(page)

        # 인기순
        page.click('#sortSeg .seg-btn[data-sort="popular"]')
        page.wait_for_timeout(450)
        pop = page.evaluate("""() => ({ guide: document.querySelector('#guideLine')?.textContent, badge: document.querySelector('.hero-slide .hero-badge')?.textContent, heroOpen: document.querySelector('.hero-slide .hero-link')?.dataset.open, first: document.querySelector('.card')?.dataset.id, firstRank: document.querySelector('.card .rank-chip')?.textContent })""")
        pop_sorted = sorted(PRODUCTS, key=lambda x: (-x["pct"], -x["score"], x["id"]))
        check("정렬 인기순: 가이드(22곳 기준) · 배지 '인기 1위' · 히어로 1위 · 첫 카드 2위",
              pop["guide"] == "22곳 쇼핑몰 실시간 인기 순위 기준" and pop["badge"] == "인기 1위" and pop["heroOpen"] == pop_sorted[0]["id"] and pop["first"] == pop_sorted[1]["id"] and pop["firstRank"] == "2",
              f"{pop['guide']} / {pop['badge']}")
        page.click('#sortSeg .seg-btn[data-sort="score"]')
        page.wait_for_timeout(400)

        # 화제 · N곳
        page.click("#hotChip")
        page.wait_for_timeout(420)
        hot = page.evaluate("() => ({ sub: document.querySelector('.feed-sub')?.textContent, badge: document.querySelector('.hero-slide .hero-badge')?.textContent, title: document.querySelector('.feed-title')?.textContent.trim() })")
        check("지금 화제: 건수 · 배지 '지금 화제 1위'", num(hot["sub"]) == HOT_COUNT and hot["badge"] == "지금 화제 1위" and "화제" in hot["title"], f"{hot['sub']} / {hot['badge']}")
        page.click("#hotChip")
        page.wait_for_timeout(300)
        page.click("#crossChip")
        page.wait_for_timeout(420)
        cross = page.evaluate("() => ({ sub: document.querySelector('.feed-sub')?.textContent, badge: document.querySelector('.hero-slide .hero-badge')?.textContent, guide: document.querySelector('#guideLine')?.textContent })")
        check("N곳 인기: 교차 상품만 · 건수 · 배지 '교차 1위'",
              num(cross["sub"]) == CROSS_COUNT and cross["badge"] == "교차 1위" and cross["guide"] == "같은 브랜드·상품이 2곳 이상 동시 인기", f"{cross['sub']} / {cross['badge']}")
        page.click("#crossChip")
        page.wait_for_timeout(300)

        # 롱프레스 빠른 비교 트레이
        ids = page.evaluate("() => [...document.querySelectorAll('.card')].map((c) => c.dataset.id)")
        long_press_card(page, ids[0])
        tr = page.evaluate("() => ({ hidden: document.querySelector('#tray').hidden, filled: document.querySelectorAll('.tray-slot:not(.is-empty)').length, count: document.querySelector('#trayCount')?.textContent, picked: document.querySelectorAll('.card.is-picked').length })")
        check("회귀: 롱프레스(380ms) → 빠른 비교 트레이 1개 담김", tr["hidden"] is False and tr["filled"] == 1 and tr["count"] == "1" and tr["picked"] == 1, json.dumps(tr))
        page.click("#trayClear")
        page.wait_for_timeout(350)
        tr2 = page.evaluate("() => ({ hidden: document.querySelector('#tray').hidden, picked: document.querySelectorAll('.card.is-picked').length })")
        check("회귀: 트레이 비우기 → 닫힘", tr2["hidden"] is True and tr2["picked"] == 0, json.dumps(tr2))

        # 저장 탭 전환 시 필터 초기화 + 교차 필 숨김
        page.evaluate("() => document.querySelector('#macroChips .chip[data-macro=\"apparel\"]').click()")
        page.wait_for_timeout(350)
        page.click('#tabbar .tab[data-tab="saved"]')
        page.wait_for_timeout(450)
        sv = page.evaluate("""() => ({ crossHidden: document.querySelector('#crossWrap').hidden, chipsHidden: document.querySelector('#chipsWrap').hidden, brandHidden: document.querySelector('#brandBar').hidden, subHidden: document.querySelector('#subChipsWrap').hidden, h: document.querySelector('.panel-h')?.textContent, toast: document.querySelector('#toast')?.textContent })""")
        check("회귀: 저장함 탭 → 교차 필·필터 줄 숨김 · 카테고리 필터 초기화 토스트",
              sv["crossHidden"] and sv["chipsHidden"] and sv["brandHidden"] and sv["subHidden"] and sv["h"] == "저장함" and "필터를 초기화" in (sv["toast"] or ""),
              json.dumps(sv, ensure_ascii=False))
        page.click('#tabbar .tab[data-tab="settings"]')
        page.wait_for_timeout(450)
        st = page.evaluate("""() => ({ h: document.querySelector('.panel-h')?.textContent, foot: document.querySelector('.foot-note')?.textContent, src: [...document.querySelectorAll('.set-h')].find((h) => h.textContent.includes('데이터 출처'))?.textContent || '', srcRows: document.querySelectorAll('.src-row').length })""")
        check("회귀: 설정 탭 — 버전 v1.5.0 · 데이터 출처 22/22곳 정상 · 출처 22곳",
              st["h"] == "설정" and st["foot"].startswith("오늘의쇼핑 v1.5.0") and "22/22곳 정상" in (st["src"] or "") and st["srcRows"] == 22, f"{st['foot'][:44]} / {st['src'][:30]} / rows {st['srcRows']}")
        page.click('#tabbar .tab[data-tab="rank"]')
        page.wait_for_timeout(400)
        back_rank = page.evaluate("() => ({ title: document.querySelector('.feed-title')?.textContent.trim(), sub: document.querySelector('.feed-sub')?.textContent, chipsHidden: document.querySelector('#chipsWrap').hidden, crossHidden: document.querySelector('#crossWrap').hidden, brandHidden: document.querySelector('#brandBar').hidden })")
        check("회귀: 랭킹 탭 복귀 — 전체 랭킹 · 필터 줄 다시 표시", back_rank["title"] == "전체 통합 랭킹" and num(back_rank["sub"]) == TOTAL and not back_rank["chipsHidden"] and not back_rank["crossHidden"] and not back_rank["brandHidden"], json.dumps(back_rank, ensure_ascii=False))

        # 다크 모드 전환
        page.click('#tabbar .tab[data-tab="settings"]')
        page.wait_for_timeout(350)
        page.click('[data-theme-opt="dark"]')
        page.wait_for_timeout(350)
        dk = page.evaluate("() => ({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor })")
        page.click('#tabbar .tab[data-tab="rank"]')
        page.wait_for_timeout(450)
        dk2 = page.evaluate("""() => { const c = document.querySelector('#brandChips .brand-chip'); const s = document.querySelector('#subChipsWrap'); return { theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor, overflow: document.documentElement.scrollWidth - window.innerWidth, chipBg: c ? getComputedStyle(c).backgroundColor : null }; }""")
        check("다크 모드: 설정에서 전환 · 배경 #0B0E16 · 랭킹 화면 가로 넘침 0",
              dk["theme"] == "dark" and dk["bg"] == "rgb(11, 14, 22)" and dk2["theme"] == "dark" and dk2["bg"] == "rgb(11, 14, 22)" and dk2["overflow"] <= 0,
              json.dumps(dk2, ensure_ascii=False))
        ctx.close()

        # ═════════ 7) 마무리: pageerror · console error ═════════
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
