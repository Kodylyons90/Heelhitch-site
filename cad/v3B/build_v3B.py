"""HeelHitch v3B "heel-hang". The body plate, full-width 304 SS top clip and snap-finger slot are identical to v3
(imported from ../v3/build_v3.py). Each heel hook (shelf + 3 gusset fins + 4 mm paddle with a fully rounded top)
goes into the shoe's opening. The shoe hangs toe-down with its sole facing out, and the inside of the heel counter rests on the
paddle top. HEEL-COLLAR LOCK: a flexure KEEPER LEAF springs off the plate above each hook and presses the heel collar /
counter (8-15 mm) down onto the paddle through rounded ridges, so a tipped bag can't lift the shoe off. The tip curls
up as a lead-in (push the heel in) and a lift tab (one thumb lifts it, the same hand pulls the shoe).
Units mm. X width, Y out from bag (+), Z up. Plate bag-side face at Y=0.
"""
import sys, os, math, json
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent.parent / 'v3'))
import numpy as np, cadquery as cq
from shapely.geometry import LineString, Polygon as SPoly, Point
from shapely.ops import unary_union
from shapely import affinity
import build_v3 as base

OUT = os.path.dirname(os.path.abspath(__file__))
P = dict(base.P)
P.update(
    HOOK_X=48.0,           # hooks +/-48 -> 96 c/c (golf-shoe heels ~75-85 wide need >= ~90 c/c)
    HOOK_W=26.0, REACH=40.0, PAD_T=4.0, PAD_Z0=18.0, PAD_TOP=55.0, PAD_TOP_R=2.0,
    LEAF_W=24.0, LEAF_T=2.0, LEAF_GAP=5.0, LEAF_RR=1.0, LEAF_Y1=54.0, LEAF_TAB_DY=6.0, LEAF_TAB_DZ=6.0,
    LEAF_RIDGE_Y=(30.0, 35.0, 40.0, 45.0, 50.0),
    LEAF_ROT=0.0,          # render-only: leaf lift (deg) about its root
)

def paddle_profile(p):
    d = base.derived(p); y0, y1 = d['PAD_Y0'], d['PAD_Y1']; r = (y1 - y0) / 2
    return unary_union([SPoly([(y0, p['PAD_Z0']), (y1, p['PAD_Z0']), (y1, p['PAD_TOP']), (y0, p['PAD_TOP'])]),
                        Point((y0 + y1) / 2, p['PAD_TOP']).buffer(r, 32)])

def leaf_profile(p, rot=0.0):
    T = p['T']; top_pad = p['PAD_TOP'] + (base.derived(p)['PAD_Y1'] - base.derived(p)['PAD_Y0']) / 2
    u = top_pad + p['LEAF_GAP'] + p['LEAF_RR']          # leaf underside
    t = p['LEAF_T']; zc = u + t / 2
    leaf = LineString([(T - 0.5, zc), (p['LEAF_Y1'], zc), (p['LEAF_Y1'] + p['LEAF_TAB_DY'], zc + p['LEAF_TAB_DZ'])]).buffer(t / 2, cap_style=2, join_style=1)
    ridges = [Point(y, u).buffer(p['LEAF_RR'], 24) for y in p['LEAF_RIDGE_Y']]
    lf = unary_union([leaf] + ridges)
    root = (T + 2.0, zc)
    if rot: lf = affinity.rotate(lf, rot, origin=root, use_radians=False)
    gus = SPoly([(T - 0.5, u - 6.0), (T + 2.5, u - 6.0), (T + 7.0, u + 0.2), (T - 0.5, u + 0.2)])   # root gusset/fillet
    blk = SPoly([(T - 0.5, u - 6.0), (T + 2.5, u - 6.0), (T + 2.5, u + t + 2.0), (T - 0.5, u + t + 2.0)])
    return unary_union([lf, gus, blk]).simplify(0.005), u

def build_body(p=P, rot=0.0):
    d = base.derived(p); T = p['T']; py0, py1 = d['PAD_Y0'], d['PAD_Y1']
    body = base.build_plate_and_slot(p)
    lp, _ = leaf_profile(p, rot); pp = paddle_profile(p)
    for s in (-1, 1):
        cx = s * p['HOOK_X']; hw = p['HOOK_W'] / 2
        body = body.union(base.box(cx - hw, cx + hw, T - .5, py0 + .5, p['SHELF_Z0'], p['SHELF_Z0'] + p['SHELF_T']))
        pad = base.yz_shape(pp, cx - hw, cx + hw).intersect(base.xz_rrect(cx - hw, cx + hw, p['PAD_Z0'], p['PAD_TOP'] + 3, 4.0, py0 - 1, py1 + 1))
        body = body.union(pad)
        outline = base.xz_rrect(-p['W'] / 2, p['W'] / 2, 0, p['H'], p['RC'], 0, py1 + 2)   # keep fins inside the plate's rounded corners
        for fx in (cx - hw, cx - p['FIN'] / 2, cx + hw - p['FIN']):
            fin = base.yz_prism([(T - .5, 0), (py0 + .5, 16), (py0 + .5, p['SHELF_Z0'] + .5), (T - .5, p['SHELF_Z0'] + .5)], fx, fx + p['FIN'])
            body = body.union(fin.intersect(outline))
        body = body.union(base.yz_shape(lp, cx - p['LEAF_W'] / 2, cx + p['LEAF_W'] / 2))
    return body

def export(p=P, tag='heelhitch_v3B'):
    body = build_body(p); clip = base.build_clip(p)
    cq.exporters.export(body, f'{OUT}/{tag}_body.stl', tolerance=0.01, angularTolerance=0.1)
    cq.exporters.export(body, f'{OUT}/{tag}_body.step')
    comp = cq.Compound.makeCompound([body.val(), clip.val()])
    cq.exporters.export(comp, f'{OUT}/{tag}_assembly.stl', tolerance=0.01, angularTolerance=0.1)
    cq.exporters.export(comp, f'{OUT}/{tag}_assembly.step')
    cq.exporters.export(clip, f'{OUT}/{tag}_clip_formed.stl', tolerance=0.01, angularTolerance=0.1)
    # render-only body: leaf lifted for a 10 mm heel collar/counter
    d = base.derived(p); yc = (d['PAD_Y0'] + d['PAD_Y1']) / 2; L = yc - (p['T'] + 2.0)
    lift = 10.0 - p['LEAF_GAP']; rot = math.degrees(math.atan(lift / L))
    cq.exporters.export(build_body(p, rot), f'{OUT}/render_body_leaf_open.stl', tolerance=0.02, angularTolerance=0.15)
    _, u = leaf_profile(p)
    json.dump(dict(params=p, leaf_underside_z=u, render_leaf_rot_deg=rot), open(f'{OUT}/{tag}_params.json', 'w'), indent=1, default=float)
    return body

if __name__ == '__main__':
    b = export(); bb = b.val().BoundingBox()
    print('body bbox', [round(v, 3) for v in (bb.xmin, bb.xmax, bb.ymin, bb.ymax, bb.zmin, bb.zmax)], 'solids', len(b.solids().vals()))
