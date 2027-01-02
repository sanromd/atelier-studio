# NOTES

Current state of atelier-studio. The plan is in docs/plan.md; project rules are in CLAUDE.md.

## Handoff (phase 4, click-to-segment; 2 January 2027)

**Goal:** finish plan section 10.5 task 1: serve a real segmenter model for ML selection, and check it on the target desktops. Then start phase G (plan section 10.4).

**Status:** the ML selection code is merged (PR 20) and the MPL-2.0 rule is merged (PR 21). The branch `claude/project-thread-aj4bc0` adds MobileSAM to the build, in the PR after PR 22. Downloads from huggingface.co and hf.co work in the cloud environment (verified 2 January 2027).

**Completed work, with evidence:**

- MobileSAM source files: huggingface.co/comet3d/mobile-sam-onnx, revision 4b24ff094257737e02352ddb264b6abc9d39dfdf; SHA-256 matches the model card (verified). Licence Apache-2.0.
- Served files: `vision/models/mobilesam/encoder.onnx` (MatMul and Gemm weights 8-bit per channel, 14,034,799 bytes) and `decoder.onnx` (unchanged, 16,462,477 bytes). `tools/quantise-mobilesam.py` makes them byte for byte from the source files (verified). `tools/vision-model.json` names them; `npm run build` serves 45.4 MB in `public/vision/` with the licence notices.
- Agreement with fp32 masks on 12 garment images, 132 prompts: mean IoU 0.984 ± 0.063 (verified). Speed on one cloud CPU thread: encoder 4.2 ± 0.3 s, click 0.30 ± 0.07 s (verified). Details in plan section 10.5.
- Licence notices: `vision/onnxruntime-ThirdPartyNotices.txt` and `vision/onnxruntime-LICENSE.txt` from the onnxruntime 1.31.1 wheel; Eigen is MPL-2.0 there (verified). THIRD_PARTY.md lists the runtime and the model.
- Unit test `tests/unit/vision.test.ts` runs the served model on a dark square and checks the selected outline.

**Failed approaches:** quantising all encoder weights (Conv included, `quantize_dynamic` defaults) gives 11.0 MB but a mean IoU of 0.58 against fp32; do not use it. Quantising the decoder's MatMul and Gemm weights gives a mean IoU of 0.949, so the decoder stays fp32.

**Open issues:**

- The real model never ran in a browser. The end-to-end tests use the fixture model; the board tests now download the real model in the background when the marker opens (45 MB from the preview server).
- Browser speed, several threads, and the owner's and pilot user's computers are not measured (plan task 1). The owner's laptop is broken.
- SAM 2.1 Hiera tiny is not measured.

**Assumptions:** the fp32 masks stand for MobileSAM's quality; the IoU figures compare the 8-bit encoder with them, not with hand-drawn outlines (the plan's 0.8 target against hand-drawn outlines needs the owner's 30 test images).

**Next steps:**

1. Run `npm run lint`, `npx tsc --noEmit`, and `npx vitest run` on the branch. Ask the code-reviewer agent (model fable) to review the PR; fix what it finds. Check that CI is green, with the end-to-end tests.
2. After the owner merges it, open the live app in Chrome and Firefox. Turn on ML selection and click on a garment photo with no face. Record the encoding and click times in plan section 10.5.
3. When the owner has a computer, he and the pilot user do step 2 on theirs (Windows and Linux); the owner approves the pick (plan task 1). If a target fails, measure SAM 2.1 Hiera tiny the same way.
4. For the plan's accuracy target, compare masks with hand-drawn outlines on the owner's 30 garment photos with no faces, on his computer only; never commit those photos.
5. Then start phase G (plan section 10.4): the app tasks that need E2 (merged). Keep to the plan; a change of scope goes to docs/plan.md for the owner's review first.

## State

- **Goal:** a web app that turns inspiration into sewing patterns on the folk-dress-atelier engine; children's dresses first.
- **Status:** milestones 1a (studio core), 1b (studio inspiration), and phase 2 (component library, plan section 10.3) are built. Phase 3, the pilot, started on 1 January 2027: docs/pilot.md is the pilot user's guide, with the seam allowances to confirm before the toile and the feedback form. The app reads the engine through `dressgen.api`: chart heights 104 to 152 cm load as precomputed JSON, own measurements draft in the Pyodide worker, and every engine text is a code rendered through i18next (namespace `engine`). Projects (`src/model/`) live in IndexedDB with image blobs in their own store; the Board view holds images, text items, notes, the manual marker, and other brief lines; the Palette view holds presets, OKLCH harmonies, swatch sampling, contrast, nearest threads, and a colour-vision simulation. A project exports and imports as a `.zip` (project.json, brief.md, brief/) or imports from a brief.md alone. Both views load on first use, outside the first-load budget. Projects are schema 2: they also hold the project's design (an engine spec), the equipment, and the fabric widths; schema-1 projects open with an empty design. The Design view (`src/design/`, loads on first use) edits the spec against `components.json`, checks compatibility at once with the engine's codes, and drafts in the worker 400 ms after each change; the pattern, print, and projector views can draft the project's design. Assembly figures are drawn in `src/design/figure.ts` from the piece geometry.
- **Phase 4 (click-to-segment, plan section 10.5):** built; the build serves MobileSAM with an 8-bit encoder (`vision/models/mobilesam/`), and the end-to-end tests use a fixture model. `src/vision/` holds the Segmenter interface, the mask-to-outline code (`mask.ts`), the model runner (`sam.ts`, the same code in the worker and in Node tests), the vision worker (`worker.ts`, ONNX Runtime Web on WebAssembly, files read from the model cache), and the device setting, model cache, download, host dialog, and tab sync (`ml.ts`). `src/board/MlBar.tsx` is the switch and its progress; the marker's "Click select" tool makes regions with source `segmenter` and status proposed, and the marker has a note field for the whole photo. `npm run engine` and `npm run build` run `tools/build-vision.mjs`, which writes `src/vision/manifest.json` and copies the model named in `tools/vision-model.json`, the ONNX Runtime files, and their licence notices to `public/vision/`, with a content hash in each served file's name. `tools/make-vision-fixture.mjs` writes the fixture model in `tests/fixtures/vision/` (selects dark areas; tests only); the end-to-end tests inject it through `globalThis.__ATELIER_VISION_MANIFEST__`.
- **Engine:** folk-dress-atelier, the git submodule `engine/`. `npm run engine` copies `engine/data/api` to `public/data`, the engine files to `public/engine`, and Pyodide 314.0.8 to `public/pyodide`. `src/i18n` imports the engine's English table from `engine/data/api/strings_en.json`. `tools/export_engine_extras.py` also exports the thread table, the nearest-thread test cases, and the D1 to D4 palettes. CI runs the exported brief.md through `python -m dressgen.brief check --strict`. `src/engine/adapt.ts` turns the engine answer into the app types.
- **Open issues:** the Pyodide engine test and the end-to-end tests run only in CI, because the cloud environment cannot download the numpy and shapely wheels or the Playwright browsers. The 0.5 mm print test and the 1 mm projector grid test need the owner's printer, print house, and projector. The generated assembly figures place each piece against the drawn piece it is sewn to, by a chord-to-chord fit: on strongly curved edges (a collar sewn to the front and back necklines) the necklines lie near the collar but not along its curve, and the D4 back neckline, whose edge includes the 5.5 cm button stand that the collar does not cover, can be drawn apart from the collar, because the step joins give each edge's whole length, not the sewn span. Complex steps (collars, plackets) may need a figure drawn by hand, or the engine's step joins can carry the sewn span. Garment colours in the flat follow the palette order, not a role match (the app's own choice, inferred). The palette has no text-to-palette parser yet (plan section 11 lists it; section 10.2 does not). The seasonal presets and the 0.15 lightness-difference threshold for contrast are the app's own choices (inferred). Thread numbers are recalled values in the engine.
- **Environment note:** cdn.jsdelivr.net, unpkg.com, huggingface.co, and the Playwright browser downloads are not reachable from the cloud environment; use the npm registry for package metadata, and CI for the wheels and the browser tests.
- **Review:** the code-reviewer agent (`.claude/agents/code-reviewer.md`, model fable) reviews code and UI changes against CLAUDE.md and REVIEW.md before each pull request.
- **Next steps:** the pilot user designs her dress and sews the toile with docs/pilot.md; the seamstress-consultant agent reviews her exported design and her feedback; every finding is fixed in the engine or the app; a note in the plan says whether garment-part labels and parameters (plan section 9, stages C and D) would have helped. Phase 4, task 1: measure the served MobileSAM in browsers and on the target desktops, and the owner approves the pick (see the handoff above). Then the app tasks of phase G (plan section 10.4).
