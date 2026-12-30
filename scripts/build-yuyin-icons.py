"""Build Yuyin's Android icon font. Requires fonttools and shapely >= 2."""

import json
from math import cos, radians, sin
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.misc.bezierTools import cubicPointAtT, quadraticPointAtT
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
from shapely import LineString, Point, Polygon, box, get_parts, set_precision, union_all
from shapely.affinity import scale
from shapely.geometry.polygon import orient

ROOT = Path(__file__).resolve().parents[1]
FONT = ROOT / "android/app/src/main/assets/fonts/YuyinIcons.ttf"
MAP = ROOT / "src/resources/fonts/yuyin-glyphs.json"
R = 1.75 / 2
SCALE = 80
EM = 24 * SCALE
ASCENT = 21 * SCALE


def paths(d):
    """Sample the artwork on the 24 × 24 design grid before expanding strokes."""
    pen = RecordingPen()
    parse_path(d, pen)
    for op, args in pen.value:
        if op == "moveTo":
            points = [args[0]]
        elif op == "lineTo":
            points.append(args[0])
        elif op in ("curveTo", "qCurveTo"):
            at = cubicPointAtT if op == "curveTo" else quadraticPointAtT
            start = points[-1]
            points.extend(at(start, *args, t / 24) for t in range(1, 25))
        elif op in ("closePath", "endPath"):
            yield points


def draw(d):
    return union_all([LineString(p).buffer(R) for p in paths(d)])


def fill(d):
    return Polygon(next(paths(d))).buffer(R)


def dot(x, y, r=1.2):
    return Point(x, y).buffer(r, quad_segs=16)


def ring(x=12, y=12, r=9.25):
    return dot(x, y, r + R) - dot(x, y, r - R)


def rounded(x, y, w, h, radius):
    return box(x + radius, y + radius, x + w - radius, y + h - radius).buffer(radius)


def polar(x, y, r, angle):
    return x + r * cos(radians(angle)), y + r * sin(radians(angle))


def arc(x, y, r, start, end):
    return LineString([polar(x, y, r, start + (end - start) * i / 48) for i in range(49)]).buffer(R)


def mirror(shape):
    return scale(shape, xfact=-1, origin=(12, 12))


# Closed silhouettes share a centreline with their filled variants.
home = "M3.5 10Q3.5 9 4.5 8.2L11 3Q12 2.2 13 3L19.5 8.2Q20.5 9 20.5 10V19Q20.5 21 18.5 21H15V15Q15 14 14 14H10Q9 14 9 15V21H5.5Q3.5 21 3.5 19Z"
chart = union_all([rounded(x, y, 4, 20 - y, 1.25) for x, y in [(3, 11), (10, 4), (17, 8)]])
library = draw("M3.5 4V20M8.5 4V20M13.5 5L17.3 4L21 19L17.2 20Z")
play = "M6 4.7Q6 3 7.6 3.9L20 11Q21.6 12 20 13L7.6 20.1Q6 21 6 19.3Z"
pause = rounded(5, 4, 4.5, 16, 1.5) | rounded(14.5, 4, 4.5, 16, 1.5)
skip = "M4 5Q4 3.5 5.5 4.5L16 11Q17.5 12 16 13L5.5 19.5Q4 20.5 4 19Z"
bar = draw("M20 4V20")
heart = "M12 20.7C9 18.5 2.5 13.7 2.5 8.9C2.5 3.4 8.7 1.6 12 6C15.3 1.6 21.5 3.4 21.5 8.9C21.5 13.7 15 18.5 12 20.7Z"
pin = "M13 2.8L21.2 11L18.4 11.8L15.1 15.1L14.6 19.1L4.9 9.4L8.9 8.9L12.2 5.6Z"
needle = draw("M3 21L9.7 14.3")
star = Polygon([polar(12, 12.5, 10 if i % 2 == 0 else 4.9, 36 * i - 90) for i in range(10)])
gear = Polygon([polar(12, 12, r, a + offset) for a in range(0, 360, 45)
                for offset, r in [(-15, 7.6), (-8, 9.7), (8, 9.7), (15, 7.6)]])
repeat = draw("M3 10V9Q3 5.5 6.5 5.5H21M18 2.5L21 5.5L18 8.5M21 14V15Q21 18.5 17.5 18.5H3M6 15.5L3 18.5L6 21.5")
volume = draw("M3 9H6.5L12 4.5V19.5L6.5 15H3Z")
hands = draw("M12 7V12L15.5 14")
lock = rounded(4.5, 10, 15, 11, 2.5).boundary.buffer(R) | draw("M12 14.5V16.5")
eye = draw("M2 12C7 2.8 17 2.8 22 12C17 21.2 7 21.2 2 12Z") | ring(12, 12, 3)
slash = "M3 3L21 21"
plus = draw("M5 12H19M12 5V19")
check = draw("M3.5 12.5L9 18L20.5 6.5")
small_play = fill("M10 8.5L15.5 12L10 15.5Z")
small_pause = draw("M10 8.5V15.5M14 8.5V15.5")

# Append new names at the end to keep existing private-use codepoints stable.
ICONS = {
    "home": draw(home),
    "chart": chart.boundary.buffer(R),
    "library": library,
    "search": ring(10.5, 10.5, 7.5) | draw("M15.8 15.8L21 21"),
    "play": draw(play),
    "pause": pause.boundary.buffer(R),
    "prev": mirror(draw(skip) | bar),
    "next": draw(skip) | bar,
    "heart": draw(heart),
    "heart-filled": fill(heart),
    "queue": draw("M3 5H21M3 12H12M3 19H12M16 10L22 15L16 20Z"),
    "lyrics": rounded(3, 3, 18, 18, 3).boundary.buffer(R) | draw("M7 8H17M7 12H13M7 16H10M17 12V16") | dot(15.8, 16.3, 1.75),
    "comment": draw("M6 3.5H18Q21.5 3.5 21.5 7V14Q21.5 17.5 18 17.5H11L5 21V17.4Q2.5 17 2.5 14V7Q2.5 3.5 6 3.5Z") | union_all([dot(x, 10.5) for x in (7, 12, 17)]),
    "more": union_all([dot(x, 12, 1.7) for x in (4.5, 12, 19.5)]),
    "settings": gear.boundary.buffer(R) | ring(12, 12, 3.2),
    "back": draw("M10.5 5L3.5 12L10.5 19M3.5 12H21"),
    "close": draw("M5 5L19 19M19 5L5 19"),
    "check": check,
    "plus": plus,
    "minus": draw("M5 12H19"),
    "trash": draw("M3 6H21M9 6V3H15V6M5.5 6L6.5 19Q6.7 21 8.5 21H15.5Q17.3 21 17.5 19L18.5 6M10 10V17M14 10V17"),
    "edit": draw("M3 21L4 16L16.5 3.5Q18 2 19.5 3.5L20.5 4.5Q22 6 20.5 7.5L8 20ZM14 6L18 10"),
    "share": ring(5, 12, 2.5) | ring(18.5, 5, 2.5) | ring(18.5, 19, 2.5) | draw("M7.3 10.8L16.3 6.2M7.3 13.2L16.3 17.8"),
    "download": draw("M12 3V15M7 10L12 15L17 10M3.5 15V18Q3.5 20.5 6 20.5H18Q20.5 20.5 20.5 18V15"),
    "offline": ring() | draw("M12 7V16M8 12L12 16L16 12"),
    "shuffle": draw("M3 6H5C11 6 13 18 18 18H21M18 15L21 18L18 21M3 18H5Q7 18 9 15M14.5 9Q16.5 6 18 6H21M18 3L21 6L18 9"),
    "repeat": repeat,
    "repeat-one": repeat | draw("M10.5 10.5L12.5 9V15"),
    "volume": volume | arc(11, 12, 6, -40, 40) | arc(11, 12, 10, -41, 41),
    "volume-mute": volume | draw("M16 9.5L21 14.5M21 9.5L16 14.5"),
    "equalizer": draw("M4 7V20M9.3 12V20M14.7 3V20M20 9V20"),
    "timer": ring(12, 13.5, 8) | draw("M10 2H14M12 2V5.5M18 8L20 6M12 13.5L15 10"),
    "speed": arc(12, 15, 9.5, 158, 382) | draw("M12 15L17 10M5.5 15H6M12 8V8.5M18 15H18.5") | dot(12, 15, 1.6),
    "headset": draw("M3 15V12C3 0 21 0 21 12V15") | rounded(3, 12, 5, 8, 1.8).boundary.buffer(R) | rounded(16, 12, 5, 8, 1.8).boundary.buffer(R),
    "bluetooth": draw("M5.5 6L18 16.5L11.5 22V2L18 7.5L5.5 18"),
    "speaker": rounded(5, 2.5, 14, 19, 2.5).boundary.buffer(R) | ring(12, 14.7, 3.4) | dot(12, 7),
    "car": draw("M3 17V12L5.4 6Q6 4.5 8 4.5H16Q18 4.5 18.6 6L21 12V17H3ZM4 10H20M5 17V20M19 17V20M6.5 13.5H8M16 13.5H17.5"),
    "sparkles": draw("M10 4Q11 12 18 13Q11 14 10 21Q9 14 2 13Q9 12 10 4ZM18.5 2.5V8.5M15.5 5.5H21.5M19.5 17.5V21.5M17.5 19.5H21.5"),
    "history": arc(12, 12, 9, -160, 152) | draw("M3 3.8V9H8.2") | hands,
    "clock": ring() | hands,
    "artist": ring(12, 7, 4.2) | draw("M3.5 21C4 12 20 12 20.5 21"),
    "album": ring() | ring(12, 12, 2.6) | arc(12, 12, 6, 195, 255) | arc(12, 12, 6, 15, 75),
    "playlist": draw("M3 5H15M3 11H11M3 17H8M17 17.5V9L21 10.5") | ring(14, 17.5, 3),
    "folder": draw("M2.5 6Q2.5 4 4.5 4H9L12 7H19.5Q21.5 7 21.5 9V18Q21.5 20 19.5 20H4.5Q2.5 20 2.5 18Z"),
    "pin": draw(pin) | needle,
    "pin-filled": fill(pin) | needle,
    "undo": draw("M9 4L3 10L9 16M3 10H13Q21 10 21 19"),
    "refresh": arc(12, 12, 8.6, -166, -20) | arc(12, 12, 8.6, 14, 160) | draw("M20.5 4V9.5H15M3.5 20V14.5H9"),
    "sort": draw("M3 5H14M3 11H11M3 17H8M17.5 6V20M14 16.5L17.5 20L21 16.5"),
    "filter": draw("M3 4H21V6L14.5 13V19L9.5 21V13L3 6Z"),
    "chevron-right": draw("M9 5L16 12L9 19"),
    "chevron-down": draw("M5 9L12 16L19 9"),
    "chevron-up": draw("M5 15L12 8L19 15"),
    "drag": union_all([dot(x, y, 1.5) for x in (9, 15) for y in (5, 12, 19)]),
    "lock": lock | draw("M7.5 10V7C7.5 1 16.5 1 16.5 7V10"),
    "unlock": lock | draw("M7.5 10V7C7.5 1 16 1 16.5 6"),
    "wifi": union_all([arc(12, 19, r, 230, 310) for r in (5, 10, 15)]) | dot(12, 19, 1.5),
    "sun": ring(12, 12, 4.8) | union_all([LineString([polar(12, 12, r, a) for r in (8, 10)]).buffer(R) for a in range(0, 360, 45)]),
    "moon": draw("M20.8 14.3C18.4 23.3 5 23.3 3.2 13.6C2.3 8.3 6 3.7 11 3C7.9 9.8 13.3 16 20.8 14.3Z"),
    "palette": draw("M21.5 11C21.5 15.5 18.5 15.5 16 15Q12.5 14.5 14 18Q15.5 21.5 11.5 21.5C0 21.5 -1 3 12 2.5C17 2.5 21.5 6 21.5 11Z") | union_all([dot(x, y) for x, y in [(7, 13), (8, 8.5), (12.5, 6.7), (17, 9.5)]]),
    "eye": eye,
    "eye-off": (eye - draw(slash).buffer(1.7)) | draw(slash),
    "info": ring() | dot(12, 7.5) | draw("M12 11.5V16.5"),
    "warning": draw("M10.5 4.5Q12 2 13.5 4.5L21.5 18Q22.5 20 20 20H4Q1.5 20 2.5 18Z") | draw("M12 9V13") | dot(12, 16.5, 1),
    "star": star.boundary.buffer(R),
    "star-filled": star.buffer(R),
    "radio": rounded(2.5, 7.5, 19, 13, 2).boundary.buffer(R) | draw("M4 7.5L18 2.5M6 12H10M6 16H8") | ring(15.5, 14, 3),
    "link": draw("M9 15L15 9M10 7L13 4C18 -1 25 6 20 11L17 14M14 17L11 20C6 25 -1 18 4 13L7 10"),
    "copy": rounded(8, 8, 13, 13, 2.5).boundary.buffer(R) | draw("M4.5 16.5Q2.5 16.5 2.5 14V5Q2.5 2.5 5 2.5H14Q16.5 2.5 16.5 4.5"),
    "image": rounded(3, 3, 18, 18, 3).boundary.buffer(R) | draw("M3.5 18L9 12.5L13 16.5L18 11.5L21 14.5") | dot(14.5, 8, 1.7),
    "music-note": draw("M9 17.5V6L20 3.5V15") | ring(6, 17.5, 3) | ring(17, 15, 3),
    "wave": draw("M3 10V14M7.5 6V18M12 2.5V21.5M16.5 8V16M21 10V14"),
    "arrow-up": draw("M5 10L12 3L19 10M12 3V21"),
    "external": draw("M10 4H5Q3 4 3 6V19Q3 21 5 21H18Q20 21 20 19V14M11 13L21 3M14 3H21V10"),
    "bolt": draw("M13.5 2L4 13.5H11L10 22L20 10.5H13Z"),
    "sliders": draw("M3 7H6M11 7H21M3 17H13M18 17H21") | ring(8.5, 7, 2.5) | ring(15.5, 17, 2.5),
    "check-circle": ring() | draw("M7.5 12L10.5 15L16.5 9"),
    "plus-circle": ring() | draw("M7.5 12H16.5M12 7.5V16.5"),
    "play-circle": ring() | small_play,
    "pause-circle": ring() | small_pause,
    "home-filled": fill(home),
    "chart-filled": chart.buffer(R),
    "library-filled": draw("M3.5 4V20M8.5 4V20").buffer(0.9) | fill("M13.5 5L17.3 4L21 19L17.2 20Z"),
    "play-filled": fill(play),
    "pause-filled": pause.buffer(R),
    "prev-filled": mirror(fill(skip) | bar),
    "next-filled": fill(skip) | bar,
    "play-circle-filled": dot(12, 12, 9.25 + R) - small_play,
    "pause-circle-filled": dot(12, 12, 9.25 + R) - small_pause,
}


def glyph(shape):
    pen = TTGlyphPen(None)
    # Round before writing so tiny intersections cannot collapse into invalid rings.
    shape = set_precision(shape, 1 / SCALE).simplify(0.015)
    for part in get_parts(shape):
        part = orient(part, sign=1)
        for contour in [part.exterior, *part.interiors]:
            points = [(round(x * SCALE), ASCENT - round(y * SCALE)) for x, y in contour.coords[:-1]]
            pen.moveTo(points[0])
            for point in points[1:]:
                pen.lineTo(point)
            pen.closePath()
    return pen.glyph()


def validate():
    mapping = json.loads(MAP.read_text(encoding="utf-8"))
    with TTFont(FONT) as font:
        if font.getGlyphOrder() != [".notdef", *mapping] or len(mapping) < 78:
            raise ValueError("Missing or extra glyphs")
        expected = {code: name for name, code in mapping.items()}
        tables = font["cmap"].tables
        if len(expected) != len(mapping) or not tables or any(t.cmap != expected for t in tables):
            raise ValueError("Font cmap and JSON differ")
        for name in font.getGlyphOrder():
            g = font["glyf"][name]
            if g.numberOfContours <= 0 or not (0 <= g.xMin < g.xMax <= EM and ASCENT - EM <= g.yMin < g.yMax <= ASCENT):
                raise ValueError(f"Empty or out-of-bounds glyph: {name}")
            start = 0
            for end in g.endPtsOfContours:
                contour = Polygon(g.coordinates[start:end + 1])
                if not contour.is_valid or not contour.area:
                    raise ValueError(f"Invalid contour: {name}")
                start = end + 1


def build():
    glyphs = {".notdef": glyph(rounded(4, 3, 16, 18, 1.5).boundary.buffer(R))}
    glyphs.update({name: glyph(shape) for name, shape in ICONS.items()})
    mapping = {name: 0xE000 + i for i, name in enumerate(ICONS)}
    font = FontBuilder(EM, isTTF=True)
    font.setupGlyphOrder(list(glyphs))
    font.setupCharacterMap({code: name for name, code in mapping.items()})
    font.setupGlyf(glyphs)
    font.setupHorizontalMetrics({name: (EM, g.xMin) for name, g in glyphs.items()})
    font.setupHorizontalHeader(ascent=ASCENT, descent=ASCENT - EM)
    font.setupNameTable({"familyName": "YuyinIcons", "styleName": "Regular",
                         "fullName": "YuyinIcons", "psName": "YuyinIcons"})
    font.setupOS2(sTypoAscender=ASCENT, sTypoDescender=ASCENT - EM, usWinAscent=ASCENT, usWinDescent=EM - ASCENT)
    font.setupPost()
    # Rebuilding unchanged artwork should produce a byte-identical asset.
    font.font["head"].created = font.font["head"].modified = 3850070400
    font.font.recalcTimestamp = False
    font.save(FONT)
    MAP.write_text(json.dumps(mapping, indent=2) + "\n", encoding="utf-8")
    validate()
    print(f"YuyinIcons: {len(mapping)} glyphs verified, cmap matches {MAP.name}")


if __name__ == "__main__":
    build()
