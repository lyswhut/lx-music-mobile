"""Render the YunTone app icons from the Android vector drawables."""

import re
import xml.etree.ElementTree as ET
from math import hypot
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

RES = Path(__file__).resolve().parents[1] / "android/app/src/main/res"
ANDROID = "{http://schemas.android.com/apk/res/android}"
DENSITIES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
VISIBLE = 72
INSET = (108 - VISIBLE) / 2


def linear_gradient(path, coords):
    gradient = path.find(".//gradient")
    x0, y0, x1, y1 = (float(gradient.attrib[ANDROID + key]) for key in ("startX", "startY", "endX", "endY"))
    dx, dy = x1 - x0, y1 - y0
    scale = 255 / (dx * dx + dy * dy)
    ramp = Image.new("L", (len(coords), len(coords)))
    ramp.putdata([round(((x - x0) * dx + (y - y0) * dy) * scale) for y in coords for x in coords])
    start, mid, end = gradient.findall("item")
    return ImageOps.colorize(
        ramp,
        black=start.attrib[ANDROID + "color"],
        mid=mid.attrib[ANDROID + "color"],
        white=end.attrib[ANDROID + "color"],
        midpoint=round(255 * float(mid.attrib[ANDROID + "offset"])),
    )


def path_mask(path, side):
    """The foreground uses only closed cubic contours with absolute coordinates."""
    shape = ImageDraw.Outline()
    commands = {"M": shape.move, "C": shape.curve, "Z": shape.close}
    for op, args in re.findall(r"([A-Za-z])([^A-Za-z]*)", path.attrib[ANDROID + "pathData"]):
        points = [(float(v) - INSET) * side / VISIBLE for v in args.replace(",", " ").split()]
        commands[op](*points)
    mask = Image.new("L", (side, side))
    ImageDraw.Draw(mask).shape(shape, fill=round(255 * float(path.get(ANDROID + "fillAlpha", "1"))))
    return mask


def render(side, background, foreground):
    base, *lights = list(background)
    coords = [INSET + (i + 0.5) * VISIBLE / side for i in range(side)]
    image = linear_gradient(base, coords)

    for light in lights:
        glow = light.find(".//gradient")
        cx, cy, radius = (float(glow.attrib[ANDROID + key]) for key in ("centerX", "centerY", "gradientRadius"))
        color = glow.attrib[ANDROID + "startColor"]  # Android uses #AARRGGBB.
        alpha = int(color[1:3], 16)
        mask = Image.new("L", image.size)
        mask.putdata([max(0, round(alpha * (1 - hypot(x - cx, y - cy) / radius))) for y in coords for x in coords])
        image.paste("#" + color[3:], mask=mask)

    for layer in foreground:
        mask = path_mask(layer, side)
        if layer.find(".//gradient") is not None:
            image.paste(linear_gradient(layer, coords), mask=mask)
        else:
            image.paste(layer.attrib[ANDROID + "fillColor"], mask=mask)
    return image


def main():
    background = ET.parse(RES / "drawable/ic_launcher_background.xml").getroot()
    foreground = ET.parse(RES / "drawable/ic_launcher_foreground.xml").getroot()
    ios = Path(__file__).resolve().parents[1] / "ios/LxMusicMobile/Images.xcassets/AppIcon.appiconset"
    render(1024, background, foreground).save(ios / "AppIcon.png")
    for density, size in DENSITIES.items():
        side = size * 4
        image = render(side, background, foreground)
        bounds = (0, 0, side - 1, side - 1)
        for name in ("ic_launcher", "ic_launcher_round"):
            mask = Image.new("L", image.size)
            draw = ImageDraw.Draw(mask)
            if name == "ic_launcher_round":
                draw.ellipse(bounds, fill=255)
            else:
                draw.rounded_rectangle(bounds, radius=round(side * 0.24), fill=255)
            image.putalpha(mask)
            icon = image.resize((size, size), Image.Resampling.LANCZOS)
            icon.save(RES / f"mipmap-{density}/{name}.png")


if __name__ == "__main__":
    main()
