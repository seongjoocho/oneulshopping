#!/usr/bin/env python3
"""오늘의쇼핑 — Google Play 등록 에셋 합성 (v1.1.1 · 14곳).

  downloads/oneulshopping_play_icon_512.png          512×512 RGB (Play 앱 아이콘 · 모서리 라운드 없음)
  downloads/oneulshopping_play_feature_1024x500.png  1024×500 RGB 피처 그래픽 (오쇼 타일 + 오늘의쇼핑 + 미니 칩)
  downloads/oneulshopping_play_shot1.png  1080×1920  전체 통합 랭킹 · 라이트
  downloads/oneulshopping_play_shot2.png  1080×1920  아우터(패딩/아우터) 품목별 · 라이트
  downloads/oneulshopping_play_shot3.png  1080×1920  할인순 · 정가 대비 차액 · 라이트
  downloads/oneulshopping_play_shot4.png  1080×1920  다크모드

iOS 6.1" 스크린샷(1179×2556)과 같은 원본 캡처(work/oneulshopping/_tmp/ios_raw/shot{1..4}.png · 780×1688)를
9:16(1080×1920) 캔버스로 다시 합성합니다. 원본 캡처가 없으면 먼저 tools/capture_ios_shots.py 를 실행하세요.
한글 폰트: Pretendard OTF(오늘의탑 tools 폴더 → 워크스페이스 .fonts) → 시스템 한글 폰트 순으로 찾는다.
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from make_ios_icon import build_logo, gradient_icon

W, H = 1080, 1920
FW, FH = 1024, 500
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
WS = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
RAW_DIR = os.path.join(ROOT, "_tmp", "ios_raw")
OUT_DIR = os.path.join(WS, "downloads")

FONT_DIRS = [
    os.path.join(WS, "work", "oneultop", "_tmp", "pretendard"),
    os.path.join(WS, ".fonts"),
    os.path.join(WS, "work", "oneulshopping", "app", "fonts"),
    "/usr/share/fonts/pickle-hwp",
    "/usr/share/fonts/truetype/noto",
]
FONT_FILES = {
    "medium": ["Pretendard-Medium.otf", "NotoSansCJKkr-Regular.ttf", "NotoSansKR-Regular.ttf"],
    "semibold": ["Pretendard-SemiBold.otf", "NotoSansCJKkr-Regular.ttf", "NotoSansKR-Regular.ttf"],
    "bold": ["Pretendard-Bold.otf", "NotoSansCJKkr-Bold.ttf", "NotoSansKR-Bold.ttf"],
    "extrabold": ["Pretendard-ExtraBold.otf", "Pretendard-Bold.otf", "NotoSansCJKkr-Bold.ttf", "NotoSansKR-Bold.ttf"],
}


def font(weight, size):
    for d in FONT_DIRS:
        for name in FONT_FILES[weight]:
            p = os.path.join(d, name)
            if os.path.exists(p):
                return ImageFont.truetype(p, int(round(size)))
    raise FileNotFoundError(f"한글 폰트를 찾지 못했습니다 ({weight})")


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


def build_shot_background(theme):
    # 오늘의쇼핑 브랜드(블루·인디고) 그라데이션 — iOS 스크린샷과 같은 톤
    if theme == "dark":
        stops = [(0, (5, 7, 13)), (150, (15, 23, 42)), (360, (30, 27, 75)), (540, (11, 15, 25)), (H, (11, 15, 25))]
        glows = [(76, 125, 255, 70), (124, 58, 237, 66)]
    else:
        stops = [(0, (23, 37, 84)), (150, (29, 78, 216)), (330, (67, 56, 202)), (520, (224, 231, 255)), (H, (245, 247, 255))]
        glows = [(96, 165, 250, 95), (129, 140, 248, 85)]
    img = vertical_gradient(W, H, stops)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse([-260, -300, 460, 380], fill=glows[0])
    g.ellipse([700, -140, 1360, 460], fill=glows[1])
    glow = glow.filter(ImageFilter.GaussianBlur(90))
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
    bg = build_shot_background(theme)
    text_main = (255, 255, 255)

    # ── 배지 필 (상단 중앙) ─────────────────────────────────────
    badge_font = font("semibold", 26)
    probe = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    bb = probe.textbbox((0, 0), badge, font=badge_font)
    bw = bb[2] - bb[0]
    bh = 54
    bx0 = int((W - (bw + 52)) // 2)
    by0 = 56
    if theme == "dark":
        bfill, bout = (255, 255, 255, 18), (150, 175, 255, 110)
    else:
        bfill, bout = (255, 255, 255, 34), (255, 255, 255, 120)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(layer).rounded_rectangle([bx0, by0, bx0 + bw + 52, by0 + bh], radius=bh // 2, fill=bfill, outline=bout, width=2)
    bg = Image.alpha_composite(bg, layer)
    draw = ImageDraw.Draw(bg)
    center_text(draw, badge, W / 2, by0 + bh / 2, badge_font, (255, 255, 255, 255))

    # ── 헤드라인 ─────────────────────────────────────────────────
    size = 86
    while size > 48:
        head_font = font("bold", size)
        widths = [draw.textbbox((0, 0), t, font=head_font)[2] - draw.textbbox((0, 0), t, font=head_font)[0] for t, _ in parts]
        if sum(widths) <= 980:
            break
        size -= 2
    head_y = 172
    hx = W / 2 - sum(widths) / 2
    asc, desc = head_font.getmetrics()
    for (t, col), w in zip(parts, widths):
        b = draw.textbbox((0, 0), t, font=head_font)
        fill = accent if col == "accent" else text_main
        draw.text((hx - b[0], head_y - (asc + desc) / 2 + 2), t, font=head_font, fill=fill)
        hx += w

    sub_font = font("medium", 27)
    sub_col = (190, 202, 232) if theme == "dark" else (226, 232, 255)
    center_text(draw, sub, W / 2, 276, sub_font, sub_col)

    # ── 디바이스 프레임 + 화면 ───────────────────────────────────
    screen = Image.open(raw_path).convert("RGB")
    scale = 0.9
    sw, sh = int(round(screen.width * scale)), int(round(screen.height * scale))
    screen = screen.resize((sw, sh), Image.LANCZOS)
    bezel = 14
    fw, fh = sw + bezel * 2, sh + bezel * 2
    fx, fy = (W - fw) // 2, 330

    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([fx - 4, fy + 26, fx + fw + 4, fy + fh + 30], radius=92, fill=(15, 23, 42, 130 if theme == "light" else 190))
    shadow = shadow.filter(ImageFilter.GaussianBlur(34))
    bg = Image.alpha_composite(bg, shadow)

    frame_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(frame_layer)
    frame_fill = (7, 10, 20, 255) if theme == "dark" else (10, 16, 30, 255)
    edge = (150, 175, 255, 80) if theme == "dark" else (255, 255, 255, 46)
    fd.rounded_rectangle([fx, fy, fx + fw - 1, fy + fh - 1], radius=74, fill=frame_fill)
    fd.rounded_rectangle([fx + 1, fy + 1, fx + fw - 2, fy + fh - 2], radius=73, outline=edge, width=2)
    bg = Image.alpha_composite(bg, frame_layer)

    mask = rounded_mask((sw, sh), 60)
    bg.paste(screen, (fx + bezel, fy + bezel), mask)

    sheen = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sheen).rounded_rectangle([fx + bezel, fy + bezel, fx + bezel + sw - 1, fy + bezel + 14], radius=8, fill=(255, 255, 255, 26))
    bg = Image.alpha_composite(bg, sheen)

    out = bg.convert("RGB")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    out.save(out_path, "PNG", optimize=True)
    print(f"saved {out_path} ({out.width}x{out.height})")


def make_play_icon(out_path):
    """Play 앱 아이콘 512×512 RGB — 모서리 라운드 없이 꽉 찬 정사각형(Play 가 마스크를 씌웁니다)."""
    icon = build_logo(1024).convert("RGB").resize((512, 512), Image.LANCZOS)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    icon.save(out_path, "PNG", optimize=True)
    print(f"saved {out_path} ({icon.width}x{icon.height} {icon.mode})")


def make_feature(out_path):
    """피처 그래픽 1024×500 — 블루·인디고 그라데이션 + 오쇼 둥근 타일 + 오늘의쇼핑 + 미니 칩."""
    stops = [(0.0, (23, 37, 84)), (0.34, (29, 78, 216)), (0.66, (55, 48, 163)), (1.0, (67, 56, 202))]
    img = Image.new("RGB", (FW, FH))
    px = img.load()
    for y in range(FH):
        for x in range(FW):
            t = (x / FW) * 0.55 + (y / FH) * 0.45
            for i in range(len(stops) - 1):
                t0, c0 = stops[i]
                t1, c1 = stops[i + 1]
                if t0 <= t <= t1:
                    px[x, y] = lerp(c0, c1, (t - t0) / max(1e-6, t1 - t0))
                    break
    bg = img.convert("RGBA")

    glow = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
    g = ImageDraw.Draw(glow)
    g.ellipse([640, -260, 1220, 260], fill=(129, 140, 248, 95))
    g.ellipse([-180, 260, 360, 700], fill=(96, 165, 250, 80))
    glow = glow.filter(ImageFilter.GaussianBlur(70))
    bg = Image.alpha_composite(bg, glow)

    # ── 오쇼 둥근 타일 ────────────────────────────────────────────
    icon_size, icon_x, icon_y = 190, 64, (FH - 190) // 2
    icon = gradient_icon(1024)
    fnt = font("extrabold", 300)
    probe = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    box = probe.textbbox((0, 0), "오쇼", font=fnt)
    tw = box[2] - box[0]
    size = int(round(300 * (0.62 * 1024) / tw))
    fnt = font("extrabold", size)
    box = probe.textbbox((0, 0), "오쇼", font=fnt)
    tw, th = box[2] - box[0], box[3] - box[1]
    tx0, ty0 = 1024 / 2 - tw / 2 - box[0], 1024 / 2 - th / 2 - box[1]
    sh = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    ImageDraw.Draw(sh).text((tx0, ty0 + size * 0.03), "오쇼", font=fnt, fill=(15, 23, 70, 90))
    sh = sh.filter(ImageFilter.GaussianBlur(size * 0.035))
    icon = Image.alpha_composite(icon, sh)
    ImageDraw.Draw(icon).text((tx0, ty0), "오쇼", font=fnt, fill=(255, 255, 255, 255))
    icon = icon.resize((icon_size, icon_size), Image.LANCZOS)

    sh_layer = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
    ImageDraw.Draw(sh_layer).rounded_rectangle([icon_x + 4, icon_y + 12, icon_x + icon_size + 4, icon_y + icon_size + 14], radius=44, fill=(5, 10, 30, 150))
    sh_layer = sh_layer.filter(ImageFilter.GaussianBlur(14))
    bg = Image.alpha_composite(bg, sh_layer)
    imask = rounded_mask((icon_size, icon_size), 44)
    bg.paste(icon, (icon_x, icon_y), imask)
    rim = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
    ImageDraw.Draw(rim).rounded_rectangle([icon_x, icon_y, icon_x + icon_size - 1, icon_y + icon_size - 1], radius=44, outline=(255, 255, 255, 70), width=2)
    bg = Image.alpha_composite(bg, rim)

    draw = ImageDraw.Draw(bg)
    tx = icon_x + icon_size + 40

    # ── 타이틀 "오늘의쇼핑" ──────────────────────────────────────
    title_font = font("extrabold", 88)
    tb = draw.textbbox((0, 0), "오늘의쇼핑", font=title_font)
    draw.text((tx - tb[0], 108 - tb[1]), "오늘의쇼핑", font=title_font, fill=(255, 255, 255, 255))

    # ── 서브 "14곳 인기 상품 한눈에" ──────────────────────────────
    sub_font = font("semibold", 43)
    parts = [("14곳 인기 상품 ", (226, 232, 255)), ("한눈에", (255, 224, 102))]
    sx, sy = tx, 232
    for t, col in parts:
        b = draw.textbbox((0, 0), t, font=sub_font)
        draw.text((sx - b[0], sy - b[1]), t, font=sub_font, fill=col + (255,))
        sx += b[2] - b[0]

    # ── 미니 칩: 로그인 없음 · 품목별 랭킹 · 다크모드 ─────────────
    chip_font = font("semibold", 25)
    chips = ["로그인 없음", "품목별 랭킹", "다크모드"]
    cx, cy, ch, gap = tx, 316, 46, 12
    for text in chips:
        bb = draw.textbbox((0, 0), text, font=chip_font)
        tw2 = bb[2] - bb[0]
        cw = int(tw2 + 40)
        layer = Image.new("RGBA", (FW, FH), (0, 0, 0, 0))
        ImageDraw.Draw(layer).rounded_rectangle([cx, cy, cx + cw, cy + ch], radius=ch // 2, fill=(255, 255, 255, 30), outline=(255, 255, 255, 120), width=2)
        bg = Image.alpha_composite(bg, layer)
        draw = ImageDraw.Draw(bg)
        center_text(draw, text, cx + cw / 2, cy + ch / 2, chip_font, (255, 255, 255, 255))
        cx += cw + gap

    out = bg.convert("RGB")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    out.save(out_path, "PNG", optimize=True)
    print(f"saved {out_path} ({out.width}x{out.height} {out.mode})")


SHOTS = [
    ("shot1.png", "oneulshopping_play_shot1.png", "light",
     "14곳 공식 인기 랭킹 · 로그인 없음",
     [("14곳 인기 상품 ", "main"), ("한눈에", "accent")],
     "무신사 · 29CM · W컨셉 · 나이키 · SSG닷컴 · 컬리 · 다이소몰 … 14곳"),
    ("shot2.png", "oneulshopping_play_shot2.png", "light",
     "품목별 통합 랭킹 · 패딩 / 아우터 / 니트 / 뷰티 …",
     [("패딩·아우터 ", "main"), ("품목별로", "accent")],
     "품목 칩 하나로 골라 보기 · 쇼핑몰도 골라서 내 랭킹"),
    ("shot3.png", "oneulshopping_play_shot3.png", "light",
     "정렬 3단 · 종합 / 인기순 / 할인순",
     [("할인순 · ", "main"), ("정가 대비 차액", "accent")],
     "정가가 있는 상품만 할인율 표시 · 할인 1위와 정가 대비 차액까지"),
    ("shot4.png", "oneulshopping_play_shot4.png", "dark",
     "매트 다크 · 시스템 / 라이트 / 다크",
     [("눈이 편한 ", "main"), ("다크모드", "accent")],
     "어두운 곳에서도 편안한 매트 다크 테마 · 화면 모드는 설정에서"),
]


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    make_play_icon(os.path.join(OUT_DIR, "oneulshopping_play_icon_512.png"))
    make_feature(os.path.join(OUT_DIR, "oneulshopping_play_feature_1024x500.png"))
    for raw_name, out_name, theme, badge, parts, sub in SHOTS:
        raw_path = os.path.join(RAW_DIR, raw_name)
        if not os.path.exists(raw_path):
            print(f"원본 화면이 없습니다: {raw_path} — 먼저 tools/capture_ios_shots.py 를 실행하세요.", file=sys.stderr)
            sys.exit(1)
        compose_shot(raw_path, os.path.join(OUT_DIR, out_name), theme, badge, parts, sub)

    # 규격 실측 확인
    for name, exp, mode in [
        ("oneulshopping_play_icon_512.png", (512, 512), "RGB"),
        ("oneulshopping_play_feature_1024x500.png", (1024, 500), "RGB"),
        *[(s[1], (1080, 1920), "RGB") for s in SHOTS],
    ]:
        p = os.path.join(OUT_DIR, name)
        im = Image.open(p)
        if im.size != exp or im.mode != mode:
            print(f"해상도/모드 오류: {p} {im.size} {im.mode} (기대 {exp} {mode})", file=sys.stderr)
            sys.exit(1)
    print("Play 에셋 완료 — 아이콘 512×512 · 피처 1024×500 · 스크린샷 4장 1080×1920 RGB 실측 확인")


if __name__ == "__main__":
    main()
