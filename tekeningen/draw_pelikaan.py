import math, sys
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A3, landscape
from reportlab.lib.units import mm
from reportlab.lib.colors import black, white, Color

OUT = sys.argv[1]
W, H = landscape(A3)
c = canvas.Canvas(OUT, pagesize=(W, H))
c.setTitle("Pelikaanstraat 29 - plattegrond begane grond (schets)")

SC = 20 * mm  # 1 m = 20 mm at 1:50
RED = Color(0.85, 0.1, 0.1)
ORANGE = Color(0.95, 0.6, 0.0)
GREY = Color(0.55, 0.55, 0.55)


class Plan:
    def __init__(self, ox, oy):
        self.ox, self.oy = ox, oy

    def P(self, x, y):
        return self.ox + x * SC, self.oy + y * SC

    # ---------- walls ----------
    def hatch_rect(self, x1, y1, x2, y2, step=1.2 * mm):
        X1, Y1 = self.P(x1, y1); X2, Y2 = self.P(x2, y2)
        c.saveState()
        p = c.beginPath(); p.rect(X1, Y1, X2 - X1, Y2 - Y1)
        c.clipPath(p, stroke=0, fill=0)
        c.setLineWidth(0.25)
        span = (X2 - X1) + (Y2 - Y1)
        k = -span
        while k < span:
            c.line(X1 + k, Y1, X1 + k + (Y2 - Y1), Y2)
            k += step
        c.restoreState()
        c.setLineWidth(0.7)
        c.rect(X1, Y1, X2 - X1, Y2 - Y1)

    def brick(self, x1, y1, x2, y2):
        self.hatch_rect(x1, y1, x2, y2)

    def light(self, x1, y1, x2, y2):
        X1, Y1 = self.P(x1, y1); X2, Y2 = self.P(x2, y2)
        c.setLineWidth(0.6); c.setFillColor(white)
        c.rect(X1, Y1, X2 - X1, Y2 - Y1, fill=1)
        c.setFillColor(black)

    def demolish(self, x1, y1, x2, y2):
        X1, Y1 = self.P(x1, y1); X2, Y2 = self.P(x2, y2)
        c.saveState(); c.setDash(2, 1.5); c.setLineWidth(0.5); c.setStrokeColor(GREY)
        c.rect(X1, Y1, X2 - X1, Y2 - Y1)
        c.restoreState()

    def demolish_poly(self, pts):
        c.saveState(); c.setDash(2, 1.5); c.setLineWidth(0.5); c.setStrokeColor(GREY)
        p = c.beginPath(); p.moveTo(*self.P(*pts[0]))
        for q in pts[1:]: p.lineTo(*self.P(*q))
        p.close(); c.drawPath(p, stroke=1, fill=0)
        c.restoreState()

    def cut(self, x1, y1, x2, y2):
        """white-out an opening in a wall"""
        X1, Y1 = self.P(x1, y1); X2, Y2 = self.P(x2, y2)
        c.setFillColor(white); c.setStrokeColor(white)
        c.rect(X1 + 0.15, Y1 + 0.15, X2 - X1 - 0.3, Y2 - Y1 - 0.3, fill=1, stroke=0)
        c.setFillColor(black); c.setStrokeColor(black)

    # ---------- openings ----------
    def window_h(self, x1, x2, y1, y2):
        self.cut(x1, y1, x2, y2)
        X1, Y1 = self.P(x1, y1); X2, Y2 = self.P(x2, y2)
        c.setLineWidth(0.5)
        c.line(X1, Y1, X1, Y2); c.line(X2, Y1, X2, Y2)
        ym = (Y1 + Y2) / 2
        c.line(X1, ym - 0.6, X2, ym - 0.6); c.line(X1, ym + 0.6, X2, ym + 0.6)

    def window_v(self, x1, x2, y1, y2):
        self.cut(x1, y1, x2, y2)
        X1, Y1 = self.P(x1, y1); X2, Y2 = self.P(x2, y2)
        c.setLineWidth(0.5)
        c.line(X1, Y1, X2, Y1); c.line(X1, Y2, X2, Y2)
        xm = (X1 + X2) / 2
        c.line(xm - 0.6, Y1, xm - 0.6, Y2); c.line(xm + 0.6, Y1, xm + 0.6, Y2)

    def door(self, hx, hy, w, a0, sweep):
        """hinge at (hx,hy), leaf width w (m); closed leaf along angle a0 (deg),
        opens over 'sweep' degrees (sign = direction)."""
        Hx, Hy = self.P(hx, hy); R = w * SC
        a1 = a0 + sweep
        c.setLineWidth(0.6)
        c.line(Hx, Hy, Hx + R * math.cos(math.radians(a1)), Hy + R * math.sin(math.radians(a1)))
        c.setLineWidth(0.3)
        start = min(a0, a1)
        c.arc(Hx - R, Hy - R, Hx + R, Hy + R, startAng=start, extent=abs(sweep))

    # ---------- misc ----------
    def text(self, x, y, s, size=6, center=True, bold=False):
        X, Y = self.P(x, y)
        c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        (c.drawCentredString if center else c.drawString)(X, Y, s)

    def stair(self, x1, x2, y1, y2, n, up_to_y=None):
        X1, Y1 = self.P(x1, y1); X2, Y2 = self.P(x2, y2)
        c.setLineWidth(0.4)
        c.rect(X1, Y1, X2 - X1, Y2 - Y1)
        for i in range(1, n):
            y = Y1 + (Y2 - Y1) * i / n
            c.line(X1, y, X2, y)
        # walking line + arrow
        xm = (X1 + X2) / 2
        c.setLineWidth(0.4)
        c.line(xm, Y1 + 2, xm, Y2 - 3)
        p = c.beginPath(); p.moveTo(xm, Y2 - 1); p.lineTo(xm - 1.2, Y2 - 3.5); p.lineTo(xm + 1.2, Y2 - 3.5); p.close()
        c.drawPath(p, fill=1, stroke=0)

    def rect(self, x1, y1, x2, y2, lw=0.4, dash=None, color=black):
        X1, Y1 = self.P(x1, y1); X2, Y2 = self.P(x2, y2)
        c.saveState(); c.setStrokeColor(color); c.setLineWidth(lw)
        if dash: c.setDash(*dash)
        c.rect(X1, Y1, X2 - X1, Y2 - Y1); c.restoreState()

    def circle(self, x, y, r, lw=0.4):
        X, Y = self.P(x, y); c.setLineWidth(lw); c.circle(X, Y, r * SC)

    def beam(self, x1, y1, x2, y2, color, label, lx, ly):
        c.saveState(); c.setStrokeColor(color); c.setLineWidth(2.2); c.setDash(4, 2.5)
        c.line(*self.P(x1, y1), *self.P(x2, y2)); c.restoreState()
        c.saveState(); c.setFillColor(color)
        self.text(lx, ly, label, 7, bold=True); c.restoreState()

    # ---------- dimensions ----------
    def dim_h(self, xs, y_off, y_ref=0.0):
        """chain of horizontal dims along xs (m) at absolute plan y = y_ref, offset in mm"""
        Y = self.P(0, y_ref)[1] + y_off * mm
        c.setLineWidth(0.3)
        c.line(self.P(xs[0], 0)[0], Y, self.P(xs[-1], 0)[0], Y)
        for x in xs:
            X = self.P(x, 0)[0]
            c.line(X - 0.9, Y - 0.9, X + 0.9, Y + 0.9)
            c.line(X, Y - 1.5, X, Y + 1.5)
        c.setFont("Helvetica", 5.5)
        for a, b in zip(xs, xs[1:]):
            c.drawCentredString((self.P(a, 0)[0] + self.P(b, 0)[0]) / 2, Y + 1.2, f"{round((b - a) * 1000):d}")

    def dim_v(self, ys, x_off, x_ref=0.0):
        X = self.P(x_ref, 0)[0] + x_off * mm
        c.setLineWidth(0.3)
        c.line(X, self.P(0, ys[0])[1], X, self.P(0, ys[-1])[1])
        for y in ys:
            Y = self.P(0, y)[1]
            c.line(X - 0.9, Y - 0.9, X + 0.9, Y + 0.9)
            c.line(X - 1.5, Y, X + 1.5, Y)
        c.setFont("Helvetica", 5.5)
        for a, b in zip(ys, ys[1:]):
            Ym = (self.P(0, a)[1] + self.P(0, b)[1]) / 2
            c.saveState(); c.translate(X - 1.2, Ym); c.rotate(90)
            c.drawCentredString(0, 0, f"{round((b - a) * 1000):d}"); c.restoreState()


# =====================================================================
# Geometry (m). x = 0 at inside left party wall, y = 0 at inside front facade.
# Clear width 4.80, depth 9.14 (kitchen) / 7.53 (living), from Zibber plan.
# =====================================================================
FW = 0.30   # facade
PW = 0.20   # party wall (shown)
IW = 0.10   # inner partition
KX = 1.86   # kitchen clear width / kitchen-living wall
LD = 7.53   # living depth
TD = 9.14   # total depth


def shell(p):
    p.brick(-PW, -FW, 0, TD + FW)                 # left party wall
    p.brick(4.8, -FW, 4.8 + PW, LD + FW)          # right party wall
    p.brick(-PW, -FW, 4.8 + PW, 0)                # front facade
    p.brick(KX, LD, 4.8 + PW, LD + FW)            # back facade living
    p.brick(KX, LD, KX + PW, TD + FW)             # side wall kitchen extension
    p.brick(-PW, TD, KX + PW, TD + FW)            # back facade kitchen
    # openings
    p.cut(0.05, -FW, 0.95, 0)                      # front door
    p.door(0.05, 0.0, 0.88, 0, 90)
    p.window_h(2.06, 3.78, -FW, 0)                 # front window
    p.window_h(2.63, 4.25, LD, LD + FW)            # garden doors
    p.door(2.63, LD, 0.81, 0, -75); p.door(4.25, LD, 0.81, 180, 75)
    p.cut(0.55, TD, 1.40, TD + FW)                 # kitchen back door
    p.door(0.55, TD + FW, 0.83, 0, 80)
    p.window_v(KX, KX + PW, 8.0, 8.8)              # kitchen side window


def bestaand(p):
    shell(p)
    # chimney breast
    p.brick(4.45, 3.70, 4.8, 4.85)
    # hall wall x 1.0..1.1 from front to 3.40, diagonal to kitchen wall
    p.light(1.0, 0, 1.1, 3.40)
    X = [p.P(1.0, 3.40), p.P(1.1, 3.40), p.P(KX + IW, 4.15), p.P(KX, 4.15)]
    path = c.beginPath(); path.moveTo(*X[0]); [path.lineTo(*q) for q in X[1:]]; path.close()
    c.setFillColor(white); c.setLineWidth(0.6); c.drawPath(path, fill=1, stroke=1); c.setFillColor(black)
    p.light(KX, 4.15, KX + IW, LD)
    # entree partition
    p.light(0, 1.13, 1.0, 1.23); p.cut(0.1, 1.13, 0.9, 1.23); p.door(0.1, 1.23, 0.8, 0, 90)
    # living door (hall -> living)
    p.cut(1.0, 2.40, 1.1, 3.20); p.door(1.1, 2.40, 0.8, 90, -90)
    # stair + cupboard
    p.light(0, 3.58, 1.0, 3.68)
    p.stair(0, 1.0, 4.30, 5.81, 8)
    p.rect(0, 3.68, 1.0, 4.30); p.text(0.5, 3.92, "kast", 5)
    p.cut(0.15, 4.25, 0.85, 4.35)
    # WC
    p.light(0, 5.81, 1.0, 5.91); p.light(0, 6.91, KX, 7.01); p.light(1.0, 5.81, 1.1, 6.91)
    p.cut(1.0, 6.05, 1.1, 6.75); p.door(1.1, 6.05, 0.68, 90, -90)
    p.rect(0.3, 6.45, 0.7, 6.88); p.circle(0.5, 6.35, 0.17)
    p.text(0.5, 5.98, "wc", 5)
    # kitchen
    p.cut(1.15, 6.91, 1.80, 7.01); p.door(1.15, 6.91, 0.65, 0, 90)
    p.rect(0, 7.01, 0.60, TD); p.rect(1.30, 7.60, KX, TD)
    p.circle(0.3, 8.6, 0.16); p.rect(0.08, 7.3, 0.52, 7.85)
    # living door at kitchen wall
    p.cut(KX, 5.45, KX + IW, 6.25); p.door(KX + IW, 5.45, 0.8, 90, -90)
    # labels
    p.text(0.5, 0.45, "Entree", 6)
    p.text(0.5, 2.2, "Hal", 6)
    p.text(0.93, 8.15, "Keuken", 6)
    p.text(3.3, 3.6, "Woonkamer", 7)
    p.text(3.3, 3.3, "ca. 24,0 m²", 5.5)


def nieuw(p):
    shell(p)
    # demolished (grey dashed)
    p.demolish(4.45, 3.70, 4.8, 4.85)                       # chimney breast
    p.demolish(KX, 4.15, KX + IW, LD)                        # kitchen/living wall
    p.demolish_poly([(1.0, 3.40), (1.1, 3.40), (KX + IW, 4.15), (KX, 4.15)])
    p.demolish(0, 6.91, KX, 7.01)                            # wall WC/kitchen
    p.demolish(1.0, 5.81, 1.1, 6.91)
    p.demolish(0, 1.13, 1.0, 1.23)                           # old entree partition
    # new / kept partitions
    p.light(1.45, 0, 1.55, 1.15)          # niche wall
    p.light(1.0, 1.05, 1.55, 1.15)
    p.light(1.0, 1.05, 1.1, 5.87)         # hall / stair wall
    p.text(1.23, 0.45, "nis", 5)
    # new hall door (moved)
    p.cut(1.0, 1.40, 1.1, 2.20); p.door(1.1, 1.40, 0.8, 90, -90)
    # WC
    p.light(0, 2.35, 1.0, 2.45); p.light(0, 3.49, 1.0, 3.59)
    p.cut(0.15, 2.35, 0.85, 2.45); p.door(0.15, 2.35, 0.68, 0, -90)
    p.rect(0.30, 3.05, 0.70, 3.47); p.circle(0.5, 2.92, 0.17)   # toilet
    p.rect(0.70, 2.50, 0.95, 2.75)                               # fontein
    p.text(0.5, 2.58, "wc", 5)
    p.text(0.82, 2.80, "ft", 4)
    # kelderkast under stair, door now from living
    p.rect(0, 3.59, 1.0, 4.90); p.text(0.5, 4.15, "kelderkast", 4.5)
    p.cut(1.0, 3.80, 1.1, 4.50); p.door(1.1, 3.80, 0.68, 90, -90)
    p.stair(0, 1.0, 4.90, 5.87, 5)
    # open kitchen
    p.rect(0, 6.00, 0.60, TD)
    p.circle(0.3, 8.6, 0.16); p.rect(0.08, 6.6, 0.52, 7.15)
    # sewer (riool) line WC -> kitchen
    c.saveState(); c.setStrokeColor(Color(0.1, 0.35, 0.8)); c.setLineWidth(0.8); c.setDash(1, 1.5)
    c.line(*p.P(0.5, 2.92), *p.P(0.05, 2.92)); c.line(*p.P(0.05, 2.92), *p.P(0.05, 8.6))
    c.line(*p.P(0.05, 8.6), *p.P(0.3, 8.6)); c.restoreState()
    # beams
    PX, PY = 1.96, 4.29
    p.beam(PX, 0, PX, PY, ORANGE, "1", PX + 0.18, 2.0)
    p.beam(PX, PY, 4.8, PY, RED, "2", 3.4, PY + 0.12)
    p.beam(PX, PY, PX, LD, RED, "3", PX - 0.18, 6.0)
    X, Y = p.P(PX, PY)
    c.setFillColor(black); c.rect(X - 2, Y - 2, 4, 4, fill=1)
    p.text(PX + 0.25, PY - 0.30, "P", 7, bold=True)
    # labels
    p.text(0.5, 0.45, "Entree", 6)
    p.text(0.93, 8.15, "Keuken", 6)
    p.text(3.3, 2.6, "Woonkamer / keuken", 7)
    p.text(3.3, 2.3, "open ruimte", 5.5)


# =====================================================================
# Sheet
# =====================================================================
c.setLineWidth(0.8)
c.rect(8 * mm, 8 * mm, W - 16 * mm, H - 16 * mm)

for label, ox, fn, new in [("Begane grond (bestaand)", 45 * mm, bestaand, False),
                           ("Begane grond (nieuw)", 192 * mm, nieuw, True)]:
    p = Plan(ox, 58 * mm)
    fn(p)
    # dimensions
    if new:
        p.dim_v([0, 2.35, 2.45, 3.49, 3.59, 4.90, 5.87, TD], -8, x_ref=-PW)
    else:
        p.dim_v([0, 1.13, 1.23, 3.58, 3.68, 5.81, 5.91, 6.91, 7.01, TD], -8, x_ref=-PW)
    p.dim_v([0, TD], -15, x_ref=-PW)
    p.dim_v([0, LD], 8, x_ref=4.8 + PW)
    p.dim_h([0, 1.0, 1.1, 4.8], -10, y_ref=-FW)
    p.dim_h([0, 4.8], -17, y_ref=-FW)
    p.dim_h([0, KX, KX + IW, 4.8], 8, y_ref=TD + FW)
    if new:
        p.dim_h([0, 1.96, 4.8], -24, y_ref=-FW)
    # north / front arrow
    X, Y = p.P(0.5, -FW)
    path = c.beginPath(); path.moveTo(X, Y - 2 * mm); path.lineTo(X - 2 * mm, Y - 5 * mm); path.lineTo(X + 2 * mm, Y - 5 * mm); path.close()
    c.drawPath(path, fill=1, stroke=0)
    c.setFont("Helvetica", 9)
    c.drawString(ox - 4 * mm, 18 * mm, label)
    c.setFont("Helvetica", 6); c.drawString(ox - 4 * mm, 14 * mm, "schaal 1:50")

# ---------- renvooi ----------
RX, RW = 312 * mm, 98 * mm
top = 280 * mm
c.setLineWidth(0.6); c.rect(RX, 205 * mm, RW, top - 205 * mm)
c.setFont("Helvetica", 7); c.drawString(RX + 2 * mm, top - 5 * mm, "Renvooi:")
legend = Plan(0, 0)
rows = ["Baksteen (bestaand)", "Lichte scheidingswand", "Te slopen", "Stalen balk 1 (nieuw / te controleren)",
        "Stalen balk 2 en 3 (nieuw)", "Stabiel punt / kolom (P)", "Nieuwe rioolleiding"]
y = top - 13 * mm
for i, r in enumerate(rows):
    x1, x2 = RX + 4 * mm, RX + 16 * mm
    if i == 0:
        legend.ox, legend.oy = x1, y - 1.2 * mm
        legend.hatch_rect(0, 0, (x2 - x1) / SC, 2.4 * mm / SC)
    elif i == 1:
        c.setLineWidth(0.6); c.rect(x1, y - 1.2 * mm, x2 - x1, 2.4 * mm)
    elif i == 2:
        c.saveState(); c.setDash(2, 1.5); c.setStrokeColor(GREY); c.setLineWidth(0.5)
        c.rect(x1, y - 1.2 * mm, x2 - x1, 2.4 * mm); c.restoreState()
    elif i in (3, 4):
        c.saveState(); c.setStrokeColor(ORANGE if i == 3 else RED); c.setLineWidth(2.2); c.setDash(4, 2.5)
        c.line(x1, y, x2, y); c.restoreState()
    elif i == 5:
        c.rect((x1 + x2) / 2 - 2, y - 2, 4, 4, fill=1)
    elif i == 6:
        c.saveState(); c.setStrokeColor(Color(0.1, 0.35, 0.8)); c.setLineWidth(0.8); c.setDash(1, 1.5)
        c.line(x1, y, x2, y); c.restoreState()
    c.setFont("Helvetica", 7); c.drawString(RX + 22 * mm, y - 2.3, r)
    y -= 9 * mm

# ---------- opmerkingen ----------
oy2, ot = 112 * mm, 200 * mm
c.rect(RX, oy2, RW, ot - oy2)
c.setFont("Helvetica", 7); c.drawString(RX + 2 * mm, ot - 5 * mm, "Opmerkingen / open punten:")
notes = [
    "- Nisje bij voordeur maken.",
    "- Deur hal naar woonkamer verplaatsen.",
    "- WC + fontein naar voorzijde; nieuwe riolering,",
    "  ook naar keuken. Vloer? (open)",
    "- Schouw verwijderen.",
    "- Balk 1: ligt er al? (te controleren)",
    "- Balk 2: ligt er al? Oplegging in schouw of",
    "  in buitenmuur? (te bepalen door constructeur)",
    "- Balk 3: onder plafond creëren.",
    "- P = stabiel punt: H-balk / kolom? Zo klein",
    "  mogelijk (afmeting volgens constructeur).",
    "- Kelderkastdeur verplaatsen naar woonkamerzijde.",
    "",
    "Maten overgenomen van Zibber-plattegrond en",
    "afgerond; niet ingemeten.",
]
yy = ot - 11 * mm
for n in notes:
    c.drawString(RX + 3 * mm, yy, n); yy -= 4.6 * mm

# ---------- title block ----------
TX, TY, TW, TH = 312 * mm, 12 * mm, 98 * mm, 96 * mm
HEAD = 14 * mm  # bedrijfsstrook bovenin stempel
BEDRIJF = "Van Essen Bouw & Onderhoud"
c.setLineWidth(0.6); c.rect(TX, TY, TW, TH)
fields = [
    ("project:", "Verbouwing woning Pelikaanstraat 29"),
    ("opdrachtgever:", ""),
    ("getekend:", BEDRIJF),
    ("betreft:", "Plattegrond begane grond bestaand / nieuw"),
    ("werknummer:", ""),
    ("fase:", "Schetsontwerp"),
    ("blad:", "SO.01"),
    ("datum:", "06-12-2026"),
    ("formaat:", "A3"),
    ("schaal:", "1:50"),
    ("status:", "CONCEPT"),
]
c.setLineWidth(0.6); c.line(TX, TY + TH - HEAD, TX + TW, TY + TH - HEAD)
c.setFont("Helvetica-Bold", 12); c.drawString(TX + 3 * mm, TY + TH - 7 * mm, BEDRIJF)
c.setFont("Helvetica", 6.5); c.drawString(TX + 3 * mm, TY + TH - 11.5 * mm, "bouw, verbouw en onderhoud")
rh = (TH - HEAD - 16 * mm) / len(fields)
for i, (k, v) in enumerate(fields):
    yl = TY + TH - HEAD - (i + 1) * rh
    c.setLineWidth(0.3); c.line(TX, yl, TX + TW, yl)
    c.setFont("Helvetica", 6.5); c.drawString(TX + 2 * mm, yl + 2 * mm, k)
    c.drawString(TX + 25 * mm, yl + 2 * mm, v)
c.line(TX + 23 * mm, TY + 16 * mm, TX + 23 * mm, TY + TH - HEAD)
c.setFont("Helvetica", 6.5)
c.drawString(TX + 2 * mm, TY + 10 * mm, "maten in het werk te controleren !")
c.drawString(TX + 2 * mm, TY + 5 * mm, "constructie volgens opgave constructeur !")

# CONCEPT watermark
c.saveState(); c.setFillColor(Color(0.6, 0.6, 0.6, alpha=0.35)); c.setFont("Helvetica-Bold", 40)
c.translate(TX + TW / 2, TY + TH / 2); c.rotate(25); c.drawCentredString(0, -10, "CONCEPT"); c.restoreState()

c.showPage(); c.save()
print("ok", OUT)
