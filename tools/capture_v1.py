#!/usr/bin/env python3
"""오늘의쇼핑 v1.0 검증 + 스크린샷 3장 (1440px 라이트 · 390×844 다크 · 390×844 패딩 탭).

실행: python3 tools/capture_v1.py
출력: downloads/oneulshopping_v1_light.png · _dark.png · _padding.png
"""
import functools
import http.server
import json
import os
import socketserver
import threading
import time

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8798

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
  const imgs = [...document.querySelectorAll('.hero img, .item img')].filter((i) => {
    const r = i.getBoundingClientRect();
    return r.top < innerHeight + 240 && r.bottom > -240;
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
    page.wait_for_timeout(150)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    httpd = serve()
    url = f"http://127.0.0.1:{PORT}/index.html"
    with sync_playwright() as p:
        # ───────── 1) 데스크톱 1440 라이트 ─────────
        print("\n[1] 데스크톱 1440×1100 · 라이트")
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1440, "height": 1100}, device_scale_factor=1, color_scheme="light", locale="ko-KR")
        page = ctx.new_page()
        page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
        page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)
        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".hero", timeout=15000)

        info = page.evaluate("""() => ({
            stats: document.querySelector('#statLine').textContent,
            chips: [...document.querySelectorAll('#catChips .chip')].map(c => c.textContent.trim()),
            heroBadge: document.querySelector('.hero-badge')?.textContent,
            heroName: document.querySelector('.hero-name')?.textContent,
            heroPrice: document.querySelector('.hero .price')?.textContent,
            items: document.querySelectorAll('.item').length,
            title: document.querySelector('.feed-title')?.textContent,
            appW: document.querySelector('.app').getBoundingClientRect().width,
            listCols: getComputedStyle(document.querySelector('.list')).gridTemplateColumns,
            fontOk: document.fonts.check('16px Pretendard'),
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            docH: document.documentElement.scrollHeight,
            theme: document.documentElement.dataset.theme,
            guide: document.querySelector('#guideLine').textContent,
        })""")
        print("   ", json.dumps(info, ensure_ascii=False)[:600])
        check("1440: 헤더 통계 표시", "상품" in info["stats"] and "곳" in info["stats"], info["stats"])
        check("1440: 품목 칩 8개(패딩·니트·긴팔·바지·신발·뷰티·리빙·식품)", info["chips"] == ["패딩", "니트", "긴팔", "바지", "신발", "뷰티", "리빙", "식품"], str(info["chips"]))
        check("1440: 1위 히어로 표시", bool(info["heroName"]) and "1위" in info["heroBadge"], f"{info['heroBadge']} / {info['heroName'][:30]}")
        check("1440: 첫 화면 60개(히어로1 + 리스트59)", info["items"] == 59, str(info["items"]))
        check("1440: 데스크톱 2열 그리드", info["listCols"].count(" ") >= 1, info["listCols"][:60])
        check("1440: Pretendard 로드", info["fontOk"])
        check("1440: 가로 넘침 없음", info["overflow"] <= 0, str(info["overflow"]))
        check("1440: 라이트 테마", info["theme"] == "light", info["theme"])
        check("1440: 가이드 1줄 표시", "종합" in info["guide"], info["guide"])
        wait_images(page)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v1_light.png"))
        ctx.close()
        browser.close()

        # ───────── 2) 모바일 390×844 다크 ─────────
        print("\n[2] 모바일 390×844 · 다크")
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme="dark", locale="ko-KR", is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
        page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)
        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".hero", timeout=15000)
        dark = page.evaluate("""() => ({
            stat: document.querySelector('#statLine').textContent,
            statClipped: document.querySelector('#statLine').scrollWidth > document.querySelector('#statLine').clientWidth + 1,
            theme: document.documentElement.dataset.theme,
            bg: getComputedStyle(document.body).backgroundColor,
            dockVisible: !!document.querySelector('#dock').getBoundingClientRect().width,
            dockW: document.querySelector('.tabbar').getBoundingClientRect().width,
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            heroH: document.querySelector('.hero').getBoundingClientRect().height,
            itemNameSize: getComputedStyle(document.querySelector('.p-name')).fontSize,
        })""")
        print("   ", json.dumps(dark, ensure_ascii=False))
        check("390 다크: 다크 테마 적용", dark["theme"] == "dark" and dark["bg"] == "rgb(11, 14, 22)", f"{dark['theme']} {dark['bg']}")
        check("390 다크: 가로 넘침 없음", dark["overflow"] <= 0, str(dark["overflow"]))
        check("390 다크: 독 표시(캡슐)", 340 <= dark["dockW"] <= 440, str(round(dark["dockW"])))
        check("390 다크: 상태줄 한 줄 안 잘림", (not dark["statClipped"]) and "건" in dark["stat"], dark["stat"])
        wait_images(page)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v1_dark.png"))
        ctx.close()
        browser.close()

        # ───────── 3) 모바일 390×844 라이트 · 패딩 탭 ─────────
        print("\n[3] 모바일 390×844 · 라이트 · 패딩 탭")
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme="light", locale="ko-KR", is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
        page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)
        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".hero", timeout=15000)
        page.click('#catChips .chip[data-cat="padding"]')
        page.wait_for_timeout(350)
        pad = page.evaluate("""() => ({
            title: document.querySelector('.feed-title').textContent.trim(),
            badge: document.querySelector('.hero-badge')?.textContent,
            sub: document.querySelector('.feed-sub')?.textContent,
            chipOn: document.querySelector('#catChips .chip.is-on')?.dataset.cat,
            items: document.querySelectorAll('.item').length,
            heroName: document.querySelector('.hero-name')?.textContent,
        })""")
        print("   ", json.dumps(pad, ensure_ascii=False)[:400])
        check("패딩 탭: 칩 활성", pad["chipOn"] == "padding")
        check("패딩 탭: 히어로 배지 '패딩 1위'", pad["badge"] == "패딩 1위", str(pad["badge"]))
        check("패딩 탭: 제목 '패딩 랭킹'", "패딩" in pad["title"], pad["title"])
        wait_images(page)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v1_padding.png"))

        # ───────── 4) 인터랙션 검증 (모바일 라이트) ─────────
        print("\n[4] 인터랙션")
        n0 = len(CONSOLE_ERRORS)
        # 4-1 정렬: 할인순 → 1위 히어로가 최고 할인율
        page.click('#sortSeg .seg-btn[data-sort="discount"]')
        page.wait_for_timeout(250)
        disc1 = page.evaluate("() => document.querySelector('.hero-foot .disc')?.textContent")
        check("할인순: 히어로 할인율 표시", bool(disc1), str(disc1))
        page.click('#sortSeg .seg-btn[data-sort="score"]')
        page.wait_for_timeout(200)

        print("   [console so far]", len(CONSOLE_ERRORS) - n0)
        # 4-2 지금 화제 / N곳 인기
        page.click("#hotChip")
        page.wait_for_timeout(250)
        hot_on = page.evaluate("() => ({on: document.querySelector('#hotChip').classList.contains('is-on'), title: document.querySelector('.feed-title').textContent})")
        check("지금 화제 필터", hot_on["on"] and "화제" in hot_on["title"], hot_on["title"].strip())
        page.click("#hotChip")
        page.wait_for_timeout(200)

        print("   [console so far]", len(CONSOLE_ERRORS) - n0)
        # 4-3 쇼핑몰 시트
        page.click("#mallSheetBtn")
        page.wait_for_timeout(350)
        sheet = page.evaluate("() => ({hidden: document.querySelector('#mallSheet').hidden, n: document.querySelectorAll('#mallGrid .mall-btn').length})")
        check("쇼핑몰 시트 열림 · 전체+14곳 = 15개", (not sheet["hidden"]) and sheet["n"] == 15, str(sheet))
        page.screenshot(path=os.path.join(OUT_DIR, "_tmp_sheet.png"))
        page.click('#mallGrid .mall-btn[data-mall="musinsa"]')
        page.wait_for_timeout(300)
        page.click("#mallApplyBtn")
        page.wait_for_timeout(300)
        after_mall = page.evaluate("() => ({title: document.querySelector('.feed-title').textContent.trim(), sub: document.querySelector('.feed-sub').textContent})")
        check("쇼핑몰 필터: 무신사만", "무신사" in after_mall["title"], after_mall["title"] + " / " + after_mall["sub"])
        # 초기화
        page.click("#mallSheetBtn")
        page.wait_for_timeout(250)
        page.click("#mallResetBtn")
        page.wait_for_timeout(250)
        page.click("#mallSheetClose")
        page.wait_for_timeout(250)

        print("   [console so far]", len(CONSOLE_ERRORS) - n0)
        # 4-4 저장 (히어로) → 저장함
        page.click(".hero [data-save]")
        page.wait_for_timeout(250)
        saved = page.evaluate("() => ({badge: document.querySelector('#savedBadge').textContent, hidden: document.querySelector('#savedBadge').hidden})")
        check("저장: 헤더 배지 1", (not saved["hidden"]) and saved["badge"] == "1", str(saved))
        page.click('#tabbar .tab[data-tab="saved"]')
        page.wait_for_timeout(300)
        sv = page.evaluate("() => ({h: document.querySelector('.panel-h')?.textContent, items: document.querySelectorAll('.item').length, seg: document.querySelector('#savedSeg .seg-btn.is-on')?.textContent})")
        check("저장함 탭: 저장한 상품 1개", sv["h"] == "저장함" and sv["items"] == 1, str(sv))
        page.click('#savedSeg .seg-btn[data-savedview="recent"]')
        page.wait_for_timeout(200)
        print("   [console so far]", len(CONSOLE_ERRORS) - n0)
        # 4-5 뷰티 탭
        page.click('#tabbar .tab[data-tab="beauty"]')
        page.wait_for_timeout(350)
        beauty = page.evaluate("""() => {
            const hero = document.querySelector('.hero-name')?.textContent;
            return { title: document.querySelector('.feed-title').textContent.trim(), hero, tabs: document.querySelectorAll('#tabbar .tab').length };
        }""")
        check("뷰티 탭: '뷰티 랭킹'", "뷰티" in beauty["title"], beauty["title"])
        check("하단 독 4탭", beauty["tabs"] == 4, str(beauty["tabs"]))

        print("   [console so far]", len(CONSOLE_ERRORS) - n0)
        # 4-6 설정 탭
        page.click('#tabbar .tab[data-tab="settings"]')
        page.wait_for_timeout(300)
        st = page.evaluate("""() => ({h: document.querySelector('.panel-h')?.textContent, src: document.querySelectorAll('.src-row').length, links: [...document.querySelectorAll('.link-row a')].map(a=>a.getAttribute('href')), weights: document.querySelectorAll('.weight-list li').length})""")
        check("설정 탭: 출처 14곳 · 약관 링크", st["h"] == "설정" and st["src"] == 14 and "./privacy.html" in st["links"] and st["weights"] == 4, str(st))

        print("   [console so far]", len(CONSOLE_ERRORS) - n0)
        # 4-7 다크 토글 (설정)
        page.click('#themeSeg .seg-btn[data-theme-opt="dark"]')
        page.wait_for_timeout(250)
        th = page.evaluate("() => document.documentElement.dataset.theme")
        check("설정: 다크 모드 전환", th == "dark", th)
        page.click('#themeSeg .seg-btn[data-theme-opt="system"]')
        page.wait_for_timeout(200)

        print("   [console so far]", len(CONSOLE_ERRORS) - n0)
        # 4-8 이미지 깨짐 fallback
        page.click('#tabbar .tab[data-tab="rank"]')
        page.wait_for_timeout(350)
        broken = page.evaluate("""() => {
            const img = document.querySelector('.item .thumb img');
            img.dispatchEvent(new Event('error'));
            return img.parentElement.classList.contains('is-broken');
        }""")
        check("썸네일 깨짐 → fallback 클래스", broken)

        print("   [console so far]", len(CONSOLE_ERRORS) - n0)
        # 4-9 ↑/↓ 유리 버튼
        page.evaluate("window.scrollTo(0, 1400)")
        page.wait_for_timeout(300)
        fab = page.evaluate("() => ({hidden: document.querySelector('#scrollFab').hidden, dir: document.querySelector('#scrollFab').dataset.dir, show: document.querySelector('#scrollFab').classList.contains('is-show')})")
        check("↑/↓ 유리 버튼: 스크롤 중에만 표시(↑)", (not fab["hidden"]) and fab["show"] and fab["dir"] == "up", str(fab))
        page.wait_for_timeout(1900)
        faded = page.evaluate("() => document.querySelector('#scrollFab').classList.contains('is-show')")
        check("↑/↓ 유리 버튼: 1.5초 정지 후 자동 숨김", faded is False, str(faded))

        print("   [console so far]", len(CONSOLE_ERRORS) - n0)
        # 4-10 더 보기
        page.evaluate("window.scrollTo(0, 0)")
        page.click('#sortSeg .seg-btn[data-sort="score"]')
        page.wait_for_timeout(200)
        before = page.evaluate("() => document.querySelectorAll('.item').length")
        page.click("[data-more]")
        page.wait_for_timeout(250)
        after = page.evaluate("() => document.querySelectorAll('.item').length")
        check("더 보기: 59 → 119개", after == before + 60, f"{before} → {after}")
        print("   [phase4 console errors]", len(CONSOLE_ERRORS) - n0)
        ctx.close()
        browser.close()

    httpd.shutdown()
    if os.path.exists(os.path.join(OUT_DIR, "_tmp_sheet.png")):
        os.remove(os.path.join(OUT_DIR, "_tmp_sheet.png"))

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
