# NOTES

Current state of atelier-studio. The plan is in docs/plan.md; project rules are in CLAUDE.md.

- **Goal:** a web app that turns inspiration into sewing patterns on the folk-dress-atelier engine; children's dresses first.
- **Status:** milestone 1a (studio core) is in review. The plan (with PRs #2 and #3) is merged.
- **Engine:** folk-dress-atelier at commit 937d298, the git submodule `engine/`. `npm run engine` copies it and Pyodide 314.0.8 into `public/`.
- **Open issues:** drafting for own measurements in a real browser (Pyodide worker) is tested only in CI and Node, because the cloud environment cannot download the numpy and shapely wheels. The 0.5 mm print test and the 1 mm projector grid test need the owner's printer, print house, and projector.
- **Engine gaps for E1:** English strings instead of codes (piece names, cut text, checks, warnings, construction text); no structured cut record, notch kinds, or seam types; ease values and construction text come from `tools/export_engine_extras.py`, which reads engine code; only sizes 110, 122, and 152, so other heights are interpolated.
- **Environment note:** cdn.jsdelivr.net, unpkg.com, and the Playwright browser downloads are not reachable from the cloud environment; use the npm registry for package metadata, and CI for the wheels and the browser tests.
- **Next steps:** the owner reviews the 1a PR and checks the Cloudflare Workers build (README, Hosting); then engine work E1 and milestone 1b (plan section 10).
