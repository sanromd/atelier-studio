# Project rules — atelier-studio

- Read NOTES.md first (handoff state), then docs/plan.md.
- This repository is the app (TypeScript). The pattern engine, skills, and agents live in folk-dress-atelier, used as the `engine/` git submodule once phase 1 starts. Change the engine in that repository (branch and PR there), then move the submodule pointer here. Do not edit files inside `engine/` from this repository.
- Do not build beyond the approved plan. A change of architecture, phase order, or scope goes into docs/plan.md for the owner's review first.
- Licences: code under MIT (LICENSE); patterns, charts, documents, and other content under CC BY 4.0 (LICENSE-CC-BY-4.0.txt). Add only MIT, BSD, Apache 2.0, or CC BY 4.0 models, datasets, fonts, and code; list each in THIRD_PARTY.md. No Ultralytics YOLO (AGPL-3.0). Keep vision models behind the `Segmenter` and `Labeller` interfaces so they can be swapped.
- Privacy: photos, masks, measurements, and projects stay on the device by default. Anything sent off the device needs an explicit user action that names what is sent.
- Units: cm in pattern code and the interface, mm in embroidery and SVG output. SI only. A4 paper.
- Every paragraph in markdown is one line (no hard wrap). Use the Oxford comma.
- Label claims: verified (source read or computed), recalled, or inferred. Record sources in docs/plan.md or docs/references.md.
- Child safety (engine rules apply in the app): EN 14682 (no neck cords under 7), no small hard parts at size 110, ribbons <= 35 cm, hem clearance >= 15 cm. The app never hides a safety flag.
- Every estimate from a model (region, element type, parameter, scan measurement) is a proposal until the user confirms it. Never overwrite a tape measurement with an estimate.
- Do not put a child's name or photo in the repository; it is public.
