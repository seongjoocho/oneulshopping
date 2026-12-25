#!/usr/bin/env python3
"""오늘의쇼핑 v1.1.1 — iOS App Store 스크린샷 4장 (1179×2556 · iPhone 6.1" Dynamic Island 슬롯, RGB PNG).

1) 라이브 앱(work/oneulshopping/app)을 390×844 @2x 로 캡처한 원본 화면을 1179×2556 기준으로 맞춰
   오늘의탑 iOS 스크린샷과 같은 스타일(그라데이션 + 배지 + 헤드라인 + 기기 프레임)로 합성한다.

  downloads/oneulshopping_ios_61_shot1.png  전체 통합 랭킹 · 라이트
  downloads/oneulshopping_ios_61_shot2.png  아우터(패딩/아우터) 품목별 · 라이트
  downloads/oneulshopping_ios_61_shot3.png  할인순 · 정가 대비 차액 · 라이트
  downloads/oneulshopping_ios_61_shot4.png  다크모드

원본 캡처 → work/oneulshopping/_tmp/ios_raw/shot{1..4}.png
실행:  python3 tools/capture_ios_shots.py
"""
import functools
import http.server
import os
import socketserver
import sys
import threading

from PIL import Image, ImageDraw, ImageFilter, ImageFont
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "app"))
REPO = os.path.abspath(os.path.join(HERE, ".."))
WS = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
RAW_DIR = os.path.join(REPO, "_tmp", "ios_raw")
OUT_DIR = os.path.join(WS, "downloads")
PORT = 8861

W, H = 1179, 2556
S = W / 1290  # 오늘의탑 1290×2796 레이아웃을 1179×2556 비율로 환산
os.makedirs(RAW_DIR, exist_ok=True)
os.makedirs(OUT_DIR, exist_ok=True)

FONT_DIRS = [
    os.path.join(WS, "work", "oneultop", "_tmp", "pretendard"),
    os.path.join(WS, ".fonts"),
    os.path.join(ROOT, "fonts"),
    "/usr/share/fonts/pickle-hwp",
]
FONT_FILES = {
    "medium": ["Pretendard-Medium.otf", "NotoSansCJKkr-Regular.ttf"],
    "semibold": ["Pretendard-SemiBold.otf", "NotoSansCJKkr-Regular.ttf"],
    "bold": ["Pretendard-Bold.otf", "NotoSansCJKkr-Regular.ttf"],
}


def font(weight, size):
    for d in FONT_DIRS:
        for name in FONT_FILES[weight]:
            p = os.path.join(d, name)
            if os.path.exists(p):
                return ImageFont.truetype(p, int(round(size)))
    raise FileNotFoundError(f"한글 폰트를 찾지 못했습니다 ({weight})")


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".woff2": "font/woff2"}

    def log_message(self, *a):
        pass


class TSrv(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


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
    page.wait_for_timeout(250)


def capture_raw(base):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])

        # 1) 전체 통합 랭킹 · 라이트
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  color_scheme="light", locale="ko-KR", is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.goto(base, wait_until="networkidle")
        page.wait_for_selector(".hero", timeout=15000)
        page.wait_for_timeout(700)
        wait_images(page)
        page.screenshot(path=os.path.join(RAW_DIR, "shot1.png"))
        print("raw shot1:", page.evaluate("() => ({title: document.querySelector('.feed-title').textContent.trim(), badge: document.querySelector('.hero-badge').textContent, stat: document.querySelector('#statLine').textContent, theme: document.documentElement.dataset.theme, sort: document.querySelector('#sortSeg .seg-btn.is-on').textContent})"))

        # 2) 아우터(패딩/아우터) 품목별 · 라이트
        page.click('#catChips .chip[data-cat="outer"]')
        page.wait_for_timeout(700)
        wait_images(page)
        page.screenshot(path=os.path.join(RAW_DIR, "shot2.png"))
        print("raw shot2:", page.evaluate("() => ({title: document.querySelector('.feed-title').textContent.trim(), badge: document.querySelector('.hero-badge').textContent, sub: document.querySelector('.feed-sub').textContent, active: document.querySelector('#catChips .chip.is-on')?.textContent})"))

        # 3) 할인순 · 정가 대비 차액 · 라이트
        page.click('#allChip')
        page.wait_for_timeout(300)
        page.click('#sortSeg .seg-btn[data-sort="discount"]')
        page.wait_for_timeout(700)
        wait_images(page)
        page.screenshot(path=os.path.join(RAW_DIR, "shot3.png"))
        print("raw shot3:", page.evaluate("() => ({badge: document.querySelector('.hero-badge').textContent, foot: document.querySelector('.hero-foot').textContent.replace(/\\\\s+/g,' ').trim(), guide: document.querySelector('#guideLine').textContent, active: document.querySelector('#sortSeg .seg-btn.is-on').textContent})"))
        ctx.close()

        # 4) 다크모드 · 전체 통합 랭킹
        ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                                  color_scheme="dark", locale="ko-KR", is_mobile=True, has_touch=True)
        page = ctx.new_page()
        page.goto(base, wait_until="networkidle")
        page.wait_for_selector(".hero", timeout=15000)
        page.wait_for_timeout(700)
        wait_images(page)
        page.screenshot(path=os.path.join(RAW_DIR, "shot4.png"))
        print("raw shot4:", page.evaluate("() => ({theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor, badge: document.querySelector('.hero-badge').textContent})"))
        ctx.close()

        browser.close()


# ───────────────────────── 합성 (1179×2556) ─────────────────────────

def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def vertical_gradient(w, h, stops):
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        for i in range(len(stops) - 1):
            y0, c0 = stops[i]
            y1, c1 = stops[i + 1]
            if y0 <= y <= y1:
                c = lerp(c0, c1, (y - y0) / max(1, y1 - y0))
                for x in range(w):
                    px[x, y] = c
                break
    return img


def build_background(theme):
    # 오늘의쇼핑 브랜드(블루·인디고 #5B78FF → #3D5AFE → #2A44D9)에 맞춘 배경
    if theme == "dark":
        stops = [(0, (5, 7, 13)), (190, (15, 23, 42)), (470, (30, 27, 75)), (700, (11, 14, 22)), (H, (11, 14, 22))]
        glows = [(76, 125, 255, 70), (124, 58, 237, 66)]
    else:
        stops = [(0, (24, 32, 84)), (190, (61, 90, 254)), (430, (67, 56, 202)), (680, (224, 231, 255)), (H, (245, 247, 255))]
        glows = [(96, 165, 250, 95), (129, 140, 248, 85)]
    img = vertical_gradient(W, H, stops)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse([-280, -330, 500, 420], fill=glows[0])
    g.ellipse([760, -150, 1480, 500], fill=glows[1])
    glow = glow.filter(ImageFilter.GaussianBlur(100))
    return Image.alpha_composite(img.convert("RGBA"), glow)


def rounded_mask(size, radius):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=255)
    return m


def center_text(draw, text, cx, cy, fnt, fill):
    box = draw.textbbox((0, 0), text, font=fnt)
    w = box[2] - box[0]
    h = box[3] - box[1]
    draw.text((cx - w / 2 - box[0], cy - h / 2 - box[1]), text, font=fnt, fill=fill)


def compose_shot(raw_path, out_path, theme, badge, parts, sub, accent=(255, 224, 102)):
    bg = build_background(theme)
    text_main = (255, 255, 255)

    # ── 배지 필 ──
    badge_font = font("semibold", 36 * S)
    probe = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    bb = probe.textbbox((0, 0), badge, font=badge_font)
    bw = bb[2] - bb[0]
    bh = int(round(78 * S))
    bx0 = int((W - (bw + 70 * S)) // 2)
    by0 = int(round(84 * S))
    if theme == "dark":
        bfill, bout = (255, 255, 255, 18), (150, 175, 255, 110)
    else:
        bfill, bout = (255, 255, 255, 34), (255, 255, 255, 120)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle([bx0, by0, bx0 + bw + 70 * S, by0 + bh], radius=bh // 2, fill=bfill, outline=bout, width=3)
    bg = Image.alpha_composite(bg, layer)
    draw = ImageDraw.Draw(bg)
    center_text(draw, badge, W / 2, by0 + bh / 2, badge_font, (255, 255, 255, 255))

    # ── 헤드라인 ──
    size = 112 * S
    while size > 56:
        head_font = font("bold", size)
        widths = [draw.textbbox((0, 0), t, font=head_font)[2] - draw.textbbox((0, 0), t, font=head_font)[0] for t, _ in parts]
        if sum(widths) <= 1170 * S:
            break
        size -= 2
    head_y = int(round(268 * S))
    hx = W / 2 - sum(widths) / 2
    asc, desc = head_font.getmetrics()
    for (t, col), w in zip(parts, widths):
        b = draw.textbbox((0, 0), t, font=head_font)
        fill = accent if col == "accent" else text_main
        draw.text((hx - b[0], head_y - (asc + desc) / 2 + 2), t, font=head_font, fill=fill)
        hx += w

    sub_font = font("medium", 34 * S)
    sub_col = (190, 202, 232) if theme == "dark" else (226, 232, 255)
    center_text(draw, sub, W / 2, 408 * S, sub_font, sub_col)

    # ── 디바이스 프레임 + 화면 ──
    screen = Image.open(raw_path).convert("RGB")
    # 원본은 390×844 @2x(780×1688) 캡처 → 1179×2556 기준으로 맞춘 뒤 축소 (최종 화면 819×1776, 원본 대비 1.05배)
    if screen.size != (W, H):
        screen = screen.resize((W, H), Image.LANCZOS)
    scale = 0.76 * S
    sw, sh = int(round(screen.width * scale)), int(round(screen.height * scale))
    screen = screen.resize((sw, sh), Image.LANCZOS)
    bezel = int(round(20 * S))
    fw, fh = sw + bezel * 2, sh + bezel * 2
    fx, fy = (W - fw) // 2, int(round(530 * S))

    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([fx - 5, fy + 34, fx + fw + 5, fy + fh + 40], radius=118, fill=(15, 23, 42, 130 if theme == "light" else 190))
    shadow = shadow.filter(ImageFilter.GaussianBlur(44))
    bg = Image.alpha_composite(bg, shadow)

    frame_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame_layer)
    frame_fill = (7, 10, 20, 255) if theme == "dark" else (10, 16, 30, 255)
    edge = (150, 175, 255, 80) if theme == "dark" else (255, 255, 255, 46)
    radius = int(round(96 * S))
    fd.rounded_rectangle([fx, fy, fx + fw - 1, fy + fh - 1], radius=radius, fill=frame_fill)
    fd.rounded_rectangle([fx + 1, fy + 1, fx + fw - 2, fy + fh - 2], radius=radius - 1, outline=edge, width=3)
    bg = Image.alpha_composite(bg, frame_layer)

    mask = rounded_mask((sw, sh), int(round(78 * S)))
    bg.paste(screen, (fx + bezel, fy + bezel), mask)

    sheen = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sheen).rounded_rectangle([fx + bezel, fy + bezel, fx + bezel + sw - 1, fy + bezel + 18], radius=10, fill=(255, 255, 255, 26))
    bg = Image.alpha_composite(bg, sheen)

    out = bg.convert("RGB")
    out.save(out_path, "PNG", optimize=True)
    print(f"saved {out_path} ({out.width}x{out.height} {out.mode})")


SHOTS = [
    ("shot1.png", "oneulshopping_ios_61_shot1.png", "light",
     "14곳 공식 인기 랭킹 · 로그인 없음",
     [("14곳 인기 상품 ", "main"), ("한눈에", "accent")],
     "무신사 · 29CM · W컨셉 · 나이키 · SSG닷컴 · 컬리 · 다이소몰 … 14곳"),
    ("shot2.png", "oneulshopping_ios_61_shot2.png", "light",
     "품목별 통합 랭킹 · 패딩 / 아우터 / 니트 / 뷰티 …",
     [("패딩·아우터 ", "main"), ("품목별로", "accent")],
     "품목 칩 하나로 골라 보기 · 쇼핑몰도 골라서 내 랭킹"),
    ("shot3.png", "oneulshopping_ios_61_shot3.png", "light",
     "정렬 3단 · 종합 / 인기순 / 할인순",
     [("할인순 · ", "main"), ("정가 대비 차액", "accent")],
     "정가가 있는 상품만 할인율 표시 · 할인 1위와 정가 대비 차액까지"),
    ("shot4.png", "oneulshopping_ios_61_shot4.png", "dark",
     "매트 다크 · 시스템 / 라이트 / 다크",
     [("눈이 편한 ", "main"), ("다크모드", "accent")],
     "어두운 곳에서도 편안한 매트 다크 테마 · 화면 모드는 설정에서"),
]

EXPECTED = (1179, 2556)


def main():
    TSrv.allow_reuse_address = True
    srv = TSrv(("127.0.0.1", PORT), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/index.html"
    try:
        capture_raw(base)
    finally:
        srv.shutdown()

    for raw_name, out_name, theme, badge, parts, sub in SHOTS:
        raw_path = os.path.join(RAW_DIR, raw_name)
        if not os.path.exists(raw_path):
            print(f"원본 화면이 없습니다: {raw_path}", file=sys.stderr)
            sys.exit(1)
        compose_shot(raw_path, os.path.join(OUT_DIR, out_name), theme, badge, parts, sub)

    for _, out_name, *_ in SHOTS:
        p = os.path.join(OUT_DIR, out_name)
        im = Image.open(p)
        if im.size != EXPECTED or im.mode != "RGB":
            print(f"해상도/모드 오류: {p} {im.size} {im.mode}", file=sys.stderr)
            sys.exit(1)
    print("iOS 스크린샷 4장 완료 — 1179×2556 RGB 실측 확인")


if __name__ == "__main__":
    main()
