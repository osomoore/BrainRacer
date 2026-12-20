"""Draw the Number Ranch review PNGs with supersampled, hand-authored curves."""

import argparse
import json
import re
from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "art-src/numberranch/horse-designs.json"
OUTPUT = ROOT / "art-candidates/numberranch"
SIZE = 256
SCALE = 3
INK = "#302033"
IVORY = "#fff0ce"
CREAM = "#fff3dd"
GOLD = "#ffd56a"
ROSE = "#f6ab96"
LEATHER = "#754334"
PLATE = (70, 96, 186, 160)
NUMBER_ZONE = dict(x=81 / SIZE, y=104 / SIZE, width=94 / SIZE, height=48 / SIZE)


class Drawing:
    def __init__(self, background=None):
        self.image = Image.new("RGBA", (SIZE * SCALE, SIZE * SCALE), background)
        self.pen = ImageDraw.Draw(self.image)

    @staticmethod
    def scaled(values):
        return tuple(round(value * SCALE) for value in values)

    def ellipse(self, box, fill, outline=INK, width=5):
        self.pen.ellipse(self.scaled(box), fill, outline, width * SCALE)

    def rounded(self, box, radius, fill, outline=INK, width=5):
        self.pen.rounded_rectangle(self.scaled(box), radius * SCALE, fill, outline, width * SCALE)

    def line(self, points, color, width):
        scaled = [self.scaled(point) for point in points]
        self.pen.line(scaled, color, width * SCALE, joint="curve")
        cap = width / 2
        for x, y in (points[0], points[-1]):
            self.ellipse((x - cap, y - cap, x + cap, y + cap), color, None)

    def path(self, commands, fill=None, outline=INK, width=5):
        """Render absolute M, L, Q, C and Z path commands."""
        tokens = iter(re.findall(r"[MLQCZ]|-?\d+(?:\.\d+)?", commands))

        def point():
            return float(next(tokens)), float(next(tokens))

        points = []
        for command in tokens:
            if command in ("M", "L"):
                points.append(point())
            elif command == "Z":
                points.append(points[0])
            else:
                start = points[-1]
                control = point()
                second = point()
                end = point() if command == "C" else second
                for step in range(1, 13):
                    t = step / 12
                    s = 1 - t
                    if command == "C":
                        weights = (s**3, 3 * s**2 * t, 3 * s * t**2, t**3)
                        handles = (start, control, second, end)
                    else:
                        weights = (s**2, 2 * s * t, t**2)
                        handles = (start, control, end)
                    points.append(tuple(sum(w * p[axis] for w, p in zip(weights, handles)) for axis in (0, 1)))
        if fill:
            self.pen.polygon([self.scaled(p) for p in points], fill)
        if outline:
            self.line(points, outline, width)

    def save(self, name):
        file = OUTPUT / name
        file.parent.mkdir(parents=True, exist_ok=True)
        self.image.resize((SIZE, SIZE), Image.Resampling.LANCZOS).save(file, optimize=True)


TAILS = {
    "crop": "M 76 123 C 48 103 26 108 18 122 Q 32 122 40 132 Q 25 133 21 147 Q 53 148 77 133 Z",
    "tuft": "M 75 119 C 51 107 29 105 16 118 Q 25 125 34 127 Q 25 137 14 142 Q 41 151 75 136 Z",
    "sweep": "M 76 120 C 49 101 29 107 13 116 Q 29 123 33 134 Q 23 139 14 150 C 46 157 61 139 77 136 Z",
    "wave": "M 79 118 C 56 96 31 106 14 121 Q 29 121 33 131 Q 22 141 10 143 C 25 156 49 160 77 135 Z",
    "plume": "M 75 116 C 50 95 25 93 10 106 Q 26 108 31 116 Q 17 115 11 127 Q 22 127 29 135 Q 18 145 8 149 C 34 162 59 150 77 135 Z",
    "braid": "M 74 121 C 51 106 43 119 28 118 Q 21 112 12 122 Q 20 125 11 134 Q 21 144 31 135 C 42 141 58 138 75 136 Z",
}

PROFILE_TAILS = {
    "crop": "M 74 105 C 48 102 38 116 32 146 Q 43 144 51 137 Q 51 147 47 154 Q 64 144 79 115 Z",
    "tuft": "M 77 104 C 48 100 33 131 27 164 Q 41 163 49 151 L 49 165 Q 65 153 80 117 Z",
    "sweep": "M 77 104 C 45 98 29 133 30 153 Q 29 168 15 177 C 46 181 61 151 78 122 Z",
    "wave": "M 78 103 C 45 93 31 115 30 141 Q 29 158 17 162 L 28 164 Q 22 179 12 183 C 47 191 65 165 79 122 Z",
    "plume": "M 78 111 C 62 93 41 81 27 92 Q 36 93 42 102 Q 22 96 12 112 Q 25 108 31 119 Q 14 127 10 146 C 25 132 47 142 77 124 Z",
    "braid": "M 75 104 C 52 98 42 116 37 132 L 27 142 L 31 146 Q 19 150 17 164 Q 35 162 44 149 C 54 135 57 124 79 116 Z",
}

# Profile anatomy is measured around a 118 px round barrel. These shapes give
# every breed family its own neck carriage, muzzle, ear height and leg length.
PROFILE_BUILDS = {
    "pony": (19, "M 143 99 C 156 89 157 73 169 65 Q 175 57 184 57 L 185 47 Q 186 39 191 46 L 198 58 Q 207 58 214 68 L 228 94 Q 234 106 219 109 L 200 106 L 185 96 Q 179 117 174 131 Z"),
    "cob": (8, "M 143 97 C 153 82 160 56 178 51 L 179 39 Q 180 31 187 38 L 194 52 Q 204 52 212 66 L 229 94 Q 234 104 221 110 L 201 106 L 188 96 Q 184 119 171 136 Z"),
    "stock": (9, "M 145 98 C 157 85 164 62 182 56 L 182 43 Q 182 38 188 42 L 198 56 Q 210 57 214 71 L 231 93 Q 239 104 223 109 L 207 106 L 187 94 Q 180 122 170 135 Z"),
    "light": (0, "M 144 102 C 160 79 162 49 182 43 L 181 30 Q 182 25 187 30 L 196 43 Q 208 44 212 57 L 229 82 Q 235 95 221 98 L 204 96 L 187 83 Q 180 124 171 135 Z"),
    "arab": (0, "M 144 104 C 160 88 153 48 181 42 L 181 29 Q 181 22 187 29 L 196 43 Q 207 43 211 55 Q 210 64 225 78 Q 236 94 221 97 L 207 95 L 185 79 Q 180 122 171 135 Z"),
    "baroque": (3, "M 141 101 C 153 74 154 38 181 37 L 181 25 Q 185 18 191 27 L 196 38 Q 210 36 216 55 L 227 83 Q 230 96 216 96 L 204 91 Q 188 84 185 76 Q 185 113 171 136 Z"),
    "draft": (5, "M 141 102 C 145 72 157 47 178 43 L 178 30 Q 180 22 186 29 L 196 43 Q 212 42 218 58 L 236 85 Q 240 100 222 103 L 199 98 L 185 88 Q 187 123 171 139 Z"),
}

WEIGHT = {"pony": 0, "stock": 2, "cob": 3, "light": 1, "arab": 0, "baroque": 4, "draft": 7}


def coat_marks(draw, horse, overhead):
    pattern = horse["pattern"]
    shade = horse["shadeColor"]
    if pattern in {"paint", "blanket", "leopard"}:
        patch = horse["hairColor"] if pattern == "paint" else CREAM
        if overhead:
            if pattern in {"paint", "blanket"}:
                draw.path("M 69 109 Q 80 84 99 78 Q 111 88 103 104 Q 112 119 98 130 Q 96 151 103 168 Q 91 180 78 164 Q 62 144 69 109 Z", patch, None)
            if pattern == "paint":
                draw.path("M 143 67 Q 171 73 181 94 Q 174 103 157 98 Q 142 101 134 88 Z", patch, None)
                draw.path("M 155 160 Q 170 155 180 166 Q 172 181 144 186 Q 139 171 155 160 Z", patch, None)
        else:
            if pattern in {"paint", "blanket"}:
                draw.path("M 68 110 Q 77 88 99 80 Q 115 83 111 92 Q 118 105 103 116 Q 96 138 84 146 Q 64 144 66 126 Z", patch, None)
            if pattern == "paint":
                draw.path("M 151 84 Q 164 82 176 95 Q 180 107 169 113 Q 150 114 146 103 Z", patch, None)
    if pattern in {"blanket", "dapples", "leopard"}:
        if overhead:
            dots = [(89, 83, 5), (75, 100, 4), (72, 150, 5), (87, 166, 5)]
            shoulder = [(151, 73, 7), (174, 91, 5), (179, 161, 6), (152, 181, 7)]
        else:
            dots = [(101, 88, 6), (87, 95, 5), (77, 106, 4), (70, 118, 4)]
            shoulder = [(150, 81, 6), (172, 94, 5), (180, 108, 5), (115, 76, 4)]
        if pattern == "leopard":
            dots += shoulder
        for x, y, radius in dots:
            draw.ellipse((x - radius, y - radius, x + radius, y + radius), horse["hairColor"] if pattern == "leopard" else shade, None)


def forehead(draw, pattern, x, y, overhead):
    if pattern == "star":
        draw.path(f"M {x} {y-6} L {x+2} {y-2} L {x+7} {y} L {x+2} {y+2} L {x} {y+6} L {x-2} {y+2} L {x-7} {y} L {x-2} {y-2} Z", CREAM, None)
    elif pattern == "diamond":
        draw.path(f"M {x-7} {y} L {x} {y-6} L {x+7} {y} L {x} {y+6} Z", CREAM, None)
    elif pattern in {"stripe", "blaze"}:
        width = 6 if pattern == "blaze" else 2
        if overhead:
            draw.path(f"M {x-7} {y-width} Q {x+4} {y-width-2} {x+18} {y-width+1} L {x+19} {y+width} Q {x+7} {y+width+1} {x-7} {y+width} Z", CREAM, None)
        else:
            draw.path(f"M {x} {y-width} Q {x+10} {y+1} {x+16} {y+15} L {x+12-width} {y+18} Q {x+5} {y+5} {x-3} {y+1} Z", CREAM, None)
    elif pattern == "snip":
        a, b = (x + 19, y) if overhead else (x + 13, y + 19)
        draw.ellipse((a - 4, b - 3, a + 4, b + 3), ROSE, None)


def pad(draw, horse, tier, overhead):
    dy = 0 if overhead else 19
    draw.rounded((64, 86 + dy, 192, 170 + dy), 20 - tier, horse["tackColor"])
    if tier >= 2:
        draw.rounded((69, 91 + dy, 187, 165 + dy), 16 - tier, horse["tackColor"], GOLD if tier >= 3 else CREAM, 2)
    draw.rounded(tuple(v + dy if i % 2 else v for i, v in enumerate(PLATE)), 17, IVORY, INK, 4)
    if tier >= 1:
        for x in (68, 188):
            for y in (106 + dy, 150 + dy):
                draw.ellipse((x - 2, y - 2, x + 2, y + 2), GOLD, None)
    if tier >= 4:
        for x in (99, 157):
            for y in (91 + dy, 165 + dy):
                draw.line([(x - 5, y), (x + 5, y)], GOLD, 3)
    if tier == 5:
        y = 166 + dy
        draw.path(f"M 123 {y} L 120 {y+13} L 128 {y+10} L 136 {y+13} L 133 {y} Z", horse["tackColor"], INK, 3)
        draw.ellipse((121, y - 6, 135, y + 7), GOLD, INK, 3)


def profile(horse, tier):
    draw = Drawing()
    body, shade, hair = (horse[key] for key in ("bodyColor", "shadeColor", "hairColor"))
    build = horse["build"]
    style = horse["hairStyle"]
    pattern = horse["pattern"]
    short, neck = PROFILE_BUILDS[build]
    feathered = "feathering" in horse["markings"]
    socks = "socks" in horse["markings"]
    boots = CREAM if "cream" in horse["markings"] or "ivory" in horse["markings"] else shade if socks else body
    draw.path(PROFILE_TAILS[style], hair)
    if style == "braid":
        draw.line([(31, 143), (39, 149)], GOLD, 4)
    draw.path(f"M 79 143 L 104 148 Q 99 174 94 181 L 98 {213-short} L 84 {213-short} L 78 185 Q 76 182 80 170 Z", shade)
    draw.path(f"M 153 146 L 173 146 L 176 176 L 187 {205-short} L 175 {210-short} L 159 183 Z", shade)
    draw.path(f"M 68 141 Q 82 139 93 152 Q 91 175 83 183 L 79 {222-short} L 63 {222-short} L 65 185 Q 60 177 66 166 Z", body)
    draw.path(f"M 147 147 L 169 149 Q 164 181 166 191 L 172 {223-short} L 155 {223-short} L 148 189 Z", body)
    for x, y in ((71, 220 - short), (163, 221 - short)):
        if feathered:
            boots = CREAM if "cream feathering" in horse["markings"] or "ivory feathering" in horse["markings"] else hair if "black feathering" in horse["markings"] else shade
            draw.path(f"M {x-7} {y-29} Q {x+2} {y-22} {x+8} {y-29} L {x+8} {y-14} L {x+12} {y-5} L {x+5} {y-6} L {x+3} {y} L {x-5} {y-4} L {x-10} {y} Z", boots, INK, 3)
        elif socks:
            draw.rounded((x - 7, y - 20, x + 7, y), 3, boots, None)
        draw.rounded((x - 9, y - 3, x + 9, y + 5), 3, INK, None)
    draw.ellipse((60, 68, 187, 195), body)
    draw.path("M 69 148 Q 98 181 151 172 L 172 173 Q 160 189 127 191 Q 89 191 69 161 Z", shade, None)
    top = 10 if build in {"pony", "cob", "stock"} else 0
    if style == "wave":
        draw.path(f"M 139 105 C 145 85 140 46 175 {36+top} Q 190 {28+top} 200 {51+top} Q 186 {46+top} 178 {63+top} Q 165 84 171 106 Q 158 98 156 112 Q 148 106 139 110 Z", hair)
    else:
        draw.path(f"M 140 101 Q 148 84 151 {57+top} Q 157 {38+top} 177 {35+top} Q 189 {32+top} 194 {47+top} L 176 {60+top} L 164 102 Z", hair)
    draw.path(neck, body)
    if style in {"wave", "plume", "tuft"}:
        draw.path(f"M 172 {42+top} Q 192 {35+top} 203 {53+top} Q 198 {51+top} 195 {62+top} Q 192 {56+top} 187 {59+top} Q 182 {61+top} 179 {69+top} Q 177 {60+top} 168 {64+top} Q 174 {54+top} 172 {42+top} Z", hair, INK, 3)
    elif style == "braid":
        for x, y in ((173, 47), (166, 57), (161, 68), (157, 79), (154, 90)):
            draw.ellipse((x - 5, y - 7, x + 5, y + 7), hair, INK, 2)
            draw.line([(x - 2, y + 4), (x + 2, y + 4)], GOLD, 2)
    muzzle_y = {"pony": 96, "cob": 97, "stock": 96, "light": 85, "arab": 84, "baroque": 83, "draft": 90}[build]
    muzzle_x = 220 if build in {"draft", "stock"} else 216
    muzzle_color = "#d59763" if pattern == "snip" else shade
    draw.ellipse((muzzle_x - 11, muzzle_y - 6, muzzle_x + 10, muzzle_y + 9), muzzle_color, None)
    x, y = 210, muzzle_y - 22
    forehead(draw, pattern, x, y, False)
    draw.ellipse((196, y - 6, 207, y + 6), INK, None)
    draw.ellipse((201, y - 4, 205, y), CREAM, None)
    draw.ellipse((muzzle_x + 3, muzzle_y - 1, muzzle_x + 7, muzzle_y + 3), INK, None)
    draw.path(f"M {muzzle_x-4} {muzzle_y+5} Q {muzzle_x+1} {muzzle_y+7} {muzzle_x+5} {muzzle_y+5}", None, INK, 2)
    coat_marks(draw, horse, False)
    pad(draw, horse, tier, False)
    return draw


def rider_art():
    mount = {
        "build": "stock", "hairStyle": "sweep", "pattern": "stripe",
        "bodyColor": "#c4834e", "shadeColor": "#875139", "hairColor": "#493035",
        "markings": "cream stripe and dark socks",
    }
    draw = overhead(mount, 0, rider=True)
    draw.rounded((86, 82, 161, 174), 23, "#166f83")
    draw.rounded((92, 89, 155, 167), 19, "#34bbb4", "#aaf4cf", 3)
    for y in (93, 163):
        draw.rounded((99, y - 12, 134, y + 12), 9, LEATHER)
        draw.rounded((106, y - 11, 123, y + 11), 7, "#3e3654", None)
    draw.ellipse((99, 96, 149, 161), "#bf5347")
    draw.path("M 127 108 Q 146 88 159 102 L 168 118 L 157 124 L 147 114 L 137 129 Z", "#ce5f4b")
    draw.path("M 126 144 Q 146 147 155 135 L 173 132 L 175 141 L 155 153 Q 144 164 125 157 Z", "#ce5f4b")
    for x, y in ((163, 117), (173, 137)):
        draw.ellipse((x - 7, y - 7, x + 7, y + 7), "#ecaa78", INK, 4)
    draw.path("M 173 137 Q 188 138 201 131", None, LEATHER, 4)
    draw.ellipse((98, 90, 170, 160), "#e5a33d", INK, 6)
    draw.path("M 103 135 Q 128 154 164 135 Q 157 155 133 156 Q 112 157 103 135 Z", "#b66c30", None)
    draw.ellipse((114, 102, 155, 147), "#ffe18b", LEATHER, 4)
    draw.path("M 124 116 Q 137 104 148 118", None, "#fff2bd", 4)
    draw.path("M 119 134 Q 135 145 150 133", None, LEATHER, 5)
    return draw


def lariat_art():
    draw = Drawing()
    loop = "M 204 164 C 225 142 225 88 194 57 C 160 20 94 22 58 55 C 20 88 22 149 57 181 C 97 215 166 216 203 172 C 211 159 202 155 194 165 L 159 221"
    draw.path(loop, None, INK, 17)
    draw.path(loop, None, "#e9b76d", 10)
    draw.path("M 63 62 C 89 38 128 34 160 43", None, "#fff0aa", 4)
    draw.path("M 65 180 Q 98 202 139 193", None, "#fff0aa", 4)
    draw.path("M 195 159 Q 207 159 211 173", None, LEATHER, 5)
    draw.line([(160, 221), (155, 229)], GOLD, 6)
    return draw


def grass_tile():
    draw = Drawing("#7db659")
    for x, y, width in ((22, 29, 15), (111, 56, 18), (208, 29, 19), (55, 130, 18), (167, 135, 14), (219, 203, 20), (101, 220, 17)):
        draw.path(f"M {x-width} {y+3} Q {x-width//2} {y-6} {x} {y-9} L {x-2} {y-2} Q {x+8} {y-12} {x+width} {y-6} Q {x+7} {y+6} {x-width} {y+3} Z", "#6ba54f", None)
    for x, y in ((61, 60), (132, 14), (224, 87), (101, 154), (29, 205), (156, 185)):
        draw.ellipse((x - 4, y - 2, x + 4, y + 2), "#99c86a", None)
    return draw


def desert_tile():
    draw = Drawing("#e9b46b")
    for x, y, width in ((39, 38, 24), (166, 24, 35), (105, 79, 28), (204, 122, 37), (50, 148, 34), (151, 195, 29), (86, 232, 22)):
        draw.path(f"M {x-width} {y+3} Q {x} {y-13} {x+width} {y} Q {x} {y-2} {x-width} {y+3} Z", "#dca461", None)
    for x, y in ((55, 72), (151, 50), (226, 52), (126, 146), (25, 189), (219, 212)):
        draw.ellipse((x - 5, y - 3, x + 5, y + 3), "#f5cb84", None)
    return draw


def rock_tile():
    draw = Drawing("#ac9eab")
    for x, y, width in ((36, 38, 12), (123, 25, 18), (212, 49, 21), (91, 108, 26), (173, 133, 17), (43, 186, 21), (137, 216, 19), (220, 215, 14)):
        draw.path(f"M {x-width} {y} L {x-5} {y-9} L {x+width} {y-5} L {x+width-6} {y+6} L {x-6} {y+8} Z", "#b9acb8", None)
        draw.path(f"M {x-width} {y} L {x-6} {y+8} L {x+width-6} {y+6}", None, "#9b8d9f", 3)
    return draw


def boulder():
    draw = Drawing()
    draw.path("M 32 58 L 82 28 Q 96 22 120 29 L 181 34 L 225 81 L 230 145 L 211 186 L 162 220 L 84 224 L 32 189 L 23 122 Z", "#827a9a", INK, 8)
    draw.path("M 43 65 L 86 38 L 145 38 L 174 76 L 149 111 L 90 127 L 54 104 Z", "#bbb2c7", None)
    draw.path("M 149 111 L 174 76 L 221 87 L 223 146 L 197 171 L 159 166 L 136 143 Z", "#a196b2", None)
    draw.path("M 90 127 L 149 111 L 136 143 L 159 166 L 150 211 L 87 217 L 40 184 L 32 129 L 55 105 Z", "#6d6382", None)
    draw.path("M 55 105 L 90 127 L 149 111 L 174 76", None, "#554d68", 5)
    draw.path("M 90 127 L 87 161 L 106 181", None, "#4c435e", 5)
    draw.path("M 149 111 L 137 143 L 158 168 L 150 207", None, "#51455f", 4)
    return draw


def cactus():
    draw = Drawing()
    for box in ((18, 60, 112, 144), (115, 34, 201, 129), (139, 117, 231, 214), (43, 145, 123, 224)):
        draw.ellipse(box, "#2b9169", INK, 7)
        x0, y0, x1, y1 = box
        draw.ellipse((x0 + 13, y0 + 11, x1 - 13, y1 - 11), "#56ba77", None)
    draw.ellipse((64, 58, 183, 181), "#43a969", INK, 7)
    draw.ellipse((76, 70, 171, 168), "#7aca73", None)
    for dx, dy in ((-33, -15), (32, -15), (-32, 22), (31, 23), (0, -40), (0, 40)):
        draw.path(f"M {123+dx//2} {119+dy//2} L {123+dx} {119+dy}", None, "#38845c", 4)
    for x, y in ((40, 101), (74, 79), (175, 67), (199, 153), (172, 188), (83, 201), (101, 104), (145, 136)):
        draw.ellipse((x - 3, y - 3, x + 3, y + 3), "#e5eaa0", None)
    for x, y in ((123, 94), (147, 114), (127, 139), (103, 118)):
        draw.ellipse((x - 11, y - 9, x + 11, y + 9), "#eb696f", "#a53e5a", 3)
    draw.ellipse((116, 108, 135, 128), GOLD, "#a53e5a", 3)
    return draw


def cliff():
    draw = Drawing()
    draw.path("M 12 81 L 44 55 L 89 63 L 130 43 L 173 59 L 204 49 L 243 72 L 243 178 L 214 177 L 189 192 L 145 174 L 100 196 L 66 179 L 12 189 Z", "#b76a4b", INK, 7)
    draw.path("M 16 84 L 46 60 L 90 68 L 133 48 L 173 65 L 203 55 L 239 74 L 238 125 L 211 120 L 189 140 L 143 120 L 99 146 L 64 125 L 17 138 Z", "#e19a5d", None)
    draw.path("M 17 138 L 64 125 L 99 146 L 143 120 L 189 140 L 211 120 L 238 125", None, "#7a424a", 6)
    draw.path("M 20 165 L 62 152 L 102 170 L 143 147 L 187 164 L 214 147 L 237 153", None, "#f0af71", 5)
    draw.path("M 47 61 L 53 85 L 36 109", None, "#965449", 4)
    draw.path("M 133 51 L 123 78 L 136 92 L 130 112", None, "#965449", 4)
    draw.path("M 203 56 L 202 80 L 181 100", None, "#965449", 4)
    return draw


def barrel():
    draw = Drawing()
    draw.ellipse((34, 34, 222, 222), "#5d4157", INK, 8)
    draw.ellipse((46, 46, 210, 210), "#cc8243", "#f9c177", 6)
    draw.ellipse((60, 60, 196, 196), "#b86d3e", LEATHER, 5)
    for x, reach in ((91, 51), (127, 64), (165, 51)):
        draw.line([(x, 128 - reach), (x, 128 + reach)], LEATHER, 4)
    draw.path("M 68 110 Q 73 92 83 85", None, "#e19554", 4)
    draw.path("M 139 96 Q 148 115 140 133", None, "#db8a4d", 4)
    draw.ellipse((139, 146, 151, 159), "#533345", None)
    return draw


def trough():
    draw = Drawing()
    draw.rounded((13, 58, 243, 198), 31, "#ac603d", INK, 8)
    draw.rounded((24, 69, 232, 187), 24, "#f2a65d", LEATHER, 6)
    draw.rounded((41, 85, 215, 171), 16, "#2182a3", INK, 5)
    draw.path("M 50 124 Q 82 95 116 116 Q 152 139 209 105 L 209 151 Q 208 163 193 165 L 61 165 Q 47 159 50 124 Z", "#49bfc5", None)
    draw.path("M 60 126 Q 83 112 103 126 Q 123 140 145 127", None, "#c4f4e3", 5)
    for x in (32, 224):
        for y in (99, 157):
            draw.ellipse((x - 3, y - 3, x + 3, y + 3), LEATHER, None)
    return draw


def hitching_rail():
    draw = Drawing()
    draw.rounded((21, 103, 235, 153), 10, "#c88044", INK, 7)
    draw.path("M 36 121 Q 92 107 132 121 Q 174 130 220 115", None, "#f5b966", 5)
    draw.path("M 75 137 Q 113 127 147 138 Q 164 142 184 137", None, LEATHER, 4)
    for x in (45, 211):
        draw.rounded((x - 16, 107, x + 16, 149), 4, "#f3bb70", INK, 5)
        draw.path(f"M {x-8} 117 L {x+7} 116 L {x+6} 140 L {x-7} 139 Z", None, LEATHER, 2)
    draw.ellipse((114, 116, 140, 142), "#d8aa67", LEATHER, 4)
    draw.ellipse((120, 122, 134, 136), "#c88044", LEATHER, 2)
    return draw


def overhead(horse, tier, rider=False):
    draw = Drawing()
    body, shade, hair = (horse[key] for key in ("bodyColor", "shadeColor", "hairColor"))
    style = horse["hairStyle"]
    pattern = horse["pattern"]
    weight = WEIGHT[horse["build"]]
    draw.path(TAILS[style], hair)
    if style == "braid":
        for x, y in ((33, 126), (49, 129), (62, 128)):
            draw.line([(x, y - 5), (x, y + 5)], GOLD, 3)
    else:
        draw.path("M 29 138 Q 53 142 68 129", None, shade, 3)
    feathered = "feathering" in horse["markings"]
    light_socks = "cream socks" in horse["markings"] or "cream feathering" in horse["markings"] or "ivory feathering" in horse["markings"]
    boots = CREAM if light_socks else hair if "black feathering" in horse["markings"] else shade if feathered or "socks" in horse["markings"] else body
    for x, y, direction in ((80, 80, -1), (165, 77, -1), (87, 176, 1), (161, 180, 1)):
        tip = y + direction * (12 + weight)
        start = y - direction * 9
        draw.rounded((x - 10 - weight / 2, min(tip, start), x + 10 + weight / 2, max(tip, start)), 9, boots)
        draw.line([(x - 4 - weight / 2, tip), (x + 4 + weight / 2, tip)], INK, 5)
    radius = 65 + weight
    draw.ellipse((128 - radius, 128 - radius, 128 + radius, 128 + radius), body, INK, 6)
    draw.path(f"M 69 {139+weight} Q 94 177 149 171 Q 172 168 184 152 Q 174 {182+weight} 143 {189+weight} Q 93 {193+weight} 69 {139+weight} Z", shade, None)
    coat_marks(draw, horse, True)
    # The mane and paired ears are dorsal features. Both eye edges and
    # nostrils are placed symmetrically about the forward axis.
    crest = 17 + weight
    draw.path(f"M 154 {128-crest} Q 184 97 209 108 L 218 117 L 216 139 Q 183 161 154 {128+crest} Z", hair, INK, 5)
    draw.path("M 197 117 Q 188 102 200 93 Q 210 99 210 111 Z", body, INK, 4)
    draw.path("M 197 139 Q 188 154 200 163 Q 210 157 210 145 Z", body, INK, 4)
    draw.line([(198, 102), (202, 109)], ROSE, 3)
    draw.line([(198, 154), (202, 147)], ROSE, 3)
    draw.path(f"M 194 {115-weight/2} C 206 {101-weight/2} 219 111 231 116 Q 246 128 231 140 C 219 145 206 {155+weight/2} 194 {141+weight/2} Q 184 128 194 {115-weight/2} Z", body, INK, 5)
    end = "#d59763" if pattern == "snip" else shade
    draw.ellipse((221, 117, 235, 139), end, None)
    if style in {"wave", "plume", "tuft"}:
        draw.path("M 185 109 Q 196 108 204 117 L 200 120 L 207 123 L 203 128 L 207 133 L 200 136 L 202 140 Q 189 144 185 139 Z", hair, None)
    elif style == "braid":
        for x in (187, 193, 199):
            draw.ellipse((x - 4, 121, x + 4, 135), hair, INK, 2)
            draw.line([(x, 124), (x, 132)], GOLD, 2)
    for y in (114, 142):
        draw.ellipse((207, y - 3, 216, y + 3), INK, None)
        draw.ellipse((211, y - 2, 214, y + 1), CREAM, None)
    forehead(draw, pattern, 210, 128, True)
    for y in (122, 134):
        draw.ellipse((228, y - 2, 232, y + 2), INK, None)
    if not rider:
        pad(draw, horse, tier, True)
    return draw


WORLD = (
    ("rider", "Mounted rider", "Riding", rider_art),
    ("lariat", "Spinning lariat", "Riding", lariat_art),
    ("grass", "Grass tile", "Terrain", grass_tile),
    ("desert", "Desert tile", "Terrain", desert_tile),
    ("rock-terrain", "Rock tile", "Terrain", rock_tile),
    ("boulder", "Boulder", "Obstacles", boulder),
    ("cactus", "Prickly pear", "Obstacles", cactus),
    ("cliff", "Sandstone cliff lip", "Obstacles", cliff),
    ("barrel", "Barrel", "Western props", barrel),
    ("trough", "Water trough", "Western props", trough),
    ("hitching-rail", "Hitching rail", "Western props", hitching_rail),
)


def write_design_sheet(tiers):
    lines = [
        "# Number Ranch horse designs",
        "",
        "This sheet is drawn from [horse-designs.json](horse-designs.json).",
        "",
    ]
    for tier in tiers:
        first, last = tier["range"]
        lines += [
            f"## {first}–{last}",
            "",
            "| Horse | Breed | Coat and markings | Tack | Silhouette |",
            "| --- | --- | --- | --- | --- |",
        ]
        for horse in tier["horses"]:
            lines.append(
                f"| {horse['name']} | {horse['breed']} | {horse['coat']}, {horse['markings']} "
                f"| {horse['tack']} | {horse['silhouette']} |"
            )
        lines.append("")
    SOURCE.with_name("HORSES.md").write_text("\n".join(lines), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--phase", choices=("all", "profiles", "overhead", "world"), default="all")
    phase = parser.parse_args().phase
    tiers = json.loads(SOURCE.read_text(encoding="utf-8"))
    write_design_sheet(tiers)
    horses = []
    for tier in tiers:
        for horse in tier["horses"]:
            prefix = f"horses/{horse['id']}"
            horses.append({
                **{key: horse[key] for key in ("id", "name", "breed", "coat", "markings", "tack")},
                "range": tier["range"],
                "profile": f"{prefix}-profile.png",
                "topDown": f"{prefix}-overhead.png",
                "numberZone": NUMBER_ZONE,
                "profileNumberZone": {**NUMBER_ZONE, "y": NUMBER_ZONE["y"] + 19 / SIZE},
            })
    world = [
        {"id": asset, "name": name, "category": category, "file": f"world/{asset}.png"}
        for asset, name, category, _ in WORLD
    ]
    if phase in {"all", "profiles"}:
        for tier_index, tier in enumerate(tiers):
            for horse in tier["horses"]:
                profile(horse, tier_index).save(f"horses/{horse['id']}-profile.png")
    if phase in {"all", "overhead"}:
        for tier_index, tier in enumerate(tiers):
            for horse in tier["horses"]:
                overhead(horse, tier_index).save(f"horses/{horse['id']}-overhead.png")
    if phase in {"all", "world"}:
        for entry, (_, _, _, render) in zip(world, WORLD):
            render().save(entry["file"])
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "manifest.json").write_text(json.dumps({"horses": horses, "world": world}, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
