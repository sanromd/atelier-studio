# Project rules — atelier-studio

- Read NOTES.md first (handoff state), then docs/plan.md.
- Keep only current, correct values and decisions in files, docs, comments, test data, and PR descriptions. Remove a superseded value, a fixed fault, or an old decision when it changes; do not log history or keep a journal. Git history keeps the past.
- Fix every fault that the seamstress-consultant skill, the design-critic agent, or any review finds; do not leave it as a flagged note. Ask the client only about a client item or a choice between designs.
- Keep no lessons-learned notebook or other working notes about Claude's process in this repository.
- This repository is the app (React, TypeScript, Vite). The pattern engine, skills, and agents live in folk-dress-atelier, used as the `engine/` git submodule once phase 1 starts. Change the engine in that repository (branch and PR there), then move the submodule pointer here. Do not edit files inside `engine/` from this repository.
- Do not build beyond the approved plan. A change of architecture, phase order, or scope goes into docs/plan.md for the owner's review first.
- Licences: code under MIT (LICENSE); patterns, charts, documents, and other content under CC BY 4.0 (LICENSE-CC-BY-4.0.txt). Add only MIT, BSD, Apache 2.0, or CC BY 4.0 models, datasets, fonts, and code; list each in THIRD_PARTY.md. The PSF licence is also allowed for unmodified bundled libraries (for example the CPython standard library inside Pyodide), with their notices kept in THIRD_PARTY.md. Exception: unmodified runtime libraries that the engine needs, loaded as separate files with their notices and source links: Pyodide (MPL-2.0) and GEOS inside shapely (LGPL-2.1). Any other copyleft licence, or a change to these libraries, needs the owner's approval. No Ultralytics YOLO (AGPL-3.0). Keep vision models behind the `Segmenter` and `Labeller` interfaces so they can be swapped.
- Text: every user-facing string goes through an i18next key (English only for now). The engine returns codes with parameters, never prose.
- Workers: create each Web Worker (engine, vision) once as a module-level singleton, never inside a React component.
- Privacy: photos, masks, measurements, and projects stay on the device by default. Anything sent off the device needs an explicit user action that names what is sent.
- Units: cm in pattern code and the interface, mm in embroidery and SVG output. SI only. A4 paper.
- Output accuracy: A4 and plotter test squares 100 mm within 0.5 mm; projector 100 mm grid within 1 mm at the centre and the corners. Four-corner calibration corrects keystone, not lens distortion.
- Every paragraph in markdown is one line (no hard wrap). Use the Oxford comma.
- Label claims: verified (source read or computed), recalled, or inferred. Record sources in docs/plan.md or docs/references.md.
- Child safety (engine rules apply in the app): EN 14682 (no neck cords under 7), no small hard parts at size 110, ribbons <= 35 cm, hem clearance >= 15 cm. The app never hides a safety flag.
- Every estimate from a model (region, element type, parameter, scan measurement) is a proposal until the user confirms it. Never overwrite a tape measurement with an estimate.
- Do not put a child's name or photo in the repository; it is public.
