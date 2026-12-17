#!/usr/bin/env python3
"""Generate Dropwisp Open Graph images (1200x630).

Dev-only helper. Requires Pillow. The landing itself has no Python dependency.
Usage: python3 landing/scripts/generate-og.py
"""

from __future__ import annotations

import math
import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"

SCALE = 2
W, H = 1200 * SCALE, 630 * SCALE

FONT_DIRS = [
    "/usr/share/fonts/truetype/space-grotesk-zorin-os",
    "/usr/share/fonts/truetype/space-grotesk",
    "/usr/share/fonts/truetype",
]
FALLBACK = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def font(weight: str, size: int) -> ImageFont.FreeTypeFont:
    names = {
        "bold": "SpaceGrotesk-Bold.ttf",
        "medium": "SpaceGrotesk-Medium.ttf",
        "regular": "SpaceGrotesk-Regular.ttf",
    }
    for directory in FONT_DIRS:
        candidate = Path(directory) / names[weight]
        if candidate.exists():
            return ImageFont.truetype(str(candidate), size)
    return ImageFont.truetype(FALLBACK, size)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def gradient(size: tuple[int, int], stops: list[tuple[float, tuple[int, int, int]]]) -> Image.Image:
    """Horizontal multi-stop gradient."""
    width, height = size
    image = Image.new("RGB", size)
    pixels = image.load()
    for x in range(width):
        t = x / max(1, width - 1)
        for index in range(len(stops) - 1):
            p0, c0 = stops[index]
            p1, c1 = stops[index + 1]
            if p0 <= t <= p1:
                local = (t - p0) / max(1e-6, p1 - p0)
                pixels_col = tuple(round(lerp(c0[i], c1[i], local)) for i in range(3))
                for y in range(height):
                    pixels[x, y] = pixels_col
                break
    return image


def cubic_points(p0, p1, p2, p3, steps=80):
    points = []
    for index in range(steps + 1):
        t = index / steps
        mt = 1 - t
        x = mt**3 * p0[0] + 3 * mt**2 * t * p1[0] + 3 * mt * t**2 * p2[0] + t**3 * p3[0]
        y = mt**3 * p0[1] + 3 * mt**2 * t * p1[1] + 3 * mt * t**2 * p2[1] + t**3 * p3[1]
        points.append((x, y))
    return points


def droplet_mask(size: int) -> Image.Image:
    """Sample the Dropwisp droplet SVG path into a mask."""
    mask = Image.new("L", (size, size), 0)
    draw = ImageDraw.Draw(mask)
    points = []
    points += cubic_points((32, 4), (32, 4), (13, 25.6), (13, 37.4))
    points += cubic_points((13, 37.4), (13, 48.6), (21.5, 57), (32, 57))
    points += cubic_points((32, 57), (42.5, 57), (51, 48.6), (51, 37.4))
    points += cubic_points((51, 37.4), (51, 25.6), (32, 4), (32, 4))
    padded = max(points, key=lambda p: p[0])[0] + 6
    scaled = [(x / padded * size, y / padded * size) for x, y in points]
    draw.polygon(scaled, fill=255)
    return mask


def draw_branded_mark(canvas: Image.Image, x: int, y: int, size: int) -> None:
    mask = droplet_mask(size)
    mark = gradient((size, size), [(0, (34, 211, 238)), (0.52, (59, 130, 246)), (1, (124, 58, 237))])
    canvas.paste(mark, (x, y), mask)

    # A subtle white wisp inside the droplet.
    draw = ImageDraw.Draw(canvas)
    cx, cy = x + size * 0.5, y + size * 0.56
    r = size * 0.22
    draw.arc(
        (cx - r, cy - r, cx + r, cy + r),
        start=200,
        end=20,
        fill=(255, 255, 255),
        width=max(3, size // 28),
    )


def text_layer(size, draw_fn) -> Image.Image:
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(layer))
    return layer


def render(lang: str) -> Image.Image:
    is_es = lang == "es"
    headline_1 = "Comparte archivos." if is_es else "Share files."
    headline_2 = "No tus secretos." if is_es else "Not your secrets."
    subtitle = (
        "Cifrado en tu navegador · Contraseñas · Enlaces que caducan"
        if is_es
        else "Browser-side encryption · Passwords · Links that expire"
    )
    chips = ["AES-256-GCM", "10 min–24 h", "Sin cuentas" if is_es else "No accounts"]

    canvas = Image.new("RGB", (W, H), (7, 13, 24))
    draw = ImageDraw.Draw(canvas)

    # Ambient glows.
    glows = Image.new("RGB", (W, H), (7, 13, 24))
    glow_draw = ImageDraw.Draw(glows)
    glow_draw.ellipse((-350, -380, 900, 600), fill=(8, 86, 112))
    glow_draw.ellipse((650, -450, 1500, 500), fill=(55, 20, 110))
    glow_draw.ellipse((250, 420, 1150, 1100), fill=(9, 40, 90))
    glows = glows.filter(ImageFilter.GaussianBlur(180))
    canvas = Image.blend(canvas, glows, 0.55)
    draw = ImageDraw.Draw(canvas)

    # Grid.
    grid = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    grid_draw = ImageDraw.Draw(grid)
    step = 52 * SCALE
    for x in range(0, W, step):
        grid_draw.line([(x, 0), (x, H)], fill=(148, 163, 184, 16), width=1)
    for y in range(0, H, step):
        grid_draw.line([(0, y), (W, y)], fill=(148, 163, 184, 16), width=1)
    canvas = Image.alpha_composite(canvas.convert("RGBA"), grid).convert("RGB")

    # Watermark droplet on the right.
    mark_size = 430 * SCALE
    mark = Image.new("RGBA", (mark_size, mark_size), (0, 0, 0, 0))
    droplet = droplet_mask(mark_size)
    droplet_fill = gradient(
        (mark_size, mark_size), [(0, (34, 211, 238)), (0.52, (59, 130, 246)), (1, (124, 58, 237))]
    ).convert("RGBA")
    droplet_fill.putalpha(droplet.point(lambda value: int(value * 0.2)))
    mark.alpha_composite(droplet_fill)
    mark_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    mark_layer.alpha_composite(mark, (int(780 * SCALE), int(150 * SCALE)))
    canvas = Image.alpha_composite(canvas.convert("RGBA"), mark_layer).convert("RGB")
    draw = ImageDraw.Draw(canvas)

    pad = 76 * SCALE
    draw_branded_mark(canvas, pad, 66 * SCALE, 54 * SCALE)
    draw.text((pad + 70 * SCALE, 72 * SCALE), "Dropwisp", font=font("bold", 34 * SCALE), fill=(245, 250, 255))

    h1 = font("bold", 78 * SCALE)
    draw.text((pad, 205 * SCALE), headline_1, font=h1, fill=(245, 250, 255))

    line2_y = 300 * SCALE
    line2_layer = text_layer(
        (W, H),
        lambda d: d.text((pad, line2_y), headline_2, font=h1, fill=(255, 255, 255)),
    )
    line2_mask = line2_layer.split()[3]
    line2_gradient = gradient(
        (W, H), [(0, (34, 211, 238)), (0.55, (59, 130, 246)), (1, (139, 92, 246))]
    ).convert("RGBA")
    line2_gradient.putalpha(line2_mask)
    canvas = Image.alpha_composite(canvas.convert("RGBA"), line2_gradient).convert("RGB")
    draw = ImageDraw.Draw(canvas)

    draw.text(
        (pad, 425 * SCALE),
        subtitle,
        font=font("regular", 26 * SCALE),
        fill=(154, 171, 194),
    )

    # Chips.
    chip_font = font("medium", 22 * SCALE)
    x = pad
    y = 500 * SCALE
    for label in chips:
        bbox = draw.textbbox((0, 0), label, font=chip_font)
        width = bbox[2] - bbox[0] + 40 * SCALE
        height = 44 * SCALE
        draw.rounded_rectangle(
            (x, y, x + width, y + height),
            radius=22 * SCALE,
            fill=(17, 30, 49),
            outline=(84, 110, 138),
            width=1 * SCALE,
        )
        draw.text((x + 20 * SCALE, y + 10 * SCALE), label, font=chip_font, fill=(220, 232, 245))
        x += width + 12 * SCALE

    # Small footer URL.
    draw.text(
        (pad, 575 * SCALE),
        "dropwisp",
        font=font("medium", 20 * SCALE),
        fill=(110, 128, 150),
    )

    return canvas.resize((1200, 630), Image.LANCZOS)


def main() -> None:
    ASSETS.mkdir(parents=True, exist_ok=True)
    for lang, name in (("es", "og-image.png"), ("en", "og-image-en.png")):
        image = render(lang)
        path = ASSETS / name
        image.save(path, optimize=True)
        print(f"wrote {path} ({os.path.getsize(path) // 1024} KB)")


if __name__ == "__main__":
    main()
