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

## Vision runtime (ML selection, loaded as separate files, unmodified)

ML selection (plan section 10.5) runs a segmenter in a Web Worker on ONNX Runtime Web. The vision worker bundles `ort.wasm.min.mjs`. When `tools/vision-model.json` names a model, `tools/build-vision.mjs` copies the other two files from the npm package into `public/vision/` without changes; today it names none, so they are not served. The app downloads them only at the first use of the marker tool on a photo with ML selection on.

| Component | Licence | Source |
|---|---|---|
| onnxruntime-web 1.31.1 (`ort.wasm.min.mjs` in the vision worker, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm`) | MIT (verified, npm) | https://github.com/microsoft/onnxruntime |
| Libraries compiled into `ort-wasm-simd-threaded.wasm`, among them Eigen (MPL-2.0; recalled), abseil (Apache 2.0; recalled), and XNNPACK (BSD-3-Clause; recalled) | see the project's ThirdPartyNotices.txt | https://github.com/microsoft/onnxruntime |

The npm package ships no notice file, so the list of compiled-in libraries is read from the strings in the file and from memory, not from the package. Eigen's MPL-2.0 is a copyleft licence outside the CLAUDE.md exception; the owner approves this entry, and the ONNX Runtime notice file is added beside the served files, before a model is added.

No model is served yet (plan section 10.5, task 1). The test fixture in `tests/fixtures/vision/` is written by `tools/make-vision-fixture.mjs` in this repository (MIT) and is not shipped.

## Fonts

None are shipped. Screens use the system font. PDF pages name the standard Helvetica fonts, which every PDF viewer and printer supplies; no font file is embedded.
