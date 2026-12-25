#!/usr/bin/env python3
"""오늘의쇼핑 v1.1 검증 + 스크린샷 (1440 라이트 · 390 다크 · 아우터 · 식품 · 뷰티 · 설정 · 할인순 · 교차/N곳 인기).

실행: python3 tools/capture_v11.py
출력: downloads/oneulshopping_v11_light.png · _dark.png · _food.png · _beauty.png · _settings.png · _outer.png · _discount.png · _cross.png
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
PORT = 8799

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
    return r.top < innerHeight + 600 && r.bottom > -600;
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


def overlap_js():
    """맨 아래로 스크롤한 뒤 독과 마지막 콘텐츠가 겹치는지 측정"""
    return """() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      return new Promise((res) => setTimeout(() => {
        const dock = document.querySelector('#dock').getBoundingClientRect();
        const els = [...document.querySelectorAll('#feed .item, #feed .more-btn, #feed .foot-note, #feed .set-sec:last-of-type, #feed .panel')];
        const last = els[els.length - 1];
        const r = last ? last.getBoundingClientRect() : null;
        res({ dockTop: Math.round(dock.top), lastBottom: r ? Math.round(r.bottom) : null, gap: r ? Math.round(dock.top - r.bottom) : null, scrollY: Math.round(scrollY) });
      }, 350));
    }"""


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    httpd = serve()
    url = f"http://127.0.0.1:{PORT}/index.html"
    with sync_playwright() as p:
        # ───────── 1) 데스크톱 1440×1100 · 라이트 ─────────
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
            heroFoot: document.querySelector('.hero-foot')?.textContent.replace(/\\s+/g, ' ').trim(),
            heroName: document.querySelector('.hero-name')?.textContent,
            items: document.querySelectorAll('.item').length,
            title: document.querySelector('.feed-title')?.textContent,
            listCols: getComputedStyle(document.querySelector('.list')).gridTemplateColumns,
            fontOk: document.fonts.check('16px Pretendard'),
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            theme: document.documentElement.dataset.theme,
            guide: document.querySelector('#guideLine').textContent,
            eager: document.querySelectorAll('.hero img[loading="eager"], .item img[loading="eager"]').length,
            lazy: document.querySelectorAll('.item img[loading="lazy"]').length,
            savedBtnDisplay: getComputedStyle(document.querySelector('#savedBtn')).display,
            discWithoutOrig: [...document.querySelectorAll('.item, .hero')].filter(el => el.querySelector('.disc') && !el.querySelector('.orig')).length,
            sampleBadges: [...document.querySelectorAll('.item .price')].length,
        })""")
        print("   ", json.dumps(info, ensure_ascii=False)[:500])
        check("1440: 헤더 통계 표시", "상품" in info["stats"] and "곳" in info["stats"], info["stats"])
        check("1440: 품목 칩 9개(패딩·아우터·니트·긴팔·바지·신발·뷰티·리빙·식품)",
              info["chips"] == ["패딩", "아우터", "니트", "긴팔", "바지", "신발", "뷰티", "리빙", "식품"], str(info["chips"]))
        check("1440: 히어로 배지 '전체 1위' + '종합 XX.X점'", info["heroBadge"] == "전체 1위" and "종합" in info["heroFoot"], f"{info['heroBadge']} / {info['heroFoot']}")
        check("1440: 첫 화면 60개(히어로1 + 리스트59)", info["items"] == 59, str(info["items"]))
        check("1440: 첫 화면 24개 eager · 나머지 lazy", info["eager"] == 24 and info["lazy"] == 36, f"eager {info['eager']} lazy {info['lazy']}")
        check("1440: 데스크톱 2열 그리드", info["listCols"].count(" ") >= 1, info["listCols"][:60])
        check("1440: Pretendard 로드", info["fontOk"])
        check("1440: 가로 넘침 없음", info["overflow"] <= 0, str(info["overflow"]))
        check("1440: 라이트 테마", info["theme"] == "light", info["theme"])
        check("1440: 가이드 1줄 표시(종합)", info["guide"] == "인기 순위 62% + 할인율 18% + 리뷰 10% + 동시 인기 10%", info["guide"])
        check("1440: feed.json preload 링크 존재", page.evaluate("() => !!document.querySelector('link[rel=preload][href=\"./data/feed.json\"][as=fetch]')"))
        check("1440: 정가 없는 할인율 표시 0건", info["discWithoutOrig"] == 0, str(info["discWithoutOrig"]))
        check("1440: 데스크톱 헤더 저장함 버튼 표시", info["savedBtnDisplay"] != "none", info["savedBtnDisplay"])
        wait_images(page)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v11_light.png"))
        ctx.close()
        browser.close()

        # ───────── 2) 모바일 390×844 · 다크 ─────────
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
            dockW: document.querySelector('.tabbar').getBoundingClientRect().width,
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            savedBtnDisplay: getComputedStyle(document.querySelector('#savedBtn')).display,
            eager: document.querySelectorAll('.hero img[loading="eager"], .item img[loading="eager"]').length,
        })""")
        print("   ", json.dumps(dark, ensure_ascii=False))
        check("390 다크: 다크 테마 적용", dark["theme"] == "dark" and dark["bg"] == "rgb(11, 14, 22)", f"{dark['theme']} {dark['bg']}")
        check("390 다크: 가로 넘침 없음", dark["overflow"] <= 0, str(dark["overflow"]))
        check("390 다크: 독 표시(캡슐)", 340 <= dark["dockW"] <= 440, str(round(dark["dockW"])))
        check("390 다크: 상태줄 한 줄 안 잘림", (not dark["statClipped"]) and "건" in dark["stat"], dark["stat"])
        check("390 다크: 모바일 헤더 저장함 버튼 숨김(하단 독과 중복 제거)", dark["savedBtnDisplay"] == "none", dark["savedBtnDisplay"])
        check("390 다크: 첫 화면 24개 eager", dark["eager"] >= 24, str(dark["eager"]))
        wait_images(page)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v11_dark.png"))
        ctx.close()
        browser.close()

        # ───────── 3) 모바일 390 · 라이트 · 탭/정렬 검증 ─────────
        print("\n[3] 모바일 390×844 · 라이트 · 아우터/식품/뷰티/설정/할인순/교차")
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, color_scheme="light", locale="ko-KR", is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.on("pageerror", lambda e: PAGE_ERRORS.append(str(e)))
        page.on("console", lambda m: CONSOLE_ERRORS.append(m.text) if m.type == "error" else None)
        page.goto(url, wait_until="networkidle")
        page.wait_for_selector(".hero", timeout=15000)

        # 3-1 아우터 탭
        page.click('#catChips .chip[data-cat="outer"]')
        page.wait_for_timeout(350)
        outer = page.evaluate("""() => ({
            title: document.querySelector('.feed-title').textContent.trim(),
            badge: document.querySelector('.hero-badge')?.textContent,
            heroName: document.querySelector('.hero-name')?.textContent,
            sub: document.querySelector('.feed-sub')?.textContent,
        })""")
        print("   아우터:", json.dumps(outer, ensure_ascii=False))
        check("아우터 탭: 제목 '아우터 랭킹'", "아우터" in outer["title"], outer["title"])
        check("아우터 탭: 히어로 배지 '아우터 1위'", outer["badge"] == "아우터 1위", str(outer["badge"]))
        wait_images(page)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v11_outer.png"))

        # 3-2 패딩 탭
        page.click('#catChips .chip[data-cat="padding"]')
        page.wait_for_timeout(300)
        pad = page.evaluate("() => ({ badge: document.querySelector('.hero-badge')?.textContent, heroName: document.querySelector('.hero-name')?.textContent })")
        check("패딩 탭: 히어로 배지 '패딩 1위'", pad["badge"] == "패딩 1위", f"{pad['badge']} / {pad['heroName'][:30]}")

        # 3-3 식품 탭
        page.click('#catChips .chip[data-cat="food"]')
        page.wait_for_timeout(350)
        food = page.evaluate("() => ({ title: document.querySelector('.feed-title').textContent.trim(), badge: document.querySelector('.hero-badge')?.textContent, sub: document.querySelector('.feed-sub')?.textContent, heroName: document.querySelector('.hero-name')?.textContent })")
        print("   식품:", json.dumps(food, ensure_ascii=False))
        check("식품 탭: '식품 랭킹' · '식품 1위'", "식품" in food["title"] and food["badge"] == "식품 1위", f"{food['title']} / {food['badge']}")
        check("식품 탭: 컬리·SSG 등 식품만(상품명에 패딩·코트 없음)", not any(x in (food["heroName"] or "") for x in ["패딩", "코트"]), food["heroName"][:30])
        wait_images(page)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v11_food.png"))

        # 3-4 탭 전환 시 필터 초기화
        page.click('#tabbar .tab[data-tab="beauty"]')
        page.wait_for_timeout(400)
        beauty = page.evaluate("""() => ({
            title: document.querySelector('.feed-title').textContent.trim(),
            badge: document.querySelector('.hero-badge')?.textContent,
            tabs: document.querySelectorAll('#tabbar .tab').length,
            toast: document.querySelector('#toast').textContent,
        })""")
        print("   뷰티:", json.dumps(beauty, ensure_ascii=False))
        check("뷰티 탭: '뷰티 랭킹' · '뷰티 1위'", "뷰티" in beauty["title"] and beauty["badge"] == "뷰티 1위", f"{beauty['title']} / {beauty['badge']}")
        check("하단 독 4탭", beauty["tabs"] == 4, str(beauty["tabs"]))
        check("탭 전환 시 이전 필터 초기화 안내", "초기화" in beauty["toast"], beauty["toast"])
        wait_images(page)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v11_beauty.png"))
        page.evaluate(overlap_js())
        page.wait_for_timeout(200)
        ov_beauty = page.evaluate("""() => {
            const dock = document.querySelector('#dock').getBoundingClientRect();
            const els = [...document.querySelectorAll('#feed .item, #feed .more-btn')];
            const last = els[els.length - 1];
            const r = last.getBoundingClientRect();
            return { dockTop: Math.round(dock.top), lastBottom: Math.round(r.bottom), gap: Math.round(dock.top - r.bottom) };
        }""")
        print("   뷰티 맨 아래 여백:", ov_beauty)
        check("뷰티 탭 맨 아래 항목이 독에 가리지 않음", ov_beauty["gap"] is not None and ov_beauty["gap"] >= 0, str(ov_beauty["gap"]))

        # 3-5 설정 탭
        page.evaluate("window.scrollTo(0, 0)")
        page.click('#tabbar .tab[data-tab="settings"]')
        page.wait_for_timeout(400)
        st = page.evaluate("""() => ({
            h: document.querySelector('.panel-h')?.textContent,
            src: document.querySelectorAll('.src-row').length,
            links: [...document.querySelectorAll('.link-row a')].map(a=>a.getAttribute('href')),
            weights: document.querySelectorAll('.weight-list li').length,
            text: document.querySelector('#feed').textContent.replace(/\\s+/g, ' '),
        })""")
        print("   설정:", json.dumps({k: st[k] for k in ["h", "src", "weights"]}, ensure_ascii=False))
        check("설정 탭: 출처 14곳 · 약관 링크 · 가중치 4개", st["h"] == "설정" and st["src"] == 14 and "./privacy.html" in st["links"] and st["weights"] == 4, f"{st['h']} {st['src']} {st['weights']}")
        check("설정: 개발자 문구 제거(ms·샘플 카드·매시 17분·백분위)", not any(x in st["text"] for x in ["ms", "샘플 카드", "매시 17분", "백분위"]), "")
        check("설정: 소비자 문구('방금 확인 · 정상', '약 1시간마다')", ("방금 확인 · 정상" in st["text"]) and ("약 1시간마다" in st["text"]), "")
        page.wait_for_timeout(2100)  # 토스트 사라진 뒤 깔끔한 스크린샷
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v11_settings.png"))
        page.evaluate(overlap_js())
        ov_set = page.evaluate("""() => {
            const dock = document.querySelector('#dock').getBoundingClientRect();
            const el = document.querySelector('#feed .foot-note');
            const r = el.getBoundingClientRect();
            return { dockTop: Math.round(dock.top), lastBottom: Math.round(r.bottom), gap: Math.round(dock.top - r.bottom) };
        }""")
        print("   설정 맨 아래 여백:", ov_set)
        check("설정 화면 맨 아래 문구가 독에 가리지 않음", ov_set["gap"] is not None and ov_set["gap"] >= 0, str(ov_set["gap"]))

        # 3-6 랭킹으로 → 할인순
        page.evaluate("window.scrollTo(0, 0)")
        page.click('#tabbar .tab[data-tab="rank"]')
        page.wait_for_timeout(400)
        rank_after = page.evaluate("() => ({ chipOn: document.querySelector('#catChips .chip.is-on')?.dataset.cat || (document.querySelector('#allChip').classList.contains('is-on') ? 'all' : null) })")
        check("랭킹 복귀 시 품목 필터 전체로 초기화", rank_after["chipOn"] == "all", str(rank_after))
        page.click('#sortSeg .seg-btn[data-sort="discount"]')
        page.wait_for_timeout(350)
        disc = page.evaluate("""() => {
            const hero = document.querySelector('.hero');
            return {
                badge: hero.querySelector('.hero-badge')?.textContent,
                disc: hero.querySelector('.disc')?.textContent,
                hasDiff: !!hero.querySelector('.diff-chip'),
                diff: hero.querySelector('.diff-chip')?.textContent,
                hasScore: !!hero.querySelector('.score-chip'),
                hasBundle: !!hero.querySelector('.bundle-tag'),
                heroName: hero.querySelector('.hero-name')?.textContent,
                orig: hero.querySelector('.orig')?.textContent,
                price: hero.querySelector('.price')?.textContent,
            };
        }""")
        print("   할인순:", json.dumps(disc, ensure_ascii=False))
        check("할인순: 히어로 배지 '할인 1위' + 'N% 할인'", disc["badge"] == "할인 1위" and disc["disc"] and disc["disc"].endswith("%"), f"{disc['badge']} / {disc['disc']}")
        check("할인순: 종합 점수 대신 정가 대비 차액(-원) 강조", disc["hasDiff"] and disc["diff"].startswith("정가 대비 -") and not disc["hasScore"], str(disc["diff"]))
        check("할인순 1위가 연합전/기획전 묶음 상품이 아님", not disc["hasBundle"], disc["heroName"][:40])
        disc_guide = page.evaluate("() => document.querySelector('#guideLine').textContent")
        check("할인순: 가이드 문구 전환", disc_guide == "정가 대비 할인율 높은 순 (기획전 제외 우선)", disc_guide)
        disc_imgs = page.evaluate("""() => {
            const imgs = [...document.querySelectorAll('.hero img, .item img')];
            return { eager: imgs.filter(i => i.loading === 'eager').length, noSrc: imgs.slice(0, 24).filter(i => !i.getAttribute('src')).length };
        }""")
        check("할인순 전환: 상단 24개 eager·src 즉시 채움", disc_imgs["eager"] >= 24 and disc_imgs["noSrc"] == 0, json.dumps(disc_imgs))
        wait_images(page)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v11_discount.png"))

        # 3-7 인기순
        page.click('#sortSeg .seg-btn[data-sort="popular"]')
        page.wait_for_timeout(300)
        pop = page.evaluate("() => ({ badge: document.querySelector('.hero-badge')?.textContent, hasScore: !!document.querySelector('.hero-foot .score-chip') })")
        check("인기순: 히어로 배지 '인기 1위' · 점수는 종합일 때만", pop["badge"] == "인기 1위" and not pop["hasScore"], str(pop))
        pop_guide = page.evaluate("() => document.querySelector('#guideLine').textContent")
        check("인기순: 가이드 문구 전환", pop_guide == "14곳 쇼핑몰 실시간 인기 순위 기준", pop_guide)

        # 3-8 N곳 인기(교차)
        page.click('#sortSeg .seg-btn[data-sort="score"]')
        page.wait_for_timeout(250)
        page.click("#crossChip")
        page.wait_for_timeout(350)
        cross = page.evaluate("""() => ({
            badge: document.querySelector('.hero-badge')?.textContent,
            n: document.querySelectorAll('.item').length,
            heroCross: document.querySelector('.hero .cross')?.textContent,
            allCross: [...document.querySelectorAll('.item .meta')].every(m => m.querySelector('.cross')),
            sub: document.querySelector('.feed-sub')?.textContent,
        })""")
        print("   교차:", json.dumps(cross, ensure_ascii=False))
        check("N곳 인기: 히어로 배지 '교차 1위'", cross["badge"] == "교차 1위", str(cross["badge"]))
        cross_guide = page.evaluate("() => document.querySelector('#guideLine').textContent")
        check("N곳 인기: 가이드 문구 전환", cross_guide == "같은 브랜드·상품이 2곳 이상 동시 인기", cross_guide)
        check("N곳 인기: 표시 상품 전부 ⚡ N곳 인기 배지", cross["allCross"] and "곳 인기" in (cross["heroCross"] or ""), f"{cross['sub']} / {cross['heroCross']}")
        wait_images(page)
        page.screenshot(path=os.path.join(OUT_DIR, "oneulshopping_v11_cross.png"))
        page.click("#crossChip")
        page.wait_for_timeout(250)

        # 3-9 긴 상품명 카드 2줄 말줄임 유지
        clamp = page.evaluate("""() => {
            const el = [...document.querySelectorAll('.p-name')].sort((a,b) => b.textContent.length - a.textContent.length)[0];
            const cs = getComputedStyle(el);
            return { len: el.textContent.length, clamp: cs.webkitLineClamp, overflow: cs.overflow, h: Math.round(el.getBoundingClientRect().height), overflowX: document.documentElement.scrollWidth - window.innerWidth };
        }""")
        check("긴 상품명: 2줄 말줄임 유지 · 가로 넘침 없음", clamp["clamp"] == "2" and clamp["overflowX"] <= 0, json.dumps(clamp))

        print("   [pageerrors]", len(PAGE_ERRORS), "[console errors]", len(CONSOLE_ERRORS))
        ctx.close()
        browser.close()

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
