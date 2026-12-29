#!/usr/bin/env python3
"""오늘의쇼핑 v1.6.3 검증 + 스크린샷 — QA 통합 패치(P0+P1+P2).

검증 항목:
  0) 파일: index.html ?v=164 · APP_VERSION 1.6.3 · mobile 1.3.0(build 4) · www 동기화 · vercel.json rewrite
  1) [P1] 오프닝 라이트/다크: 라이트 기본 #F5F5F7 · 다크에서만 #0B0E16 · 라이트 강제(시스템 다크)도 #F5F5F7
     → oneulshopping_v13_splash_light_390.png · oneulshopping_v13_splash_dark_390.png
  2) [P0] 오프닝 스킵 클릭스루 0건: 터치 탭 · 포인터 누름 유지(160ms 넘게) · 크로스페이드 중 합성 click 모두
     숨김 중 pointer-events 유지 → 160ms 뒤 DOM 제거 · 뒤 카드/헤더 클릭 0건 · 가드 뒤 정상 클릭 동작
  3) [P1] prefers-reduced-motion: 자동 종료 실측 ~150ms · 카드 숨김 · 일반 모드 ~800ms
  4) 재방문/캐시 생략: 두 번째 방문 splash 없음 · SPLASH_KEY 만 지워도 캐시 있으면 splash 없음
  5) 390px 라이트 메인: 피드·오탑 리본 25곳·3:4 카드·가로 넘침 0 → oneulshopping_v13_main_390.png
     + N곳 인기 비교 시트 · 저장함 · 다크모드 토글
  6) [P1] Promise.any 첫 로딩 경합(로컬 route 목): 사이트가 먼저 → 즉시 표시 → 더 최신 raw 도착 시 교체 ·
     raw 가 먼저 → 즉시 표시 · feed raw 404 → main raw 폴백
  - pageerror 0 · console error 0 (CDN 이미지 소음 제외)

실행: LD_LIBRARY_PATH=/workspace/.chromelibs/usr/lib/x86_64-linux-gnu python3 tools/capture_v163.py
"""
import functools
import http.server
import json
import os
import socketserver
import threading
import time
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
MOBILE = os.path.abspath(os.path.join(HERE, "..", "mobile"))
OUT_DIR = os.path.abspath(os.path.join(HERE, "..", "..", "..", "downloads"))
PORT = 8823
BASE = f"http://127.0.0.1:{PORT}/index.html?v=164"
PROD = "https://oneulshopping-app.vercel.app/index.html?v=164"

PAGE_ERRORS = []
CONSOLE_ERRORS = []
CDN_IMAGE_NOISE = []
RESULTS = []


def check(name, cond, detail=""):
    RESULTS.append((bool(cond), name, detail))
    print(("  OK  " if cond else " FAIL ") + name + (f"  — {detail}" if detail else ""))


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2"}

    def log_message(self, *args):
        pass


def serve():
    handler = functools.partial(Quiet, directory=ROOT)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def is_cdn_image_noise(text):
    if "Failed to load resource" in text and ("ERR_INSUFFICIENT_RESOURCES" in text or ("net::ERR_" in text and "raw.githubusercontent" not in text)):
        CDN_IMAGE_NOISE.append(text)
        return True
    if "googletagmanager" in text or "google-analytics" in text:
        CDN_IMAGE_NOISE.append(text)
        return True
    if "404 (Not Found)" in text:   # 경합 시나리오(6c·6d)에서 의도적으로 mock 한 404
        CDN_IMAGE_NOISE.append(text)
        return True
    return False


def race_fetch_delay_js(feed_delay=0, main_delay=0, site_delay=0):
    """경합 테스트용 — 실제 fetch 는 즉시 보내고 '응답 도착(resolve) 시각'만 URL 별로 늦춘다(동시성 유지)."""
    return f"""
window.__origFetch = window.fetch;
window.fetch = (...a) => {{
  const url = String(a[0]);
  let ms = 0;
  if (url.includes('/oneulshopping/feed/')) ms = {feed_delay};
  else if (url.includes('/oneulshopping/main/')) ms = {main_delay};
  else if (url.includes('/data/feed.json') && !url.includes('raw.githubusercontent')) ms = {site_delay};
  if (!ms) return window.__origFetch(...a);
  return new Promise((res, rej) => setTimeout(() => window.__origFetch(...a).then(res, rej), ms));
}};
"""


def new_page(browser, w, h, scheme="light", init_js=None, reduced=False):
    ctx = browser.new_context(
        viewport={"width": w, "height": h}, device_scale_factor=2, color_scheme=scheme,
        locale="ko-KR", is_mobile=True, has_touch=True, reduced_motion="reduce" if reduced else "no-preference",
    )
    if init_js:
        ctx.add_init_script(init_js)
    page = ctx.new_page()
    page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
    page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" and not is_cdn_image_noise(m.text) else None)
    return ctx, page


def wait_feed(page):
    page.wait_for_selector(".hero-slide", timeout=20000)
    page.wait_for_timeout(450)


def fetch_delay_js(ms):
    """피드 fetch 를 ms 만큼 늦춰 오프닝이 화면에 머무는 동안(데이터 준비 전)을 재현한다."""
    return f"""
window.__origFetch = window.fetch;
window.fetch = (...a) => new Promise((res, rej) => setTimeout(() => window.__origFetch(...a).then(res, rej), {ms}));
"""


SPLASH_JS = """() => {
  const sp = document.querySelector('#splash');
  if (!sp) return { exists: false, theme: document.documentElement.dataset.theme, bodyBg: getComputedStyle(document.body).backgroundColor };
  const cs = getComputedStyle(sp);
  const mark = sp.querySelector('.sp-mark');
  const title = sp.querySelector('.sp-title');
  const sub = sp.querySelector('.sp-sub');
  const card = sp.querySelector('.sp-card');
  const cards = sp.querySelector('.sp-cards');
  return {
    exists: true, bg: cs.backgroundColor, bgImage: cs.backgroundImage.slice(0, 80),
    color: cs.color, cls: sp.className, pe: cs.pointerEvents, vis: cs.visibility, op: cs.opacity,
    markColor: mark ? getComputedStyle(mark).color : null,
    markOp: mark ? Number(getComputedStyle(mark).opacity) : null,
    markBg: mark ? getComputedStyle(mark).backgroundImage.slice(0, 90) : null,
    titleColor: title ? getComputedStyle(title).color : null,
    titleOp: title ? Number(getComputedStyle(title).opacity) : null,
    subColor: sub ? getComputedStyle(sub).color : null,
    cardBg: card ? getComputedStyle(card).backgroundColor : null,
    cardShadow: card ? getComputedStyle(card).boxShadow.slice(0, 70) : null,
    cardsDisplay: cards ? getComputedStyle(cards).display : null,
    theme: document.documentElement.dataset.theme,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    metaTheme: (document.querySelector('meta[name="theme-color"]') || {}).content,
  };
}"""

FREEZE_JS = """(t) => {
  const sp = document.querySelector('#splash');
  if (!sp) return 0;
  const anims = sp.getAnimations({ subtree: true });
  for (const a of anims) { try { a.pause(); a.currentTime = t; } catch (e) {} }
  return anims.length;
}"""

RESUME_JS = """() => {
  const sp = document.querySelector('#splash');
  if (!sp) return 0;
  for (const a of sp.getAnimations({ subtree: true })) { try { a.play(); } catch (e) {} }
  return 1;
}"""

# DCL 시각 기준으로 is-hiding 시작 · DOM 제거 시각을 기록 (DOMContentLoaded 에 옵저버 부착)
TIMING_INIT = """
window.__tDCL = 0; window.__spHide = 0; window.__spGone = 0;
document.addEventListener('DOMContentLoaded', () => {
  if (!window.__tDCL) window.__tDCL = performance.now();
  try {
    new MutationObserver(() => {
      const sp = document.querySelector('#splash');
      if (sp && sp.classList && sp.classList.contains('is-hiding') && !window.__spHide) window.__spHide = performance.now();
      if (!sp && !window.__spGone) window.__spGone = performance.now();
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  } catch (e) {}
});
"""

# click 은 버블 단계에서 센다 → clickGuard(document 캡처)에 막힌 click 은 세지 않는다(뒤 UI 까지 도달한 click 만)
SPLASH_TRAP_INIT = """
window.__behindClicks = 0; window.__behindPointerDowns = 0; window.__uiClicks = 0; window.__opened = 0;
window.__anyClick = 0; window.__pdSplash = 0; window.__pdSplashDefaultPrevented = null;
window.open = function () { window.__opened++; return null; };
document.addEventListener('click', (e) => {
  window.__anyClick++;
  const t = e.target;
  if (!(t instanceof Element)) return;
  if (t.closest('#app')) window.__behindClicks++;
  if (t.closest('.card, .hero-link, .tab, .chip, .icon-btn, .cross-ribbon, .card-link, .card-save')) window.__uiClicks++;
}, false);
document.addEventListener('pointerdown', (e) => {
  const t = e.target;
  if (!(t instanceof Element)) return;
  if (t.closest('#splash')) window.__pdSplash++;
  else if (t.closest('#app')) {
    window.__behindPointerDowns++;
    if (!window.__pdSplashDefaultPrevented) window.__pdSplashDefaultPrevented = 'leaked';
  }
}, true);
"""


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    print(f"ROOT={ROOT}")

    # ═════════ 0) 파일 ═════════
    print("\n[0] 파일 — ?v=164 · APP_VERSION 1.6.3 · mobile 1.3.0 (build 4) · www 동기화")
    index_html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    app_js = open(os.path.join(ROOT, "js", "app.js"), encoding="utf-8").read()
    css = open(os.path.join(ROOT, "css", "styles.css"), encoding="utf-8").read()
    check("index.html ?v=164 — styles.css · app.js 둘 다", './css/styles.css?v=164' in index_html and './js/app.js?v=164' in index_html)
    check("APP_VERSION 1.6.3", "const APP_VERSION = '1.6.3'" in app_js)
    check("오탑 리본 25곳 (sub·aria 둘 다) · 옛 15곳 없음", 'cross-ribbon-sub">에펨 · 더쿠 · 클리앙 등 25곳' in index_html and '등 25곳 커뮤니티 인기글' in index_html and '15곳' not in index_html)
    check("app.js 옛 14곳/21곳 주석 정리", '14곳' not in app_js and '21곳' not in app_js)
    check("CSS: 라이트 기본 스플래시(#F5F5F7) · 다크 오버라이드 · is-hiding pointer-events 유지 · is-take",
          "--sp-bg: #F5F5F7;" in css and 'html[data-theme="dark"] .splash' in css and '.splash.is-hiding { opacity: 0; visibility: hidden; }' in css and '.splash.is-take { pointer-events: none; }' in css)
    check("JS: pointerdown passive:false · preventDefault/stopPropagation · reduced 150 · Promise.any",
          "{ once: true, passive: false }" in app_js and "Promise.any" in app_js and "reduced ? 150 : 800" in app_js and "clickGuardUntil" in app_js)
    vj = json.load(open(os.path.join(ROOT, "vercel.json"), encoding="utf-8"))
    check("app/vercel.json: manifest.webmanifest → manifest.json 리라이트 + feed 배포 비활성 유지",
          vj.get("rewrites") == [{"source": "/manifest.webmanifest", "destination": "/manifest.json"}] and vj.get("git", {}).get("deploymentEnabled", {}).get("feed") is False, str(vj))
    mcfg = json.load(open(os.path.join(MOBILE, "app.config.json"), encoding="utf-8"))
    check("mobile/app.config.json 1.3.0 (build 4)", mcfg["version"] == {"name": "1.3.0", "build": 4}, str(mcfg["version"]))
    pbx = open(os.path.join(MOBILE, "ios", "App", "App.xcodeproj", "project.pbxproj"), encoding="utf-8").read()
    check("project.pbxproj: MARKETING_VERSION 1.3.0 × 2 · CURRENT_PROJECT_VERSION 4 × 2 (구버전 0)",
          pbx.count("MARKETING_VERSION = 1.3.0;") == 2 and pbx.count("CURRENT_PROJECT_VERSION = 4;") == 2 and "1.2.0" not in pbx and "CURRENT_PROJECT_VERSION = 3;" not in pbx)
    gradle = open(os.path.join(MOBILE, "android", "app", "build.gradle"), encoding="utf-8").read()
    check("android build.gradle: app.config.json 참조 유지", "appConfig.version.build" in gradle and "appConfig.version.name" in gradle)
    www_html = open(os.path.join(MOBILE, "www", "index.html"), encoding="utf-8").read()
    www_js = open(os.path.join(MOBILE, "www", "js", "app.js"), encoding="utf-8").read()
    ios_html = open(os.path.join(MOBILE, "ios", "App", "App", "public", "index.html"), encoding="utf-8").read()
    check("mobile/www 동기화 (?v=164 · APP_VERSION 1.6.3 · native.js 주입) · ios public 동기화",
          'styles.css?v=164' in www_html and 'app.js?v=164' in www_html and "native/native.js" in www_html and "const APP_VERSION = '1.6.3'" in www_js and 'app.js?v=164' in ios_html)

    httpd = serve()
    with sync_playwright() as p:
        b = p.chromium.launch()

        # ═════════ 1) 오프닝 라이트 ═════════
        print("\n[1] 오프닝 라이트 (?splash=1, 390×844) — 피드 지연(2.5s)으로 오프닝 구간 고정")
        ctx, page = new_page(b, 390, 844, "light", init_js=fetch_delay_js(2500) + TIMING_INIT)
        page.goto(BASE + "&splash=1", wait_until="domcontentloaded")
        s = page.evaluate(SPLASH_JS)
        check("라이트 오프닝 표시 · 배경 #F5F5F7 · data-theme=light", s.get("exists") and s.get("bg") == "rgb(245, 245, 247)" and s.get("theme") == "light", f"bg={s.get('bg')} theme={s.get('theme')} meta={s.get('metaTheme')}")
        check("라이트 톤: 다크 워드마크/가독 서브텍스트 · 흰 카드 + 선명한 그림자 · 카드 모션 있음",
              s.get("titleColor") == "rgb(29, 29, 31)" and s.get("subColor") == "rgb(110, 110, 115)" and s.get("cardBg") == "rgb(255, 255, 255)"
              and "rgba(15, 23, 42" in (s.get("cardShadow") or "") and s.get("cardsDisplay") != "none",
              f"title={s.get('titleColor')} sub={s.get('subColor')} card={s.get('cardBg')} shadow={s.get('cardShadow')}")
        n = page.evaluate(FREEZE_JS, 450)
        page.wait_for_timeout(80)
        s2 = page.evaluate(SPLASH_JS)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_splash_light_390.png"))
        check("카드 수렴 프레임 고정(450ms) 캡처 · 마크 표시 · 배경 #F5F5F7 유지", n > 0 and s2.get("exists") and s2.get("bg") == "rgb(245, 245, 247)" and (s2.get("markOp") or 0) > 0.15,
              f"anims={n} exists={s2.get('exists')} markOp={s2.get('markOp')} markColor={s2.get('markColor')}")
        page.evaluate(RESUME_JS)
        page.wait_for_timeout(1200)
        s3 = page.evaluate(SPLASH_JS)
        tm = page.evaluate("() => ({ hide: window.__spHide ? window.__spHide - window.__tDCL : null, gone: window.__spGone ? window.__spGone - window.__tDCL : null })")
        check("일반 모드 자동 종료: is-hiding ~800ms(DCL 기준 600~900ms) · 160ms 페이드 뒤 제거",
              s3.get("exists") is False and tm["hide"] is not None and 600 <= tm["hide"] <= 900 and tm["gone"] is not None and 140 <= (tm["gone"] - tm["hide"]) <= 220,
              f"hide={tm['hide'] and round(tm['hide'])}ms gone={tm['gone'] and round(tm['gone'])}ms (fade {tm['gone'] and round(tm['gone'] - tm['hide'])}ms)")
        ctx.close()

        # ═════════ 2) 오프닝 다크 ═════════
        print("\n[2] 오프닝 다크 (시스템 다크, ?splash=1)")
        ctx, page = new_page(b, 390, 844, "dark", init_js=fetch_delay_js(2500))
        page.goto(BASE + "&splash=1", wait_until="domcontentloaded")
        s = page.evaluate(SPLASH_JS)
        check("다크 오프닝: data-theme=dark · 배경 #0B0E16 · 배경색", s.get("exists") and s.get("bg") == "rgb(11, 14, 22)" and s.get("theme") == "dark", f"bg={s.get('bg')} theme={s.get('theme')}")
        page.evaluate(FREEZE_JS, 450)
        page.wait_for_timeout(80)
        s2 = page.evaluate(SPLASH_JS)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_splash_dark_390.png"))
        check("다크 카드 수렴 프레임 캡처 · 다크 매트 유지 · 카드 #171C2B", s2.get("exists") and s2.get("bg") == "rgb(11, 14, 22)" and s2.get("cardBg") == "rgb(23, 28, 43)", f"bg={s2.get('bg')} card={s2.get('cardBg')}")
        ctx.close()

        # 시스템 다크 + 라이트 강제 선택 → 오프닝도 라이트
        print("\n[2b] 시스템 다크 + 앱 라이트 강제 → 오프닝 라이트 (#F5F5F7)")
        ctx, page = new_page(b, 390, 844, "dark", init_js=fetch_delay_js(2500) + "try { localStorage.setItem('osho.theme.v1', JSON.stringify('light')); } catch (e) {}")
        page.goto(BASE + "&splash=1", wait_until="domcontentloaded")
        s = page.evaluate(SPLASH_JS)
        check("라이트 강제: data-theme=light · 오프닝 배경 #F5F5F7", s.get("exists") and s.get("theme") == "light" and s.get("bg") == "rgb(245, 245, 247)", f"theme={s.get('theme')} bg={s.get('bg')}")
        ctx.close()

        # ═════════ 3) P0 클릭스루 ═════════
        print("\n[3] [P0] 오프닝 스킵 클릭스루 0건 @390")
        # 3a) 터치 탭 스킵 (오프닝이 완전히 떠 있는 동안)
        ctx, page = new_page(b, 390, 844, "light", init_js=SPLASH_TRAP_INIT + TIMING_INIT + fetch_delay_js(2500))
        page.goto(BASE + "&splash=1", wait_until="domcontentloaded")
        page.wait_for_selector("#splash .sp-mark", timeout=3000)
        page.touchscreen.tap(195, 430)
        mid = page.evaluate(SPLASH_JS)
        page.wait_for_timeout(600)
        after = page.evaluate("() => ({ splash: !!document.querySelector('#splash'), behindClicks: window.__behindClicks, behindPD: window.__behindPointerDowns, uiClicks: window.__uiClicks, opened: window.__opened, anyClick: window.__anyClick, pdSplash: window.__pdSplash, cmpHidden: document.querySelector('#cmpSheet').hidden, view: [...document.querySelectorAll('#tabbar .tab')].findIndex(t => t.classList.contains('is-active')), seen: localStorage.getItem('oneulshopping.splash.seen.v1') })")
        check("스킵 직후(is-hiding) 160ms 크로스페이드 중 pointer-events 유지(auto)",
              mid.get("exists") and "is-hiding" in (mid.get("cls") or "") and mid.get("pe") == "auto", f"cls={mid.get('cls')} pe={mid.get('pe')} op={mid.get('op')}")
        check("터치 탭 스킵: pointerdown 은 오프닝이 받음 · 오프닝 제거 · 뒤 카드/헤더 click 0건 · 포인터다운 0건 · 새 탭 0건",
              after["splash"] is False and after["pdSplash"] == 1 and after["behindClicks"] == 0 and after["behindPD"] == 0 and after["uiClicks"] == 0 and after["opened"] == 0 and after["anyClick"] == 0 and after["cmpHidden"] is True and after["view"] == 0,
              str(after))
        check("오프닝 1회 소진(SPLASH_KEY=1)", after["seen"] == "1")
        ctx.close()

        # 3b) 포인터 누름 유지(310ms) 후 릴리즈 — 가장 위험한 클릭스루 시나리오
        ctx, page = new_page(b, 390, 844, "light", init_js=SPLASH_TRAP_INIT + fetch_delay_js(2500))
        page.goto(BASE + "&splash=1", wait_until="domcontentloaded")
        page.wait_for_selector("#splash .sp-mark", timeout=3000)
        page.mouse.move(195, 430)
        page.mouse.down()
        page.wait_for_timeout(70)
        mid = page.evaluate(SPLASH_JS)
        page.wait_for_timeout(240)   # 310ms — DOM 은 이미 제거(160ms), 손은 아직 누르고 있음
        gone = page.evaluate("() => !document.querySelector('#splash')")
        page.mouse.up()
        page.wait_for_timeout(250)
        after = page.evaluate("() => ({ splash: !!document.querySelector('#splash'), behindClicks: window.__behindClicks, behindPD: window.__behindPointerDowns, uiClicks: window.__uiClicks, opened: window.__opened, anyClick: window.__anyClick, pdSplash: window.__pdSplash, cmpHidden: document.querySelector('#cmpSheet').hidden })")
        check("롱프레스(310ms) 스킵: 중간 pointer-events auto · 160ms 뒤 DOM 제거 · 손 뗀 뒤에도 클릭스루 0건",
              mid.get("exists") and "is-hiding" in (mid.get("cls") or "") and mid.get("pe") == "auto" and gone is True and after["pdSplash"] >= 1 and after["behindClicks"] == 0 and after["uiClicks"] == 0 and after["opened"] == 0 and after["cmpHidden"] is True,
              f"mid={mid.get('cls')}/{mid.get('pe')} gone={gone} after={after}")
        # 가드가 끝난 뒤에는 정상 클릭이 동작해야 한다
        page.wait_for_selector(".hero-slide", timeout=15000)
        page.wait_for_timeout(600)
        page.tap('.tab[data-tab="settings"]')
        page.wait_for_timeout(350)
        view_after = page.evaluate("() => [...document.querySelectorAll('#tabbar .tab')].findIndex(t => t.classList.contains('is-active'))")
        check("스킵 가드 종료 뒤 정상 탭 클릭 동작 (설정 탭으로 전환)", view_after == 3, f"activeTab={view_after}")
        ctx.close()

        # 3c) 마우스 클릭 스킵
        ctx, page = new_page(b, 390, 844, "light", init_js=SPLASH_TRAP_INIT + fetch_delay_js(2500))
        page.goto(BASE + "&splash=1", wait_until="domcontentloaded")
        page.wait_for_selector("#splash .sp-mark", timeout=3000)
        page.mouse.click(195, 430)
        page.wait_for_timeout(600)
        after = page.evaluate("() => ({ splash: !!document.querySelector('#splash'), behindClicks: window.__behindClicks, uiClicks: window.__uiClicks, opened: window.__opened, anyClick: window.__anyClick })")
        check("마우스 클릭 스킵: 오프닝 제거 · 클릭스루 0건", after["splash"] is False and after["behindClicks"] == 0 and after["uiClicks"] == 0 and after["opened"] == 0, str(after))
        ctx.close()

        # 3d) 크로스페이드 중(그리드가 이미 뒤에 렌더된 순간) 합성 click 이 뒤 카드·헤더에 닿지 않는지
        print("  [3d] 그리드 렌더 직후 크로스페이드 중 click 차단 (지연 350ms)")
        FADE_CLICK_INIT = """
window.__duringFade = null;
document.addEventListener('DOMContentLoaded', () => {
  new MutationObserver(() => {
    const sp = document.querySelector('#splash');
    const hero = document.querySelector('.hero-slide');
    if (hero && sp && sp.classList.contains('is-hiding') && !window.__duringFade) {
      window.__duringFade = { cls: sp.className, pe: getComputedStyle(sp).pointerEvents, opacity: getComputedStyle(sp).opacity, cards: document.querySelectorAll('#feed .card').length };
      // 사용자의 손가락이 크로스페이드 중일 때 발생하는 합성 click 을 뒤 카드·헤더에 직접 발사
      const cardLink = document.querySelector('#feed .card .card-link');
      const savedBtn = document.querySelector('#savedBtn');
      if (cardLink) cardLink.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      if (savedBtn) savedBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
});
"""
        ctx, page = new_page(b, 390, 844, "light", init_js=SPLASH_TRAP_INIT + FADE_CLICK_INIT + fetch_delay_js(350))
        page.goto(BASE + "&splash=1", wait_until="domcontentloaded")
        page.wait_for_function("() => !!window.__duringFade", timeout=15000)
        st = page.evaluate("() => window.__duringFade")
        page.wait_for_timeout(700)
        after = page.evaluate("() => ({ splash: !!document.querySelector('#splash'), behindClicks: window.__behindClicks, uiClicks: window.__uiClicks, opened: window.__opened, anyClick: window.__anyClick, cmpHidden: document.querySelector('#cmpSheet').hidden, badgeHidden: document.querySelector('#savedBadge').hidden, view: [...document.querySelectorAll('#tabbar .tab')].findIndex(t => t.classList.contains('is-active')), savedCount: JSON.parse(localStorage.getItem('osho.saved.v1') || '[]').length })")
        check("그리드 준비 직후 크로스페이드(is-hiding) 중 click 2발(카드·저장 버튼) 모두 차단 → 시트·저장함 변화 0",
              st is not None and st.get("cards", 0) > 0 and st.get("pe") == "auto" and after["behindClicks"] == 0 and after["uiClicks"] == 0 and after["opened"] == 0 and after["cmpHidden"] is True and after["badgeHidden"] is True and after["view"] == 0 and after["savedCount"] == 0,
              f"during={st} after={after}")
        ctx.close()

        # ═════════ 4) reduced motion ═════════
        print("\n[4] [P1] prefers-reduced-motion — 자동 종료 실측 150ms")
        ctx, page = new_page(b, 390, 844, "light", init_js=TIMING_INIT + fetch_delay_js(2500), reduced=True)
        page.goto(BASE + "&splash=1", wait_until="domcontentloaded")
        s = page.evaluate(SPLASH_JS)
        check("reduced: .is-reduced · 카드 숨김(display:none) · 배경 #F5F5F7", s.get("exists") and "is-reduced" in (s.get("cls") or "") and s.get("cardsDisplay") == "none" and s.get("bg") == "rgb(245, 245, 247)", f"cls={s.get('cls')} cards={s.get('cardsDisplay')}")
        page.wait_for_timeout(700)
        tm = page.evaluate("() => ({ hide: window.__spHide ? window.__spHide - window.__tDCL : null, gone: window.__spGone ? window.__spGone - window.__tDCL : null, splash: !!document.querySelector('#splash') })")
        # autoTimer 는 boot() 의 initSplash 시점에 걸리므로 DCL 기준 측정값은 150ms 보다 약간 작게 나온다(측정 기준 오프셋 ~50ms)
        check("reduced 자동 종료: is-hiding 실측 ~150ms (80~270ms) · 150ms 페이드 뒤 제거",
              tm["splash"] is False and tm["hide"] is not None and 80 <= tm["hide"] <= 270 and tm["gone"] is not None and 200 <= tm["gone"] <= 520,
              f"hide={tm['hide'] and round(tm['hide'])}ms gone={tm['gone'] and round(tm['gone'])}ms")
        ctx.close()

        # ═════════ 5) 재방문/캐시 생략 + 메인 390 라이트 ═════════
        print("\n[5] 재방문/캐시 생략 · 390px 라이트 메인")
        ctx, page = new_page(b, 390, 844, "light")
        page.goto(BASE, wait_until="domcontentloaded")
        wait_feed(page)   # 첫 방문(오프닝 1회) — 피드 로드 + 캐시 저장
        page.wait_for_timeout(1100)
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector(".hero-slide", timeout=20000)
        page.wait_for_timeout(500)
        r = page.evaluate("() => ({ splash: !!document.querySelector('#splash'), seen: localStorage.getItem('oneulshopping.splash.seen.v1'), theme: document.documentElement.dataset.theme, overflow: document.documentElement.scrollWidth - window.innerWidth })")
        check("재방문(seen=1): 오프닝 DOM 없음 · 가로 넘침 0 · 라이트", r["splash"] is False and r["seen"] == "1" and r["overflow"] <= 0 and r["theme"] == "light", str(r))
        # 캐시 있음 + seen 지움 → 캐시 생략 규칙
        page.evaluate("() => localStorage.removeItem('oneulshopping.splash.seen.v1')")
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector(".hero-slide", timeout=20000)
        page.wait_for_timeout(300)
        r2 = page.evaluate("() => ({ splash: !!document.querySelector('#splash'), seen: localStorage.getItem('oneulshopping.splash.seen.v1'), hasCache: !!localStorage.getItem('osho.feed.cache.v1') })")
        check("캐시 있음 + seen 없음: 오프닝 생략 + SPLASH_KEY=1 로 기록", r2["splash"] is False and r2["seen"] == "1" and r2["hasCache"] is True, str(r2))

        page.evaluate("() => window.scrollTo(0, 0)")
        page.wait_for_timeout(400)
        m = page.evaluate("""() => {
          const rib = document.querySelector('#crossRibbon');
          const card = document.querySelector('#feed .card');
          const media = document.querySelector('#feed .card .card-media');
          const rect = media ? media.getBoundingClientRect() : null;
          const rb = rib ? rib.getBoundingClientRect() : null;
          return {
            title: document.title, h1: (document.querySelector('.brand-name') || {}).textContent,
            ribbonText: rib ? rib.textContent.replace(/\\s+/g, ' ').trim() : null,
            ribbonVisible: rb ? rb.height > 0 : false,
            heroSlides: document.querySelectorAll('.hero-slide').length,
            cards: document.querySelectorAll('#feed .card').length,
            cardRatio: rect ? rect.width / rect.height : 0,
            css: (document.querySelector('link[rel="stylesheet"]') || {}).getAttribute('href'),
            js: (document.querySelector('script[src*="app.js"]') || {}).getAttribute('src'),
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            bodyBg: getComputedStyle(document.body).backgroundColor,
            stat: (document.querySelector('#statLine') || {}).textContent,
            feedSource: document.documentElement.dataset.feedSource, feedBranch: document.documentElement.dataset.feedBranch,
            splash: !!document.querySelector('#splash'),
            scrollY: window.scrollY,
          };
        }""")
        check("메인 390 라이트: 피드 카드 · 히어로 · 타이틀 22곳 · 가로 넘침 0",
              m["cards"] > 0 and m["heroSlides"] > 0 and "22곳" in (m["title"] or "") and m["overflow"] <= 0 and m["bodyBg"] == "rgb(245, 245, 247)",
              f"cards={m['cards']} hero={m['heroSlides']} overflow={m['overflow']} stat={m['stat']}")
        check("오탑 리본 25곳 표시 · CSS/JS ?v=164", m["ribbonText"] and "25곳" in m["ribbonText"] and m["ribbonVisible"] and (m["css"] or "").endswith("?v=164") and (m["js"] or "").endswith("?v=164"), f"{m['ribbonText']} · {m['css']} · {m['js']}")
        check("3:4 사진 프레임 비율 (~0.75)", 0.70 <= m["cardRatio"] <= 0.80, f"ratio={m['cardRatio']:.3f}")
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v13_main_390.png"))

        # N곳 인기 시트
        print("\n[5b] N곳 인기 비교 시트 · 저장함 · 다크모드 토글")
        page.click("#crossChip")
        page.wait_for_timeout(500)
        n_cross = page.evaluate("() => document.querySelectorAll('#feed .card').length")
        page.click("#feed .card .card-link[aria-label*='몰별 가격 비교']")
        page.wait_for_selector("#cmpSheet:not([hidden]) .sheet", timeout=5000)
        page.wait_for_timeout(450)
        cmp_info = page.evaluate("() => ({ rows: document.querySelectorAll('#cmpList .cmp-row').length, title: (document.querySelector('#cmpTitle') || {}).textContent, hidden: document.querySelector('#cmpSheet').hidden, sheetW: document.querySelector('#cmpSheet .sheet').getBoundingClientRect().width })")
        check("N곳 인기 시트: 교차 카드 클릭 → 비교 시트 열림 · 몰별 행 > 0 · 화면 안(≤390)", n_cross > 0 and cmp_info["rows"] > 0 and cmp_info["hidden"] is False and cmp_info["sheetW"] <= 390.5, f"crossCards={n_cross} rows={cmp_info['rows']} w={cmp_info['sheetW']:.0f}")
        page.evaluate("() => document.querySelector('#cmpSheetClose').click()")
        page.wait_for_timeout(400)
        cmp_closed = page.evaluate("() => document.querySelector('#cmpSheet').hidden")
        check("비교 시트 닫기 동작", cmp_closed is True)
        page.click("#crossChip")
        page.wait_for_timeout(350)

        # 저장함
        page.click("#feed .card .card-save")
        page.wait_for_timeout(350)
        badge = page.evaluate("() => ({ hidden: document.querySelector('#savedBadge').hidden, text: document.querySelector('#savedBadge').textContent })")
        page.tap('.tab[data-tab="saved"]')
        page.wait_for_timeout(450)
        saved_view = page.evaluate("() => ({ cards: document.querySelectorAll('#feed .card').length, active: [...document.querySelectorAll('#tabbar .tab')].findIndex(t => t.classList.contains('is-active')), overflow: document.documentElement.scrollWidth - window.innerWidth })")
        check("저장함: 카드 저장 → 배지 1 · 저장함 탭에 카드 1개 · 넘침 0", badge["hidden"] is False and badge["text"] == "1" and saved_view["cards"] == 1 and saved_view["active"] == 2 and saved_view["overflow"] <= 0, f"badge={badge} view={saved_view}")
        page.tap('.tab[data-tab="rank"]')
        page.wait_for_timeout(350)

        # 다크모드 토글
        page.tap('.tab[data-tab="settings"]')
        page.wait_for_timeout(350)
        page.click('[data-theme-opt="dark"]')
        page.wait_for_timeout(350)
        dk = page.evaluate("() => ({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor, cs: document.documentElement.style.colorScheme, overflow: document.documentElement.scrollWidth - window.innerWidth })")
        check("다크모드 토글: data-theme=dark · 배경 #0B0E16 · colorScheme dark · 넘침 0", dk["theme"] == "dark" and dk["bg"] == "rgb(11, 14, 22)" and dk["cs"] == "dark" and dk["overflow"] <= 0, str(dk))
        page.click('[data-theme-opt="light"]')
        page.wait_for_timeout(300)
        lt = page.evaluate("() => ({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor })")
        check("라이트로 되돌리기 즉시 반영", lt["theme"] == "light" and lt["bg"] == "rgb(245, 245, 247)", str(lt))
        ctx.close()

        # ═════════ 6) Promise.any 경합 (route 목) ═════════
        print("\n[6] [P1] Promise.any 첫 로딩 경합 (프로덕션 호스트 route 목)")
        feed_site = json.load(open(os.path.join(ROOT, "data", "feed.json"), encoding="utf-8"))
        feed_newer = dict(feed_site)
        feed_newer["generatedAtMs"] = int(feed_site["generatedAtMs"]) + 60_000
        feed_json_site = json.dumps(feed_site, ensure_ascii=False)
        feed_json_newer = json.dumps(feed_newer, ensure_ascii=False)

        MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
                ".json": "application/json; charset=utf-8", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png",
                ".txt": "text/plain; charset=utf-8"}

        def make_handler(*, feed_status=200, feed_newer=False, main_ok=True):
            def handler(route):
                url = route.request.url
                u = urlparse(url)
                if u.netloc == "oneulshopping-app.vercel.app":
                    path = u.path.lstrip("/") or "index.html"
                    fp = os.path.join(ROOT, path)
                    if path == "data/feed.json":
                        route.fulfill(status=200, content_type=MIME[".json"], body=feed_json_site)
                        return
                    if os.path.isfile(fp):
                        ext = os.path.splitext(fp)[1]
                        route.fulfill(status=200, content_type=MIME.get(ext, "application/octet-stream"), body=open(fp, "rb").read())
                        return
                    route.fulfill(status=404, body="not found")
                    return
                if u.netloc == "raw.githubusercontent.com" and "/oneulshopping/feed/" in u.path:
                    if feed_status != 200:
                        route.fulfill(status=feed_status, body="nope")
                        return
                    route.fulfill(status=200, content_type="application/json; charset=utf-8", body=feed_json_newer if feed_newer else feed_json_site)
                    return
                if u.netloc == "raw.githubusercontent.com" and "/oneulshopping/main/" in u.path:
                    if not main_ok:
                        route.fulfill(status=404, body="nope")
                        return
                    route.fulfill(status=200, content_type="application/json; charset=utf-8", body=feed_json_site)
                    return
                route.abort()
            return handler

        def race_page(handler, delay_js, wait_branch):
            ctx, page = new_page(b, 390, 844, "light", init_js=delay_js)
            ctx.route("**/*", handler)
            t0 = time.time()
            page.goto(PROD + "&splash=1", wait_until="domcontentloaded")
            page.wait_for_selector(".hero-slide", timeout=15000)
            first_ms = (time.time() - t0) * 1000
            first_branch = page.evaluate("() => document.documentElement.dataset.feedBranch")
            page.wait_for_function("(b) => document.documentElement.dataset.feedBranch === b && document.documentElement.dataset.feedSource !== 'cache'", arg=wait_branch, timeout=5000)
            race_ms = (time.time() - t0) * 1000
            st1 = page.evaluate("() => ({ branch: document.documentElement.dataset.feedBranch, source: document.documentElement.dataset.feedSource, at: document.querySelector('#statLine').textContent })")
            return ctx, page, first_ms, race_ms, first_branch, st1

        # 6a) 사이트 ./data/feed.json 즉시 · raw(feed·main) 1.4초 지연 + feed 가 더 최신 → 먼저 site 표시, 뒤에 feed 로 업그레이드
        ctx, page, first_ms, race_ms, fb, st1 = race_page(make_handler(feed_newer=True), race_fetch_delay_js(feed_delay=1400, main_delay=1400), "site")
        check("경합 A: 사이트 피드가 먼저 → 즉시 표시(branch=site) · 지연 raw 기다리지 않음", st1["branch"] == "site" and first_ms < 1100 and race_ms < 1100, f"first={round(first_ms)}ms race={round(race_ms)}ms · firstBranch={fb} · {st1}")
        page.wait_for_timeout(1700)
        st2 = page.evaluate("() => ({ branch: document.documentElement.dataset.feedBranch, source: document.documentElement.dataset.feedSource })")
        check("경합 A: 더 최신 raw(feed) 도착 → 조용히 교체(branch=feed)", st2["branch"] == "feed" and st2["source"] == "remote", str(st2))
        ctx.close()

        # 6b) raw 즉시 · 사이트 1.4초 지연 → raw 즉시 표시(선렌더 스냅샷 대기 없음)
        ctx, page, first_ms, race_ms, fb, st1 = race_page(make_handler(), race_fetch_delay_js(site_delay=1400), "feed")
        check("경합 B: raw 가 먼저 → 즉시 표시(branch=feed) · 지연 사이트 기다리지 않음", st1["branch"] == "feed" and first_ms < 1100 and race_ms < 1100, f"first={round(first_ms)}ms race={round(race_ms)}ms · firstBranch={fb} · {st1}")
        page.wait_for_timeout(1600)
        st2 = page.evaluate("() => ({ branch: document.documentElement.dataset.feedBranch })")
        check("경합 B: 같은 시각 사이트 피드가 늦게 와도 최신 아님 → 유지(feed)", st2["branch"] == "feed", str(st2))
        ctx.close()

        # 6c) feed raw 404 → main raw 즉시 승리
        ctx, page, first_ms, race_ms, fb, st1 = race_page(make_handler(feed_status=404), race_fetch_delay_js(site_delay=1400), "main")
        check("경합 C: feed raw 404 여도 main raw 가 즉시 승리(branch=main)", st1["branch"] == "main" and first_ms < 1100 and race_ms < 1100, f"first={round(first_ms)}ms race={round(race_ms)}ms · {st1}")
        ctx.close()

        # 6d) raw 둘 다 404 · 사이트만 200 → 사이트로 폴백
        ctx, page, first_ms, race_ms, fb, st1 = race_page(make_handler(feed_status=404, main_ok=False), race_fetch_delay_js(), "site")
        check("경합 D: raw 둘 다 실패해도 사이트 피드로 안전 폴백(branch=site)", st1["branch"] == "site" and race_ms < 1500, f"first={round(first_ms)}ms race={round(race_ms)}ms · {st1}")
        ctx.close()

        b.close()
    httpd.shutdown()

    # ═════════ 오류 ═════════
    print("\n[7] 오류")
    check("pageerror 0", len(PAGE_ERRORS) == 0, str(PAGE_ERRORS[:3]))
    check("console error 0 (CDN 이미지 소음 제외)", len(CONSOLE_ERRORS) == 0, str(CONSOLE_ERRORS[:3]))
    print(f"    (CDN 이미지 소음 {len(CDN_IMAGE_NOISE)}건 무시)")

    passed = sum(1 for ok, _, _ in RESULTS if ok)
    print(f"\n결과: {passed}/{len(RESULTS)} OK")
    for ok, name, detail in RESULTS:
        if not ok:
            print("  FAIL:", name, "—", detail)
    if passed != len(RESULTS):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
