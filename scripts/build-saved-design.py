"""Rebuild one saved HeelHitch request where CadQuery is installed.

Usage:
  python3 scripts/build-saved-design.py request.json out_dir [logo-upload]
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILDER = os.path.join(ROOT, "cad", "v3C", "build_request.py")


def main():
    if len(sys.argv) not in (3, 4):
        print("usage: build-saved-design.py request.json out_dir [logo-upload]", file=sys.stderr)
        sys.exit(1)
    request_path, out_dir = sys.argv[1], sys.argv[2]
    with open(request_path) as handle:
        request = json.load(handle)
    if len(sys.argv) == 4:
        request["logoPath"] = sys.argv[3]
    prepared = os.path.join(out_dir, "request.json")
    os.makedirs(out_dir, exist_ok=True)
    with open(prepared, "w") as handle:
        json.dump(request, handle)
    os.execv(sys.executable, [sys.executable, BUILDER, prepared, out_dir])


if __name__ == "__main__":
    main()
