#!/usr/bin/env python3
"""오늘의쇼핑 Android 앱 아이콘(적응형·레거시·둥근)과 스플래시 생성기.

iOS 아이콘과 같은 디자인(블루·인디고 그라데이션 + 흰 '오쇼')을 make_ios_icon.build_logo 로 그려
mobile/android/app/src/main/res 아래에 넣습니다.

  mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher.png          레거시 둥근사각 48dp
  mipmap-{...}/ic_launcher_round.png                                레거시 원형 48dp
  mipmap-{...}/ic_launcher_foreground.png                           적응형 foreground 108dp (투명 바탕)
  mipmap-{...}/ic_launcher_bg.png                                   적응형 background 108dp (그라데이션)
  drawable{,-port-*, -land-*}/splash.png                            라이트(#F5F5F7) + 둥근 로고 타일

실행: python3 tools/make_android_icons.py
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from make_ios_icon import build_logo, gradient_icon, font  # 같은 tools 폴더

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
RES = os.path.join(ROOT, "mobile", "android", "app", "src", "main", "res")

# Android 밀도별 배율 (mdpi=1x)
DENSITIES = [("mdpi", 1.0), ("hdpi", 1.5), ("xhdpi", 2.0), ("xxhdpi", 3.0), ("xxxhdpi", 4.0)]

FG_FRAC = 0.50     # 적응형 foreground 글자 폭 (108dp 캔버스 기준 · 안전 원 지름 66dp)
LEGACY_FRAC = 0.58
ROUND_FRAC = 0.55

SPLASH_BG = (0xF5, 0xF5, 0xF7)
SPLASH_TILE = 0.30  # 짧은 변 대비 로고 타일 크기


def _text_metrics(text, target_width, canvas=1024):
    """target_width 만큼의 글자 폭이 되는 폰트 크기와 bbox 반환."""
    probe = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    fnt = font(100)
    box = probe.textbbox((0, 0), text, font=fnt)
    size = int(round(100 * target_width / (box[2] - box[0])))
    fnt = font(size)
    box = probe.textbbox((0, 0), text, font=fnt)
    return fnt, box


def text_layer(size, text, frac):
    """투명 바탕 위 흰 글자 + 옅은 그림자 (RGBA). Android 적응형 foreground 용도."""
    hi = 1024
    layer = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
    fnt, box = _text_metrics(text, frac * hi)
    w, h = box[2] - box[0], box[3] - box[1]
    x = hi / 2 - w / 2 - box[0]
    y = hi / 2 - h / 2 - box[1]

    shadow = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).text((x, y + fnt.size * 0.035), text, font=fnt, fill=(15, 23, 70, 110))
    shadow = shadow.filter(ImageFilter.GaussianBlur(fnt.size * 0.035))
    layer = Image.alpha_composite(layer, shadow)
    ImageDraw.Draw(layer).text((x, y), text, font=fnt, fill=(255, 255, 255, 255))
    return layer.resize((size, size), Image.LANCZOS)


def logo_on(size, frac, shape="square"):
    """그라데이션 + 글자 아이콘을 size 로 그린 뒤 모양 마스크를 씌웁니다."""
    hi = 1024
    img = gradient_icon(hi)
    fnt, box = _text_metrics("오쇼", frac * hi)
    w, h = box[2] - box[0], box[3] - box[1]
    x = hi / 2 - w / 2 - box[0]
    y = hi / 2 - h / 2 - box[1]
    shadow = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).text((x, y + fnt.size * 0.03), "오쇼", font=fnt, fill=(15, 23, 70, 90))
    shadow = shadow.filter(ImageFilter.GaussianBlur(fnt.size * 0.035))
    img = Image.alpha_composite(img, shadow)
    ImageDraw.Draw(img).text((x, y), "오쇼", font=fnt, fill=(255, 255, 255, 255))
    img = img.resize((size, size), Image.LANCZOS)

    if shape == "square":
        return img.convert("RGB")
    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)
    if shape == "circle":
        d.ellipse([0, 0, size - 1, size - 1], fill=255)
    else:  # rounded — 레거시 런처 둥근 모서리 (22.5%)
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=size * 0.225, fill=255)
    out = img.copy()
    out.putalpha(mask)
    return out


def glyph_safe_radius(layer):
    """불투명 픽셀의 중심 대비 최대 반지름 / 반폭 비율."""
    alpha = layer.getchannel("A")
    w, h = alpha.size
    px = alpha.load()
    max_r = 0.0
    for y in range(0, h, max(1, h // 216)):
        for x in range(0, w, max(1, w // 216)):
            if px[x, y] > 40:
                dx = (x + 0.5 - w / 2) / (w / 2)
                dy = (y + 0.5 - h / 2) / (h / 2)
                r = (dx * dx + dy * dy) ** 0.5
                if r > max_r:
                    max_r = r
    return max_r


def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, "PNG", optimize=True)


def make_icons():
    for dens, scale in DENSITIES:
        d = os.path.join(RES, f"mipmap-{dens}")
        legacy_px = int(round(48 * scale))
        layer_px = int(round(108 * scale))
        save(logo_on(legacy_px, LEGACY_FRAC, "rounded"), os.path.join(d, "ic_launcher.png"))
        save(logo_on(legacy_px, ROUND_FRAC, "circle"), os.path.join(d, "ic_launcher_round.png"))
        save(text_layer(layer_px, "오쇼", FG_FRAC), os.path.join(d, "ic_launcher_foreground.png"))
        save(gradient_icon(layer_px).convert("RGB"), os.path.join(d, "ic_launcher_bg.png"))
    print(f"saved mipmap-* ic_launcher · ic_launcher_round · ic_launcher_foreground · ic_launcher_bg (5 densities)")


def make_splash():
    sizes = {
        "drawable": (480, 320),
        "drawable-port-mdpi": (320, 480),
        "drawable-port-hdpi": (480, 800),
        "drawable-port-xhdpi": (720, 1280),
        "drawable-port-xxhdpi": (960, 1600),
        "drawable-port-xxxhdpi": (1280, 1920),
        "drawable-land-mdpi": (480, 320),
        "drawable-land-hdpi": (800, 480),
        "drawable-land-xhdpi": (1280, 720),
        "drawable-land-xxhdpi": (1600, 960),
        "drawable-land-xxxhdpi": (1920, 1280),
    }
    for folder, (w, h) in sizes.items():
        bg = Image.new("RGB", (w, h), SPLASH_BG)
        tile = int(round(min(w, h) * SPLASH_TILE))
        icon = logo_on(tile, 0.60, "rounded")
        x0, y0 = (w - tile) // 2, (h - tile) // 2
        shadow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        ImageDraw.Draw(shadow).rounded_rectangle(
            [x0, y0 + int(tile * 0.04), x0 + tile, y0 + tile + int(tile * 0.04)],
            radius=int(tile * 0.225), fill=(15, 23, 42, 60))
        shadow = shadow.filter(ImageFilter.GaussianBlur(max(4, tile * 0.06)))
        canvas = Image.alpha_composite(bg.convert("RGBA"), shadow)
        canvas.paste(icon, (x0, y0), icon)
        save(canvas.convert("RGB"), os.path.join(RES, folder, "splash.png"))
    print(f"saved {len(sizes)} splash images")


def main():
    make_icons()
    make_splash()

    fg = Image.open(os.path.join(RES, "mipmap-xxxhdpi", "ic_launcher_foreground.png"))
    r = glyph_safe_radius(fg)
    limit = 33.0 / 54.0  # 안전 원 지름 66dp / 캔버스 108dp → 반지름 33dp / 반폭 54dp
    print(f"[안전 여백 점검] 적응형 foreground 최대 반지름 {r:.3f} (허용 {limit:.3f})")
    if r >= limit:
        sys.exit(f"적응형 foreground 안전 여백 부족: {r:.3f} ≥ {limit:.3f}")
    print("  → PASS")


if __name__ == "__main__":
    main()
