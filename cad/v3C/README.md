# HeelHitch v3C: v3B heel-hang with an integral curved nylon clip (Kody Lyons, Oct 21 2026)

## What changed from v3B
The flat 304 SS clip, its bag-side slot and the 3 snap fingers are gone. They are replaced by a J-clip molded as one piece with the body:
- curved in plan view to R120 (Ø240 collar)
- split into 5 independent spring fingers

The heel hooks, keeper leaves, 96 mm c/c spacing and plate are the same as v3B.

## Why the clip has a built-in curve and isn't just flexible
For a round collar, the bow over a 110 mm chord is 11–17 mm, not "a few mm":

| Collar Ø (mm) | Bow over 110 mm (mm) |
|---|---|
| 200 | 16.5 |
| 240 | 13.4 |
| 280 | 11.3 |

A flat part flexing 1–2° cannot absorb that. A "few mm" bow corresponds to Ø≈1000, i.e. the flat front of an oval or rounded-rectangle opening.

So the clip is curved to a nominal Ø240. The fingers then take up the difference between bags: up to 3.1 mm for Ø200 and 2.1 mm for Ø280.

## Key dimensions (verified on the STL)
- **Saddle jaw face:** R120, 3.0 thick, Y = −3.0 at X = 0, Z 50–95.
- **Bridge:** Z 95–98.5 (3.5 thick).
- **Collar gap:** 12.7 at the top. The rest gap is 9.5 at the Z66 ridge tips, which gives 3.2 mm of preload on a 12.7 collar.
- **Finger legs:** 3.0 thick, leaning 2.4 mm toward the collar at Z66.
- **Grip ridges:** R0.8, at Z 60/66/72/78.
- **Lead-in flare:** 1.5 mm, Z 50–58.
- **Root fillet:** R2.
- **Fingers:** 5, about 21.3 wide at R120. There are 4 radial slots, 2.0 wide (measured), with R1 ends and a pitch of 10.91°.
- **Stand-off foot:** curved, Z 2.5–14.
- **Overall size:** 130 × 92.3 × 98.5 mm.
- **Volume:** 125.8 cm³, about 127–132 g in PA12/PA11.

## Spring check (beam model, E 1.7 GPa)
- **Strain:** the worst-case finger strain is 2.45%, for a 16 mm collar on a Ø200 bag. That is under the 3–4% limit.
- **Force per finger:**
  - 12.7 mm collar: 14–28 N.
  - 16 mm collar: 29–43 N.
- **Thin collars:** collars under 9.5 mm get no preload.

## Checks
- **Body:** watertight, 1 solid, Euler number 2.
- **Ray-cast wall check:**
  - Excluding samples within 0.5 mm of sharp edges: minimum 2.00 mm, 0 samples under 1.5 mm.
  - Unfiltered: 83 of 120k samples read under 1.5 mm. All are glancing rays at 90° slot and finger edges on curved faces, not thin walls.
- **Installed (fingers on a 12.7 collar) vs the collar proxy:** about 0 overlap (0.25 cm³, tessellation and ridge-tip contact).

## Files
| Item | Path |
|---|---|
| Build script | `build_v3C.py` (run it; needs ../v3/build_v3.py and ../v3B/build_v3B.py) |
| Body | `heelhitch_v3C_body.stl`, `heelhitch_v3C_body.step` |
| Assembly | `heelhitch_v3C_assembly.step` (one part, so assembly = body) |
| Parameters and analysis tables | `heelhitch_v3C_params.json` |
| Renders | `renders/` |
| Blueprints | `drawings/` |
| Scripts | `src/` (verify, prep, sheets, blender, finish) |
| Render-only meshes | `render_*.stl` (illustrative; not for print) |
