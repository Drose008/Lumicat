"""Build the extension icons (16/32/48/128 px) from tools/icon-source.jpg with Pillow.

The cat is cropped to its head and laptop and set on a soft rounded tile, so it stays
readable at 16 px and looks right on both light and dark browser toolbars.
"""
from pathlib import Path
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
SRC = HERE / "icon-source.jpg"
OUT = HERE.parent / "extension" / "icons"

TILE = (255, 226, 205)          # warm peach tile behind the cat
CROP = (95, 150, 915, 970)      # head + top of the laptop, in source pixels (1000 x 1000 image)
SIZES = (16, 32, 48, 128)


def make(size, art):
    s = size * 4                                  # draw large, then shrink for smooth edges
    tile = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    ImageDraw.Draw(tile).rounded_rectangle((0, 0, s - 1, s - 1), radius=int(s * 0.22), fill=TILE + (255,))
    inner = int(s * 0.90)
    pic = art.resize((inner, inner), Image.LANCZOS).convert("RGBA")
    # the drawing has a white background: keep it only where it is the cat's own white fur
    tile.alpha_composite(pic, ((s - inner) // 2, (s - inner) // 2 + int(s * 0.02)))
    return tile.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    src = Image.open(SRC).convert("RGB").crop(CROP)
    side = max(src.size)
    art = Image.new("RGB", (side, side), "white")
    art.paste(src, ((side - src.width) // 2, (side - src.height) // 2))
    # turn the page-white background transparent (flood fill from the corners; the cat's fur is enclosed by its outline)
    rgba = art.convert("RGBA")
    from PIL import ImageChops
    dark = art.convert("L").point(lambda v: 255 if v < 150 else 0)
    from PIL import ImageFilter
    barrier = dark.filter(ImageFilter.MaxFilter(31))         # thicken outlines so the gaps in the head outline do not leak
    work = barrier.convert("RGB")
    for corner in ((0, 0), (side - 1, 0), (0, side - 1), (side - 1, side - 1)):
        if work.getpixel(corner) == (0, 0, 0):
            ImageDraw.floodfill(work, corner, (255, 0, 255), thresh=0)
    outside = ImageChops.subtract(work.split()[0], barrier).point(lambda v: 255 if v > 0 else 0)
    outside = outside.filter(ImageFilter.MaxFilter(31))                  # grow back over the thickened outline
    outside = ImageChops.subtract(outside, dark)                         # but never erase the outline itself
    rgba.putalpha(ImageChops.invert(outside))
    for size in SIZES:
        make(size, rgba).save(OUT / f"{size}.png")
    print("icons written to", OUT)
