Self-hosted fonts (both SIL Open Font License 1.1):
- HHSerif-Regular.woff2 / HHSerif-Italic.woff2: Instrument Serif (Instrument), Latin subset. License: InstrumentSerif-OFL.txt
- HHSans.woff2: Inter (Rasmus Andersson), variable weight 400-650, opsz pinned at 14, Latin subset.
Sources: github.com/google/fonts (ofl/instrumentserif) and the original Inter.ttf (see ../../site_archive/pre_redesign/fonts/).
Rebuild: pyftsubset ... --flavor=woff2 (needs the brotli module in /workspace/venv).
