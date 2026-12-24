from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import math

OUT = Path("public")
OUT.mkdir(exist_ok=True)

def make_icon(size, filename, maskable=False):
    scale = size / 512
    img = Image.new("RGB", (size, size), "#080808")
    d = ImageDraw.Draw(img)

    def p(v):
        return int(v * scale)

    # Rounded black background
    d.rounded_rectangle(
        (p(12), p(12), p(500), p(500)),
        radius=p(85),
        fill="#080808",
        outline="#D9A900",
        width=p(9)
    )

    # Crown
    crown = [
        (p(155), p(145)), (p(115), p(65)),
        (p(205), p(105)), (p(256), p(35)),
        (p(307), p(105)), (p(397), p(65)),
        (p(357), p(145))
    ]
    d.polygon(crown, fill="#FFD21F", outline="#B8860B")
    d.rectangle((p(155), p(140), p(357), p(165)), fill="#FFD21F")

    # Soccer ball
    cx, cy, r = p(256), p(235), p(82)
    d.ellipse((cx-r, cy-r, cx+r, cy+r),
              fill="#F4F4F4", outline="#D9A900", width=p(5))

    # Pentagon in the center
    points = []
    for i in range(5):
        a = -math.pi / 2 + i * 2 * math.pi / 5
        points.append((cx + p(28)*math.cos(a),
                       cy + p(28)*math.sin(a)))
    d.polygon(points, fill="#111111")

    # Ball panel lines
    for i in range(5):
        a = -math.pi / 2 + i * 2 * math.pi / 5
        x = cx + p(73)*math.cos(a)
        y = cy + p(73)*math.sin(a)
        d.line((cx, cy, x, y), fill="#222222", width=p(4))

    # Brand text
    font_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    font1 = ImageFont.truetype(font_path, p(43))
    font2 = ImageFont.truetype(font_path, p(61))

    text1 = "MIKEKA YA"
    text2 = "CRIV"

    box1 = d.textbbox((0, 0), text1, font=font1)
    box2 = d.textbbox((0, 0), text2, font=font2)

    d.text(((size-(box1[2]-box1[0]))/2, p(340)),
           text1, font=font1, fill="#FFFFFF")
    d.text(((size-(box2[2]-box2[0]))/2, p(390)),
           text2, font=font2, fill="#FFD21F")

    # Gold underline
    d.arc((p(145), p(445), p(367), p(490)),
          start=10, end=170, fill="#FFD21F", width=p(7))

    img.save(OUT / filename, "PNG", optimize=True)
    print(f"Created: public/{filename} ({size}x{size})")

make_icon(192, "icon-192.png")
make_icon(512, "icon-512.png")
make_icon(512, "icon-512-maskable.png", True)
make_icon(180, "apple-touch-icon.png")

print("\nSUCCESS: All four app icons created.")
