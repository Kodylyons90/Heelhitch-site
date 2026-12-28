# HeelHitch CAD models

The custom-design tool builds only from the active model module. It does not design a part from scratch, and it does not scale a finished mesh.

## Active model

`lib/cad/index.ts` exports the active model. That is `v4`.

v4 keeps the v3C collar clip and replaces the hook and keeper leaf with an open-front U-shaped saddle and a pinned flip-down latch.

Customer adjustments, within the v4 safe ranges:

- collar diameter and collar wall thickness
- heel slot width and slot depth
- engraving text or logo, depth, and the flat front face
- color

The generator is pluggable. `lib/cad/v4.ts` looks for `cad/v4/build_request.py`. That CadQuery script is not in this repo, so `build` is stubbed: it validates the request, saves it for owner review, and does not claim a file was generated.

When the v4 script is added, it must:

1. Start from the base v4 parameters in `cad/v4/heelhitch_v4_params.json`.
2. Change only the approved parameters. Do not scale the finished mesh.
3. Keep spring-finger thickness and wall thickness at the design values.
4. Cut engraving only on the flat front face, X -28 to 28, Z 14 to 82, Y = 3, depth at most 0.8 mm.
5. Write STL and STEP only for a HeelHitch.

v3C sources remain under `cad/v3`, `cad/v3B`, and `cad/v3C` for reference. New custom requests do not use them.

Generated files are pending owner review and are not guaranteed to fit. A custom build stays a quote request.
