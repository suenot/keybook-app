"""Draws the KeyBook badge (black circle, pink head, green slot) as a 1024px PNG with alpha."""
import sys
from PIL import Image, ImageDraw
S, K = 1024, 4
im = Image.new("RGBA", (S * K, S * K), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
pad = 72  # macOS icon safe area
d.ellipse([pad * K, pad * K, (S - pad) * K, (S - pad) * K], fill=(0, 0, 0, 255))
sc = (S - 2 * pad) / S
def p(x, y):
    return ((pad + x * sc) * K, (pad + y * sc) * K)
d.polygon([p(512, 470), p(672, 810), p(352, 810)], fill=(140, 245, 160, 255))
cx, cy, r = 512, 378, 140
a, b = p(cx - r, cy - r), p(cx + r, cy + r)
d.ellipse([a[0], a[1], b[0], b[1]], fill=(247, 140, 160, 255))
im.resize((S, S), Image.LANCZOS).save(sys.argv[1])
