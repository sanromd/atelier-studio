# atelier-studio

A design app that turns inspiration (descriptions, sketches, photos, fabric swatches, and colour palettes) into practical sewing patterns. It uses the [folk-dress-atelier](https://github.com/sanromd/folk-dress-atelier) pattern engine.

Status: planning. Read [docs/plan.md](docs/plan.md) for the architecture, phases, and first milestone. Nothing is built yet. The app will be built with React, TypeScript, and Vite.

## Scope

- Children's dresses first, then children's separates, then adult garments.
- Desktop browsers on Windows and Linux first (Chrome, Edge, and Firefox); the same code later runs on Mac and on phones as an installed web app.
- English first; Polish and Spanish can follow.
- Patterns reach the fabric three ways: A4 tiled print, large sheets at 1:1 from a plotter or print house (you choose the pieces on each sheet), or a projector over the cutting table.
- Photos and projects stay on your device unless you export them.

## Licences

- **MIT** (`LICENSE`) covers the code.
- **CC BY 4.0** (`LICENSE-CC-BY-4.0.txt`) covers the patterns, charts, documents, and other content, including this README and the files in `docs/`. Attribute as: "atelier-studio by Damian San Roman Alerigi, CC BY 4.0", with a link to this repository.
- Third-party libraries, models, and datasets keep their own licences; they are listed in `THIRD_PARTY.md` once the first one is added. The engine runs on Pyodide (MPL-2.0) and shapely with GEOS (LGPL-2.1), used unmodified.
- Contributions: read [CONTRIBUTING.md](CONTRIBUTING.md) before you open a pull request.

Traditional motifs, stitches, and garment forms belong to the communities that made them. These licences cover only the original code, drawings, patterns, and text made here. The outputs that you generate for your own designs are yours.
