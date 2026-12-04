#!/usr/bin/env python3
# Draws Captain Mira (full body, anime style) as an SVG.
#   python3 dev/draw-mira.py web/assets/mascot.svg
import math, sys

OUT = sys.argv[1] if len(sys.argv) > 1 else 'mira.svg'
INK = '#2a1420'
P = []  # svg pieces


def f(v):
    return '%d' % round(v) if abs(v - round(v)) < 0.25 else ('%.1f' % v)


def cr(pts, closed=True, t=1.0):
    """Catmull-Rom spline through pts -> cubic bezier path."""
    n = len(pts)
    d = 'M%s %s' % (f(pts[0][0]), f(pts[0][1]))
    rng = range(n) if closed else range(n - 1)
    for i in rng:
        p0 = pts[(i - 1) % n] if closed or i > 0 else pts[0]
        p1 = pts[i]
        p2 = pts[(i + 1) % n]
        p3 = pts[(i + 2) % n] if closed or i + 2 < n else pts[-1]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6 * t, p1[1] + (p2[1] - p0[1]) / 6 * t)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6 * t, p2[1] - (p3[1] - p1[1]) / 6 * t)
        d += ' C%s %s %s %s %s %s' % tuple(f(v) for v in (*c1, *c2, *p2))
    return d + (' Z' if closed else '')


def path(d, fill='none', stroke=INK, sw=3, extra=''):
    s = '<path d="%s" fill="%s"' % (d, fill)
    if stroke:
        s += ' stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"' % (stroke, sw)
    P.append(s + extra + '/>')


def limb(cl, widths):
    """Closed outline around centerline cl with per-point widths."""
    L, R = [], []
    for i, (x, y) in enumerate(cl):
        a = cl[max(i - 1, 0)]; b = cl[min(i + 1, len(cl) - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]; m = math.hypot(dx, dy) or 1
        nx, ny = -dy / m, dx / m; w = widths[i] / 2
        L.append((x + nx * w, y + ny * w)); R.append((x - nx * w, y - ny * w))
    return L + R[::-1]


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def wavy(pts, amp, waves, phase=0):
    """Resample a polyline and push it sideways in waves (hair curls)."""
    out = []
    segs = len(pts) - 1
    N = waves * 4
    for k in range(N + 1):
        u = k / N * segs; i = min(int(u), segs - 1); t = u - i
        x, y = lerp(pts[i], pts[i + 1], t)
        dx, dy = pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]; m = math.hypot(dx, dy) or 1
        s = math.sin(k / N * waves * 2 * math.pi + phase) * amp
        out.append((x - dy / m * s, y + dx / m * s))
    return out


def circle(x, y, r, fill, stroke=INK, sw=2.5, extra=''):
    s = '<circle cx="%s" cy="%s" r="%s" fill="%s"' % (f(x), f(y), f(r), fill)
    if stroke:
        s += ' stroke="%s" stroke-width="%s"' % (stroke, sw)
    P.append(s + extra + '/>')


def button(x, y, r=4.2):
    circle(x, y, r, 'url(#gold)', '#7a4a08', 1.4)
    circle(x - r * 0.3, y - r * 0.35, r * 0.32, '#fff6c8', None)


def anchor(x, y, s=1.0, col='url(#gold)'):
    g = '<g transform="translate(%s %s) scale(%s)" fill="none" stroke="%s" stroke-width="2.6" stroke-linecap="round">' % (f(x), f(y), f(s), col)
    g += '<circle cx="0" cy="-9" r="2.6"/><path d="M0 -6 V9 M-5 -3 H5 M-8 3 Q-7 10 0 10 Q7 10 8 3"/></g>'
    P.append(g)


# ------------------------------------------------------------------ defs
P.append('''<defs>
<linearGradient id="hairG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b3f2c"/><stop offset="0.55" stop-color="#4e2a1d"/><stop offset="1" stop-color="#3a1d14"/></linearGradient>
<linearGradient id="hairF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3322"/><stop offset="1" stop-color="#7a4a33"/></linearGradient>
<radialGradient id="skin" cx="45%" cy="35%" r="75%"><stop offset="0" stop-color="#fff1e6"/><stop offset="1" stop-color="#fbd3bd"/></radialGradient>
<linearGradient id="skinL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f6c7ae"/><stop offset="0.45" stop-color="#fff0e4"/><stop offset="1" stop-color="#f2c0a6"/></linearGradient>
<linearGradient id="black" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a2a36"/><stop offset="0.6" stop-color="#1d1219"/><stop offset="1" stop-color="#120a10"/></linearGradient>
<linearGradient id="red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8283a"/><stop offset="1" stop-color="#9c0f22"/></linearGradient>
<linearGradient id="redD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b8142a"/><stop offset="1" stop-color="#6e0a18"/></linearGradient>
<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1a8"/><stop offset="0.45" stop-color="#f2c14a"/><stop offset="1" stop-color="#b8780f"/></linearGradient>
<linearGradient id="white" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e7dcef"/></linearGradient>
<radialGradient id="iris" cx="50%" cy="70%" r="65%"><stop offset="0" stop-color="#e8a66a"/><stop offset="0.5" stop-color="#9a5a34"/><stop offset="1" stop-color="#4a2414"/></radialGradient>
<linearGradient id="boot" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2c1c22"/><stop offset="0.4" stop-color="#4a3238"/><stop offset="1" stop-color="#160c10"/></linearGradient>
<linearGradient id="leather" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a5b33"/><stop offset="1" stop-color="#5e3218"/></linearGradient>
<linearGradient id="feather" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a5a"/><stop offset="1" stop-color="#c0101e"/></linearGradient>
</defs>''')

# ------------------------------------------------------------------ back hair
# big wavy mane behind everything
hl = wavy([(228, 170), (196, 260), (170, 360), (150, 470), (170, 560), (200, 640)], 9, 9)
hr = wavy([(372, 165), (408, 250), (436, 350), (452, 450), (438, 540), (410, 610)], 9, 9, 1.3)
mane = hl + [(240, 640), (300, 560), (360, 600)] + hr[::-1]
path(cr(mane), 'url(#hairG)', INK, 3)
# curl tips along the bottom
for (x, y, r) in [(205, 648, 16), (176, 600, 14), (232, 628, 12), (412, 615, 15), (440, 560, 13), (386, 600, 11)]:
    path('M%s %s a%s %s 0 1 1 %s %s' % (f(x - r), f(y), f(r), f(r), f(r * 1.6), f(-r * 0.6)), 'none', '#2e160e', 2.2)
# strands
for k in range(9):
    xs = 205 + k * 4
    path(cr(wavy([(225 - k * 6, 230 + k * 12), (190 - k * 4, 360 + k * 10), (200 - k * 2, 560 + k * 6)], 6, 5, k), closed=False), 'none', '#7f4c33' if k % 2 else '#2f170f', 1.6)
    path(cr(wavy([(378 + k * 6, 230 + k * 12), (420 + k * 3, 360 + k * 10), (410 - k * 2, 540 + k * 6)], 6, 5, k + 1), closed=False), 'none', '#7f4c33' if k % 2 else '#2f170f', 1.6)

# ------------------------------------------------------------------ coat back + lining
lining = [(232, 440), (205, 540), (172, 650), (146, 730), (182, 764), (230, 776), (300, 760), (372, 774), (428, 762), (462, 730), (440, 650), (402, 540), (370, 440)]
path(cr(lining), 'url(#redD)', INK, 3)
# ruffled sash flowing down her right hip (viewer left)
ruf = [(262, 478), (238, 520), (222, 570), (212, 620), (230, 640), (214, 668), (240, 690), (226, 712), (258, 722), (276, 700), (272, 650), (280, 590), (290, 520), (292, 480)]
path(cr(ruf), 'url(#red)', INK, 2.8)
for (a, b) in [((232, 642), (268, 640)), ((240, 692), (272, 688)), ((230, 600), (274, 598))]:
    path('M%s %s Q%s %s %s %s' % (f(a[0]), f(a[1]), f((a[0] + b[0]) / 2), f(a[1] + 10), f(b[0]), f(b[1])), 'none', '#f2c14a', 2)
path(cr([(262, 500), (250, 560), (246, 630)], False), 'none', '#7a0a1a', 2)

# ------------------------------------------------------------------ legs (crossed stance)
legL = limb([(278, 545), (279, 610), (280, 670), (282, 730), (284, 778)], [52, 46, 34, 28, 24])
legR = limb([(326, 545), (330, 610), (331, 670), (333, 730), (336, 786)], [50, 44, 34, 28, 24])
path(cr(legR), 'url(#skinL)', INK, 2.8)
# thigh strap on her left thigh
path('M304 604 Q330 612 353 602 L354 616 Q330 626 303 618 Z', '#2a1a1e', INK, 2)
P.append('<rect x="323" y="602" width="13" height="15" rx="2" fill="none" stroke="url(#gold)" stroke-width="2.6"/>')
path(cr(legL), 'url(#skinL)', INK, 2.8)
path('M286 662 Q292 670 288 678', 'none', '#d79a82', 2)  # knee hint
path('M326 660 Q320 670 324 678', 'none', '#d79a82', 2)


# boots
def boot(x, y, flip=1, lift=0):
    y += lift
    s = flip
    shaft = [(x - 20, y - 52), (x + 20, y - 52), (x + 20, y + 8), (x + 14 + s * 8, y + 30), (x + s * 34, y + 42), (x + s * 34, y + 56),
             (x - s * 8, y + 58), (x - 19, y + 50), (x - 20, y + 8)]
    path(cr(shaft, t=0.55), 'url(#boot)', INK, 3)
    path('M%s %s Q%s %s %s %s' % (f(x - s * 4), f(y + 46), f(x + s * 14), f(y + 56), f(x + s * 33), f(y + 54)), 'none', '#6a4a50', 2)
    path('M%s %s Q%s %s %s %s' % (f(x + s * 10), f(y + 24), f(x + s * 20), f(y + 30), f(x + s * 28), f(y + 40)), 'none', '#7a5a60', 2, ' opacity="0.8"')
    # folded cuff with red inside and gold edge
    cuff = [(x - 30, y - 66), (x + 30, y - 66), (x + 26, y - 30), (x - 26, y - 30)]
    path('M%s %s L%s %s L%s %s Z' % (f(x - 24), f(y - 66), f(x + 24), f(y - 66), f(x), f(y - 58)), '#9c0f22', INK, 2)
    path(cr(cuff, t=0.4), 'url(#black)', INK, 3)
    path('M%s %s L%s %s' % (f(x - 27), f(y - 33), f(x + 27), f(y - 33)), 'none', 'url(#gold)', 3)
    path('M%s %s L%s %s' % (f(x - 29), f(y - 63), f(x + 29), f(y - 63)), 'none', 'url(#gold)', 3)
    anchor(x, y - 48, 0.95)
    for k in range(3):
        button(x + s * 14, y - 16 + k * 14, 3)
    path('M%s %s Q%s %s %s %s' % (f(x - 10), f(y - 24), f(x - 13), f(y), f(x - 10), f(y + 30)), 'none', '#6b5058', 2.2)


boot(338, 808, 1)
boot(282, 800, -1)

# ------------------------------------------------------------------ shorts
shorts = [(252, 488), (350, 488), (358, 540), (352, 568), (310, 572), (302, 548), (296, 570), (252, 566), (248, 530)]
path(cr(shorts, t=0.5), 'url(#black)', INK, 3)
path('M252 560 Q275 570 298 562 M304 562 Q330 571 354 560', 'none', 'url(#gold)', 3.4)
path('M302 500 L301 545', 'none', '#4a3a44', 1.8)
anchor(270, 525, 0.9)

# ------------------------------------------------------------------ torso
# chest skin (neck to neckline)
path('M282 278 L318 278 L322 318 Q360 330 372 350 L230 350 Q242 330 278 318 Z', 'url(#skin)', INK, 2.8)
path('M268 333 Q284 338 296 334 M306 334 Q318 338 334 333', 'none', '#d9a089', 1.8)  # collarbones
path('M286 300 Q300 306 314 300', 'none', '#e0aa92', 2)  # neck shadow
# choker + ship-wheel pendant
path('M281 309 Q300 318 319 309', 'none', '#1a0e14', 3.2)
circle(300, 330, 8, 'none', '#d8a32c', 2.6)
for k in range(8):
    a = k * math.pi / 4
    path('M%s %s L%s %s' % (f(300 + math.cos(a) * 3), f(330 + math.sin(a) * 3), f(300 + math.cos(a) * 11), f(330 + math.sin(a) * 11)), 'none', '#e8b63a', 1.8)
circle(300, 330, 2.6, '#f2c14a', None)
path('M300 317 L300 322', 'none', '#1a0e14', 1.6)
# white blouse with ruffles
path(cr([(240, 352), (300, 358), (362, 352), (356, 400), (300, 408), (246, 400)], t=0.5), 'url(#white)', INK, 2.8)
ru = wavy([(236, 352), (300, 362), (366, 352)], 3.2, 11)
path(cr(ru, False), 'none', INK, 2.6)
for x in range(252, 352, 12):
    path('M%s 366 Q%s 382 %s 398' % (x, x + 2, x - 1), 'none', '#cdbfd8', 1.6)
# corset
corset = [(248, 398), (300, 406), (352, 398), (344, 440), (340, 476), (300, 482), (260, 476), (256, 440)]
path(cr(corset, t=0.45), 'url(#black)', INK, 3)
for y in (418, 438, 458):
    button(287, y); button(313, y)
path('M300 408 L300 478', 'none', '#4a3a44', 1.6)
# red sash + belt
path(cr([(254, 470), (300, 478), (348, 470), (352, 494), (300, 500), (250, 494)], t=0.4), 'url(#red)', INK, 2.8)
path('M262 484 Q300 492 340 484', 'none', '#8a0a1a', 1.8)
path(cr([(246, 480), (300, 488), (356, 478), (358, 492), (300, 502), (244, 494)], t=0.4), 'url(#leather)', INK, 2.4)
P.append('<rect x="290" y="480" width="24" height="20" rx="3" fill="none" stroke="url(#gold)" stroke-width="3.4"/>')
path('M300 484 L310 490', 'none', '#b8780f', 2.4)
# gold chain swag on her left hip
for k in range(8):
    t = k / 7
    x = 318 + t * 36; y = 500 + math.sin(t * math.pi) * 22
    P.append('<ellipse cx="%s" cy="%s" rx="4.2" ry="3" fill="none" stroke="#e2ad35" stroke-width="2"/>' % (f(x), f(y)))

# ------------------------------------------------------------------ coat front panels
def trim(pts, w=4.6):
    path(cr(pts, False), 'none', '#7a4a08', w + 2)
    path(cr(pts, False), 'none', 'url(#gold)', w)


coatL = [(232, 336), (262, 356), (264, 420), (256, 470), (236, 560), (214, 640), (194, 712), (198, 752), (162, 752), (142, 734), (160, 650), (186, 540), (206, 440), (214, 380)]
path(cr(coatL, t=0.6), 'url(#black)', INK, 3)
trim([(262, 356), (264, 420), (256, 470), (236, 560), (214, 640), (194, 712), (198, 752)])
trim([(198, 752), (162, 752), (142, 734)])
coatR = [(368, 336), (338, 356), (338, 420), (346, 470), (368, 560), (392, 640), (410, 712), (406, 752), (442, 750), (462, 730), (446, 650), (420, 540), (398, 440), (388, 380)]
path(cr(coatR, t=0.6), 'url(#black)', INK, 3)
trim([(338, 356), (338, 420), (346, 470), (368, 560), (392, 640), (410, 712), (406, 752)])
trim([(406, 752), (442, 750), (462, 730)])
for k in range(4):
    button(250 - k * 9, 516 + k * 52)
    button(354 + k * 9, 516 + k * 52)
# folds
path('M224 470 Q205 600 176 730', 'none', '#3e2c38', 2.2)
path('M378 470 Q398 600 428 730', 'none', '#3e2c38', 2.2)
# red standing collar / lapels
path(cr([(262, 300), (276, 318), (266, 356), (244, 340)], t=0.4), 'url(#red)', INK, 2.6)
path(cr([(338, 300), (324, 318), (334, 356), (356, 340)], t=0.4), 'url(#red)', INK, 2.6)
trim([(262, 300), (276, 318), (266, 356)], 3)
trim([(338, 300), (324, 318), (334, 356)], 3)

# ------------------------------------------------------------------ her left arm (viewer right), hand on hip
armR = limb([(372, 346), (398, 390), (414, 440), (392, 470), (364, 484)], [44, 40, 36, 34, 32])
path(cr(armR, t=0.7), 'url(#black)', INK, 3)
path(cr([(386, 446), (420, 438), (412, 474), (376, 492)], t=0.4), '#241820', INK, 2.6)  # cuff
trim([(386, 448), (376, 492)], 3.4)
trim([(420, 440), (412, 474)], 3)
button(400, 455, 3.4); button(398, 470, 3.4)
# hand on hip (fingers forward)
path(cr([(380, 472), (356, 468), (338, 474), (329, 486), (338, 498), (358, 500), (380, 496)], t=0.6), 'url(#skin)', INK, 2.4)
path('M338 482 L352 484 M336 490 L352 492', 'none', '#d9a089', 1.6)

# ------------------------------------------------------------------ epaulettes
for (cx, s) in ((232, -1), (368, 1)):
    path('M%s 330 Q%s 316 %s 330 Q%s 340 %s 344 Z' % (f(cx - 22), f(cx), f(cx + 22), f(cx), f(cx - 22)), 'url(#gold)', '#7a4a08', 2)
    for k in range(6):
        x = cx - 18 + k * 7.2
        path('M%s 340 L%s 362' % (f(x), f(x + s * 2)), 'none', '#e6b13a', 3)
        path('M%s 340 L%s 362' % (f(x), f(x + s * 2)), 'none', '#8a5a0c', 0.8)

P.append('<g transform="translate(300 300) scale(1.14) translate(-300 -300)">')
# ------------------------------------------------------------------ her right arm (viewer left), raised to the hat brim
upper = limb([(230, 342), (204, 370), (178, 388)], [44, 40, 38])
path(cr(upper, t=0.7), 'url(#black)', INK, 3)
fore = limb([(176, 392), (166, 350), (170, 300), (178, 270)], [40, 40, 42, 46])
path(cr(fore, t=0.7), 'url(#black)', INK, 3)
# big turned-back cuff with buttons
cuff = [(150, 300), (204, 290), (206, 262), (150, 272)]
path(cr(cuff, t=0.3), '#241820', INK, 2.8)
trim([(150, 300), (204, 290)], 3.2)
trim([(150, 272), (206, 262)], 3.2)
button(164, 286, 3.4); button(178, 284, 3.4); button(192, 281, 3.4)
# white blouse puff at the wrist
path(cr(wavy([(158, 268), (178, 250), (200, 262)], 3, 4) + [(196, 266), (162, 272)], t=0.6), 'url(#white)', INK, 2.4)
# hand, fingers up touching the brim
hand = [(168, 262), (164, 232), (166, 198), (172, 176), (184, 170), (196, 172), (204, 180), (208, 200), (215, 212), (213, 226), (204, 230), (198, 262)]
path(cr(hand, t=0.6), 'url(#skin)', INK, 2.4)
path('M180 176 Q182 196 178 212 M192 174 Q194 194 191 210 M205 212 Q207 220 203 226', 'none', '#d9a089', 1.6)

# ------------------------------------------------------------------ head
face = [(240, 186), (238, 222), (250, 256), (272, 278), (298, 290), (324, 278), (346, 254), (356, 220), (354, 186)]
path(cr(face, t=0.8), 'url(#skin)', INK, 2.8)
# ears + anchor earrings
path(cr([(242, 214), (232, 212), (230, 232), (242, 244)], t=0.6), 'url(#skin)', INK, 2.2)
path(cr([(353, 212), (363, 210), (365, 230), (353, 242)], t=0.6), 'url(#skin)', INK, 2.2)
anchor(232, 262, 0.95)
anchor(364, 260, 0.95)
path('M232 244 L232 252 M364 242 L364 250', 'none', '#d8a32c', 1.8)

# blush
P.append('<ellipse cx="262" cy="250" rx="15" ry="7" fill="#ff7d92" opacity="0.45"/>')
P.append('<ellipse cx="334" cy="250" rx="15" ry="7" fill="#ff7d92" opacity="0.45"/>')
for k in range(3):
    path('M%s 246 l-4 7' % (254 + k * 6), 'none', '#ff6a82', 1.3)
    path('M%s 246 l-4 7' % (330 + k * 6), 'none', '#ff6a82', 1.3)

# her right eye (viewer left): wink  ^
path('M248 232 Q264 216 282 230', 'none', INK, 4)
path('M248 232 L242 236 M252 228 L245 226', 'none', INK, 2.2)
path('M254 236 Q264 232 276 236', 'none', '#c88a78', 1.6)
# her left eye (viewer right): big open anime eye
P.append('<ellipse cx="324" cy="230" rx="17.5" ry="21" fill="#fff"/>')
P.append('<ellipse cx="324" cy="234" rx="14" ry="18" fill="url(#iris)" stroke="#3a1a10" stroke-width="1.6"/>')
P.append('<ellipse cx="324" cy="236" rx="6" ry="8.5" fill="#2a1008"/>')
P.append('<ellipse cx="319" cy="226" rx="4.6" ry="5.6" fill="#fff"/>')
P.append('<circle cx="329" cy="242" r="2.4" fill="#fff" opacity="0.9"/>')
P.append('<path d="M314 244 Q324 250 334 244" fill="none" stroke="#f1c08a" stroke-width="2" opacity="0.8"/>')
path('M304 220 Q322 202 344 214', 'none', INK, 6)  # upper lash line
path('M340 215 L349 210 M342 219 L351 218 M309 218 L304 214', 'none', INK, 2.4)
path('M312 250 Q324 254 336 248', 'none', '#b77a68', 1.4)
# brows
path('M250 204 Q264 196 280 202', 'none', '#4a2416', 3)
path('M312 200 Q328 194 344 200', 'none', '#4a2416', 3)
# nose
path('M298 246 L295 254 L300 255', 'none', '#cf8f78', 1.8)
# open smile
path('M282 264 Q298 286 316 262 Q300 268 282 264 Z', '#8a1d2e', INK, 2.4)
path('M287 274 Q298 284 309 273 Q298 270 287 274 Z', '#ff8095', None)
path('M285 265 Q299 270 313 264 L311 268 Q299 272 287 269 Z', '#fff', None)

# ------------------------------------------------------------------ front hair (bangs + side locks)
bangs = [(232, 176), (236, 214), (244, 196), (254, 226), (262, 198), (276, 214), (284, 190), (298, 208), (306, 188), (320, 206), (330, 186),
         (342, 210), (350, 190), (360, 222), (366, 176), (330, 160), (270, 160)]
path(cr(bangs, t=0.32), 'url(#hairF)', INK, 2.8)
for (a, b) in [((258, 172), (254, 214)), ((290, 170), (284, 196)), ((322, 172), (326, 198)), ((346, 176), (352, 206))]:
    path('M%s %s Q%s %s %s %s' % (f(a[0]), f(a[1]), f(a[0] - 3), f((a[1] + b[1]) / 2), f(b[0]), f(b[1])), 'none', '#2f170f', 1.6)
# side locks framing the face, curling to the chest
lockL = wavy([(238, 186), (228, 240), (222, 300), (214, 356), (222, 400)], 6, 5)
lockL2 = wavy([(248, 196), (244, 256), (236, 318), (238, 370)], 5, 4, 1)
path(cr(lockL + lockL2[::-1], t=0.6), 'url(#hairF)', INK, 2.6)
lockR = wavy([(360, 186), (370, 240), (378, 300), (384, 360), (376, 404)], 6, 5, 0.5)
lockR2 = wavy([(350, 196), (356, 256), (364, 318), (362, 372)], 5, 4, 2)
path(cr(lockR + lockR2[::-1], t=0.6), 'url(#hairF)', INK, 2.6)
# hair shine
path('M262 178 Q290 170 330 178', 'none', '#b07a58', 3, ' opacity="0.7"')
path('M266 184 Q284 180 300 184', 'none', '#d8a582', 2, ' opacity="0.7"')
path('M248 186 Q300 166 352 186', 'none', '#fff', 3, ' opacity="0.35" stroke-dasharray="16 8"')

# ------------------------------------------------------------------ hat (tricorn with skull + feather)
# feather behind the brim, sweeping up and right
spine = [(372, 144), (404, 100), (444, 74), (482, 80), (500, 116), (494, 164), (474, 208), (452, 236)]
base = wavy([(372, 146), (404, 92), (446, 60), (490, 64), (514, 104), (508, 160), (484, 218), (450, 246)], 6, 10) + wavy([(452, 230), (470, 180), (480, 126), (466, 102), (440, 104), (412, 124), (386, 152)], 4, 7, 1)
path(cr(base, t=0.6), 'url(#feather)', '#5a0610', 2.4)
def at(t):
    i = min(int(t * (len(spine) - 1)), len(spine) - 2); u = t * (len(spine) - 1) - i
    return lerp(spine[i], spine[i + 1], u), math.atan2(spine[i + 1][1] - spine[i][1], spine[i + 1][0] - spine[i][0])
for layer in range(2):
    N = 26
    for k in range(N):
        t = (k + 0.5 * layer) / N
        (x, y), ang = at(t)
        size = 10 + 22 * math.sin(math.pi * min(1, t * 1.15)) ** 0.7
        for side in (1, -1):
            if side == -1 and t < 0.2:
                continue
            aa = ang + side * (1.1 - 0.35 * layer) + 0.25 * math.sin(k * 1.7)
            cx, cy = x + math.cos(aa) * size * 0.55, y + math.sin(aa) * size * 0.55
            col = ('#c8101e', '#e8283a')[layer] if side == 1 else ('#9c0f22', '#d81e30')[layer]
            P.append('<ellipse cx="%s" cy="%s" rx="%s" ry="%s" transform="rotate(%s %s %s)" fill="%s" stroke="#7a0a18" stroke-width="0.7" opacity="0.85"/>' % (
                f(cx), f(cy), f(size * 0.62), f(size * 0.2 + 2), f(math.degrees(aa)), f(cx), f(cy), col))
for k in range(30):
    (x, y), ang = at(k / 30)
    path('M%s %s l%s %s' % (f(x), f(y), f(math.cos(ang + 1) * 16), f(math.sin(ang + 1) * 16)), 'none', '#ff9a9a', 1.4, ' opacity="0.75"')
path(cr(spine, False), 'none', '#ffd6cc', 1.6, ' opacity="0.8"')

# crown
crown = [(226, 150), (234, 96), (262, 60), (300, 48), (340, 58), (368, 92), (376, 150)]
path(cr(crown, t=0.7), 'url(#black)', INK, 3)
path('M244 104 Q300 78 360 102', 'none', '#3e2c38', 2.4)
# brim: wide tricorn, tilted, upturned in front
brim = [(176, 176), (190, 138), (232, 120), (300, 106), (366, 116), (412, 136), (434, 170), (410, 178), (370, 162), (300, 156), (236, 166), (200, 184)]
path(cr(brim, t=0.55), 'url(#black)', INK, 3.2)
trim([(186, 150), (232, 124), (300, 110), (366, 120), (410, 140), (428, 166)], 4.6)
trim([(204, 180), (236, 164), (300, 154), (370, 160), (408, 176)], 3)
path('M240 150 Q300 132 380 146', 'none', '#3e2c38', 2.2)
# skull & crossbones
P.append('''<g transform="translate(300 80)">
<path d="M-24 -10 L24 18 M24 -10 L-24 18" stroke="#7a4a08" stroke-width="8" stroke-linecap="round"/>
<path d="M-24 -10 L24 18 M24 -10 L-24 18" stroke="url(#gold)" stroke-width="5.4" stroke-linecap="round"/>
<circle cx="-25" cy="-12" r="4" fill="url(#gold)" stroke="#7a4a08" stroke-width="1.4"/><circle cx="25" cy="-12" r="4" fill="url(#gold)" stroke="#7a4a08" stroke-width="1.4"/>
<circle cx="-25" cy="20" r="4" fill="url(#gold)" stroke="#7a4a08" stroke-width="1.4"/><circle cx="25" cy="20" r="4" fill="url(#gold)" stroke="#7a4a08" stroke-width="1.4"/>
<path d="M-13 2 C-14 -12 -8 -18 0 -18 C8 -18 14 -12 13 2 C12 6 9 7 8 9 L8 13 L-8 13 L-8 9 C-9 7 -12 6 -13 2 Z" fill="url(#gold)" stroke="#7a4a08" stroke-width="1.8"/>
<ellipse cx="-5" cy="-1" rx="3.6" ry="4.2" fill="#3a2008"/><ellipse cx="5" cy="-1" rx="3.6" ry="4.2" fill="#3a2008"/>
<path d="M0 4 L-2 8 L2 8 Z" fill="#3a2008"/><path d="M-4 10 V13 M0 10 V13 M4 10 V13" stroke="#7a4a08" stroke-width="1.2"/>
</g>''')

# fingertips over the brim (her hand holds the hat)
path(cr([(172, 164), (168, 150), (174, 140), (182, 146), (184, 160)], t=0.6), 'url(#skin)', INK, 2.2)
path(cr([(186, 160), (184, 146), (192, 140), (198, 150), (196, 162)], t=0.6), 'url(#skin)', INK, 2.2)
# hand under brim connecting to the raised hand

P.append('</g>')
# sparkle accents
for (x, y, s) in [(140, 130, 10), (500, 300, 8), (120, 520, 7), (480, 470, 6)]:
    path('M%s %s l%s %s l%s %s l%s %s l%s %s l%s %s l%s %s l%s %s Z' % (f(x), f(y - s), f(s * 0.25), f(s * 0.75), f(s * 0.75), f(s * 0.25), f(-s * 0.75), f(s * 0.25), f(-s * 0.25), f(s * 0.75), f(-s * 0.25), f(-s * 0.75), f(-s * 0.75), f(-s * 0.25), f(s * 0.75), f(-s * 0.25)), '#fff2a8', '#f2c14a', 1.4)

svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="92 0 440 890">\n<!-- Captain Mira: Club Neon pirate mascot, drawn for the shop. -->\n' + '\n'.join(P) + '\n</svg>\n'
open(OUT, 'w').write(svg)
print(OUT, len(svg), 'bytes')
