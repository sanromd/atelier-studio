# Third-party software

Libraries that the app ships or loads. Development tools (Vite, TypeScript, ESLint, Prettier, Vitest, Playwright, and their dependencies) are not shipped and are not listed. Licences were read from each package's npm metadata on 30 December 2026 (verified).

## In the app bundle

| Package | Licence | Source |
|---|---|---|
| react, react-dom, scheduler | MIT | https://github.com/facebook/react |
| i18next | MIT | https://github.com/i18next/i18next |
| react-i18next, html-parse-stringify | MIT | https://github.com/i18next/react-i18next |
| zustand | MIT | https://github.com/pmndrs/zustand |
| idb-keyval | Apache 2.0 | https://github.com/jakearchibald/idb-keyval |
| comlink | Apache 2.0 | https://github.com/GoogleChromeLabs/comlink |
| konva | MIT | https://github.com/konvajs/konva |
| react-konva, its-fine, react-reconciler | MIT | https://github.com/konvajs/react-konva, https://github.com/pmndrs/its-fine, https://github.com/facebook/react |
| perfect-freehand | MIT | https://github.com/steveruizok/perfect-freehand |
| culori | MIT | https://github.com/Evercoder/culori |
| react-colorful | MIT | https://github.com/omgovich/react-colorful |
| fflate | MIT | https://github.com/101arrowz/fflate |

## Engine runtime (loaded as separate files, unmodified)

The pattern engine (folk-dress-atelier, MIT for code) runs in a Web Worker on Pyodide. These files are copied into `public/pyodide/` by `tools/build-engine.mjs` without changes and keep their own licences. This is the exception in CLAUDE.md for unmodified runtime libraries.

| Component | Licence | Source |
|---|---|---|
| Pyodide 314.0.8 (`pyodide.mjs`, `pyodide.asm.mjs`, `pyodide.asm.wasm`, `pyodide-lock.json`) | MPL-2.0 | https://github.com/pyodide/pyodide |
| CPython standard library in `python_stdlib.zip` (part of Pyodide) | PSF License 2.0 | https://github.com/python/cpython |
| numpy 2.4.6 wheel for Pyodide | BSD-3-Clause | https://github.com/numpy/numpy |
| shapely 2.1.2 wheel for Pyodide | BSD-3-Clause | https://github.com/shapely/shapely |
| GEOS, linked inside the shapely wheel | LGPL-2.1 | https://github.com/libgeos/geos |

The PSF licence is on the allowlist in CLAUDE.md for unmodified bundled libraries.

## Fonts

None are shipped. Screens use the system font. PDF pages name the standard Helvetica fonts, which every PDF viewer and printer supplies; no font file is embedded.
