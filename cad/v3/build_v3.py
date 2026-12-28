"""HeelHitch v3: golf shoe caddy (parametric, CadQuery).
  BODY: MJF PA12, one piece. Two heel hooks, each with an integral flexure TONGUE CLAMP
        (a hairpin spring jaw over the paddle top that pinches the shoe tongue against the paddle face,
        with rounded grip ridges and a flared thumb tab). On the bag side: one full-width slot captures the clip,
        with 3 molded cantilever snap fingers that latch into windows in the steel.
  CLIP: ONE full-width 304 stainless J (default 0.048" / 1.219 mm, SendCutSend), hooks over the bag collar.
Units mm.  X = width, Y = out from bag (+) / into bag (-), Z = up.  Plate bag-side face at Y = 0.
Run:  python build_v3.py   -> writes STL/STEP/DXF next to this file.
"""
import math, os, json
import numpy as np
import cadquery as cq
from shapely.geometry import LineString, Polygon as SPoly
from shapely.ops import unary_union

OUT = os.path.dirname(os.path.abspath(__file__))
P = dict(
    # plate
    W=130.0, H=95.0, T=3.0, RC=8.0, RIB=6.0, RIB_W=2.5,
    # heel hooks
    HOOK_X=32.0, HOOK_W=26.0, REACH=40.0, PAD_T=4.0, PAD_Z0=18.0, PAD_TOP=55.0, PAD_R=4.0,
    SHELF_Z0=24.0, SHELF_T=3.0, FIN=3.0,
    # tongue clamp (flexure jaw)
    JAW_W=18.0, JAW_T=1.6, JAW_GAP=2.4, JAW_END=28.5, TAB_DY=4.0, TAB_DZ=6.5,
    RIDGE_R=0.6, RIDGE_PITCH=4.0, RIDGE_Z0=32.0, RIDGE_N=5,
    # clip slot on bag side
    SLOT_CLR=0.15, WALL_B=2.0, END_W=2.5, FLOOR_Z0=50.0, FLOOR_T=3.0,
    FINGER_X=(-38.0, 0.0, 38.0), FINGER_W=10.0, FINGER_Z0=56.0, FINGER_Z1=78.0, FINGER_SLOT=1.5,
    HOOK_DEPTH=0.9, HOOK_Z0=70.5, HOOK_LAND=1.8, HOOK_RAMP_TOP=75.0, HOOK_WX=8.0,
    # steel clip
    ST=0.048 * 25.4, CLIP_W=110.0, COLLAR=12.7, BRIDGE_CLR=2.5, LEG_Z=80.0, PINCH=1.5, PINCH_Z=66.0,
    FLARE=2.0, FLARE_Z=58.0, TANG_CLR_Z=0.3,
    WIN_W=10.0, WIN_Z0=70.0, WIN_Z1=75.5,
    # SendCutSend 304 bending spec (Ri 0.080", K 0.36). Applies to 0.030" and 0.048"
    RI=0.080 * 25.4, K=0.36, CORNER_CH=1.0,
)

def derived(p):
    d = dict(p)
    d['SLOT'] = p['ST'] + 2 * p['SLOT_CLR']                  # slot depth, Y 0 .. -SLOT
    d['YB'] = -(d['SLOT'] + p['WALL_B'])                     # collar contact face (outer face of back wall)
    d['SLOT_HW'] = p['CLIP_W'] / 2 + 0.5                     # slot half-width (0.5 side clearance)
    d['PAD_Y0'] = p['T'] + p['REACH'] - p['PAD_T']           # paddle inner face
    d['PAD_Y1'] = p['T'] + p['REACH']                        # paddle outer face (hook projection from plate face = REACH)
    return d

# ---------- helpers ----------
def yz_prism(poly, x0, x1):
    return cq.Workplane('YZ', origin=(x0, 0, 0)).polyline(list(poly)).close().extrude(x1 - x0)
def yz_shape(shp, x0, x1):
    pts = list(shp.exterior.coords)[:-1]
    return yz_prism(pts, x0, x1)
def box(x0, x1, y0, y1, z0, z1):
    return cq.Workplane('XY').box(x1 - x0, y1 - y0, z1 - z0, centered=False).translate((x0, y0, z0))
def xz_rrect(x0, x1, z0, z1, r, y0, y1):
    w = cq.Workplane('XZ', origin=(0, y1, 0)).center((x0 + x1) / 2, (z0 + z1) / 2).rect(x1 - x0, z1 - z0).extrude(y1 - y0)
    return w.edges('|Y').fillet(r)

def build_plate_and_slot(p):
    """Shared by v3 / v3A / v3B: plate, perimeter ribs, bag-side full-width clip slot with 3 snap fingers."""
    d = derived(p); T = p['T']
    body = xz_rrect(-p['W'] / 2, p['W'] / 2, 0, p['H'], p['RC'], 0, T)
    rw = p['RIB_W']; ry1 = T + p['RIB']; xi = p['W'] / 2 - p['RC']
    for b in [box(-xi, xi, T - .5, ry1, p['H'] - rw, p['H']), box(-xi, xi, T - .5, ry1, 0, rw),
              box(-p['W'] / 2, -p['W'] / 2 + rw, T - .5, ry1, p['RC'], p['H'] - p['RC']),
              box(p['W'] / 2 - rw, p['W'] / 2, T - .5, ry1, p['RC'], p['H'] - p['RC'])]:
        body = body.union(b)
    yb, sl, hwS = d['YB'], d['SLOT'], d['SLOT_HW']; xo = hwS + p['END_W']
    back = box(-xo, xo, yb, 0.3, p['FLOOR_Z0'], p['FLOOR_Z0'] + p['FLOOR_T'])
    back = back.union(box(-xo, xo, yb, -sl, p['FLOOR_Z0'], p['H']))
    for s in (-1, 1):
        back = back.union(box(*sorted((s * hwS, s * xo)), yb, 0.3, p['FLOOR_Z0'], p['H']))
    back = back.intersect(xz_rrect(-p['W'] / 2, p['W'] / 2, 0, p['H'], p['RC'], yb - 1, 1))
    for fx in p['FINGER_X']:
        fs = p['FINGER_SLOT']; fw = p['FINGER_W'] / 2
        back = back.cut(box(fx - fw - fs, fx + fw + fs, yb - 1, -sl + 0.001, p['FINGER_Z0'], p['FINGER_Z1'] + fs))
        back = back.union(box(fx - fw, fx + fw, yb, -sl, p['FINGER_Z0'] - 1.0, p['FINGER_Z1']))
        hk = [(-sl, p['HOOK_Z0']), (-sl + p['HOOK_DEPTH'], p['HOOK_Z0']), (-sl + p['HOOK_DEPTH'], p['HOOK_Z0'] + p['HOOK_LAND']), (-sl, p['HOOK_RAMP_TOP'])]
        back = back.union(yz_prism(hk, fx - p['HOOK_WX'] / 2, fx + p['HOOK_WX'] / 2))
    return body.union(back)

def build_hooks_v3(p, body):
    d = derived(p); T = p['T']; py0, py1 = d['PAD_Y0'], d['PAD_Y1']
    for s in (-1, 1):
        cx = s * p['HOOK_X']; hw = p['HOOK_W'] / 2
        body = body.union(box(cx - hw, cx + hw, T - .5, py0 + .5, p['SHELF_Z0'], p['SHELF_Z0'] + p['SHELF_T']))
        body = body.union(xz_rrect(cx - hw, cx + hw, p['PAD_Z0'], p['PAD_TOP'], p['PAD_R'], py0, py1))
        for fx in (cx - hw, cx - p['FIN'] / 2, cx + hw - p['FIN']):
            body = body.union(yz_prism([(T - .5, 0), (py0 + .5, 16), (py0 + .5, p['SHELF_Z0'] + .5), (T - .5, p['SHELF_Z0'] + .5)], fx, fx + p['FIN']))
        body = body.union(yz_shape(clamp_profile(p), cx - p['JAW_W'] / 2, cx + p['JAW_W'] / 2))
        for i in range(p['RIDGE_N']):
            z = p['RIDGE_Z0'] + i * p['RIDGE_PITCH']
            rid = cq.Workplane('YZ', origin=(cx - p['JAW_W'] / 2, 0, 0)).center(py1, z).circle(p['RIDGE_R']).extrude(p['JAW_W'])
            body = body.union(rid)
    return body

def build_body(p):
    return build_hooks_v3(p, build_plate_and_slot(p))

def clamp_profile(p):
    """YZ profile of the hairpin flexure jaw: arch over the paddle top plus a jaw hanging down the outer face,
    with a lead-in flare/thumb tab and grip ridges on the jaw's inner face."""
    d = derived(p); py1 = d['PAD_Y1']; g = p['JAW_GAP']; t = p['JAW_T']
    ri = g / 2; yc = py1 + ri; ro = ri + t
    zt = p['PAD_TOP']
    arch = SPoly([(yc + ro * math.cos(a), zt + ro * math.sin(a)) for a in np.linspace(0, math.pi, 64)] +
                 [(yc + ri * math.cos(a), zt + ri * math.sin(a)) for a in np.linspace(math.pi, 0, 64)])
    leg_in = SPoly([(py1 - 2.2, zt - 1.0), (py1, zt - 1.0), (py1, zt + 0.01), (py1 - 2.2, zt + 0.01)])  # arch foot into paddle
    yj = py1 + g + t / 2
    jaw = LineString([(yj, zt), (yj, p['JAW_END']), (yj + p['TAB_DY'], p['JAW_END'] - p['TAB_DZ'])]).buffer(t / 2, cap_style=2, join_style=2, mitre_limit=3)
    tip = SPoly([(yj + p['TAB_DY'] + .3, p['JAW_END'] - p['TAB_DZ'])]).buffer(0) if False else None
    ridges = [SPoly([(py1 + g + p['RIDGE_R'] * math.cos(a), z + p['RIDGE_R'] * math.sin(a)) for a in np.linspace(math.pi / 2, 3 * math.pi / 2, 24)] + [(py1 + g + .3, z - p['RIDGE_R']), (py1 + g + .3, z + p['RIDGE_R'])])
              for z in [p['RIDGE_Z0'] + p['RIDGE_PITCH'] / 2 + i * p['RIDGE_PITCH'] for i in range(p['RIDGE_N'])]]
    shp = unary_union([arch, leg_in, jaw] + ridges).simplify(0.005)
    return shp

# ---------- steel clip ----------
def clip_path(p):
    d = derived(p); t = p['ST']
    yt = -p['SLOT_CLR'] - t / 2
    zb = p['H'] + p['BRIDGE_CLR'] + t / 2
    yl = d['YB'] - p['COLLAR'] - t / 2
    return [(yt, p['FLOOR_Z0'] + p['FLOOR_T'] + p['TANG_CLR_Z']), (yt, zb), (yl, zb), (yl, p['LEG_Z']),
            (yl + p['PINCH'], p['PINCH_Z']), (yl - p['FLARE'], p['FLARE_Z'])]

def fillet_polyline(pts, rc, n=24):
    pts = [np.array(q, float) for q in pts]; out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a = pts[i - 1] - pts[i]; b = pts[i + 1] - pts[i]; a /= np.linalg.norm(a); b /= np.linalg.norm(b)
        th = math.acos(np.clip(a @ b, -1, 1))            # interior angle
        dl = rc / math.tan(th / 2)
        p1 = pts[i] + a * dl; p2 = pts[i] + b * dl
        bis = (a + b); bis /= np.linalg.norm(bis); c = pts[i] + bis * rc / math.sin(th / 2)
        a1 = math.atan2(*(p1 - c)[::-1]); a2 = math.atan2(*(p2 - c)[::-1])
        da = (a2 - a1 + math.pi) % (2 * math.pi) - math.pi
        for k in range(n + 1): out.append(c + rc * np.array([math.cos(a1 + da * k / n), math.sin(a1 + da * k / n)]))
    out.append(pts[-1]); return out

def clip_profile(p):
    t = p['ST']; cl = fillet_polyline(clip_path(p), p['RI'] + t / 2)
    return LineString(cl).buffer(t / 2, cap_style=2, join_style=2, quad_segs=16).simplify(0.002)

def build_clip(p):
    hw = p['CLIP_W'] / 2
    clip = yz_shape(clip_profile(p), -hw, hw)
    t = p['ST']; y0 = -p['SLOT_CLR'] - t - 0.5; y1 = -p['SLOT_CLR'] + 0.5
    for fx in p['FINGER_X']:
        clip = clip.cut(box(fx - p['WIN_W'] / 2, fx + p['WIN_W'] / 2, y0, y1, p['WIN_Z0'], p['WIN_Z1']))
    return clip

def flat_pattern(p):
    """Flat blank from the virtual-sharp centerline path: L = sum(segments) - per-bend (2*setback - bend allowance).
    Setbacks are subtracted using each bend's own angle (this fixes the v2 previous/current bend bug)."""
    t, R, K = p['ST'], p['RI'], p['K']; path = clip_path(p)
    seg = [math.dist(path[i], path[i + 1]) for i in range(len(path) - 1)]
    L = 0.0; prev_sb = 0.0; bends = []
    for i in range(1, len(path) - 1):
        a = np.subtract(path[i], path[i - 1]); b = np.subtract(path[i + 1], path[i])
        th = math.acos(np.clip(a @ b / np.linalg.norm(a) / np.linalg.norm(b), -1, 1))
        sb = math.tan(th / 2) * (R + t / 2); ba = th * (R + K * t)
        L += seg[i - 1] - prev_sb - sb
        turn = a[0] * b[1] - a[1] * b[0]
        bends.append(dict(n=i, x=L + ba / 2, angle=math.degrees(th), dir='UP' if turn > 0 else 'DOWN', zone=(L, L + ba), ba=ba))
        L += ba; prev_sb = sb
    L += seg[-1] - prev_sb
    tang0 = path[0][1]
    wins = [(p['WIN_Z0'] - tang0, p['WIN_Z1'] - tang0, fx - p['WIN_W'] / 2 + p['CLIP_W'] / 2, fx + p['WIN_W'] / 2 + p['CLIP_W'] / 2) for fx in p['FINGER_X']]
    return dict(L=L, W=p['CLIP_W'], bends=bends, windows=wins, seg=seg)

def write_dxf(fn, fp, p, bends=True):
    import ezdxf
    doc = ezdxf.new('R2000'); doc.header['$INSUNITS'] = 4; msp = doc.modelspace()
    doc.layers.add('CUT', color=7)
    if bends: doc.layers.add('BEND', color=1, linetype='DASHED')
    L, W, c = fp['L'], fp['W'], p['CORNER_CH']
    outline = [(c, 0), (L - c, 0), (L, c), (L, W - c), (L - c, W), (c, W), (0, W - c), (0, c)]
    msp.add_lwpolyline(outline, close=True, dxfattribs={'layer': 'CUT'})
    for (x0, x1, y0, y1) in fp['windows']:
        msp.add_lwpolyline([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], close=True, dxfattribs={'layer': 'CUT'})
    if bends:
        for b in fp['bends']:
            msp.add_line((b['x'], 0), (b['x'], W), dxfattribs={'layer': 'BEND'})
    doc.saveas(fn)

def export(p=P, tag='heelhitch_v3'):
    body = build_body(p); clip = build_clip(p)
    for name, obj in [('body', body), ('clip_formed', clip)]:
        cq.exporters.export(obj, f'{OUT}/{tag}_{name}.stl', tolerance=0.01, angularTolerance=0.1)
        cq.exporters.export(obj, f'{OUT}/{tag}_{name}.step')
    asm = cq.Workplane().add(body.val()).add(clip.val())
    cq.exporters.export(cq.Compound.makeCompound([body.val(), clip.val()]), f'{OUT}/{tag}_assembly.stl', tolerance=0.01, angularTolerance=0.1)
    cq.exporters.export(cq.Compound.makeCompound([body.val(), clip.val()]), f'{OUT}/{tag}_assembly.step')
    fp = flat_pattern(p); th = f"{p['ST'] / 25.4:.3f}".lstrip('0').replace('.', '')
    write_dxf(f'{OUT}/{tag}_clip_flat_{p["COLLAR"]}mm_{th}in.dxf', fp, p, True)
    write_dxf(f'{OUT}/{tag}_clip_flat_{p["COLLAR"]}mm_{th}in_CUT_ONLY.dxf', fp, p, False)
    json.dump(dict(params={k: v for k, v in p.items()}, derived={k: v for k, v in derived(p).items() if k not in p},
                   clip_path=clip_path(p), flat=fp), open(f'{OUT}/{tag}_params.json', 'w'), indent=1, default=float)
    return body, clip, fp

if __name__ == '__main__':
    body, clip, fp = export()
    bb = body.val().BoundingBox(); cb = clip.val().BoundingBox()
    print('body bbox', [round(v, 3) for v in (bb.xmin, bb.xmax, bb.ymin, bb.ymax, bb.zmin, bb.zmax)], 'solids', len(body.solids().vals()))
    print('clip bbox', [round(v, 3) for v in (cb.xmin, cb.xmax, cb.ymin, cb.ymax, cb.zmin, cb.zmax)], 'solids', len(clip.solids().vals()))
    print('flat %.3f x %.1f' % (fp['L'], fp['W']))
    for b in fp['bends']: print(' bend %d at %.3f  %.2f deg %s' % (b['n'], b['x'], b['angle'], b['dir']))
