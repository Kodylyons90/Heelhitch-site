"""Build one HeelHitch from the v3C parametric model.

Only collar gap and collar diameter change. Wall and spring-finger thicknesses stay
at the design values. Text or a logo is cut into the flat plate face.
"""
import json
import math
import os
import re
import sys

import cadquery as cq
import numpy as np
from PIL import Image
from shapely.geometry import box
from shapely.ops import unary_union

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_v3C as model

FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
ENGRAVE_DEPTH = 0.6
MIN_WALL = 2.0
MAX_STRAIN = 0.03
WALL_KEYS = ("T", "SAD_T", "LEG_T", "BR_T", "LEAF_T", "SHELF_T", "END_T", "PAD_T", "FIN", "CAP_T")
TEXT_OK = re.compile(r"^[A-Za-z0-9 .'-]{1,16}$")


def fail(out_dir, issues, code=2):
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "result.json"), "w") as handle:
        json.dump({"ok": False, "issues": issues}, handle)
    sys.exit(code)


def sag(radius, x):
    return radius - math.sqrt(max(radius * radius - x * x, 0.0))


def strain_for(params, diameter, thickness):
    radius = params["COLLAR_D"] / 2
    half = params["CW"] / 2
    if diameter / 2 <= half + 1:
        return None, "The collar diameter is too small for this clip width."
    rest = params["COLLAR"] - params["LEG_PRE"] - params["RID_R"]
    samples = [half * i / 55 for i in range(56)]
    diffs = [sag(diameter / 2, x) - sag(radius, x) for x in samples]
    mismatch = max(diffs) - min(diffs)
    delta = (thickness - rest) + mismatch
    eps_leg, eps_br, _force, _width = model.spring(params, max(delta, 0.0))
    return max(eps_leg, eps_br), None


def logo_cut(path, depth):
    image = Image.open(path).convert("L")
    image.thumbnail((48, 48))
    pixels = np.asarray(image)
    mask = pixels < 150
    if int(mask.sum()) < 12:
        raise ValueError("logo")
    height, width = mask.shape
    scale = 24.0 / max(width, height)
    shapes = []
    # Row runs keep holes in a logo. A filled outline would engrave the hole shut.
    for y in range(height):
        x = 0
        while x < width:
            if not mask[y, x]:
                x += 1
                continue
            x2 = x + 1
            while x2 < width and mask[y, x2]:
                x2 += 1
            x0 = (x - width / 2) * scale
            x1 = (x2 - width / 2) * scale
            z_top = ((height - 1 - y) - height / 2) * scale + 30.0 + scale / 2
            shapes.append(box(x0, z_top - scale, x1, z_top))
            x = x2
    shape = unary_union(shapes).simplify(0.15)
    geoms = [shape] if shape.geom_type == "Polygon" else list(getattr(shape, "geoms", []))
    solids = []
    for geom in geoms:
        if geom.is_empty or geom.area < 0.4:
            continue
        rings = [geom.exterior, *geom.interiors]
        piece = None
        for index, ring in enumerate(rings):
            pts = [(x, z) for x, z in list(ring.coords)[:-1]]
            if len(pts) < 3:
                continue
            # Plate shoe-side face is Y = T. Cut inward, leaving at least 2 mm of plate.
            cutter = cq.Workplane("XZ").workplane(offset=-model.P["T"]).polyline(pts).close().extrude(depth)
            if index == 0:
                piece = cutter
            elif piece is not None:
                piece = piece.cut(cutter)
        if piece is not None:
            solids.append(piece)
    if not solids:
        raise ValueError("logo")
    cut = solids[0]
    for extra in solids[1:]:
        cut = cut.union(extra)
    return cut


def engrave_text(body, text, depth):
    if not os.path.exists(FONT):
        raise ValueError("font")
    label = (
        cq.Workplane("XZ")
        .workplane(offset=-model.P["T"])
        .center(0, 22)
        .text(text, 6.0, depth, fontPath=FONT, halign="center", valign="center")
    )
    return body.cut(label)


def main():
    if len(sys.argv) != 3:
        print("usage: build_request.py request.json out_dir", file=sys.stderr)
        sys.exit(1)
    request_path, out_dir = sys.argv[1], sys.argv[2]
    with open(request_path) as handle:
        request = json.load(handle)
    os.makedirs(out_dir, exist_ok=True)

    diameter = float(request["collarDiameterMm"])
    thickness = float(request["collarThicknessMm"])
    text = (request.get("engravingText") or "").strip()
    logo_path = request.get("logoPath") or ""
    issues = []
    if not (200 <= diameter <= 280):
        issues.append("Collar diameter must be between 200 and 280 mm.")
    if not (9.5 <= thickness <= 16):
        issues.append("Collar thickness must be between 9.5 and 16 mm.")
    if text and not TEXT_OK.match(text):
        issues.append("Engraving text must be 1 to 16 letters, numbers, spaces, periods, apostrophes, or hyphens.")
    if issues:
        fail(out_dir, issues)

    params = dict(model.P)
    for key in WALL_KEYS:
        if float(params[key]) < MIN_WALL - 1e-6:
            issues.append(f"Design wall {key} is under {MIN_WALL:.0f} mm. No file was generated.")
    if params["T"] - ENGRAVE_DEPTH < MIN_WALL - 1e-6:
        issues.append("Engraving depth would leave the plate wall under 2 mm.")
    params["COLLAR"] = thickness
    params["COLLAR_D"] = diameter
    # Keep finger and wall thickness at the design values. Do not scale the mesh.
    strain, strain_error = strain_for(params, diameter, thickness)
    if strain_error:
        issues.append(strain_error)
    elif strain is None or strain > MAX_STRAIN:
        issues.append(
            f"Finger strain would be {strain * 100:.2f}%, over the 3% limit. No file was generated."
            if strain is not None
            else "Finger strain could not be checked."
        )
    if issues:
        fail(out_dir, issues)

    body = model.build_body(params)
    if text:
        try:
            body = engrave_text(body, text, ENGRAVE_DEPTH)
        except Exception:
            fail(out_dir, ["The engraving text could not be cut into the plate."])
    if logo_path:
        try:
            body = body.cut(logo_cut(logo_path, ENGRAVE_DEPTH))
        except Exception:
            fail(out_dir, ["The logo could not be vectorized onto the plate."])

    solids = body.solids().vals()
    if len(solids) != 1:
        fail(out_dir, ["The build did not produce one HeelHitch solid. No file was kept."])

    stl_path = os.path.join(out_dir, "heelhitch_custom.stl")
    step_path = os.path.join(out_dir, "heelhitch_custom.step")
    cq.exporters.export(body, stl_path, tolerance=0.02, angularTolerance=0.15)
    cq.exporters.export(body, step_path)
    with open(os.path.join(out_dir, "result.json"), "w") as handle:
        json.dump(
            {
                "ok": True,
                "strain": strain,
                "engraveDepthMm": ENGRAVE_DEPTH if (text or logo_path) else 0,
                "collarDiameterMm": diameter,
                "collarThicknessMm": thickness,
                "stl": stl_path,
                "step": step_path,
            },
            handle,
        )


if __name__ == "__main__":
    main()
