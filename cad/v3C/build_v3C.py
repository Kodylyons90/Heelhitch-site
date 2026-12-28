"""HeelHitch v3C: v3B heel-hang body with an INTEGRAL, CURVED, SEGMENTED NYLON J-CLIP (replaces the flat 304 SS clip).
- Heel hooks, keeper leaves and the 96 mm spacing are the same as v3B (imported from ../v3B/build_v3B.py).
- The bag-side collar jaw ("saddle") and the J clip are curved in plan to a nominal collar Ø COLLAR_D. Arc centre is
  inside the bag; jaw face at Y = JAW_Y on the centreline.
- The J's bridge + inner leg are split into NF fingers by radial slots with round ends. Each finger is an independent
  spring that preloads its own patch of collar, so the clip conforms to collars that are more or less curved than nominal.
- Rounded grip ridges sit on the inner face of each finger leg, and a curved lower stand-off foot rests on the bag wall.
- One piece (MJF PA11 prototype). Units mm. X width, Y out from bag (+), Z up; plate bag-side face at Y = 0.
"""
import sys, os, math, json
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent.parent / 'v3')); sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent.parent / 'v3B'))
import numpy as np, cadquery as cq
from shapely.geometry import LineString, Polygon as SPoly, Point, box as sbox
from shapely.ops import unary_union
import build_v3 as base
import build_v3B as vB

OUT = os.path.dirname(os.path.abspath(__file__))
P = dict(vB.P)
for k in ['SLOT_CLR', 'WALL_B', 'END_W', 'FLOOR_Z0', 'FLOOR_T', 'FINGER_X', 'FINGER_W', 'FINGER_Z0', 'FINGER_Z1', 'FINGER_SLOT',
          'HOOK_DEPTH', 'HOOK_Z0', 'HOOK_LAND', 'HOOK_RAMP_TOP', 'HOOK_WX', 'ST', 'CLIP_W', 'BRIDGE_CLR', 'LEG_Z', 'PINCH', 'PINCH_Z',
          'FLARE', 'FLARE_Z', 'TANG_CLR_Z', 'WIN_W', 'WIN_Z0', 'WIN_Z1', 'RI', 'K', 'CORNER_CH', 'JAW_W', 'JAW_T', 'JAW_GAP', 'JAW_END',
          'TAB_DY', 'TAB_DZ', 'RIDGE_R', 'RIDGE_PITCH', 'RIDGE_Z0', 'RIDGE_N']:
    P.pop(k, None)          # steel clip / slot / v3 tongue-clamp parameters no longer used
P.update(
    COLLAR=12.7,          # collar gap (radial), parameter
    COLLAR_D=240.0,       # nominal collar OUTER diameter in plan (Ø) -> arc radius R = 120
    CW=110.0,             # clip chord width measured at the jaw face
    JAW_Y=-3.0,           # jaw face Y on centreline (saddle wall SAD_T thick behind the plate)
    SAD_T=3.0, SAD_Z0=50.0, CAP_T=3.0, SOLID_X=35.0, END_T=2.5,
    BR_Z=95.0, BR_T=3.5,  # bridge underside = plate top (collar top rests here)
    LEG_T=3.0, LEG_PRE=2.4, LEG_ZC=66.0, LEG_Z1=58.0, LEG_ZB=50.0, FLARE_DU=1.5,
    RID_R=0.8, RID_Z=(60.0, 66.0, 72.0, 78.0),
    NF=5, SLOT_W=2.0,
    FOOT_X=35.0, FOOT_Z0=2.5, FOOT_Z1=14.0,
    E_MPA=1700.0,         # MJF PA11 flexural modulus approx (PA12 ~1700-1800)
)

def _derived(p):
    d = dict(p); d['PAD_Y0'] = p['T'] + p['REACH'] - p['PAD_T']; d['PAD_Y1'] = p['T'] + p['REACH']; return d
base.derived = _derived     # v3B hook/leaf helpers only need the paddle faces (no steel-clip slot in v3C)

def geo(p):
    R = p['COLLAR_D'] / 2; Yc = p['JAW_Y'] - R
    th = math.asin(p['CW'] / 2 / R)
    return R, Yc, th

def u_face(p, z):
    """Collar-side face of the finger leg (u = rho - R), rest state."""
    c = p['COLLAR']
    if z >= p['LEG_Z1']:
        return -c + p['LEG_PRE'] * (p['BR_Z'] - z) / (p['BR_Z'] - p['LEG_ZC'])
    f1 = -c + p['LEG_PRE'] * (p['BR_Z'] - p['LEG_Z1']) / (p['BR_Z'] - p['LEG_ZC'])
    t = (p['LEG_Z1'] - z) / (p['LEG_Z1'] - p['LEG_ZB'])
    return f1 + t * (-c - p['FLARE_DU'] - f1)

def j_profile(p):
    c, tl, tb, zb = p['COLLAR'], p['LEG_T'], p['BR_T'], p['BR_Z']
    bridge = sbox(-c - tl - 0.3, zb, p['SAD_T'], zb + tb).union(sbox(0, zb - 2.0, p['SAD_T'], zb + 0.01))
    zs = [zb + tb / 2, p['LEG_ZC'], p['LEG_Z1'], p['LEG_ZB']]
    leg = LineString([(u_face(p, min(z, zb)) - tl / 2, z) for z in zs]).buffer(tl / 2, cap_style=1, join_style=1)
    j = unary_union([bridge, leg])
    j = j.buffer(-1.0).buffer(1.0)                     # round outside corners R1
    j = j.buffer(2.0, join_style=1).buffer(-2.0, join_style=1)   # inside fillet R2 at bridge/leg root
    rid = [Point(u_face(p, z), z).buffer(p['RID_R'], 24) for z in p['RID_Z']]
    j = unary_union([j] + rid).buffer(0.3).buffer(-0.3)
    return j.simplify(0.003)

def revolve_profile(shp, Yc, R, th_deg):
    pts = [(Yc + R + u, z) for u, z in list(shp.exterior.coords)[:-1]]
    w = cq.Workplane('YZ').polyline(pts).close().revolve(2 * th_deg, (Yc, 0, 0), (Yc, 1, 0))
    w = w.rotate((0, Yc, 0), (0, Yc, 1), -th_deg)
    bb = w.val().BoundingBox()
    if abs(bb.xmin + bb.xmax) > 1.0:                   # wrong sense, rotate back the other way
        w = w.rotate((0, Yc, 0), (0, Yc, 1), 2 * th_deg)
    return w

def annulus_box(Yc, r0, r1, x0, x1, y0, y1, z0, z1):
    ring = cq.Workplane('XY').workplane(offset=z0).center(0, Yc).circle(r1).circle(r0).extrude(z1 - z0)
    return ring.intersect(base.box(x0, x1, y0, y1, z0, z1))

def build_plate(p):
    T = p['T']; body = base.xz_rrect(-p['W'] / 2, p['W'] / 2, 0, p['H'], p['RC'], 0, T)
    rw = p['RIB_W']; ry1 = T + p['RIB']; xi = p['W'] / 2 - p['RC']
    for b in [base.box(-xi, xi, T - .5, ry1, p['H'] - rw, p['H']), base.box(-xi, xi, T - .5, ry1, 0, rw),
              base.box(-p['W'] / 2, -p['W'] / 2 + rw, T - .5, ry1, p['RC'], p['H'] - p['RC']),
              base.box(p['W'] / 2 - rw, p['W'] / 2, T - .5, ry1, p['RC'], p['H'] - p['RC'])]:
        body = body.union(b)
    return body

def sector(Yc, a0, a1, z0, z1, r=400.0):
    """Prism over the plan-view angular sector a0..a1 (rad, measured from +Y about the arc centre; +a toward +X)."""
    a = np.linspace(a0, a1, 64); pts = [(0, Yc)] + [(r * math.sin(t), Yc + r * math.cos(t)) for t in a]
    return cq.Workplane('XY').workplane(offset=z0).polyline(pts).close().extrude(z1 - z0)

def build_clip_zone(p):
    R, Yc, th = geo(p); xp = p['W'] / 2 - 2.5
    ths = math.asin((p['CW'] / 2 + 2.0) / R)           # saddle ends on RADIAL planes (no acute wedge at the jaw face)
    big = annulus_box(Yc, R, R + 45, -xp, xp, -45, 0.5, p['SAD_Z0'], p['BR_Z'])
    sad = big.intersect(sector(Yc, -ths, ths, p['SAD_Z0'] - 1, p['BR_Z'] + 1))
    dth = p['END_T'] / (R + p['SAD_T'])
    for s in (-1, 1):
        a0 = math.asin(p['SOLID_X'] / (R + p['SAD_T']))
        pk = annulus_box(Yc, R + p['SAD_T'], R + 45, -xp + 2.5, xp - 2.5, -45, 0.0, p['SAD_Z0'] - 1, p['BR_Z'] - p['CAP_T'])
        lo, hi = sorted((s * a0, s * (ths - dth)))
        sad = sad.cut(pk.intersect(sector(Yc, lo, hi, p['SAD_Z0'] - 2, p['BR_Z'])))
    thf = math.asin(p['FOOT_X'] / R)
    foot = annulus_box(Yc, R, R + 45, -xp, xp, -45, 0.5, p['FOOT_Z0'], p['FOOT_Z1']).intersect(sector(Yc, -thf, thf, 0, 20))
    clip = revolve_profile(j_profile(p), Yc, R, math.degrees(th))
    # radial finger slots, round-ended just short of the collar outer-face line (u = -0.5)
    for k in range(1, p['NF']):
        phi = -th + k * 2 * th / p['NF']
        sw = p['SLOT_W']; L = 30.0; ue = 0.5
        sl = cq.Workplane('XY').box(sw, L, 70, centered=(True, False, False)).translate((0, -L - ue - sw / 2, 35))
        sl = sl.union(cq.Workplane('XY').circle(sw / 2).extrude(70).translate((0, -ue - sw / 2, 35)))
        sl = sl.translate((0, Yc + R, 0)).rotate((0, Yc, 0), (0, Yc, 1), math.degrees(-phi))
        clip = clip.cut(sl)
    return sad.union(foot).union(clip)

def build_body(p=P, leaf_rot=0.0):
    body = build_plate(p).union(build_clip_zone(p))
    d = base.derived(p); T = p['T']; py0, py1 = d['PAD_Y0'], d['PAD_Y1']
    lp, _ = vB.leaf_profile(p, leaf_rot); pp = vB.paddle_profile(p)
    for s in (-1, 1):
        cx = s * p['HOOK_X']; hw = p['HOOK_W'] / 2
        body = body.union(base.box(cx - hw, cx + hw, T - .5, py0 + .5, p['SHELF_Z0'], p['SHELF_Z0'] + p['SHELF_T']))
        pad = base.yz_shape(pp, cx - hw, cx + hw).intersect(base.xz_rrect(cx - hw, cx + hw, p['PAD_Z0'], p['PAD_TOP'] + 3, 4.0, py0 - 1, py1 + 1))
        body = body.union(pad)
        outline = base.xz_rrect(-p['W'] / 2, p['W'] / 2, 0, p['H'], p['RC'], 0, py1 + 2)
        for fx in (cx - hw, cx - p['FIN'] / 2, cx + hw - p['FIN']):
            fin = base.yz_prism([(T - .5, 0), (py0 + .5, 16), (py0 + .5, p['SHELF_Z0'] + .5), (T - .5, p['SHELF_Z0'] + .5)], fx, fx + p['FIN'])
            body = body.union(fin.intersect(outline))
        body = body.union(base.yz_shape(lp, cx - p['LEAF_W'] / 2, cx + p['LEAF_W'] / 2))
    return body

# ---------------- analysis ----------------
def sag(R, x): return R - math.sqrt(R * R - x * x)
def spring(p, delta):
    """Finger = L-frame: bridge cantilever (length a, thickness tb) + leg (lever b, thickness tl), tip load F at the contact line.
    Returns (strain_leg_root, strain_bridge, force_N_per_finger)."""
    a = p['COLLAR'] + p['LEG_T'] / 2; b = (p['BR_Z'] + p['BR_T'] / 2) - p['LEG_ZC']
    Il, Ib = p['LEG_T'] ** 3 / 12, p['BR_T'] ** 3 / 12
    c = b ** 3 / (3 * Il) + b * b * a / Ib            # delta*E/F per mm width
    FoE = delta / c
    R, Yc, th = geo(p); wf = (2 * th * R - (p['NF'] - 1) * p['SLOT_W']) / p['NF']
    return FoE * b * p['LEG_T'] / 2 / Il, FoE * b * p['BR_T'] / 2 / Ib, p['E_MPA'] * FoE * wf, wf

def analysis(p):
    R, Yc, th = geo(p); hw = p['CW'] / 2
    rest = p['COLLAR'] - p['LEG_PRE'] - p['RID_R']    # rest gap at the Z66 ridge tip
    rows = []
    for D in (200, 220, 230, 240, 250, 260, 280):
        Ra = D / 2; diff = [sag(Ra, x) - sag(R, x) for x in np.linspace(0, hw, 56)]
        mism = max(diff) - min(diff)
        ang_end = math.degrees(math.asin(hw / Ra) - math.asin(hw / R))
        rows.append(dict(D=D, sag110=sag(Ra, hw), sag130=sag(Ra, 65), mismatch=mism, end_angle_err=ang_end))
    cases = []
    for t_col in (9.5, 12.7, 16.0):
        for D in (240, 200, 230, 260, 280):
            m = [r for r in rows if r['D'] == D][0]['mismatch']
            d0 = t_col - rest; d1 = d0 + m                 # least / most deflected finger
            e1 = spring(p, max(d1, 0)); e0 = spring(p, max(d0, 0))
            cases.append(dict(collar=t_col, D=D, delta_min=d0, delta_max=d1, eps_leg_max=e1[0], eps_br_max=e1[1],
                              F_min=e0[2], F_max=e1[2]))
    wf = spring(p, 1)[3]
    return dict(R=R, Yc=Yc, theta_deg=math.degrees(th), rest_gap=rest, finger_w=wf, collars=rows, cases=cases)

def export(p=P, tag='heelhitch_v3C'):
    body = build_body(p)
    cq.exporters.export(body, f'{OUT}/{tag}_body.stl', tolerance=0.01, angularTolerance=0.1)
    cq.exporters.export(body, f'{OUT}/{tag}_body.step')
    cq.exporters.export(body, f'{OUT}/{tag}_assembly.step')   # one-piece part: assembly == body
    # render-only: fingers deflected to a 12.7 collar (ridge tips on the collar), leaf opened for a 10 mm heel
    q = dict(p); q['LEG_PRE'] = -p['RID_R']
    d = base.derived(p); yc = (d['PAD_Y0'] + d['PAD_Y1']) / 2; L = yc - (p['T'] + 2.0)
    rot = math.degrees(math.atan((10.0 - p['LEAF_GAP']) / L))
    cq.exporters.export(build_body(q, rot), f'{OUT}/render_body_installed.stl', tolerance=0.02, angularTolerance=0.15)
    A = analysis(p); _, u = vB.leaf_profile(p)
    json.dump(dict(params=p, leaf_underside_z=u, render_leaf_rot_deg=rot, analysis=A), open(f'{OUT}/{tag}_params.json', 'w'), indent=1, default=float)
    return body, A

if __name__ == '__main__':
    b, A = export(); bb = b.val().BoundingBox()
    print('body bbox', [round(v, 3) for v in (bb.xmin, bb.xmax, bb.ymin, bb.ymax, bb.zmin, bb.zmax)], 'solids', len(b.solids().vals()))
    print('R', A['R'], 'theta', round(A['theta_deg'], 2), 'rest gap', round(A['rest_gap'], 2), 'finger w', round(A['finger_w'], 2))
    for r in A['collars']: print({k: round(v, 2) for k, v in r.items()})
    for c in A['cases']: print({k: round(v, 4) if isinstance(v, float) else v for k, v in c.items()})
