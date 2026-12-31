# atelier-studio

A design app that turns inspiration (descriptions, sketches, photos, fabric swatches, and colour palettes) into practical sewing patterns. It uses the [folk-dress-atelier](https://github.com/sanromd/folk-dress-atelier) pattern engine.

Status: milestones 1a and 1b and phase 2 (component library) are built, and phase 3, the pilot, is being prepared ([docs/pilot.md](docs/pilot.md)): the D1 to D4 example dresses at the chart sizes, drafting for a child's own measurements in the browser, wearer profiles, printing at 1:1 on any page size, and a multi-piece projector; saved projects with an inspiration board (photos, sketches, swatches, notes), a marker that outlines parts of an image and names them (neckline, sleeve, motif, colour, and others), a palette tool (presets, OKLCH harmonies, swatch sampling, contrast, nearest DMC threads, colour-vision simulation), export and import as a `.zip` that is also an atelier design folder with its `brief.md`; and a Design view that builds a child's dress from components (bodice, neckline, collar, sleeve, waist, skirt, hem, closure) with a live front flat, safety and seam checks, a tolerance stack-up, equipment-based seam types, and assembly steps with figures. Read [docs/plan.md](docs/plan.md) for the architecture and the phases. Built with React, TypeScript, and Vite.

## Scope

- Children's dresses first, then children's separates, then adult garments.
- Desktop browsers on Windows and Linux first (Chrome, Edge, and Firefox); the same code later runs on Mac and on phones as an installed web app.
- English first; Polish and Spanish can follow.
- Patterns reach the fabric three ways: A4 tiled print, large sheets at 1:1 from a plotter or print house (you choose the pieces on each sheet), or a projector over the cutting table.
- Photos and projects stay on your device unless you export them.

## Run it

Needs Node.js 22 or later, git, and Python 3 with numpy, shapely, and Pillow (Python is only for the tests and `tools/export_engine_extras.py`, which exports the measurement ranges, check cases, thread table, and palettes; a unit test runs the exported brief.md through the engine's brief check).

```
git clone --recurse-submodules https://github.com/sanromd/atelier-studio.git
cd atelier-studio
npm ci
npm run engine      # copies the engine and Pyodide into public/ and downloads the numpy and shapely wheels
npm run dev         # http://localhost:5173
```

- `npm run engine` downloads the two wheels from the Pyodide CDN for the exact Pyodide version in `package-lock.json` and checks each against the SHA-256 in `pyodide-lock.json`. The site then serves them itself. Without the wheels (`node tools/build-engine.mjs --no-wheels`), the chart sizes, print, and projector work, but drafting for own measurements does not.
- `npm test` runs the unit tests; `npm run test:e2e` runs the browser tests in Chromium and Firefox after `npm run build`; `npm run lint` and `npm run typecheck` check the code.
- `npm run build` writes the site to `dist/` and fails when the first-load JavaScript is over 1 MB gzipped.

## Hosting on Cloudflare Workers

Cloudflare builds the site from this repository with Workers Builds (its Git integration); no API token is needed. The file `wrangler.jsonc` holds the deploy settings: Cloudflare serves `dist/` as static files, with `index.html` for unknown paths, and `public/_headers` sets the cross-origin isolation headers. In the Cloudflare dashboard, connect the Worker `atelier-studio` to `sanromd/atelier-studio` and set:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Non-production branch deploy command | `npx wrangler versions upload` |
| Root directory | (empty: the repository root) |
| Environment variable | `NODE_VERSION` = `22` |

The engine is the git submodule `engine/` (the public repository folk-dress-atelier); the build clones it. Each pull request gets a preview build.

## Licences

- **MIT** (`LICENSE`) covers the code.
- **CC BY 4.0** (`LICENSE-CC-BY-4.0.txt`) covers the patterns, charts, documents, and other content, including this README and the files in `docs/`. Attribute as: "atelier-studio by Damian San Roman Alerigi, CC BY 4.0", with a link to this repository.
- Third-party libraries keep their own licences; they are listed in [THIRD_PARTY.md](THIRD_PARTY.md). The engine runs on Pyodide (MPL-2.0) and shapely with GEOS (LGPL-2.1), used unmodified.
- Contributions: read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request.

Traditional motifs, stitches, and garment forms belong to the communities that made them. These licences cover only the original code, drawings, patterns, and text made here. The outputs that you generate for your own designs are yours.
