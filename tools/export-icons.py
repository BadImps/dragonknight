#!/usr/bin/env python3
"""Build logo/icon export packages from the selected AI-generated concepts.

Sources live in preview/logo-concepts/ (Perchance free generator output):
  03 Chibi Storybook   ai-3-chibi-1..4.jpg
  04 Minimal Monogram  ai-4-monogram-1..4.png

Outputs go to preview/logo-exports/<concept>/ and include:
  * 512x512 32-bit Play Store PNG under 1 MB
  * launcher mipmaps 48 / 72 / 96 / 144 / 192 px
  * adaptive foreground, background and monochrome layers (432 px = 108 dp @ xxxhdpi)
    plus the adaptive-icon XML snippet
  * web SVG, WebP, favicon.ico, 16/32 px favicons and 180 px apple-touch icon
  * preview.png contact sheet

Run:  python tools/export-icons.py
"""
from __future__ import annotations

import base64
import io
import pathlib
from collections import deque

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = ROOT / "preview" / "logo-concepts"
OUT = ROOT / "preview" / "logo-exports"
RESAMPLE = Image.Resampling.LANCZOS
ADAPTIVE = 432  # 108 dp at xxxhdpi

CHIBI_FILES = [f"ai-3-chibi-{i}.jpg" for i in range(1, 5)]
MONOGRAM_FILES = [f"ai-4-monogram-{i}.png" for i in range(1, 5)]
# Recommended candidates (see preview/logo-exports/README.md).
CHIBI_PICK = (0, "Ai-3 Chibi-1")
MONOGRAM_PICK = (3, "Ai-4 Monogram-4")


def cover(im: Image.Image, size: int) -> Image.Image:
    """Center-crop to a square and resize."""
    im = im.convert("RGBA")
    w, h = im.size
    if w != h:
        side = min(w, h)
        left, top = (w - side) // 2, (h - side) // 2
        im = im.crop((left, top, left + side, top + side))
    return im.resize((size, size), RESAMPLE)


def perimeter_clean_inset(im: Image.Image, white_level: int = 236, limit: int = 240) -> int:
    """Smallest inset whose whole square perimeter is clear of the white page."""
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    for inset in range(0, limit, 2):
        clean = True
        for t in range(inset, w - inset, 1):
            for x, y in ((t, inset), (t, h - 1 - inset), (inset, t), (w - 1 - inset, t)):
                if min(px[x, y]) > white_level:
                    clean = False
                    break
            if not clean:
                break
        if clean:
            return inset
    return limit


def chibi_art(name: str, extra: int = 6) -> Image.Image:
    """Trim the baked-in rounded white corners so the art is full-bleed."""
    im = Image.open(SRC / name).convert("RGB")
    inset = perimeter_clean_inset(im) + extra
    w, h = im.size
    return im.crop((inset, inset, w - inset, h - inset))


def mark_bbox(im: Image.Image, sat_min: int = 70, val_min: int = 70):
    """Bounding box of the gold mark (saturated bright pixels)."""
    hsv = im.convert("RGB").convert("HSV")
    _, sat, val = hsv.split()
    mask = Image.eval(sat, lambda v: 255 if v > sat_min else 0)
    vmask = Image.eval(val, lambda v: 255 if v > val_min else 0)
    mask = Image.composite(mask, Image.new("L", im.size, 0), vmask)
    return mask.getbbox()


def monogram_art(name: str, fill: float = 0.68) -> Image.Image:
    """Crop the monogram to a square where the mark fills ~fill of the width."""
    im = Image.open(SRC / name).convert("RGB")
    w, h = im.size
    box = mark_bbox(im)
    if not box:
        return im
    x0, y0, x1, y1 = box
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    side = max(x1 - x0, y1 - y0) / fill
    side = max(64.0, min(side, float(min(w, h))))
    left = min(max(0, int(round(cx - side / 2))), w - int(side))
    top = min(max(0, int(round(cy - side / 2))), h - int(side))
    return im.crop((left, top, left + int(side), top + int(side)))


def ring_color(im: Image.Image) -> tuple[int, int, int]:
    """Median colour of the art's outer edge (used for the adaptive background)."""
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    step = max(1, min(w, h) // 64)
    pts = []
    for t in range(0, w, step):
        pts += [px[t, 0], px[t, h - 1]]
    for t in range(0, h, step):
        pts += [px[0, t], px[w - 1, t]]
    pts.sort(key=lambda p: p[0] + p[1] + p[2])
    return pts[len(pts) // 2]


def fit_subject(im: Image.Image, degree: int = 3, keep_ring: int = 24,
                tol: float = 24.0, threshold: float = 30.0) -> Image.Image:
    """Subject mask for a chibi render on a smooth pastel gradient background.

    Fits a low-order 2D polynomial per RGB channel to pixels near the border
    (the background ring), refines it on pixels that match the fit, then marks
    pixels deviating from the fitted background as the subject. A cubic fit
    keeps the horn/ear silhouette while still predicting the cream chin that a
    neighbour flood-fill leaks into. Returns an L mask (255 = subject).
    """
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    terms = [(i, j) for i in range(degree + 1) for j in range(degree + 1 - i)]
    nt = len(terms)

    def feats(x: int, y: int) -> list[float]:
        u = (x / (w - 1)) * 2 - 1
        v = (y / (h - 1)) * 2 - 1
        return [u ** i * v ** j for i, j in terms]

    def solve(a: list[list[float]], b: list[float]) -> list[float]:
        a = [row[:] + [b[i]] for i, row in enumerate(a)]
        for c in range(nt):
            p = max(range(c, nt), key=lambda r: abs(a[r][c]))
            a[c], a[p] = a[p], a[c]
            pv = a[c][c]
            for j in range(c, nt + 1):
                a[c][j] /= pv
            for r in range(nt):
                if r != c and a[r][c]:
                    f = a[r][c]
                    for j in range(c, nt + 1):
                        a[r][j] -= f * a[c][j]
        return [a[i][nt] for i in range(nt)]

    ring = [(x, y) for y in range(h) for x in range(w)
            if (x < keep_ring or y < keep_ring or x >= w - keep_ring or y >= h - keep_ring)
            and (x + y) % 2 == 0]
    samples = list(ring)
    coef = None
    for _ in range(5):
        ata = [[0.0] * nt for _ in range(nt)]
        atb = [[0.0] * nt for _ in range(3)]
        for x, y in samples:
            f = feats(x, y)
            r, g, b = px[x, y]
            for i in range(nt):
                fi = f[i]
                for j in range(nt):
                    ata[i][j] += fi * f[j]
                atb[0][i] += fi * r
                atb[1][i] += fi * g
                atb[2][i] += fi * b
        coef = [solve(ata, atb[c]) for c in range(3)]
        grow = []
        for y in range(0, h, 2):
            for x in range(0, w, 2):
                f = feats(x, y)
                r, g, b = px[x, y]
                err = 0.0
                for c in range(3):
                    err += abs((r, g, b)[c] - sum(coef[c][i] * f[i] for i in range(nt)))
                if err < tol:
                    grow.append((x, y))
        samples = ring + grow

    raw = Image.new("L", (w, h), 0)
    mp = raw.load()
    for y in range(h):
        for x in range(w):
            f = feats(x, y)
            r, g, b = px[x, y]
            err = 0.0
            for c in range(3):
                err += abs((r, g, b)[c] - sum(coef[c][i] * f[i] for i in range(nt)))
            if err > threshold:
                mp[x, y] = 255

    # Keep the largest subject blob, fill enclosed holes, then smooth.
    subj = bytearray(w * h)
    for y in range(h):
        row = y * w
        for x in range(w):
            if mp[x, y] > 128:
                subj[row + x] = 1
    seen = bytearray(w * h)
    best: list[int] = []
    for y in range(h):
        for x in range(w):
            i = y * w + x
            if subj[i] and not seen[i]:
                comp: list[int] = []
                queue: deque[tuple[int, int]] = deque([(x, y)])
                seen[i] = 1
                while queue:
                    cx, cy = queue.popleft()
                    comp.append(cy * w + cx)
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h:
                            ni = ny * w + nx
                            if subj[ni] and not seen[ni]:
                                seen[ni] = 1
                                queue.append((nx, ny))
                if len(comp) > len(best):
                    best = comp
    blob = bytearray(w * h)
    for i in best:
        blob[i] = 1

    # Fill background holes unreachable from the image border.
    reached = bytearray(w * h)
    queue = deque()
    for x in range(w):
        for y in (0, h - 1):
            i = y * w + x
            if not blob[i] and not reached[i]:
                reached[i] = 1
                queue.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            i = y * w + x
            if not blob[i] and not reached[i]:
                reached[i] = 1
                queue.append((x, y))
    while queue:
        cx, cy = queue.popleft()
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h:
                ni = ny * w + nx
                if not blob[ni] and not reached[ni]:
                    reached[ni] = 1
                    queue.append((nx, ny))

    mask = Image.new("L", (w, h), 0)
    outp = mask.load()
    for y in range(h):
        row = y * w
        for x in range(w):
            if blob[row + x] or not reached[row + x]:
                outp[x, y] = 255
    return mask.filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(0.8))


def clean_alpha(mask: Image.Image, erode: bool = True) -> Image.Image:
    if erode:
        mask = mask.filter(ImageFilter.MinFilter(3))
    return mask.filter(ImageFilter.GaussianBlur(0.7))


def white_layer(alpha: Image.Image) -> Image.Image:
    layer = Image.new("RGBA", alpha.size, (255, 255, 255, 0))
    layer.putalpha(alpha)
    return layer


def place_centered(layer: Image.Image, canvas_size: int, target: int) -> Image.Image:
    """Scale layer so its longest side is target px, centred on a transparent canvas."""
    w, h = layer.size
    scale = target / max(w, h)
    resized = layer.resize((max(1, round(w * scale)), max(1, round(h * scale))), RESAMPLE)
    canvas = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    canvas.alpha_composite(resized, ((canvas_size - resized.width) // 2, (canvas_size - resized.height) // 2))
    return canvas


def save_png(im: Image.Image, path: pathlib.Path, opaque: bool = False) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    out = im.convert("RGB") if opaque else im.convert("RGBA")
    out.save(path, "PNG", optimize=True)
    return path.stat().st_size


def save_ico(im: Image.Image, path: pathlib.Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    base = im.convert("RGBA").resize((256, 256), RESAMPLE)
    base.save(path, "ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])


def make_svg(im: Image.Image, path: pathlib.Path, size: int = 512) -> None:
    buf = io.BytesIO()
    im.convert("RGBA").resize((size, size), RESAMPLE).save(buf, "PNG", optimize=True)
    data = base64.b64encode(buf.getvalue()).decode("ascii")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="Dragonknight icon">\n'
        f'  <image width="512" height="512" href="data:image/png;base64,{data}"/>\n'
        '</svg>\n',
        encoding="utf-8",
    )


ADAPTIVE_XML = """<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>
"""

MANIFEST = """{
  "name": "Dragonknight",
  "short_name": "Dragonknight",
  "icons": [
    { "src": "icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "icon-512.png", "sizes": "512x512", "type": "image/png" }
  ],
  "theme_color": "%(theme)s",
  "background_color": "%(background)s",
  "display": "standalone"
}
"""


def font(size: int, bold: bool = False):
    name = "segoeuib.ttf" if bold else "segoeui.ttf"
    for folder in (pathlib.Path("C:/Windows/Fonts"), pathlib.Path("/usr/share/fonts/truetype/dejavu")):
        candidate = folder / name
        if candidate.exists():
            try:
                return ImageFont.truetype(str(candidate), size)
            except OSError:
                pass
    return ImageFont.load_default()


def circle_crop(im: Image.Image, diameter: int) -> Image.Image:
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, im.size[0] - 1, im.size[1] - 1), fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out.resize((diameter, diameter), RESAMPLE)


def rounded_crop(im: Image.Image, diameter: int, radius_ratio: float = 0.24) -> Image.Image:
    mask = Image.new("L", im.size, 0)
    r = int(im.size[0] * radius_ratio)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, im.size[0] - 1, im.size[1] - 1), radius=r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out.resize((diameter, diameter), RESAMPLE)


def preview_sheet(name: str, title: str, icon: Image.Image, fg: Image.Image, bg: Image.Image,
                  mono: Image.Image, out_path: pathlib.Path) -> None:
    W, H = 1680, 1040
    sheet = Image.new("RGBA", (W, H), (244, 239, 230, 255))
    d = ImageDraw.Draw(sheet)
    # Left light panel, right dark panel.
    d.rectangle((0, 0, 940, H), fill=(244, 239, 230, 255))
    d.rectangle((940, 0, W, H), fill=(24, 21, 28, 255))
    d.text((48, 36), title, font=font(34, True), fill=(36, 28, 34, 255))
    d.text((48, 82), name, font=font(18), fill=(110, 92, 80, 255))
    d.text((988, 36), "Adaptive preview", font=font(26, True), fill=(240, 228, 205, 255))

    sheet.alpha_composite(icon.resize((512, 512), RESAMPLE), (48, 130))
    d.text((48, 658), "Play Store 512 x 512", font=font(16), fill=(90, 74, 64, 255))
    # Launcher mipmap sizes, 48-192 px, in two tidy columns beside the 512 art.
    placements = (
        ("192 xxxhdpi", 192, 578, 120, 14),
        ("144 xxhdpi", 144, 584, 360, 14),
        ("96 xhdpi", 96, 800, 130, 13),
        ("72 hdpi", 72, 800, 272, 13),
        ("48 mdpi", 48, 800, 384, 13),
        ("32 favicon", 32, 800, 474, 13),
    )
    for label, size, x, y, fsize in placements:
        sheet.alpha_composite(icon.resize((size, size), RESAMPLE), (x, y))
        d.text((x, y + size + 6), label, font=font(fsize), fill=(90, 74, 64, 255))
    d.text((578, 560), "Launcher mipmaps (mdpi - xxxhdpi)", font=font(14, True), fill=(90, 74, 64, 255))
    d.text((578, 584), "Includes adaptive + legacy layers", font=font(13), fill=(120, 104, 92, 255))

    # Adaptive layers composite -> circle and squircle masks.
    comp = bg.convert("RGBA").copy()
    comp.alpha_composite(fg)
    visible = comp.crop((72, 72, 360, 360))  # 72 dp viewing area
    sheet.alpha_composite(circle_crop(visible, 220), (988, 110))
    sheet.alpha_composite(rounded_crop(visible, 220), (1238, 110))
    d.text((988, 342), "circle mask", font=font(14), fill=(190, 178, 160, 255))
    d.text((1238, 342), "rounded-square mask", font=font(14), fill=(190, 178, 160, 255))

    # Foreground / background / monochrome layers on checker + dark.
    check = Image.new("RGBA", (180, 180), (210, 205, 198, 255))
    cd = ImageDraw.Draw(check)
    for cy in range(0, 180, 20):
        for cx in range(0, 180, 20):
            if (cx // 20 + cy // 20) % 2:
                cd.rectangle((cx, cy, cx + 19, cy + 19), fill=(176, 170, 162, 255))
    for i, (layer, label) in enumerate(((fg, "foreground"), (bg, "background"), (mono, "monochrome"))):
        px = 988 + i * 220
        tile = check.copy()
        tile.alpha_composite(layer.convert("RGBA").resize((180, 180), RESAMPLE))
        sheet.alpha_composite(tile, (px, 410))
        d.text((px, 598), label, font=font(14), fill=(190, 178, 160, 255))
    # Monochrome tinted on light + dark.
    for i, (back, tint) in enumerate((((236, 230, 220, 255), (38, 48, 70)), ((44, 40, 52, 255), (232, 214, 178)))):
        tile = Image.new("RGBA", (180, 180), back)
        mono_layer = Image.new("RGBA", mono.size, tint + (255,))
        mono_layer.putalpha(mono.getchannel("A"))
        tile.alpha_composite(mono_layer.resize((150, 150), RESAMPLE), (15, 15))
        sheet.alpha_composite(tile, (988 + i * 220, 660))
        d.text((988 + i * 220, 848), "themed tint", font=font(14), fill=(190, 178, 160, 255))

    sheet.convert("RGB").save(out_path, "PNG", optimize=True)


def write_web(icon: Image.Image, web: pathlib.Path, theme, background) -> None:
    web.mkdir(parents=True, exist_ok=True)
    icon.resize((192, 192), RESAMPLE).save(web / "icon-192.png", "PNG", optimize=True)
    icon.save(web / "icon-512.png", "PNG", optimize=True)
    icon.resize((32, 32), RESAMPLE).save(web / "favicon-32.png", "PNG", optimize=True)
    icon.resize((16, 16), RESAMPLE).save(web / "favicon-16.png", "PNG", optimize=True)
    save_ico(icon, web / "favicon.ico")
    icon.resize((180, 180), RESAMPLE).convert("RGB").save(web / "apple-touch-icon-180.png", "PNG", optimize=True)
    icon.save(web / "icon.webp", "WEBP", quality=92, method=6)
    make_svg(icon, web / "icon.svg")
    (web / "site.webmanifest").write_text(
        MANIFEST % {"theme": "#%02x%02x%02x" % theme, "background": "#%02x%02x%02x" % background},
        encoding="utf-8",
    )


def export_package(folder: str, title: str, source: str, icon: Image.Image,
                   fg: Image.Image, bg: Image.Image, mono: Image.Image,
                   theme, background) -> dict:
    root = OUT / folder
    if root.exists():
        for child in sorted(root.rglob("*"), reverse=True):
            if child.is_file():
                child.unlink()
            elif child.is_dir():
                child.rmdir()
    root.mkdir(parents=True, exist_ok=True)

    sizes = {}
    sizes["play-store-icon-512.png"] = save_png(icon, root / "play-store-icon-512.png")
    assert sizes["play-store-icon-512.png"] < 1_000_000, "Play Store icon must stay under 1 MB"

    mipmaps = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
    for density, size in mipmaps.items():
        save_png(icon.resize((size, size), RESAMPLE), root / "mipmap" / f"ic_launcher_{density}.png")
    # Raster launcher icons per density (48-192 px).
    for density, size in mipmaps.items():
        save_png(icon.resize((size, size), RESAMPLE), root / "mipmaps" / f"ic_launcher_{size}.png")

    adaptive = root / "adaptive"
    save_png(fg, adaptive / "ic_launcher_foreground.png")
    save_png(bg.convert("RGB"), adaptive / "ic_launcher_background.png", opaque=True)
    save_png(mono, adaptive / "ic_launcher_monochrome.png")
    (adaptive / "ic_launcher.xml").write_text(ADAPTIVE_XML, encoding="utf-8")

    write_web(icon, root / "web", theme, background)
    save_png(icon.resize((1024, 1024), RESAMPLE), root / "press" / "icon-1024.png")
    preview_sheet(folder, title, icon, fg, bg, mono, root / "preview.png")
    (root / "SOURCE.txt").write_text(
        f"source image: preview/logo-concepts/{source}\n"
        f"generator: Perchance free AI image generator\n"
        f"built with: python tools/export-icons.py\n",
        encoding="utf-8",
    )
    return {"folder": folder, "files": sum(1 for p in root.rglob("*") if p.is_file()),
            "store_bytes": sizes["play-store-icon-512.png"], "source": source}


def build_chibi(name: str) -> tuple[Image.Image, Image.Image, Image.Image, Image.Image]:
    art = chibi_art(name)
    icon = cover(art, 512)
    # Adaptive layers: full-bleed art sits in the middle 75 dp (300 px) so every
    # launcher mask (circle, squircle, rounded square = 72 dp) falls inside it.
    fg = Image.new("RGBA", (ADAPTIVE, ADAPTIVE), (0, 0, 0, 0))
    fg.alpha_composite(cover(art, 300), ((ADAPTIVE - 300) // 2, (ADAPTIVE - 300) // 2))
    bg = cover(art, ADAPTIVE).filter(ImageFilter.GaussianBlur(60)).convert("RGB")
    mask = fit_subject(icon)
    mono = Image.new("RGBA", (ADAPTIVE, ADAPTIVE), (0, 0, 0, 0))
    small = place_centered(white_layer(mask), ADAPTIVE, 300)
    mono.alpha_composite(small)
    return icon, fg, bg, mono


def gold_alpha(art: Image.Image) -> Image.Image:
    """Soft alpha mask for the bright gold monogram against its dark backdrop."""
    gray = ImageOps.grayscale(art)
    lo, hi = 65, 155
    return gray.point(lambda v: 0 if v <= lo else 255 if v >= hi else int(255 * (v - lo) / (hi - lo)))


def build_monogram(name: str) -> tuple[Image.Image, Image.Image, Image.Image, Image.Image]:
    art = monogram_art(name)
    icon = cover(art, 512)
    bg_color = ring_color(art)
    alpha = gold_alpha(art)
    bbox = alpha.getbbox() or (0, 0, *art.size)
    mark = art.convert("RGBA").crop(bbox)
    mark.putalpha(alpha.crop(bbox))
    fg = place_centered(mark, ADAPTIVE, 240)  # inside the 66 dp safe zone (264 px)
    bg = Image.new("RGB", (ADAPTIVE, ADAPTIVE), bg_color)
    mono = place_centered(white_layer(alpha.crop(bbox)), ADAPTIVE, 240)
    return icon, fg, bg, mono


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    report = []

    names = {file: (i + 1) for i, file in enumerate(CHIBI_FILES)}
    pick_file = CHIBI_FILES[CHIBI_PICK[0]]
    icon, fg, bg, mono = build_chibi(pick_file)
    report.append(export_package("03-chibi-storybook", "03 - Chibi Storybook (candidate 1)", pick_file,
                                 icon, fg, bg, mono, theme=(233, 106, 92), background=(246, 183, 154)))
    # Alternates: 512 px store candidates for the other chibi renders.
    alt = OUT / "alternates"
    alt.mkdir(exist_ok=True)
    for file in CHIBI_FILES:
        if file != pick_file:
            number = names[file]
            save_png(cover(chibi_art(file), 512), alt / f"03-chibi-{number}-icon-512.png")
            report.append({"alternate": f"03-chibi-{number}", "source": file})

    pick_file = MONOGRAM_FILES[MONOGRAM_PICK[0]]
    icon, fg, bg, mono = build_monogram(pick_file)
    report.append(export_package("04-minimal-monogram", "04 - Minimal Monogram (candidate 4)", pick_file,
                                 icon, fg, bg, mono, theme=(217, 174, 95), background=(32, 33, 37)))
    for file in MONOGRAM_FILES:
        if file != pick_file:
            number = int(file.split("-")[-1].split(".")[0])
            save_png(cover(monogram_art(file), 512), alt / f"04-monogram-{number}-icon-512.png")
            report.append({"alternate": f"04-monogram-{number}", "source": file})

    import json
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
