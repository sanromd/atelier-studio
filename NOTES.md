# NOTES

Current state of atelier-studio. The plan is in docs/plan.md; project rules are in CLAUDE.md.

- **Goal:** a web app that turns inspiration into sewing patterns on the folk-dress-atelier engine; children's dresses first.
- **Status:** milestone 1a (studio core) is built. The app reads the engine through `dressgen.api` (engine work E1, folk-dress-atelier PR #4): chart heights 104 to 152 cm load as precomputed JSON, own measurements draft in the Pyodide worker, and every engine text is a code rendered through i18next (namespace `engine`).
- **Engine:** folk-dress-atelier, the git submodule `engine/`. `npm run engine` copies `engine/webapp/data/api` to `public/data`, the engine files to `public/engine`, and Pyodide 314.0.8 to `public/pyodide`. `src/i18n` imports the engine's English table from `engine/webapp/data/api/strings_en.json`. `src/engine/adapt.ts` turns the engine answer into the app types.
- **Open issues:** the Pyodide engine test and the end-to-end tests run only in CI, because the cloud environment cannot download the numpy and shapely wheels or the Playwright browsers. The 0.5 mm print test and the 1 mm projector grid test need the owner's printer, print house, and projector. The app does not yet send equipment or fabric widths to the engine (defaults: machine and overlocker; widths guessed and flagged).
- **Environment note:** cdn.jsdelivr.net, unpkg.com, and the Playwright browser downloads are not reachable from the cloud environment; use the npm registry for package metadata, and CI for the wheels and the browser tests.
- **Next steps:** milestone 1b (plan section 10.2); equipment and fabric-width inputs in the project model.
