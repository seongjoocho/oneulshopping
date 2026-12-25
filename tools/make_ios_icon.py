#!/usr/bin/env python3
"""오늘의쇼핑 iOS 앱 아이콘(1024×1024 RGB, 알파 없음)과 스플래시(2732×2732) 생성.

실행: python3 tools/make_ios_icon.py
출력:
  mobile/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png
  mobile/ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732*.png
"""
import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
IOS = os.path.join(ROOT, "mobile", "ios", "App", "App", "Assets.xcassets")
WS = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
FONT_CANDIDATES = [
    os.path.join(WS, "work", "oneultop", "_tmp", "pretendard"),
    os.path.join(WS, ".fonts"),
    "/usr/share/fonts/pickle-hwp",
]

# 앱 브랜드 마크와 같은 블루·인디고 (app/css/styles.css .brand-mark: 150deg #5B78FF → #3D5AFE → #2A44D9)
STOPS = [(0.0, (0x5B, 0x78, 0xFF)), (0.55, (0x3D, 0x5A, 0xFE)), (1.0, (0x2A, 0x44, 0xD9))]


def font(size):
    for d in FONT_CANDIDATES:
        for name in ("Pretendard-ExtraBold.otf", "Pretendard-Bold.otf", "NotoSansCJKkr-Regular.ttf"):
            p = os.path.join(d, name)
            if os.path.exists(p):
                return ImageFont.truetype(p, size)
    raise FileNotFoundError("Pretendard 폰트를 찾지 못했습니다")


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def stop_color(t):
    for i in range(len(STOPS) - 1):
        t0, c0 = STOPS[i]
        t1, c1 = STOPS[i + 1]
        if t0 <= t <= t1:
            return lerp(c0, c1, (t - t0) / max(1e-6, t1 - t0))
    return STOPS[-1][1]


def gradient_icon(size):
    """대각선(150deg) 그라데이션 — 1024×1024 RGB."""
    img = Image.new("RGB", (size, size))
    px = img.load()
    # 150deg CSS → 위→아래 + 약간 왼쪽→오른쪽 : (x+y)/2 방향 혼합
    for y in range(size):
        for x in range(size):
            t = (0.72 * (y / (size - 1)) + 0.28 * (x / (size - 1)))
            px[x, y] = stop_color(t)
    # 부드러운 상단 하이라이트
    sheen = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sheen)
    sd.ellipse([-size * 0.35, -size * 0.55, size * 0.9, size * 0.28], fill=(255, 255, 255, 26))
    sheen = sheen.filter(ImageFilter.GaussianBlur(size * 0.09))
    return Image.alpha_composite(img.convert("RGBA"), sheen)


def draw_text(img, text, center, target_width, fill=(255, 255, 255, 255), shadow=True):
    size = 100
    fnt = font(size)
    box = ImageDraw.Draw(img).textbbox((0, 0), text, font=fnt)
    w = box[2] - box[0]
    size = int(round(size * target_width / w))
    fnt = font(size)
    box = ImageDraw.Draw(img).textbbox((0, 0), text, font=fnt)
    w, h = box[2] - box[0], box[3] - box[1]
    x = center[0] - w / 2 - box[0]
    y = center[1] - h / 2 - box[1]
    if shadow:
        sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
        ImageDraw.Draw(sh).text((x, y + size * 0.03), text, font=fnt, fill=(15, 23, 70, 90))
        sh = sh.filter(ImageFilter.GaussianBlur(size * 0.035))
        img = Image.alpha_composite(img, sh)
    ImageDraw.Draw(img).text((x, y), text, font=fnt, fill=fill)
    return img


def build_logo(size=1024):
    img = gradient_icon(size)
    return draw_text(img, "오쇼", (size / 2, size * 0.5), size * 0.64)


def make_app_icon(size=1024):
    out = build_logo(size).convert("RGB")
    path = os.path.join(IOS, "AppIcon.appiconset", "AppIcon-512@2x.png")
    out.save(path, "PNG", optimize=True)
    print("saved", path, out.size, out.mode)


def make_splash(size=2732):
    bg = Image.new("RGB", (size, size), (0xF5, 0xF5, 0xF7))
    icon_size = 430
    icon = build_logo(1024).resize((icon_size, icon_size), Image.LANCZOS)
    mask = Image.new("L", (icon_size, icon_size), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, icon_size - 1, icon_size - 1], radius=96, fill=255)
    icon.putalpha(mask)
    x0 = (size - icon_size) // 2
    y0 = int(size * 0.47)
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle([x0, y0 + 18, x0 + icon_size, y0 + icon_size + 18], radius=96, fill=(15, 23, 42, 60))
    shadow = shadow.filter(ImageFilter.GaussianBlur(28))
    canvas = Image.alpha_composite(bg.convert("RGBA"), shadow)
    canvas.paste(icon, (x0, y0), icon)
    out = canvas.convert("RGB")
    for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        path = os.path.join(IOS, "Splash.imageset", name)
        out.save(path, "PNG", optimize=True)
        print("saved", path, out.size, out.mode)


if __name__ == "__main__":
    make_app_icon()
    make_splash()
