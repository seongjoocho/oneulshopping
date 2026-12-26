#!/usr/bin/env python3
"""오늘의쇼핑 v1.5.1 검증 + 스크린샷 (3,000건+ 대량 피드 성능 보호 · 브랜드 시트 200개 더 보기).

- app/data/feed.json(FEED_PATH 로 바꿀 수 있음)을 그대로 서빙해 배포본과 같은 조건으로 검증한다.
- 검증 항목:
  1) 피드 로드 · 22/22곳 정상 · 3,000건대 건수 · v1.5.1 · ?v=151
  2) 초기 그리드 60개 + '더 보기'(60개씩) · 히어로 3장 · 1위 중복 없음
  3) 브랜드 검색 시트: 처음 200개 + '더 보기'(200개씩) · 검색 시 전체에서 찾기 · 열기/더보기 속도
  4) 카테고리 2단 시트 · 부족했던 가방·모자·잡화 / 라이프·리빙 / 상의 / 스커트·원피스 증가 확인
  5) 회귀: 정렬 4단 · 지금 화제 · N곳 인기 · 설정(22/22곳) · 다크모드
  6) 390px 가로 넘침 0 · pageerror 0 · console error 0

실행: LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v151.py
출력: downloads/oneulshopping_v151_main_390.png · _more_390.png · _brandsheet_390.png · _acc_390.png · _catsheet_390.png · _dark_390.png
"""
import functools
import http.server
import json
import os
import re
import socketserver
import threading
import time

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8817
HOST = "oneulshopping-app.vercel.app"
BASE = f"http://{HOST}:{PORT}/index.html"
FEED_PATH = os.environ.get("FEED_PATH") or os.path.join(ROOT, "data", "feed.json")

FEED = json.load(open(FEED_PATH, encoding="utf-8"))
FEED_BODY = json.dumps(FEED, ensure_ascii=False)
COLS = FEED["cols"]
SITES = FEED["sites"]
TOTAL = len(FEED["products"])
SITE_BY_ID = {s["id"]: s for s in SITES}

PAGE_ERRORS = []
CONSOLE_ERRORS = []
CDN_IMAGE_NOISE = []
RESULTS = []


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


def is_cdn_image_noise(text):
    if "Failed to load resource" in text and ("ERR_INSUFFICIENT_RESOURCES" in text or "net::ERR_" in text and "raw.githubusercontent" not in text):
        CDN_IMAGE_NOISE.append(text)
        return True
    return False


def new_page(browser, w=390, h=844, scheme="light"):
    ctx = browser.new_context(
        viewport={"width": w, "height": h}, device_scale_factor=2, color_scheme=scheme,
        locale="ko-KR", is_mobile=True, has_touch=True,
    )

    def _route(route):
        r = route.request
        url = r.url
        if "raw.githubusercontent.com/seongjoocho/oneulshopping/feed/app/data/feed.json" in url:
            route.fulfill(status=200, content_type="application/json; charset=utf-8", body=FEED_BODY)
            return
        if "raw.githubusercontent.com/seongjoocho/oneulshopping/main/app/data/feed.json" in url:
            route.fulfill(status=200, content_type="application/json; charset=utf-8", body=FEED_BODY)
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


def wait_feed(page):
    page.wait_for_selector(".hero-slide", timeout=20000)
    page.wait_for_timeout(450)


def num(text):
    m = re.search(r"[\d,]+", text or "")
    return int(m.group(0).replace(",", "")) if m else -1


def overflow(page):
    return page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")


def cat_rows(page):
    return page.evaluate("""() => [...document.querySelectorAll('#catMinor .cat-minor-btn')].map((b) => ({
      label: b.querySelector('.cat-minor-label')?.textContent.trim() || '',
      count: parseInt((b.querySelector('.cat-minor-count')?.textContent || '0').replace(/[^0-9]/g, ''), 10) || 0,
      macro: b.dataset.sheetMacro, sub: b.dataset.sheetSub || '', type: b.dataset.sheetType || '' }))""")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    print(f"FEED {FEED_PATH} · generatedAt={FEED.get('generatedAt')} · {TOTAL}건 · totals={FEED.get('totals')} · 사이트 {len(SITES)}곳")
    httpd = serve()

    with sync_playwright() as p:
        b = p.chromium.launch(args=[f"--host-resolver-rules=MAP {HOST} 127.0.0.1"])

        # ═════════ 1) 로드 · 초기 그리드 60 · 더 보기 ═════════
        print("\n[1] 로드 · 초기 그리드 · 더 보기 · 버전")
        ctx, page = new_page(b)
        t0 = time.monotonic()
        page.goto(BASE, wait_until="networkidle")
        wait_feed(page)
        load_ms = int((time.monotonic() - t0) * 1000)
        info = page.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          return {
            source: document.documentElement.dataset.feedSource,
            branch: document.documentElement.dataset.feedBranch,
            stats: q('#statLine')?.textContent || '',
            sub: q('.feed-sub')?.textContent || '',
            css: q('link[rel="stylesheet"]')?.getAttribute('href') || '',
            js: q('script[src*="app.js"]')?.getAttribute('src') || '',
            heroSlides: document.querySelectorAll('.hero-slide').length,
            dots: document.querySelectorAll('.hero-dot').length,
            cards: document.querySelectorAll('.card').length,
            firstRank: q('.card .rank-chip')?.textContent,
            gridHasTop: [...document.querySelectorAll('.card')].some((c) => c.dataset.id === q('.hero-slide .hero-link')?.dataset.open),
            moreText: q('[data-more]')?.textContent.replace(/\\s+/g, ' ').trim() || '',
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            fontOk: document.fonts.check('16px Pretendard'),
            sortBtns: [...document.querySelectorAll('#sortSeg .seg-btn')].map((b) => b.dataset.sort + ':' + b.textContent.trim()),
            macros: [...document.querySelectorAll('#macroChips .chip')].map((c) => c.textContent.trim()),
            uniqueCards: new Set([...document.querySelectorAll('.card')].map((c) => c.dataset.id)).size,
          };
        }""")
        print("   ", json.dumps({k: info[k] for k in ["source", "branch", "stats", "sub", "cards", "moreText", "overflow"]}, ensure_ascii=False)[:420])
        t = FEED.get("totals") or {}
        check("피드: 22/22곳 정상 · 3,000건 이상", t.get("sitesTotal") == 22 and t.get("sitesOk") == 22 and TOTAL >= 3000, f"{t} / TOTAL {TOTAL}")
        check("로드: data-feed-source=remote · data-feed-branch=feed", info["source"] == "remote" and info["branch"] == "feed", f"{info['source']} / {info['branch']}")
        check("상태줄: 라이브 건수 · 22곳 표시", f"{TOTAL:,}건" in info["stats"] and "22곳" in info["stats"], info["stats"])
        check("홈: 피드 건수 = 피드 파일과 일치", info["sub"] == f"{TOTAL:,}개", info["sub"])
        check("버전: v1.5.1 · ?v=151 (CSS · JS)", "v=151" in info["css"] and "v=151" in info["js"], f"{info['css']} / {info['js']}")
        exp_rest = TOTAL - 1 - 60
        check("초기 그리드 60개 · 1위 중복 없음(첫 카드 2위) · 중복 카드 0",
              info["cards"] == 60 and info["uniqueCards"] == 60 and info["firstRank"] == "2" and info["gridHasTop"] is False,
              f"cards {info['cards']} rank {info['firstRank']}")
        check("'더 보기' 버튼 · 남은 개수 표시", f"{exp_rest:,}개 남음" in info["moreText"], info["moreText"])
        check("히어로 3장 · 점 3개 · 정렬 4단", info["heroSlides"] == 3 and info["dots"] == 3 and info["sortBtns"] == ["score:종합", "popular:인기순", "discount:할인순", "rising:급상승"], str(info["sortBtns"]))
        check("390px 가로 넘침 0 · Pretendard 로드", info["overflow"] <= 0 and info["fontOk"], f"overflow {info['overflow']}")
        print(f"    로드→첫 그리드 표시: {load_ms}ms")
        page.wait_for_timeout(800)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v151_main_390.png"))

        # 더 보기 클릭 → 60개 추가
        t1 = time.monotonic()
        page.click("[data-more]")
        page.wait_for_function("() => document.querySelectorAll('.card').length >= 120", timeout=8000)
        more_ms = int((time.monotonic() - t1) * 1000)
        after_more = page.evaluate("""() => ({
          cards: document.querySelectorAll('.card').length,
          moreText: document.querySelector('[data-more]')?.textContent.replace(/\\s+/g, ' ').trim() || '',
          overflow: document.documentElement.scrollWidth - window.innerWidth })""")
        check("더 보기 → 카드 120개 · 남은 개수 60 감소", after_more["cards"] == 120 and f"{exp_rest - 60:,}개 남음" in after_more["moreText"] and after_more["overflow"] <= 0,
              f"cards {after_more['cards']} · {after_more['moreText']}")
        print(f"    더 보기(+60카드) 렌더: {more_ms}ms")
        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v151_more_390.png"))

        # ═════════ 2) 브랜드 검색 시트 200개 + 더 보기 ═════════
        print("\n[2] 브랜드 검색 시트 — 200개씩 더 보기 · 검색")
        t2 = time.monotonic()
        page.click("#brandMoreBtn")
        page.wait_for_selector("#brandSheet:not([hidden]) #brandList .brand-row", timeout=8000)
        sheet_ms = int((time.monotonic() - t2) * 1000)
        bs = page.evaluate("""() => ({
          rows: document.querySelectorAll('#brandList .brand-row').length,
          more: document.querySelector('#brandList [data-brand-more]')?.textContent.replace(/\\s+/g, ' ').trim() || '',
          desc: document.querySelector('#brandSheetDesc')?.textContent || '',
          overflow: document.documentElement.scrollWidth - window.innerWidth })""")
        total_brands = num(bs["desc"].split("개 브랜드")[0].replace("전체", ""))
        check("브랜드 시트: 처음 200개만 렌더 (고유 브랜드 1,000개+ 보호)", bs["rows"] == 200 and "개 남음" in bs["more"], f"rows {bs['rows']} · total {total_brands} · {bs['more']}")
        check("브랜드 시트 열기: 1초 이내 렌더", sheet_ms <= 1000, f"{sheet_ms}ms")
        print(f"    브랜드 시트 열기(200행): {sheet_ms}ms · {bs['desc']}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v151_brandsheet_390.png"))

        t3 = time.monotonic()
        page.click("#brandList [data-brand-more]")
        page.wait_for_function("() => document.querySelectorAll('#brandList .brand-row').length >= 400", timeout=8000)
        more_bs_ms = int((time.monotonic() - t3) * 1000)
        rows400 = page.evaluate("() => document.querySelectorAll('#brandList .brand-row').length")
        check("브랜드 시트 '더 보기' → 400개", rows400 == 400, f"rows {rows400} · {more_bs_ms}ms")
        print(f"    브랜드 시트 더 보기(+200행): {more_bs_ms}ms")

        page.fill("#brandSearch", "나이키")
        page.wait_for_timeout(250)
        srch = page.evaluate("""() => ({
          rows: document.querySelectorAll('#brandList .brand-row').length,
          names: [...document.querySelectorAll('#brandList .brand-row-name')].map((x) => x.textContent.trim()).slice(0, 6),
          more: document.querySelector('#brandList [data-brand-more]') ? true : false,
          overflow: document.documentElement.scrollWidth - window.innerWidth })""")
        check("브랜드 검색 '나이키': 전체에서 찾고 결과 200개 이하", 1 <= srch["rows"] <= 200 and all("나이키" in n for n in srch["names"]), f"rows {srch['rows']} · {srch['names'][:4]}")
        page.fill("#brandSearch", "")
        page.wait_for_timeout(250)
        rows_reset = page.evaluate("() => document.querySelectorAll('#brandList .brand-row').length")
        check("검색어 지우면 200개로 초기화", rows_reset == 200, f"rows {rows_reset}")
        page.click("#brandSheetClose")
        page.wait_for_timeout(250)

        # ═════════ 3) 카테고리 2단 시트 — 부족 품목 증가 확인 ═════════
        print("\n[3] 카테고리 시트 · 부족 품목(가방·모자·잡화 / 라이프·리빙 / 상의 / 스커트·원피스)")
        page.click("#tabbar .tab[data-tab='category']")
        page.wait_for_selector("#catSheet:not([hidden]) #catMinor .cat-minor-btn", timeout=6000)
        major = page.evaluate("() => [...document.querySelectorAll('#catMajor .cat-major-btn')].map((b) => ({ id: b.dataset.major, label: b.querySelector('.cat-major-label')?.textContent.trim(), count: parseInt((b.querySelector('.cat-major-count')?.textContent || '0').replace(/[^0-9]/g, ''), 10) || 0 }))")
        major_counts = {m["id"]: m["count"] for m in major}
        print("    대분류:", json.dumps(major_counts, ensure_ascii=False))

        page.click("#catMajor [data-major='acc']")
        page.wait_for_timeout(200)
        acc = cat_rows(page)
        acc_map = {r["label"]: r["count"] for r in acc}
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v151_catsheet_390.png"))

        page.click("#catMajor [data-major='life']")
        page.wait_for_timeout(200)
        life = {r["label"]: r["count"] for r in cat_rows(page)}

        page.click("#catMajor [data-major='apparel']")
        page.wait_for_timeout(200)
        app = {r["label"]: r["count"] for r in cat_rows(page)}

        check("가방·모자·잡화: 66건 → 확대 (가방·모자 칸 존재)", major_counts.get("acc", 0) > 66 and acc_map.get("가방", 0) >= 3, f"acc {major_counts.get('acc')} · {acc_map}")
        check("라이프·푸드 리빙: 61건 → 확대", life.get("리빙", 0) > 61, f"living {life.get('리빙')} · life {major_counts.get('life')}")
        check("의류 상의: 42건 → 확대 · 스커트·원피스 칸 존재", app.get("상의", 0) > 42 and (app.get("스커트", 0) >= 3 or app.get("원피스", 0) >= 3), f"top {app.get('상의')} · skirt {app.get('스커트')} · onepiece {app.get('원피스')}")
        check("카테고리 시트 열기: 가로 넘침 0", overflow(page) <= 0, f"overflow {overflow(page)}")
        page.click("#catSheetClose")
        page.wait_for_timeout(250)

        # 가방·모자·잡화 매크로 진입 → 서브칩 · 스크린샷
        page.click("#macroChips .chip[data-macro='acc']")
        page.wait_for_timeout(450)
        acc_view = page.evaluate("""() => ({
          title: document.querySelector('.feed-title')?.textContent.trim() || '',
          sub: document.querySelector('.feed-sub')?.textContent || '',
          subs: [...document.querySelectorAll('#subChips .subchip')].map((b) => b.textContent.replace(/\\s+/g, ' ').trim()),
          cards: document.querySelectorAll('.card').length,
          overflow: document.documentElement.scrollWidth - window.innerWidth })""")
        check("가방·모자·잡화 선택: 소분류 칩(가방·모자·액세서리) · 그리드 정상", "가방·모자·잡화 랭킹" in acc_view["title"] and acc_view["cards"] == 60 and acc_view["overflow"] <= 0 and any("가방" in s for s in acc_view["subs"]), f"{acc_view['title']} · {acc_view['subs'][:4]}")
        page.wait_for_timeout(600)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v151_acc_390.png"))
        page.click("#allChip")
        page.wait_for_timeout(350)

        # ═════════ 4) 회귀: 정렬 · 필터 · 설정 ═════════
        print("\n[4] 회귀: 정렬 4단 · 지금 화제 · N곳 인기 · 설정")
        for sort in ["popular", "discount", "rising", "score"]:
            page.click(f"#sortSeg .seg-btn[data-sort='{sort}']")
            page.wait_for_timeout(200)
            ok = page.evaluate("() => document.querySelectorAll('.card').length")
            if sort == "rising":
                check("급상승 정렬: 카드 렌더 · NEW/▲ 배지 존재", ok == 60 and page.evaluate("() => document.querySelectorAll('.rise-badge').length") > 0, f"cards {ok}")
        page.click("#hotChip")
        page.wait_for_timeout(250)
        hot_n = feed_sub = num(page.evaluate("() => document.querySelector('.feed-sub')?.textContent || ''"))
        check("지금 화제 필터: 0건 아님", hot_n > 0, f"{hot_n}개")
        page.click("#hotChip")
        page.wait_for_timeout(200)
        page.click("#crossChip")
        page.wait_for_timeout(250)
        cross_n = num(page.evaluate("() => document.querySelector('.feed-sub')?.textContent || ''"))
        check("N곳 인기 필터: 0건 아님", cross_n > 0, f"{cross_n}개")
        page.click("#crossChip")
        page.wait_for_timeout(250)

        page.click("#settingsBtn")
        page.wait_for_timeout(350)
        settings = page.evaluate("""() => ({
          ver: [...document.querySelectorAll('.foot-note')].map((x) => x.textContent).join(' ') || '',
          sites: document.querySelectorAll('.src-row').length,
          products: document.querySelector('.set-note')?.textContent || '',
          overflow: document.documentElement.scrollWidth - window.innerWidth })""")
        check("설정: v1.5.1 표시 · 22곳 출처", "v1.5.1" in settings["ver"] and settings["sites"] == 22 and settings["overflow"] <= 0, f"{settings['ver'][:90]} · sites {settings['sites']}")
        page.click("#tabbar .tab[data-tab='rank']")
        page.wait_for_timeout(300)

        # ═════════ 5) 다크모드 ═════════
        print("\n[5] 다크모드 390")
        ctx_d, page_d = new_page(b, scheme="dark")
        page_d.goto(BASE, wait_until="networkidle")
        wait_feed(page_d)
        page_d.wait_for_timeout(700)
        dark = page_d.evaluate("""() => ({
          theme: document.documentElement.dataset.theme,
          bg: getComputedStyle(document.body).backgroundColor,
          cards: document.querySelectorAll('.card').length,
          overflow: document.documentElement.scrollWidth - window.innerWidth })""")
        check("다크모드: 카드 60 · 가로 넘침 0", dark["cards"] == 60 and dark["overflow"] <= 0, json.dumps(dark, ensure_ascii=False))
        page_d.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v151_dark_390.png"))
        ctx_d.close()

        # ═════════ 6) pageerror · console error ═════════
        print("\n[6] 오류 0 확인")
        check("pageerror 0", len(PAGE_ERRORS) == 0, str(PAGE_ERRORS[:3]))
        check("console error 0 (CDN 이미지 노이즈 제외)", len(CONSOLE_ERRORS) == 0, str(CONSOLE_ERRORS[:3]))
        if CDN_IMAGE_NOISE:
            print(f"    (CDN 이미지 노이즈 {len(CDN_IMAGE_NOISE)}건은 제외)")
        ctx.close()
        b.close()

    httpd.shutdown()

    fails = [r for r in RESULTS if not r[0]]
    print(f"\n총 {len(RESULTS)}항목 · OK {len(RESULTS) - len(fails)} · FAIL {len(fails)}")
    for _, name, detail in fails:
        print("  FAIL:", name, "—", detail)
    raise SystemExit(1 if fails else 0)


if __name__ == "__main__":
    main()
