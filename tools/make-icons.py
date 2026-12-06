#!/usr/bin/env python3
"""Рисует иконки приложения (поле + золотой мяч): python3 tools/make-icons.py  (нужен Pillow)."""
import math, os
from PIL import Image, ImageDraw

DEEP, EM, GOLD = (11, 61, 46), (15, 107, 79), (240, 195, 90)


def make(size, ball, path):
    S = size * 4                      # рисуем в 4x и уменьшаем — гладкие края
    im = Image.new('RGB', (S, S), DEEP)
    d = ImageDraw.Draw(im, 'RGBA')
    for i in range(48):               # мягкое свечение в центре
        r = S * 0.78 * (1 - i / 48)
        d.ellipse((S / 2 - r, S / 2 - r, S / 2 + r, S / 2 + r), fill=EM + (7,))
    lw, c = max(2, int(S * .012)), S / 2
    line = (255, 255, 255, 56)        # разметка поля
    d.line((S * .06, c, S * .94, c), fill=line, width=lw)
    rc = S * .30
    d.ellipse((c - rc, c - rc, c + rc, c + rc), outline=line, width=lw)
    d.rectangle((S * .30, S * .035, S * .70, S * .17), outline=line, width=lw)
    d.rectangle((S * .30, S * .83, S * .70, S * .965), outline=line, width=lw)

    R = S * ball / 2
    sh = R * .12                      # тень мяча
    d.ellipse((c - R, c - R + sh * 2.2, c + R, c + R + sh * 2.2), fill=(0, 0, 0, 70))
    d.ellipse((c - R, c - R, c + R, c + R), fill=GOLD + (255,), outline=DEEP + (255,), width=int(R * .07))
    pent = [(c + R * .40 * math.cos(math.radians(-90 + 72 * i)), c + R * .40 * math.sin(math.radians(-90 + 72 * i))) for i in range(5)]
    d.polygon(pent, fill=DEEP + (255,))
    for i in range(5):
        a = math.radians(-90 + 72 * i)
        d.line((pent[i][0], pent[i][1], c + R * .96 * math.cos(a), c + R * .96 * math.sin(a)), fill=DEEP + (255,), width=int(R * .07))
    im.resize((size, size), Image.LANCZOS).save(path, optimize=True)


root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
make(192, .62, os.path.join(root, 'icon-192.png'))
make(512, .62, os.path.join(root, 'icon-512.png'))
make(512, .46, os.path.join(root, 'icon-maskable-512.png'))   # больше «безопасных» полей под маску Android
print('ok')
