#!/usr/bin/env python3
"""Makes the ring plates for wide screens.

rings.png is the approved plate: the cross-section of the tree in a tall frame. Its ring
lines run off the top, the left side and the right side of the frame, and they stop at a
white place that holds the form.

- rings-wide.png is rings.png with more trunk on each side. Each line that leaves a side
  of rings.png continues around the outside of that side. The white place for the form stays.
- rings-full.png is a full trunk for a screen that has the form beside the tree. The script
  computes all of it. Each ring is one closed curve around the heart: no line ends, and no
  line joins a different line. The number of the lines, their thickness and the spaces
  between them come from rings.png.
  rings-full-medium.png and rings-full-small.png are smaller copies with thicker lines.
  rings-full.json has the size of the plate, the place of its heart and the places of the
  year labels.

For rings-wide.png, the script draws the new part of each ring as a curve in polar
coordinates around the heart of the tree. Each new curve starts and ends on a line of the
approved plate, with the same position, direction and thickness. The curves are in order
of their radius at each angle, so two rings cannot cross.

The approved plate does not have the same number of line ends above and below on each
side. A real tree has such rings: a "wedging ring" is a ring that is locally absent
because it runs into the next ring. In rings-wide.png each surplus line becomes a wedging
ring. It runs between its two neighbours and joins the outer one at a flat angle.

Use: python3 tools/make-ring-plates.py   (needs numpy, ImageMagick and rsvg-convert)
"""

import json
import struct
import subprocess
import sys
import zlib
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
PLATES = ROOT / "apps/web/src/assets/plates"
SOURCE = PLATES / "rings.png"
TARGET = PLATES / "rings-wide.png"
FULL = PLATES / "rings-full.png"
FULL_MEDIUM = PLATES / "rings-full-medium.png"
FULL_SMALL = PLATES / "rings-full-small.png"
FULL_FACTS = PLATES / "rings-full.json"

SCALE = 1.5  # Pixels of rings.png for one unit of the comp.
HEART = np.array([768 * SCALE, 1055 * SCALE])  # The heart of the tree, in pixels of rings.png.
SIDE = int(608 * SCALE)  # The width that the wide plate adds on each side.
SEAM = 30  # The new curves join the approved plate this number of pixels in from its side.
PROBES = (10, 20, 40, 50)  # More columns, to measure the direction of each line at the seam.
OUT_SIZE = 2752  # The wide plate is 2752 units square, at one pixel for each unit.
HEAVY = 8.0  # A line of this thickness or more, in pixels, is the bark or the heavy ring.
OVERLAP = 14  # Each new curve starts this number of pixels inside the approved plate, which then covers it.


# The full trunk. The lengths are in units of the comp.
TRUNK_SEED = 1900  # A different number gives a different trunk.
TRUNK_STEPS = 1440  # Each line has this number of points around the heart.
BARK_RADIUS = 1135  # The usual distance from the heart to the bark.
PITH_RADIUS = 286  # The usual distance from the heart to the first ring. The crest is inside it.
# The space between each line and the next line, from the heart out. They are the spaces of rings.png
# along one ray from its heart, up and to the right.
TRUNK_GAPS = np.array(
    [32.5, 54.5, 53.5, 40, 46, 33, 57.5, 25, 34.5, 45, 31, 36, 50, 33.5, 49.5, 26.5, 27, 29.5, 30.5, 46, 34.5, 20.5, 57.5]
)
GAP_LIMITS = (31, 48)  # A space of rings.png that is outside these limits gets the nearer limit, for an even trunk.
# The rings of rings.png are from a hand: two lines come near and go apart, and a line changes its
# direction a little every 10 to 20 degrees. These three values give the same character. Each is the
# usual change in the width of a space, as a part of that width.
GAP_SPREAD = 0.10  # A slow change that neighbour rings have together.
OWN_SPREAD = 0.07  # A change that each ring has alone, so that two lines come near and go apart.
KINK_SPREAD = 0.02  # Small changes of direction, as between the strokes of a pen.
LEAST_WHITE = 16  # The white between two lines is never less than this.
HAIRLINE, HEAVY_RING, BARK = 2.8, 7.3, 12.0  # The thickness of the lines of rings.png.
HEAVY_LINE = 13  # The heavy ring is this line, from 0 at the heart.
# The line that each year label is on, and the angle of the label in degrees. Zero is to the right,
# and -90 is up. The last year is on the bark, which is the newest ring. The owner decided that the
# years are in one straight line from the heart, as they are in rings.png. On some screens the last
# year is thus above the top of the screen. The page shows the part of the trunk to the right of the heart, so the labels are there.
YEAR_PLACES = ((1, -54), (6, -54), (14, -54), (23, -54))
MARGIN = 36  # The white space around the trunk in the full plate.

FULL_PROVENANCE = (
    "Ring plate of the full trunk, for a screen that shows the form beside the tree. No image model "
    "drew this plate. tools/make-ring-plates.py computed each ring as one closed curve around the "
    "heart of the tree, so no ring ends and no ring joins a different ring. The number of the "
    "lines, their thickness and the spaces between them come from rings.png, the approved plate."
)

PROVENANCE = (
    "Ring plate for wide screens. No image model drew the parts that this plate adds. "
    "tools/make-ring-plates.py made it from rings.png, the approved plate: each ring line that "
    "leaves the left side or the right side of rings.png continues as a computed curve around "
    "the heart of the tree, with the same position, direction and thickness at the join. "
    "The middle of this plate is rings.png without change."
)


def add_text(png, keyword, text):
    """Adds a text chunk to a PNG file. The other plates record how they were made in the same chunk."""
    data = png.read_bytes()
    body = b"tEXt" + keyword.encode("latin-1") + b"\0" + text.encode("latin-1")
    chunk = struct.pack(">I", len(body) - 4) + body + struct.pack(">I", zlib.crc32(body))
    end = data.rindex(b"IEND") - 4
    png.write_bytes(data[:end] + chunk + data[end:])


def read_plate():
    width, height = map(
        int,
        subprocess.run(
            ["magick", "identify", "-format", "%w %h", str(SOURCE)],
            capture_output=True,
            text=True,
            check=True,
        ).stdout.split(),
    )
    raw = subprocess.run(
        ["magick", str(SOURCE), "-depth", "8", "gray:-"], capture_output=True, check=True
    ).stdout
    return np.frombuffer(raw, dtype=np.uint8).reshape(height, width)


def crossings(column):
    """The middle and the length of each dark run in one column of pixels."""
    dark = np.concatenate(([False], column < 128, [False]))
    edges = np.flatnonzero(dark[1:] != dark[:-1])
    starts, ends = edges[::2], edges[1::2] - 1
    return (starts + ends) / 2, (ends - starts + 1).astype(float)


def polar(points, side):
    """Radius and angle around the heart. The angle is 0 at the side, negative above the heart."""
    delta = points - HEART
    return np.hypot(delta[:, 0], delta[:, 1]), np.arctan2(delta[:, 1], side * delta[:, 0])


def seam_lines(plate, side):
    """Each line that crosses the seam on one side (-1 is left, 1 is right)."""
    width = plate.shape[1]
    column = lambda inset: inset if side < 0 else width - 1 - inset
    y_seam, run = crossings(plate[:, column(SEAM)])
    # A column is of use only if it crosses the same lines as the seam.
    columns = [(column(SEAM), y_seam)]
    for inset in PROBES:
        y_probe, _ = crossings(plate[:, column(inset)])
        if len(y_probe) == len(y_seam):
            columns.append((column(inset), y_probe))
    if len(columns) < 3:
        sys.exit("Too few columns near the seam cross the same lines as the seam.")
    xs = np.array([x for x, _ in columns], dtype=float)
    ys = np.array([y for _, y in columns])
    # A straight line through the points of each line gives its direction: y changes by `dy_dx`.
    dy_dx = np.polyfit(xs, ys, 1)[0]
    at_seam = np.column_stack((np.full(len(y_seam), float(column(SEAM))), y_seam))
    step = -20.0 * side  # A second point on each line, 20 pixels in from the seam.
    inside = at_seam + np.column_stack((np.full(len(y_seam), step), dy_dx * step))
    radius, angle = polar(at_seam, side)
    radius_in, angle_in = polar(inside, side)
    # How the radius changes with the angle.
    slope = (radius - radius_in) / (angle - angle_in)
    # A slanted line makes a long run in the column. This gives the true thickness.
    thickness = run / np.hypot(1.0, dy_dx)
    # The plate has three weights of line: the bark, one heavy ring, and thin rings.
    # A thin ring that crosses the seam at a flat angle measures too thick, so it gets the usual weight.
    thin = np.median(thickness)
    thickness = np.where((thickness > 1.5 * thin) & (thickness < HEAVY), thin, thickness)
    # From the top of the seam to the bottom, a ring first leaves the plate and later comes back.
    # A line that leaves goes down as it goes out. A line that comes back goes down as it goes in.
    leaves = dy_dx * side > 0
    lines = [
        {"radius": r, "angle": a, "slope": s, "thickness": t, "y": y, "leaves": bool(out)}
        for r, a, s, t, y, out in zip(radius, angle, slope, thickness, y_seam, leaves)
    ]
    # The outermost ring is first in each list: it leaves highest and comes back lowest.
    above = sorted((l for l in lines if l["leaves"]), key=lambda l: l["y"])
    below = sorted((l for l in lines if not l["leaves"]), key=lambda l: -l["y"])
    if above[-1]["y"] > below[-1]["y"]:
        sys.exit("A line comes back into the plate above a line that leaves it.")
    return above, below


def pair_up(above, below):
    """Pairs the lines that leave the plate with the lines that come back. The order stays: outermost first."""
    many, few = (above, below) if len(above) >= len(below) else (below, above)
    # The outermost lines are the bark and the innermost lines are one small ring, so they pair.
    # Between them, each line of the short list takes the line of the long list at the same rank.
    picks = np.round(np.linspace(0, len(many) - 1, len(few))).astype(int)
    pairs, surplus = [], []
    for index, line in enumerate(many):
        hits = np.flatnonzero(picks == index)
        if len(hits) > 0:
            partner = few[hits[0]]
            pairs.append((line, partner) if many is above else (partner, line))
        else:
            surplus.append((line, len(pairs) - 1))  # It wedges into the last paired ring outside it.
    return pairs, surplus, many is above


def hermite(t, start, start_slope, end, end_slope):
    return (
        (2 * t**3 - 3 * t**2 + 1) * start
        + (t**3 - 2 * t**2 + t) * start_slope
        + (-2 * t**3 + 3 * t**2) * end
        + (t**3 - t**2) * end_slope
    )


def ring_curve(top, bottom, rank, count):
    """The new part of one ring: angles, radii and thickness from the top line to the bottom line."""
    angles = np.linspace(top["angle"], bottom["angle"], 400)
    span = bottom["angle"] - top["angle"]
    t = (angles - top["angle"]) / span
    radius = hermite(t, top["radius"], top["slope"] * span, bottom["radius"], bottom["slope"] * span)
    # A slow wave, as a hand makes. Near rings have almost the same wave, so they stay apart.
    depth = rank / max(count - 1, 1)
    wave = 7 * np.sin(angles * 5.0 + depth * 1.3) + 4 * np.sin(angles * 9.0 - depth * 2.1 + 1.0)
    radius = radius + wave * np.sin(np.pi * t) ** 2 * (0.35 + 0.65 * (1 - depth))
    thickness = np.full(len(angles), min(top["thickness"], bottom["thickness"]))
    return angles, radius, thickness


def wedging_ring(line, outer, inner, direction, share):
    """A surplus line. It runs between the ring outside it and the ring inside it, then joins the outer ring.

    `direction` is 1 if the line goes to larger angles. `share` is the part of the gap that
    the line crosses before it joins, so that two wedging rings do not join in the same place.
    The line keeps its weight to the end, as the lines of the approved plate do.
    """
    outer_angles, outer_radius, _ = outer
    far = outer_angles[-1] if direction > 0 else outer_angles[0]
    join = line["angle"] + direction * abs(far - line["angle"]) * share
    angles = np.linspace(line["angle"], join, 240)
    travel = np.abs(angles - line["angle"])
    outside = np.interp(angles, outer_angles, outer_radius)
    if inner is None:
        inside = outside - 2 * (outside[0] - line["radius"])
    else:
        inside = np.interp(angles, inner[0], inner[1])
    # The place of the line between its two neighbours: 0 is the inner ring, 1 is the outer ring.
    start = (line["radius"] - inside[0]) / (outside[0] - inside[0])
    if not 0 < start < 1:
        sys.exit("A surplus line is not between its two neighbours at the seam.")
    # The line meets its neighbour at a small angle, as the lines that join in the approved plate do.
    late = np.clip((travel / travel[-1] - 0.4) / 0.6, 0, 1)
    place = start + (1 - start) * (2 * late**2 - late**3)
    radius = inside + place * (outside - inside)
    # At the seam the line has its own direction. It takes the direction of its neighbours in a short distance.
    miss = line["slope"] - (radius[1] - radius[0]) / (angles[1] - angles[0])
    settle = np.clip(travel / min(0.2, travel[-1] / 3), 0, 1)
    radius = radius + miss * (angles - line["angle"]) * (1 - settle) ** 2
    return angles, radius, np.full(len(angles), line["thickness"])


def shares(count):
    """Where each of `count` wedging rings joins its neighbour, as a part of the gap."""
    return [0.3 + 0.5 * (index + 0.5) / count for index in range(count)]


def outline(angles, radius, thickness, side, lead_in=True, lead_out=True):
    """The polygon of one stroke, in pixels of the wide plate at the scale of rings.png."""
    x = HEART[0] + SIDE + side * radius * np.cos(angles)
    y = HEART[1] + radius * np.sin(angles)
    # A straight piece at each end goes under the approved plate, so the join has no gap.
    if lead_in:
        step = np.array([x[0] - x[1], y[0] - y[1]])
        step *= OVERLAP / np.hypot(*step)
        x, y = np.insert(x, 0, x[0] + step[0]), np.insert(y, 0, y[0] + step[1])
        thickness = np.insert(thickness, 0, thickness[0])
    if lead_out:
        step = np.array([x[-1] - x[-2], y[-1] - y[-2]])
        step *= OVERLAP / np.hypot(*step)
        x, y = np.append(x, x[-1] + step[0]), np.append(y, y[-1] + step[1])
        thickness = np.append(thickness, thickness[-1])
    tangent = np.gradient(np.column_stack((x, y)), axis=0)
    tangent /= np.hypot(tangent[:, 0], tangent[:, 1])[:, None]
    normal = np.column_stack((-tangent[:, 1], tangent[:, 0])) * (thickness / 2)[:, None]
    points = np.concatenate((np.column_stack((x, y)) + normal, (np.column_stack((x, y)) - normal)[::-1]))
    return " ".join(f"{px:.1f},{py:.1f}" for px, py in points)


def trunk_lines():
    """The lines of the full trunk: the angles, then the radius and the thickness of each line at each angle.

    Each line is a closed curve around the heart, so no line ends and no line joins a different line.
    The first line is the ring around the heart. The last line is the bark.
    """
    rng = np.random.default_rng(TRUNK_SEED)
    theta = np.linspace(0, 2 * np.pi, TRUNK_STEPS, endpoint=False)

    def wave(orders, power):
        """A smooth wave around the trunk, with a standard deviation of 1."""
        total = sum(rng.normal() / m**power * np.cos(m * theta + rng.uniform(0, 2 * np.pi)) for m in orders)
        return total / np.std(total)

    def strokes():
        """A line of short straight pieces with round joins, with a standard deviation of 1."""
        count = rng.integers(14, 22)
        joins = np.sort(rng.uniform(0, 2 * np.pi, count))
        levels = rng.normal(size=count)
        line = np.interp(theta, np.concatenate((joins - 2 * np.pi, joins, joins + 2 * np.pi)), np.tile(levels, 3))
        window = np.hanning(25)  # Each join is round along 6 degrees.
        line = np.convolve(np.concatenate((line[-30:], line, line[:30])), window / window.sum(), mode="same")[30:-30]
        return (line - line.mean()) / line.std()

    # The trunk is higher above the heart than below it, as the trunk of the approved plate is.
    bark = BARK_RADIUS * (1 - 0.06 * np.sin(theta) + 0.02 * wave(range(2, 9), 0.9))
    pith = PITH_RADIUS * (1 + 0.02 * wave(range(2, 6), 0.9))
    ring = np.arange(len(TRUNK_GAPS))[:, None]
    together = 0
    for order in (1, 2, 2, 3, 3, 4, 5, 6, 8):
        drift = rng.uniform(-0.5, 0.5)
        together = together + rng.normal() / order**0.7 * np.cos(order * theta[None, :] + drift * ring + rng.uniform(0, 2 * np.pi))
    alone = np.array([wave(range(3, 11), 0.6) for _ in TRUNK_GAPS])
    kinks = np.array([strokes() for _ in TRUNK_GAPS])
    change = GAP_SPREAD * together / together.std() + OWN_SPREAD * alone + KINK_SPREAD * kinks
    widths = np.clip(TRUNK_GAPS, *GAP_LIMITS)[:, None] * np.exp(change)
    # A width is always more than zero. Thus each line is outside the line before it at each angle.
    share = np.cumsum(widths, axis=0) / widths.sum(axis=0)
    radius = np.vstack([pith, pith + (bark - pith) * share])
    # Each line has one thickness along its full length, as the lines of the approved plate have.
    weight = np.full(len(radius), HAIRLINE)
    weight[HEAVY_LINE] = HEAVY_RING
    weight[-1] = BARK
    thickness = np.repeat(weight[:, None], TRUNK_STEPS, axis=1)
    white = np.diff(radius, axis=0) - (thickness[1:] + thickness[:-1]) / 2
    if white.min() < LEAST_WHITE:
        sys.exit(f"Two lines of the trunk are too near: {white.min():.1f} units. Change TRUNK_SEED or GAP_SPREAD.")
    print(f"trunk: {len(radius)} closed lines, the white between two lines is {white.min():.0f} to {white.max():.0f} units")
    return theta, radius, thickness


def closed_line(theta, radius, thickness, x0, y0):
    """The SVG path of one closed line: its outer edge and its inner edge."""
    x, y = x0 + radius * np.cos(theta), y0 + radius * np.sin(theta)
    along_x, along_y = np.roll(x, -1) - np.roll(x, 1), np.roll(y, -1) - np.roll(y, 1)
    length = np.hypot(along_x, along_y)
    out_x, out_y = -along_y / length, along_x / length
    edges = []
    for side in (1, -1):
        edge_x, edge_y = x + side * out_x * thickness / 2, y + side * out_y * thickness / 2
        edges.append("M" + " L".join(f"{px:.2f},{py:.2f}" for px, py in zip(edge_x, edge_y)) + " Z")
    return "".join(edges)


def make_full():
    """Makes the plates of the full trunk, and the facts that the page needs about them."""
    theta, radius, thickness = trunk_lines()
    # A square around the trunk, with the heart in the middle of its width. All lengths are in units of the comp.
    x, y = radius[-1] * np.cos(theta), radius[-1] * np.sin(theta)
    up, down = -y.min(), y.max()
    height = up + down + 2 * MARGIN
    size = int(np.ceil(max(2 * (np.abs(x).max() + MARGIN), height)))
    heart_x, heart_y = size / 2, MARGIN + up + (size - height) / 2

    # A small picture of the trunk has thicker lines, so that a thin ring stays black and does not go grey.
    for target, width, more in ((FULL, 2400, 0.0), (FULL_MEDIUM, 1200, 2.0), (FULL_SMALL, 640, 4.0)):
        paths = "".join(
            f'<path d="{closed_line(theta, r, t + more, heart_x, heart_y)}"/>' for r, t in zip(radius, thickness)
        )
        svg = target.with_suffix(".tmp.svg")
        svg.write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}">'
            f'<rect width="100%" height="100%" fill="#fff"/><g fill="#000" fill-rule="evenodd">{paths}</g></svg>'
        )
        drawn = target.with_suffix(".tmp.png")
        subprocess.run(["rsvg-convert", "-w", str(width), str(svg), "-o", str(drawn)], check=True)
        subprocess.run(
            [
                "magick", str(drawn),
                "-colorspace", "Gray", "-depth", "4",
                "-define", "png:color-type=0", "-define", "png:bit-depth=4",
                "-define", "png:compression-level=9", "-strip",
                str(target),
            ],
            check=True,
        )
        svg.unlink()
        drawn.unlink()
        note = "" if more == 0 else f" This copy is {width} pixels wide, and its lines are thicker for a small trunk."
        add_text(target, "impeccable:prompt", FULL_PROVENANCE + note)

    # Each year has its place on one line. `turn` is the direction of the line there.
    years = []
    for line, degrees in YEAR_PLACES:
        at = int(round(np.radians(degrees % 360) / (2 * np.pi) * TRUNK_STEPS)) % TRUNK_STEPS
        r = radius[line]
        # The direction is the usual direction of the line along 12 degrees, so a small bend does not turn the label.
        slope = (r[(at + 24) % TRUNK_STEPS] - r[at - 24]) / (theta[48] - theta[0])
        along = np.array([slope * np.cos(theta[at]) - r[at] * np.sin(theta[at]), slope * np.sin(theta[at]) + r[at] * np.cos(theta[at])])
        years.append(
            {
                "x": round(heart_x + r[at] * np.cos(theta[at])),
                "y": round(heart_y + r[at] * np.sin(theta[at])),
                "turn": round(float(np.degrees(np.arctan2(along[1], along[0])))),
            }
        )
        print(f"year on line {line}: radius {r[at]:.0f}, the line inside it is {r[at] - radius[line - 1][at]:.0f} units away")
    # The page needs these facts about the plate, in units of the comp.
    # `reach` is the largest distance from the heart to the outside of the bark. The growth of the rings stops there.
    reach = int(np.ceil((radius[-1] + thickness[-1] / 2).max()))
    facts = {"size": size, "heartX": round(heart_x), "heartY": round(heart_y), "reach": reach, "years": years}
    FULL_FACTS.write_text(json.dumps(facts, indent=2) + "\n")
    print(f"Wrote {FULL.relative_to(ROOT)}, two smaller copies and {FULL_FACTS.relative_to(ROOT)}: {facts}")


def main():
    plate = read_plate()
    height, width = plate.shape
    polygons = []
    for side in (-1, 1):
        above, below = seam_lines(plate, side)
        pairs, surplus, from_above = pair_up(above, below)
        curves = [ring_curve(top, bottom, rank, len(pairs)) for rank, (top, bottom) in enumerate(pairs)]
        # Two rings must not cross: at each angle that they share, an outer ring has the larger radius.
        for outer, inner in zip(curves, curves[1:]):
            probe = np.linspace(max(outer[0][0], inner[0][0]), min(outer[0][-1], inner[0][-1]), 200)
            gap = np.interp(probe, outer[0], outer[1]) - np.interp(probe, inner[0], inner[1])
            if np.min(gap) <= (np.max(outer[2]) + np.max(inner[2])) / 2:
                sys.exit("Two rings touch or cross. Change the wave in ring_curve.")
        name = "left" if side < 0 else "right"
        print(f"{name}: {len(above)} lines leave the plate, {len(below)} come back, "
              f"{len(pairs)} rings, {len(surplus)} wedging rings")
        for curve in curves:
            polygons.append(outline(*curve, side))
        for (line, outer_index), share in zip(surplus, shares(len(surplus))):
            inner = curves[outer_index + 1] if outer_index + 1 < len(curves) else None
            wedge = wedging_ring(line, curves[outer_index], inner, 1 if from_above else -1, share)
            polygons.append(outline(*wedge, side, lead_out=False))

    canvas = width + 2 * SIDE
    if canvas != height:
        sys.exit(f"The wide plate must be square, but it is {canvas} by {height}.")
    svg = Path(TARGET.with_suffix(".tmp.svg"))
    shapes = "\n".join(f'<polygon points="{points}"/>' for points in polygons)
    svg.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{canvas}" height="{height}">'
        f'<rect width="100%" height="100%" fill="#fff"/><g fill="#000">{shapes}</g></svg>'
    )
    drawn = TARGET.with_suffix(".tmp.png")
    subprocess.run(["rsvg-convert", str(svg), "-o", str(drawn)], check=True)
    # The approved plate goes on top, without the strips outside the seam.
    crop = f"{width - 2 * SEAM}x{height}+{SEAM}+0"
    subprocess.run(
        [
            "magick", str(drawn),
            "(", str(SOURCE), "-crop", crop, "+repage", ")",
            "-geometry", f"+{SIDE + SEAM}+0", "-composite",
            "-filter", "Lanczos", "-resize", f"{OUT_SIZE}x{OUT_SIZE}",
            "-colorspace", "Gray", "-depth", "4",
            "-define", "png:color-type=0", "-define", "png:bit-depth=4",
            "-define", "png:compression-level=9", "-strip",
            str(TARGET),
        ],
        check=True,
    )
    add_text(TARGET, "impeccable:prompt", PROVENANCE)
    print(f"Wrote {TARGET.relative_to(ROOT)}")

    svg.unlink()
    drawn.unlink()
    make_full()

if __name__ == "__main__":
    main()
