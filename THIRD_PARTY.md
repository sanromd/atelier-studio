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

The PSF licence and MPL-2.0 are on the allowlist in CLAUDE.md for unmodified bundled libraries.

## Vision runtime and model (ML selection, loaded as separate files)

ML selection (plan section 10.5) runs a segmenter in a Web Worker on ONNX Runtime Web. The vision worker bundles `ort.wasm.min.mjs`. `tools/build-vision.mjs` copies the other runtime files from the npm package, unmodified, and the model files from `vision/models/` into `public/vision/`, with the licence notices beside them. The app downloads them only at the first use of the marker tool on a photo with ML selection on.

| Component | Licence | Source |
|---|---|---|
| onnxruntime-web 1.31.1 (`ort.wasm.min.mjs` in the vision worker, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm`), unmodified | MIT (verified, npm; `vision/onnxruntime-LICENSE.txt`) | https://github.com/microsoft/onnxruntime |
| Libraries compiled into `ort-wasm-simd-threaded.wasm`, among them Eigen (MPL-2.0), abseil (Apache 2.0), and XNNPACK (BSD-3-Clause) | as listed in `vision/onnxruntime-ThirdPartyNotices.txt` (verified) | https://github.com/microsoft/onnxruntime |
| MobileSAM, ONNX export (comet3d/mobile-sam-onnx, revision 4b24ff09), encoder quantised to 8 bits in its MatMul and Gemm weights, decoder unchanged | Apache-2.0 (verified, model card; `vision/models/mobilesam/LICENSE`) | https://huggingface.co/comet3d/mobile-sam-onnx, https://github.com/ChaoningZhang/MobileSAM |

The npm package ships no notice file, so `vision/onnxruntime-ThirdPartyNotices.txt` and `vision/onnxruntime-LICENSE.txt` are copied from the onnxruntime 1.31.1 Python wheel, the same release. MPL-2.0 (Eigen) is allowed for unmodified bundled libraries (CLAUDE.md). The quantised encoder is a modified form of MobileSAM, which Apache-2.0 allows with notice of the change; `vision/models/mobilesam/README.md` states the change.

The test fixture in `tests/fixtures/vision/` is written by `tools/make-vision-fixture.mjs` in this repository (MIT) and is not shipped.

## Fonts

None are shipped. Screens use the system font. PDF pages name the standard Helvetica fonts, which every PDF viewer and printer supplies; no font file is embedded.
