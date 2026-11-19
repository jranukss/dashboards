"""Draws the Command Center tray images from one geometry (a 32-unit grid) and writes them to handoff/v2/tray.
Run:  python design/tray/make-tray-icons.py     (needs Pillow; nothing else)
Windows: tray.ico, tray-attention.ico (16, 20, 24, 32 px, PNG inside).
macOS:   trayTemplate.png (+@2x) black with alpha; tray-attention-light.png / -dark.png (+@2x), not templates.
Also writes design/tray/preview.png (a sheet to look at) and design/tray/contrast.txt."""
import os, struct, io
from PIL import Image, ImageDraw, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'handoff', 'v2', 'tray'))
os.makedirs(OUT, exist_ok=True)

SS = 16                      # supersampling per grid unit
G = 32 * SS


def pt(x, y):
    return (x * SS, y * SS)


def tile_mask():
    m = Image.new('L', (G, G), 0)
    ImageDraw.Draw(m).rounded_rectangle([pt(2, 4), pt(28, 30)], radius=6 * SS, fill=255)
    return m


def glyph_mask():
    m = Image.new('L', (G, G), 0)
    d = ImageDraw.Draw(m)
    w = int(3.0 * SS)
    d.line([pt(10.5, 12), pt(16, 17), pt(10.5, 22)], fill=255, width=w, joint='curve')
    d.line([pt(18, 22), pt(22.5, 22)], fill=255, width=w)
    for p in [(10.5, 12), (10.5, 22), (18, 22), (22.5, 22)]:      # round caps
        r = w / 2
        d.ellipse([p[0] * SS - r, p[1] * SS - r, p[0] * SS + r, p[1] * SS + r], fill=255)
    return m


def disc(cx, cy, r):
    m = Image.new('L', (G, G), 0)
    ImageDraw.Draw(m).ellipse([(cx - r) * SS, (cy - r) * SS, (cx + r) * SS, (cy + r) * SS], fill=255)
    return m


TILE, GLYPH = tile_mask(), glyph_mask()
DOT = disc(25, 7, 6.5)       # 13 units = 6.5 px at 16 px: a clear dot, not a speck
RING = disc(25, 7, 9)        # ring: dark line (Windows) or a gap (macOS)


def sub(a, b):
    return ImageChops.subtract(a, b)


def small(mask, n):
    return mask.resize((n, n), Image.BOX)


def layer(color, mask, n):
    im = Image.new('RGBA', (n, n), color + (0,))
    im.putalpha(small(mask, n))
    return im


def over(base, top):
    return Image.alpha_composite(base, top)


BLUE, WHITE = (0x4a, 0x6d, 0xf0), (255, 255, 255)
AMBER, INK = (0xf5, 0x9e, 0x0b), (0x1b, 0x1b, 0x1f)
AMBER_ON_LIGHT, AMBER_ON_DARK = (0xb4, 0x53, 0x09), (0xfb, 0xbf, 0x24)


def windows(n, attention):
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    im = over(im, layer(BLUE, TILE, n))
    im = over(im, layer(WHITE, GLYPH, n))
    if attention:
        im = over(im, layer(INK, RING, n))
        im = over(im, layer(AMBER, DOT, n))
    return im


def mac_template(n):
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    return over(im, layer((0, 0, 0), sub(TILE, GLYPH), n))


def mac_attention(n, dark_bar):
    ink = (255, 255, 255) if dark_bar else (0, 0, 0)
    dot = AMBER_ON_DARK if dark_bar else AMBER_ON_LIGHT
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    body = sub(sub(TILE, GLYPH), RING)           # a gap between the tile and the dot
    im = over(im, layer(ink, body, n))
    return over(im, layer(dot, DOT, n))


def save_png(im, name):
    im.save(os.path.join(OUT, name), optimize=True)


def save_ico(images, name):
    blobs = []
    for im in images:
        b = io.BytesIO()
        im.save(b, 'PNG', optimize=True)
        blobs.append(b.getvalue())
    head = struct.pack('<HHH', 0, 1, len(images))
    off = 6 + 16 * len(images)
    ent = b''
    for im, blob in zip(images, blobs):
        w = im.width
        ent += struct.pack('<BBBBHHII', w % 256, w % 256, 0, 0, 1, 32, len(blob), off)
        off += len(blob)
    with open(os.path.join(OUT, name), 'wb') as f:
        f.write(head + ent + b''.join(blobs))


SIZES = [16, 20, 24, 32]
save_ico([windows(n, False) for n in SIZES], 'tray.ico')
save_ico([windows(n, True) for n in SIZES], 'tray-attention.ico')
save_png(mac_template(16), 'trayTemplate.png')
save_png(mac_template(32), 'trayTemplate@2x.png')
for mode in ('light', 'dark'):
    save_png(mac_attention(16, mode == 'dark'), 'tray-attention-%s.png' % mode)
    save_png(mac_attention(32, mode == 'dark'), 'tray-attention-%s@2x.png' % mode)


# ---- contrast of the meaningful marks (WCAG 1.4.11 needs 3:1) ----
def lum(c):
    def f(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])


def ratio(a, b):
    la, lb = lum(a), lum(b)
    if la < lb:
        la, lb = lb, la
    return (la + 0.05) / (lb + 0.05)


TASKBAR_LIGHT, TASKBAR_DARK = (0xf3, 0xf3, 0xf3), (0x20, 0x20, 0x20)
BAR_LIGHT, BAR_DARK = (0xe8, 0xe8, 0xe8), (0x2b, 0x2b, 0x2b)   # translucent in life; the worst plausible greys
rows = [
    ('Windows tile (blue) on light taskbar', BLUE, TASKBAR_LIGHT),
    ('Windows tile (blue) on dark taskbar', BLUE, TASKBAR_DARK),
    ('Windows glyph (white) on tile', WHITE, BLUE),
    ('Windows amber dot on its dark ring', AMBER, INK),
    ('Windows dark ring on light taskbar', INK, TASKBAR_LIGHT),
    ('Windows amber dot on dark taskbar (ring invisible)', AMBER, TASKBAR_DARK),
    ('Windows dark ring on the blue tile', INK, BLUE),
    ('macOS black tile on light menu bar', (0, 0, 0), BAR_LIGHT),
    ('macOS white tile on dark menu bar', (255, 255, 255), BAR_DARK),
    ('macOS dark amber dot on light menu bar', AMBER_ON_LIGHT, BAR_LIGHT),
    ('macOS light amber dot on dark menu bar', AMBER_ON_DARK, BAR_DARK),
]
with open(os.path.join(HERE, 'contrast.txt'), 'w') as f:
    for name, a, b in rows:
        r = ratio(a, b)
        f.write('%-55s %5.2f:1  %s\n' % (name, r, 'pass' if r >= 3 else 'FAIL (needs 3:1)'))

# ---- preview sheet: enlarged pixels, then true size ----
pad, cell = 12, 8 * 32
sheet = Image.new('RGB', (pad + 4 * (cell + pad), pad + 3 * (cell + pad) + 60), (128, 128, 128))


def put(col, row, bg, im, scale):
    x, y = pad + col * (cell + pad), pad + row * (cell + pad)
    tile = Image.new('RGBA', (cell, cell), bg + (255,))
    big = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    tile.alpha_composite(big, ((cell - big.width) // 2, (cell - big.height) // 2))
    sheet.paste(tile.convert('RGB'), (x, y))


for r, bg in enumerate([TASKBAR_LIGHT, TASKBAR_DARK]):
    put(0, r, bg, windows(16, False), 16)
    put(1, r, bg, windows(16, True), 16)
    put(2, r, bg, windows(32, False), 8)
    put(3, r, bg, windows(32, True), 8)
white = Image.new('RGBA', (32, 32), (255, 255, 255, 0))
white.putalpha(mac_template(32).getchannel('A'))
put(0, 2, BAR_LIGHT, mac_template(32), 8)
put(1, 2, BAR_LIGHT, mac_attention(32, False), 8)
put(2, 2, BAR_DARK, white, 8)
put(3, 2, BAR_DARK, mac_attention(32, True), 8)
# true size, 1x, both taskbars and both menu bars
x = pad
for bg in (TASKBAR_LIGHT, TASKBAR_DARK, BAR_LIGHT, BAR_DARK):
    band = Image.new('RGBA', (cell, 44), bg + (255,))
    sheet.paste(band.convert('RGB'), (x, pad + 3 * (cell + pad)))
    x += cell + pad
x = pad
for bg, ims in ((TASKBAR_LIGHT, [windows(16, False), windows(16, True), windows(20, False), windows(24, False)]),
                (TASKBAR_DARK, [windows(16, False), windows(16, True), windows(20, False), windows(24, False)]),
                (BAR_LIGHT, [mac_template(16), mac_attention(16, False)]),
                (BAR_DARK, [mac_attention(16, True)])):
    xx = x + 8
    for im in ims:
        band = Image.new('RGBA', (cell, 44), bg + (255,))
        sheet.paste(im, (xx, pad + 3 * (cell + pad) + 14), im)
        xx += im.width + 10
    x += cell + pad
sheet.save(os.path.join(HERE, 'preview.png'))
print('wrote', OUT)
