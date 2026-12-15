"""Build a beginner-friendly PPT for the BIT Hostel Laundry Slot Booking project.

Run:  python presentation/build_ppt.py
Out:  presentation/BIT-Laundry-Slot-Booking.pptx
"""

import os

from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "assets")
OUT = os.path.join(HERE, "BIT-Laundry-Slot-Booking.pptx")

W, H = 13.333, 7.5
MARGIN = 0.92

BG = "040B16"
BG2 = "071121"
PANEL = "0B1728"
PANEL2 = "0E1D32"
LINE = "1C3350"
INK = "E8F0FC"
MUTED = "8EA6C8"
MUTED2 = "61799B"
ACCENT = "38BDF8"
BLUE = "2563EB"
GREEN = "34D399"
AMBER = "FBBF24"
VIOLET = "A78BFA"
ROSE = "FB7185"

DISPLAY = "Bahnschrift"
BODY = "Segoe UI"
MONO = "Consolas"


def rgb(hex_color):
    return RGBColor.from_string(hex_color)


def solid(shape, fill, line=None, width=1.0):
    shape.fill.solid()
    shape.fill.fore_color.rgb = rgb(fill)
    if line:
        shape.line.color.rgb = rgb(line)
        shape.line.width = Pt(width)
    else:
        shape.line.fill.background()
    shape.shadow.inherit = False
    return shape


def shape(slide, kind, x, y, w, h, fill, line=None, width=1.0, radius=None):
    sh = slide.shapes.add_shape(kind, Inches(x), Inches(y), Inches(w), Inches(h))
    solid(sh, fill, line, width)
    if radius is not None and kind == MSO_SHAPE.ROUNDED_RECTANGLE:
        try:
            sh.adjustments[0] = radius
        except Exception:
            pass
    return sh


def card(slide, x, y, w, h, fill=PANEL, line=LINE, radius=0.08, width=1.0):
    return shape(slide, MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h, fill, line, width, radius)


def letter_spacing(run, points):
    rpr = run.font._rPr
    rpr.set("spc", str(int(points * 100)))


def txt(slide, x, y, w, h, text, size=16, color=INK, bold=False, font=BODY,
        align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, line=1.15, spacing=None,
        space_after=0, italic=False):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = 0
    tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = anchor

    for i, chunk in enumerate(text.split("\n")):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = line
        p.space_after = Pt(space_after)
        r = p.add_run()
        r.text = chunk
        f = r.font
        f.name = font
        f.size = Pt(size)
        f.bold = bold
        f.italic = italic
        f.color.rgb = rgb(color)
        if spacing:
            letter_spacing(r, spacing)
    return box


def pill(slide, x, y, w, h, label, color=ACCENT, fill="0F2236", border=None, size=10):
    sh = shape(slide, MSO_SHAPE.ROUNDED_RECTANGLE, x, y, w, h, fill, border or color, 0.8, 0.5)
    tf = sh.text_frame
    tf.word_wrap = False
    tf.margin_left = tf.margin_right = Inches(0.05)
    tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = label
    r.font.name = BODY
    r.font.size = Pt(size)
    r.font.bold = True
    r.font.color.rgb = rgb(color)
    letter_spacing(r, 1.2)
    return sh


def pic(slide, filename, x, y, w, h, frame=False, radius=0.03):
    path = os.path.join(ASSETS, filename)
    iw, ih = Image.open(path).size
    scale = min(w / iw, h / ih)
    pw, ph = iw * scale, ih * scale
    left = x + (w - pw) / 2
    top = y + (h - ph) / 2
    pic_shape = slide.shapes.add_picture(path, Inches(left), Inches(top), Inches(pw), Inches(ph))
    if frame:
        border = slide.shapes.add_shape(
            MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left), Inches(top), Inches(pw), Inches(ph)
        )
        border.fill.background()
        border.line.color.rgb = rgb(LINE)
        border.line.width = Pt(1)
        try:
            border.adjustments[0] = radius
        except Exception:
            pass
        border.shadow.inherit = False
    return pic_shape


def new_slide(prs, eyebrow=None, title=None, note=""):
    s = prs.slides.add_slide(prs.slide_layouts[6])

    # background
    bg = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, prs.slide_height)
    solid(bg, BG)

    # soft corner glows
    glow = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(-2.6), Inches(-3.0), Inches(7.2), Inches(7.2))
    solid(glow, BG2)
    glow2 = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(10.2), Inches(4.6), Inches(5.4), Inches(5.4))
    solid(glow2, "061020")

    # top accent line
    bar = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, Inches(0.045))
    solid(bar, ACCENT)

    index = len(prs.slides._sldIdLst)
    txt(s, MARGIN, 7.05, 7.0, 0.3,
        "BIT Hostel Laundry  ·  Slot Booking System", 9.5, MUTED2, spacing=0.8)
    txt(s, W - MARGIN - 1.0, 7.05, 1.0, 0.3, f"{index:02d}", 9.5, MUTED2,
        align=PP_ALIGN.RIGHT, font=DISPLAY, bold=True)

    if eyebrow:
        txt(s, MARGIN, 0.55, 8.0, 0.3, eyebrow.upper(), 10.5, ACCENT, bold=True, spacing=2.2)
    if title:
        txt(s, MARGIN, 0.9, W - 2 * MARGIN, 0.95, title, 30, INK, bold=True,
            font=DISPLAY, line=1.02)

    if note:
        s.notes_slide.notes_text_frame.text = note
    return s


def heading_only(prs, eyebrow, title, note=""):
    return new_slide(prs, eyebrow, title, note)


# ---------------------------------------------------------------- slide 1


def slide_title(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    bg = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, prs.slide_height)
    solid(bg, BG)

    glow = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(-3.0), Inches(-3.2), Inches(8.2), Inches(8.2))
    solid(glow, BG2)
    glow2 = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(8.4), Inches(2.8), Inches(6.4), Inches(6.4))
    solid(glow2, "061020")

    bar = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, Inches(0.05))
    solid(bar, ACCENT)

    # logo
    logo = shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, 0.92, 0.85, 0.72, 0.72, "11243C", "2C5282", 1, 0.22)
    txt(s, 0.92, 1.04, 0.72, 0.35, "BIT", 13, ACCENT, bold=True, font=DISPLAY, align=PP_ALIGN.CENTER)

    txt(s, 1.8, 0.92, 7.2, 0.3, "BANGALORE INSTITUTE OF TECHNOLOGY", 10.5, MUTED,
        bold=True, spacing=2.4)
    txt(s, 1.8, 1.2, 7.4, 0.3, "HOSTEL LAUNDRY  ·  2 MACHINES  ·  7 AM – 10 PM", 10.5, MUTED2,
        bold=True, spacing=1.8)

    txt(s, 0.92, 2.05, 8.2, 0.9, "Hostel Laundry", 50, INK, bold=True, font=DISPLAY, line=1.0)
    txt(s, 0.92, 2.98, 8.2, 0.9, "Slot Booking System", 50, ACCENT, bold=True, font=DISPLAY, line=1.0)

    line = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.94), Inches(4.12), Inches(2.1), Inches(0.05))
    solid(line, ACCENT)

    txt(s, 0.92, 4.36, 7.3, 1.1,
        "Two machines. Fifteen hours a day.\nOne fair, live queue everyone can see.",
        18, MUTED, line=1.35)

    pill(s, 0.92, 5.9, 3.9, 0.46, "BEGINNER-FRIENDLY WALKTHROUGH", ACCENT, "0C2033", ACCENT, 9.5)
    txt(s, 5.0, 5.96, 3.0, 0.35, "College project  ·  2026", 11, MUTED2)

    # ---- washing machine illustration
    shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, 9.35, 1.15, 3.25, 4.15, PANEL2, "2A4A72", 1.5, 0.09)
    shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, 9.58, 1.38, 2.79, 0.62, "0A1424", "1E3A5F", 0.9, 0.12)
    led = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(9.76), Inches(1.6), Inches(0.14), Inches(0.14))
    solid(led, GREEN)
    txt(s, 9.98, 1.55, 1.4, 0.3, "READY", 9, ACCENT, font=MONO, bold=True, spacing=2.0)
    shape(s, MSO_SHAPE.OVAL, 11.92, 1.49, 0.38, 0.38, "1B2E45", "2A4A72", 1.0)

    shape(s, MSO_SHAPE.OVAL, 9.7, 2.25, 2.55, 2.55, "050D17", ACCENT, 3.0)
    shape(s, MSO_SHAPE.OVAL, 10.0, 2.55, 1.95, 1.95, "0A1A2B", "1E3A5F", 1.0)

    c1 = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(10.28), Inches(2.92), Inches(0.78), Inches(0.56))
    solid(c1, ACCENT)
    c1.rotation = -18
    c2 = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(11.1), Inches(3.16), Inches(0.62), Inches(0.48))
    solid(c2, VIOLET)
    c2.rotation = 24
    c3 = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(10.45), Inches(3.62), Inches(0.56), Inches(0.44))
    solid(c3, ROSE)
    c3.rotation = 12

    shine = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(10.12), Inches(2.62), Inches(0.52), Inches(0.32))
    solid(shine, "16344F")
    shine.rotation = -28

    shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, 9.55, 4.85, 1.5, 0.18, "0A1424", "1E3A5F", 0.8, 0.4)
    txt(s, 9.62, 4.9, 1.4, 0.12, "", 6, MUTED)

    txt(s, 9.35, 5.5, 3.25, 0.3, "LIVE STATUS  ·  WAITLIST  ·  ALERTS", 8.5, MUTED2,
        bold=True, align=PP_ALIGN.CENTER, spacing=1.2)

    s.notes_slide.notes_text_frame.text = (
        "Good morning everyone. My project is a laundry slot booking website for our hostel.\n\n"
        "We have two washing machines and a fifteen-hour window every day. The idea is simple: "
        "one page where every student can see which machine is free, book an hour, and know who is next.\n\n"
        "I will cover the problem, how the site works, the rules, the login system, and what I learned while building it."
    )
    return s


# ---------------------------------------------------------------- slide 2


def slide_problem(prs):
    s = heading_only(prs, "The problem", "You never know if a machine is free.",
                     "Start with a story everyone recognises: you carry a full basket down and both machines are running.")

    items = [
        ("01", "Walk down, walk back",
         "You carry a full basket to the laundry room and both machines are already running."),
        ("02", "No fair queue",
         "Names on the door get erased, so nobody really knows who is next or who was first."),
        ("03", "Wasted evenings",
         "You keep checking the room or wait nearby, instead of planning a proper hour."),
    ]

    for i, (num, head, body) in enumerate(items):
        x = MARGIN + i * 4.0
        card(s, x, 2.15, 3.6, 3.0)
        txt(s, x + 0.28, 2.38, 0.8, 0.4, num, 20, ACCENT, bold=True, font=DISPLAY, spacing=1.0)
        txt(s, x + 0.28, 2.92, 3.05, 0.5, head, 17, INK, bold=True, font=DISPLAY)
        txt(s, x + 0.28, 3.5, 3.05, 1.3, body, 12.5, MUTED, line=1.4)

    strip = card(s, MARGIN, 5.5, W - 2 * MARGIN, 0.95, "0A1727", LINE)
    txt(s, MARGIN + 0.35, 5.75, W - 2 * MARGIN - 0.7, 0.45,
        "Two machines  ·  dozens of students  ·  zero live information",
        16, MUTED, align=PP_ALIGN.CENTER)
    return s


# ---------------------------------------------------------------- slide 3


def slide_solution(prs):
    s = heading_only(prs, "The solution", "One shared page for the whole hostel.",
                     "The fix is not more rules - it is information. Everyone sees the same live page.")

    bullets = [
        ("1", "Log in with your USN",
         "Only hostel students can join, using the hostel code your warden shares."),
        ("2", "See both machines live",
         "Free, washing now, or booked for later - the page updates every 10 seconds."),
        ("3", "Book a free hour in one tap",
         "No name typing. No double bookings. The slot is yours instantly."),
        ("4", "Never miss your turn",
         "Join a waitlist and get an alert shortly before your slot starts."),
    ]

    for i, (num, head, body) in enumerate(bullets):
        y = 2.05 + i * 1.12
        badge = shape(s, MSO_SHAPE.OVAL, MARGIN, y + 0.06, 0.44, 0.44, "10263D", ACCENT, 1.2)
        txt(s, MARGIN, y + 0.14, 0.44, 0.3, num, 11, ACCENT, bold=True, align=PP_ALIGN.CENTER)
        txt(s, MARGIN + 0.66, y, 6.4, 0.35, head, 15.5, INK, bold=True)
        txt(s, MARGIN + 0.66, y + 0.34, 6.3, 0.5, body, 11.5, MUTED, line=1.35)

    stats = [
        ("2", "machines", ACCENT),
        ("15", "slots per day", GREEN),
        ("7", "days ahead", VIOLET),
        ("15", "min alert", AMBER),
    ]
    for i, (num, label, color) in enumerate(stats):
        x = 8.15 + (i % 2) * 2.2
        y = 2.15 + (i // 2) * 1.72
        card(s, x, y, 2.0, 1.5, PANEL, LINE)
        txt(s, x + 0.22, y + 0.18, 1.6, 0.6, num, 30, color, bold=True, font=DISPLAY)
        txt(s, x + 0.22, y + 0.82, 1.6, 0.4, label, 11, MUTED, bold=True)

    txt(s, 8.15, 5.72, 4.2, 0.6,
        "Open daily\n7:00 AM – 10:00 PM", 11.5, MUTED2, line=1.5)
    return s


# ---------------------------------------------------------------- slide 4


def slide_steps(prs):
    s = heading_only(prs, "How a student uses it", "Five steps, under a minute.",
                     "Walk through the journey exactly as a student sees it.")

    steps = [
        ("Create your account", "Name, USN, room number and the hostel code."),
        ("Choose a day and a slot", "Today plus the next six days, on either machine."),
        ("Book it", "The slot turns purple with your name on it."),
        ("Get an alert", "A banner, plus an optional browser notification."),
        ("Wash - or cancel", "Cancelling needs your password and frees the slot."),
    ]

    for i, (head, body) in enumerate(steps):
        y = 1.98 + i * 0.95
        badge = shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, MARGIN, y, 0.46, 0.46, "10263D", ACCENT, 1.2, 0.22)
        txt(s, MARGIN, y + 0.09, 0.46, 0.28, str(i + 1), 11, ACCENT, bold=True, align=PP_ALIGN.CENTER)
        txt(s, MARGIN + 0.68, y - 0.02, 5.9, 0.3, head, 14.5, INK, bold=True)
        txt(s, MARGIN + 0.68, y + 0.3, 5.9, 0.35, body, 11.5, MUTED)

    pic(s, "login.jpg", 8.15, 1.95, 4.2, 4.55, frame=True, radius=0.03)

    txt(s, 8.15, 6.55, 4.2, 0.3, "Sign-up takes about 20 seconds.", 9.5, MUTED2, italic=True)
    return s


# ---------------------------------------------------------------- slide 5


def slide_rules(prs):
    s = heading_only(prs, "The rules", "Simple, and the same for everyone.",
                     "Read the rules slowly - this is the part wardens and students ask about.")

    rules = [
        ("7 AM – 10 PM", "The room is open for 15 hours every day."),
        ("1 hour per slot", "Two machines, so two students can wash at once."),
        ("7 days ahead", "Today plus the next six days can be booked."),
        ("One student per hour", "A machine can never be double-booked."),
        ("Cancel with password", "Nobody can cancel a booking that is not theirs."),
        ("Waitlist moves up", "A cancellation promotes the first person in line."),
        ("Wardens can step in", "They may move or delete a booking when a student is unavailable."),
        ("3 per week, 1 per day", "A fair-share quota stops one student from hogging both machines."),
    ]

    for i, (head, body) in enumerate(rules):
        col = i % 2
        row = i // 2
        x = MARGIN + col * 5.85
        y = 2.0 + row * 1.12
        card(s, x, y, 5.55, 0.95, PANEL, LINE)
        txt(s, x + 0.24, y + 0.14, 5.05, 0.3, head, 13, ACCENT, bold=True)
        txt(s, x + 0.24, y + 0.44, 5.1, 0.35, body, 10.5, MUTED, line=1.2)

    txt(s, MARGIN, 6.62, W - 2 * MARGIN, 0.3,
        "Fair for everyone: an empty booking never blocks a machine after its hour has passed.",
        10, MUTED2, italic=True)
    return s


# ---------------------------------------------------------------- slide 6


def slide_live(prs):
    s = heading_only(prs, "Live status", "Everyone sees the same truth, at the same time.",
                     "Point at the colours. Green is free, cyan is washing, purple is booked, amber is the waitlist.")

    pic(s, "dashboard.jpg", MARGIN, 1.95, 7.75, 4.35, frame=True)

    swatches = [
        (GREEN, "Free", "Book it now"),
        (ACCENT, "Washing", "With minutes remaining"),
        (VIOLET, "Booked", "Join the waitlist"),
        (AMBER, "Waitlist", "Position is shown"),
    ]
    for i, (color, head, body) in enumerate(swatches):
        y = 2.0 + i * 0.66
        dot = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(8.95), Inches(y + 0.06), Inches(0.28), Inches(0.28))
        solid(dot, color)
        txt(s, 9.38, y, 1.15, 0.3, head, 12, INK, bold=True)
        txt(s, 10.5, y, 2.3, 0.3, body, 10.5, MUTED)

    card(s, 8.95, 4.75, 3.5, 1.35, "0A1727", LINE)
    txt(s, 9.15, 4.92, 3.1, 0.3, "WHO IS NEXT", 9, MUTED2, bold=True, spacing=1.6)
    txt(s, 9.15, 5.2, 3.1, 0.8,
        "Each machine names the next student and how many people are waiting.",
        10.5, MUTED, line=1.35)

    txt(s, 8.95, 6.3, 3.6, 0.5, "No reload needed.\nThe page refreshes itself.", 10, MUTED2, line=1.4)
    return s


# ---------------------------------------------------------------- slide 7


def slide_access(prs):
    s = heading_only(prs, "Login & permissions", "The right people get the right buttons.",
                     "Explain why login matters: outsiders cannot book, and students cannot cancel each other's slots.")

    # student card
    card(s, MARGIN, 2.0, 5.55, 3.9, PANEL, "1E4B63")
    pill(s, MARGIN + 0.3, 2.22, 1.15, 0.34, "STUDENT", ACCENT, "0C2033", ACCENT, 8.5)
    student = [
        "Sign up with the hostel code",
        "Book slots and join waitlists",
        "Cancel only your own booking",
        "Re-enter your password to cancel",
    ]
    for i, item in enumerate(student):
        y = 2.78 + i * 0.66
        dot = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(MARGIN + 0.32), Inches(y + 0.08), Inches(0.1), Inches(0.1))
        solid(dot, ACCENT)
        txt(s, MARGIN + 0.56, y, 4.7, 0.4, item, 12, INK, line=1.2)

    # warden card
    card(s, 6.75, 2.0, 5.55, 3.9, PANEL, "4A3B14")
    pill(s, 7.05, 2.22, 1.15, 0.34, "WARDEN", AMBER, "2A2208", AMBER, 8.5)
    warden = [
        "One special WARDEN account",
        "Move a booking to another hour",
        "Delete a booking and promote the waitlist",
        "See the student's USN and room",
    ]
    for i, item in enumerate(warden):
        y = 2.78 + i * 0.66
        dot = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(7.07), Inches(y + 0.08), Inches(0.1), Inches(0.1))
        solid(dot, AMBER)
        txt(s, 7.31, y, 4.7, 0.4, item, 12, INK, line=1.2)

    txt(s, MARGIN, 6.15, W - 2 * MARGIN, 0.6,
        "The warden account is created by the server - it cannot be made from the sign-up form.\n"
        "Passwords are hashed, and sessions live in secure cookies.",
        10.5, MUTED2, line=1.5)
    return s


# ---------------------------------------------------------------- slide 8


def slide_architecture(prs):
    s = heading_only(prs, "Behind the scenes", "A small server keeps everyone in sync.",
                     "Keep this simple. No need to explain every line - just the three boxes and the idea of one source of truth.")

    boxes = [
        (MARGIN, "BROWSER", "HTML · CSS · JavaScript", "What the student sees"),
        (4.95, "NODE SERVER", "JSON API + login", "Decides what is free"),
        (8.98, "DATA FILE", "data.json", "Bookings & accounts"),
    ]
    for x, head, sub, foot in boxes:
        card(s, x, 2.15, 3.5, 1.75, PANEL, LINE)
        txt(s, x + 0.25, 2.35, 3.0, 0.3, head, 10, ACCENT, bold=True, spacing=1.6)
        txt(s, x + 0.25, 2.72, 3.0, 0.35, sub, 13, INK, bold=True)
        txt(s, x + 0.25, 3.12, 3.0, 0.35, foot, 10, MUTED)

    for x in (4.5, 8.53):
        arrow = s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(x), Inches(2.88), Inches(0.36), Inches(0.3))
        solid(arrow, "1B3A56")

    points = [
        "The server reads its own clock, so every phone gets the same free / washing / booked answer.",
        "A booking and its waitlist live together - cancelling moves the next student up in the same request.",
        "Old records are pruned automatically after seven days.",
    ]
    for i, point in enumerate(points):
        y = 4.35 + i * 0.62
        dot = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(MARGIN), Inches(y + 0.1), Inches(0.11), Inches(0.11))
        solid(dot, ACCENT)
        txt(s, MARGIN + 0.28, y, 10.4, 0.45, point, 12, MUTED, line=1.3)

    chip = card(s, MARGIN, 6.35, 5.9, 0.45, "0A1727", LINE)
    txt(s, MARGIN + 0.22, 6.44, 5.5, 0.3, "GET /api/state?date=2026-12-12", 10, ACCENT, font=MONO)
    return s


# ---------------------------------------------------------------- slide 9


def slide_stack(prs):
    s = heading_only(prs, "Built with", "No frameworks. No npm packages. One command.",
                     "Emphasise that this is intentionally simple: it is easy for a beginner to read and run.")

    tiles = [
        ("FRONT END", "HTML · CSS · JS", "Hand-written pages, no build step."),
        ("BACK END", "Node.js http", "One server file, zero dependencies."),
        ("STORAGE", "JSON + scrypt", "Hashed passwords, cookie sessions."),
        ("HOSTING", "GitHub + Render", "A public repo and a live link."),
    ]
    for i, (eyebrow, head, body) in enumerate(tiles):
        x = MARGIN + i * 2.95
        card(s, x, 2.2, 2.72, 2.1, PANEL, LINE)
        txt(s, x + 0.24, 2.42, 2.2, 0.3, eyebrow, 8.5, ACCENT, bold=True, spacing=1.6)
        txt(s, x + 0.24, 2.78, 2.3, 0.4, head, 12.5, INK, bold=True)
        txt(s, x + 0.24, 3.5, 2.28, 0.7, body, 9.5, MUTED, line=1.3)

    card(s, MARGIN, 4.8, W - 2 * MARGIN, 1.05, "0A1727", LINE)
    txt(s, MARGIN + 0.4, 5.02, W - 2 * MARGIN - 0.8, 0.6,
        "Run it with:   node server.js        ·        Anyone on the same Wi-Fi can use the Network address the server prints.",
        11, MUTED, align=PP_ALIGN.CENTER)

    txt(s, MARGIN, 6.2, W - 2 * MARGIN, 0.4,
        "The whole project is about 3,100 lines of readable code.", 10, MUTED2, italic=True)
    return s


# ---------------------------------------------------------------- slide 10


def slide_warden(prs):
    s = heading_only(prs, "Warden controls", "When a student can't make it.",
                     "This is the 'temporarily unavailable' rule: the warden can free the slot without breaking the queue.")

    pic(s, "warden.jpg", MARGIN, 1.95, 7.55, 3.3, frame=True)

    items = [
        ("Edit", "Move a booking to another machine or hour."),
        ("Delete", "Free the slot and promote the waiting student."),
        ("Warden only", "Students never see this panel."),
    ]
    for i, (head, body) in enumerate(items):
        y = 2.05 + i * 1.1
        txt(s, 8.8, y, 3.3, 0.3, head, 14, INK, bold=True)
        txt(s, 8.8, y + 0.32, 3.5, 0.55, body, 10.5, MUTED, line=1.35)

    card(s, MARGIN, 5.55, 7.55, 0.9, "0A1727", LINE)
    txt(s, MARGIN + 0.35, 5.73, 6.9, 0.55,
        "Deleting takes two taps, so a booking never disappears by accident.",
        11, MUTED, align=PP_ALIGN.CENTER)
    return s


# ---------------------------------------------------------------- slide 11


def slide_learned(prs):
    s = heading_only(prs, "What I learned", "Small details made the biggest difference.",
                     "Be honest here. These are the lessons that would matter to a future project or internship.")

    cards = [
        ("Design for a person in a hurry",
         "Big status colours, one tap to book, no forms in the way."),
        ("Keep one source of truth",
         "The server decides what is free - every phone gets the same answer."),
        ("Safety is a feature",
         "Password to cancel, two-tap delete, warden-only controls."),
        ("Shipping is a skill",
         "GitHub plus Render turned localhost into a link I can share."),
    ]
    for i, (head, body) in enumerate(cards):
        col = i % 2
        row = i // 2
        x = MARGIN + col * 5.85
        y = 2.05 + row * 2.1
        card(s, x, y, 5.55, 1.75, PANEL, LINE)
        txt(s, x + 0.3, y + 0.26, 4.9, 0.45, head, 15, INK, bold=True, font=DISPLAY)
        txt(s, x + 0.3, y + 0.82, 4.95, 0.75, body, 11, MUTED, line=1.4)

    txt(s, MARGIN, 6.5, W - 2 * MARGIN, 0.4,
        "The hardest bug was a booking that cancelled itself - fixed with a two-tap confirmation.",
        10, MUTED2, italic=True)
    return s


# ---------------------------------------------------------------- slide 12


def slide_next(prs):
    s = heading_only(prs, "What's next", "From a college project to a daily tool.",
                     "Finish with a realistic roadmap. Do not promise everything at once.")

    items = [
        ("A real database", "Postgres instead of one JSON file, so accounts and bookings survive any restart."),
        ("Reminders everywhere", "Email or WhatsApp alerts, not only browser notifications."),
        ("More machines", "More floors and hostels, with the same fair queue per machine."),
        ("Warden analytics", "Peak hours, no-shows and usage reports for the hostel office."),
        ("A QR code at the door", "Scan, log in, book - no typing a long address."),
    ]
    for i, (head, body) in enumerate(items):
        y = 1.98 + i * 0.98
        num = shape(s, MSO_SHAPE.ROUNDED_RECTANGLE, MARGIN, y + 0.04, 0.4, 0.4, "10263D", ACCENT, 1.0, 0.2)
        txt(s, MARGIN, y + 0.1, 0.4, 0.28, str(i + 1), 9.5, ACCENT, bold=True, align=PP_ALIGN.CENTER)
        txt(s, MARGIN + 0.65, y, 4.6, 0.35, head, 14, INK, bold=True)
        txt(s, 5.4, y + 0.02, 7.1, 0.6, body, 10.5, MUTED, line=1.3)

    card(s, MARGIN, 6.55, W - 2 * MARGIN, 0.0, BG, BG)
    return s


# ---------------------------------------------------------------- slide 13


def slide_thanks(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    bg = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, prs.slide_height)
    solid(bg, BG)

    glow = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(-2.8), Inches(-3.4), Inches(8.6), Inches(8.6))
    solid(glow, BG2)
    glow2 = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(8.8), Inches(3.4), Inches(6.6), Inches(6.6))
    solid(glow2, "061020")
    bar = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, Inches(0.05))
    solid(bar, ACCENT)

    txt(s, MARGIN, 1.65, 7.4, 0.35, "THANK YOU", 11, ACCENT, bold=True, spacing=3.0)
    txt(s, MARGIN, 2.0, 8.4, 1.0, "Thank you.", 50, INK, bold=True, font=DISPLAY)
    txt(s, MARGIN, 3.15, 8.0, 1.0,
        "Two machines, one fair queue,\nand a link I can put on my resume.",
        17, MUTED, line=1.4)

    card(s, MARGIN, 4.65, 7.6, 1.15, PANEL, LINE)
    txt(s, MARGIN + 0.35, 4.85, 3.0, 0.3, "TRY IT LIVE", 9, MUTED2, bold=True, spacing=1.8)
    txt(s, MARGIN + 0.35, 5.14, 6.9, 0.45, "bit-laundry.onrender.com", 17, ACCENT, bold=True, font=DISPLAY)

    txt(s, MARGIN, 6.2, 7.0, 0.5, "Questions welcome.", 12, MUTED2)

    # decorative porthole
    shape(s, MSO_SHAPE.OVAL, 9.6, 1.9, 2.9, 2.9, "050D17", ACCENT, 2.5)
    shape(s, MSO_SHAPE.OVAL, 10.0, 2.3, 2.1, 2.1, "0A1A2B", "1E3A5F", 1.0)
    c1 = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(10.3), Inches(2.7), Inches(0.72), Inches(0.5))
    solid(c1, ACCENT)
    c1.rotation = -18
    c2 = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(11.05), Inches(3.0), Inches(0.56), Inches(0.42))
    solid(c2, VIOLET)
    c2.rotation = 24
    txt(s, 9.6, 5.05, 2.9, 0.35, "SEE YOU AT THE LAUNDRY", 8, MUTED2, bold=True,
        align=PP_ALIGN.CENTER, spacing=1.2)

    s.notes_slide.notes_text_frame.text = (
        "To close: the site is live, the repo is public, and the rules are simple.\n\n"
        "Thank you for listening - I am happy to take questions about the code, the design, or the next steps."
    )
    return s


def main():
    prs = Presentation()
    prs.slide_width = Inches(W)
    prs.slide_height = Inches(H)

    slide_title(prs)
    slide_problem(prs)
    slide_solution(prs)
    slide_steps(prs)
    slide_rules(prs)
    slide_live(prs)
    slide_access(prs)
    slide_architecture(prs)
    slide_stack(prs)
    slide_warden(prs)
    slide_learned(prs)
    slide_next(prs)
    slide_thanks(prs)

    prs.save(OUT)
    print("saved", OUT, "-", len(prs.slides.__iter__.__self__._sldIdLst), "slides")


if __name__ == "__main__":
    main()
