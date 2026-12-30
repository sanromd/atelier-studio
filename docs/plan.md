# atelier-studio: plan for review

Status: draft for review, 29 December 2026. Nothing is built yet. Building starts only after the plan is approved.

Labels: **verified** means read in a source or computed here; **recalled** means from memory, not checked today; **inferred** means my reasoning. Sources are listed at the end.

## 1. Goal and users

atelier-studio is a design app that turns inspiration into practical sewing patterns. A user collects written descriptions, sketches, photos, fabric swatches, and colour palettes, marks the elements they like ("the neckline from this photo, the skirt shape from that one"), and gets a garment made of parametric components, graded to real measurements, with seam checks, printable patterns, and the projector mode of the atelier.

Users, in order: (1) the project owner and a pilot user who is a keen home dressmaker; (2) other home dressmakers and seamstresses; (3) later, people who only want to design and hand the files to a seamstress.

Scope order, as decided: children's dresses first, then children's separates, then adult garments. Desktop first (PC and Mac browsers); the same code later runs on phones as an installed web app, and later still in a thin native iPhone wrapper for LiDAR body measurement.

What the app is not: a tracer. Tracing a photo never gives a pattern that sews. The app recognises an element, estimates its proportions, maps it to a component with parameters, and asks the user to confirm each estimate.

## 2. What exists today (verified by reading the repositories)

- **Engine:** `folk-dress-atelier/dressgen`, Python, about 6800 lines. Blocks (bodice, sleeve, circle radius, skirt length), garments (blouse, flat collar, gorset, huipil, waistband, placket, circle, gathered and gored skirts, ruffle, petticoat, apron, sash, ring band), sizes 110, 122, and 152 from charts plus custom drafting for children 104 to 140 cm, safety checks (ribbon length, hem clearance), the design brief (`brief.md` with [client] and [proposal] tags, tracing, palette sampling), booklets, embroidery charts, and machine files. 33 tests pass (run on 29 December 2026).
- **Limitation that matters for this app:** the four designs D1 to D4 are hard-coded in `designs.pieces()` as Python branches. There is no data format that says "this bodice with this neckline and this skirt". The component library (section 5) is mainly engine work to fix this.
- **Web app:** `folk-dress-atelier/webapp`, plain JavaScript, about 44 kB. It shows the pieces of D1 to D4 for the chart sizes (precomputed JSON), drafts for custom measurements with Pyodide (Python in the browser), downloads true-size SVG, and has the projector mode with four-corner calibration. It moves to atelier-studio as the starting point.
- **Skills and agents:** seven skills (design-brief, dress-rendering, folk-embroidery-charting, new-dress-design, pattern-drafting, seamstress-booklet, seamstress-consultant) and five agents. They stay in the atelier and keep working without the app.

## 3. Key decisions proposed

1. **Two repositories.** atelier-studio (the app, TypeScript) uses folk-dress-atelier (the engine, Python) as a git submodule at `engine/`, pinned to a tested commit. Engine changes are made in the atelier with their own PR; the app then moves the pointer. This is the same rule the dress repository follows.
2. **Language and framework.** TypeScript, Svelte 5 with Vite, SVG for pattern pieces and flats, canvas for the marker tool and masks. Svelte gives a small bundle and simple state; React has a larger ecosystem. I recommend Svelte (inferred; open question 1).
3. **Engine stays in Python.** The geometry (shapely, numpy) and the 33 tests would take weeks to port, with new bugs. The app calls the engine through one TypeScript interface, `Engine`, with two implementations: `PyodideEngine` (in a Web Worker, so the page does not freeze) now, and `HttpEngine` (a small Python service) later for phones.
4. **Licence.** MIT for code, CC BY 4.0 for content, as decided by the owner; permissive models and data only; a later switch to AGPL-3.0 stays possible (section 9).
5. **Hosting.** Static files on GitHub Pages. The repository is public (verified through the GitHub API), so the app is public; photos and projects stay in the browser (IndexedDB) unless the user exports them.
6. **Design data.** One project file (JSON plus image blobs, exported as a `.zip`) holds the brief, the inspiration items with regions and notes, the palette, the component spec, the measurements, and the check results. The app writes and reads the atelier's `brief.md` format, so the skills and agents work on the same design.
7. **Element recognition in stages.** Manual marker first; then click-to-segment on the device; then automatic garment-part labels on the device; Claude only as an optional, explicit step (section 6).
8. **Children's dress components before anything else.** The pilot designs one child's dress end to end before separates or adults start.

## 4. Architecture

### 4.1 Repository layout (proposed)

```
atelier-studio/
  engine/                 git submodule: folk-dress-atelier (Python engine, skills, agents)
  app/                    Svelte + TypeScript source
    src/lib/model/        project data model, schema, migrations
    src/lib/engine/       Engine interface, PyodideEngine (worker), HttpEngine (later)
    src/lib/vision/       Segmenter and Labeller interfaces, ONNX Runtime Web adapters
    src/lib/palette/      colour maths (OKLCH), harmonies, contrast, thread matching
    src/lib/board/        inspiration board, marker tool
    src/lib/pattern/      piece views, downloads, projector mode (moved from the atelier)
    static/models/        ONNX weights, fetched on first use, cached by the service worker
  tests/                  vitest unit tests, Playwright end-to-end tests
  tools/                  scripts: build engine bundle, export ONNX models, check brief round trip
  docs/                   plan, decisions, references
```

### 4.2 Engine interface

```ts
interface Engine {
  ready(): Promise<void>;                                   // loads Pyodide and the engine once
  draft(spec: GarmentSpec, m: Measurements): Promise<Draft>; // pieces as polylines in cm, seam table, flags
  check(spec: GarmentSpec, m: Measurements): Promise<Flag[]>;
  components(): Promise<ComponentCatalogue>;                // types, parameters, ranges, defaults, seams
  transfer(motif: string, m: Measurements): Promise<Svg>;   // embroidery transfer at 1:1
}
```

The Python side gets one entry point, `dressgen.api`, that takes and returns JSON, so the worker, a future HTTP service, and the command line all call the same function. Chart sizes stay precomputed JSON, so the app shows them without loading Pyodide.

### 4.3 Data model of a design project

- **project:** id, title, schema version, created and modified times, freedom level (strict, guided, open, as in the atelier brief).
- **wearer:** label (no child's name in shared files), age group (child or adult), measurements in cm, each with its source (chart, tape, scan, estimate) and date. Scan values never overwrite tape values.
- **inspiration[]:** id, kind (photo, sketch, swatch, text), image blob reference, the user's note ("I like the neckline"), and regions[].
- **region:** id, shape (polygon in image pixels, or mask as run-length encoding), element type (neckline, collar, sleeve, bodice, waist, skirt, hem, trim, motif, colour), the user's note, source (user, segmenter, labeller, Claude), confidence, and status (proposed or confirmed).
- **palette:** swatches[] (name, colour in sRGB hex and OKLCH, role such as main, contrast, trim, embroidery, source such as preset, text, wheel, swatch photo), harmony rule if used, contrast results, nearest thread and fabric colours.
- **spec:** garment type, components[] (slot such as bodice, neckline, sleeve, waist, skirt, closure; type; parameters with units; `fromRegion` link), fabrics, and closures.
- **checks:** the flags from the last draft (safety, fit, seams, sewing), each with status open, fixed, or accepted.
- **brief export:** every region note and confirmed component becomes one `[client]` line in `brief.md`; every estimate the user has not confirmed becomes a `[proposal]` line. This keeps the atelier rule that client items win and are never deleted.

### 4.4 Where data goes

By default nothing leaves the device: images, masks, and projects sit in IndexedDB, models run in the browser, and the engine runs in the browser. Data leaves the device only when the user exports a file or, later, presses an explicit "Ask Claude" button that names what will be sent.

## 5. Component library (engine work, in folk-dress-atelier)

Each component is a parametric function with named parameters, ranges in cm or as ratios, defaults per age group, and seam interfaces. Components join only at standard seams: neckline edge, armhole, side seam, shoulder seam, waist seam, and hem. When two components share a seam, the engine compares their lengths and reports the difference.

First set, children's dresses (inferred list, for the pilot user to extend):

- **Bodice:** fitted, yoke with gathered body, dropped waist, empire.
- **Neckline:** round, square, V, boat, keyhole (with a safe closure), sweetheart.
- **Collar:** none, flat round (Peter Pan), frill.
- **Sleeve:** sleeveless, cap, flutter, short puff, three-quarter puff, long with cuff.
- **Waist treatment:** plain seam, waistband, sash (length capped by the safety rule), elastic casing.
- **Skirt:** circle (fraction 0.25 to 1.0), gathered (ratio 1.5 to 3.0), gored (4 to 12 gores), A-line, tiered (2 to 3 tiers).
- **Closure:** back buttons, back zip, side placket. Neck cords are not offered under 7 years (EN 14682, recalled).

Seam checks (first set): collar neck edge against bodice neckline (difference under 0.3 cm, inferred); sleeve cap against armhole with cap ease within a range per sleeve type; skirt waist after gathers against bodice waist; head circumference through the neckline plus closure opening; hem clearance and ribbon length (existing checks).

Regression rule: D1 to D4 are rewritten as specs, and their pieces must match today's pieces within 1 mm at sizes 110, 122, and 152. This proves the new format before new designs depend on it.

## 6. Element recognition (vision)

Segmentation finds where an element is and what kind it is. It does not give the pattern. A second step turns a region into component parameters, and the user confirms every parameter. The stages below build on each other.

### 6.1 Stage A: manual marker (first milestone)

The user draws a polygon or freehand outline and picks the element type from a short list. Zero model download, works on any device, and gives the labelled data the later stages need for testing.

### 6.2 Stage B: click-to-segment on the device

The user clicks the neckline; a promptable segmenter returns a mask; the marker tool adds or removes parts. The encoder runs once per image; each click only runs the small decoder.

| Model | Licence | Size (ONNX) | Speed | Label |
|---|---|---|---|---|
| MobileSAM (TinyViT encoder, about 6 M parameters) | Apache 2.0 | encoder 28.0 MB, decoder 16.5 MB | not stated on the model card | verified (model card) |
| SAM 2.1 Hiera tiny | Apache 2.0 | not stated | encoder 2 to 3 s, decoder 0.1 to 0.5 s per point, Chrome with WebGPU | verified (model card; the encoder figure is inferred from an unrendered template) |
| EfficientSAM (tiny) | Apache 2.0 | not checked | not checked | recalled |

Runtime: ONNX Runtime Web or transformers.js, with WebGPU where available and WebAssembly otherwise. Safari 26 supports WebGPU on macOS 26, iOS 26, and iPadOS 26 (verified, web.dev, 25 November 2025). On a phone, expect the encoder to take several seconds per image and the first download of about 45 MB (inferred from the sizes above); the model is cached after that.

### 6.3 Stage C: automatic garment-part labels

A detector proposes labelled regions (neckline, collar, sleeve, pocket, ruffle) as soon as an image is added; the user accepts, edits, or deletes each one.

- **Training data:** Fashionpedia has 48,825 images, 27 apparel categories, and 19 apparel parts; its classes include collar, lapel, sleeve, pocket, neckline, ruffle, bow, and applique (verified, Fashionpedia site and the Hugging Face copy). The Hugging Face copy lists CC BY 4.0; the original terms-of-use page was not readable here, and image rights may differ from annotation rights (open question 8).
- **Domain gap:** Fashionpedia is mostly adult fashion photos (recalled). Children's folk dress, flat sketches, and watercolour illustrations will score lower; fine-tuning on our own labelled boards (from stages A and B) is likely needed (inferred).
- **Model:** a permissively licensed instance-segmentation model, for example RF-DETR Seg Nano or RT-DETR-based detection plus Stage B for the mask. RF-DETR Seg (all sizes) and RT-DETR are listed as Apache 2.0 (verified, Roboflow blog; check each repository's licence file before use, since the source is a vendor). Some RF-DETR variants are under another licence (PML 1.0), so pick variants with care.
- **Not Ultralytics YOLO:** Ultralytics states that its code and models, including models trained with its code, are AGPL-3.0 unless an Enterprise licence is bought (verified, Ultralytics licence page). That does not fit the MIT app (section 9).
- **Training:** fine-tuning a small model fits on a 16 GB laptop GPU (inferred); export to ONNX, quantise to 8 bits, and serve as a static file.

### 6.4 Stage D: from region to parameters

1. Find body landmarks in the photo (shoulders, neck base, waist, knees) with an on-device pose model, for example MediaPipe Pose (Apache 2.0, recalled).
2. Measure the region against the landmarks: neckline depth as a fraction of shoulder-to-waist, width as a fraction of shoulder width, skirt length as a fraction of waist-to-floor, sleeve length as a fraction of arm, skirt flare from the hem width.
3. Map the measured ratios to the nearest component type and parameters, and scale them to the wearer's measurements.
4. Show each estimate with a confidence and a slider; nothing is used until the user confirms it.

Limits (inferred): perspective, folds, and posing distort ratios; sketches have no reliable proportions; flat lay photos have no body. Expect the confirm step to stay essential.

### 6.5 Claude as an optional helper

Reading "a slightly scooped boat neck with a 2 cm binding" from a photo is easier for a large vision model than for a small detector. Two ways, both explicit and opt-in:

- **Now:** export the board and work on it in Claude Code with the atelier skills; Claude writes `[proposal]` lines into `brief.md`, and the app reads them back.
- **Later:** a small service holds the API key (a key can never sit in a public web page). The user presses "Ask Claude" on one item; the app shows which image and note will be sent. Cost is per call and depends on image size and model; I have not checked current prices (open question 5).

## 7. Palettes

- **Sources:** presets (folk palettes from the atelier, seasonal), text ("warm earth tones with one bright accent", parsed by keyword rules first), the colour wheel, and colours sampled from a swatch photo (k-means, as in the atelier's `brief palette`).
- **Harmonies:** complementary, split-complementary, analogous, triadic, tetradic, and monochrome, computed in OKLCH so lightness steps look even (inferred choice).
- **Checks:** contrast between neighbouring parts (embroidery on ground, trim on body), with a warning when the lightness difference is too small to read at arm's length; a simulated colour-vision-deficiency view.
- **Matching:** nearest thread colours (DMC, recalled values that must be checked on a physical card, as the atelier already states) and nearest fabric colour names. Screen colour never equals dyed colour; the app says so next to every match.

## 8. Phases

Each phase ends with a PR, tests, and a short demo note. Phase 2 and Phase 6 changes to the engine are made in folk-dress-atelier first.

| Phase | Delivers | Tested by |
|---|---|---|
| 0. Plan | This document, CLAUDE.md, NOTES.md, README | review |
| 1. Studio shell (first milestone) | App scaffold, existing patterns and projector moved in, project file, inspiration board with notes and manual marker, palette tool, measurements, `brief.md` export | section 8.1 |
| 2. Component library: children's dresses | Spec format, components and seam checks in the engine; component picker and live flat in the app; D1 to D4 as specs | engine tests for every combination at 104, 110, 122, 140, and 152 cm; seam-length tests; D1 to D4 regression within 1 mm |
| 3. Click-to-segment | MobileSAM or SAM 2.1 tiny in a worker; masks become regions | timing on a desktop and a phone; mask overlap against hand-drawn masks on 30 test images |
| 4. Labels and parameters | Garment-part detector, pose landmarks, region-to-parameter mapping with confidence and sliders | precision and recall per class on a held-out set; parameter error against the 30 hand-measured test images |
| 5. Pilot | The pilot user designs one child's dress from her own board; toile; seamstress-consultant review | the toile itself; review findings become issues |
| 6. Children's separates | Tops, skirts, and trousers as components | as phase 2 |
| 7. Adults | Women's measurement set, adult blocks, ease by fit (close, regular, relaxed), grading; toile always required | as phase 2, plus a pilot toile |
| 8. Phone | Responsive layout, touch marker, installable web app with offline cache, `HttpEngine` option; then a native iPhone wrapper with LiDAR measurement suggestions | device tests on one iPhone and one Android phone; scan against tape on the pilot wearers |

### 8.1 First milestone in detail: studio shell

Goal: a desktop web app where a user creates a project, adds inspiration, marks elements with notes, builds a palette, enters measurements, sees and projects the existing patterns, and exports a `brief.md` that the atelier accepts. No new pattern components yet.

Tasks:

1. Add folk-dress-atelier as the submodule `engine/`; add a build step that copies the engine files the web app needs.
2. Scaffold Svelte 5, TypeScript, and Vite; lint, format, vitest, and Playwright; GitHub Actions for tests and the Pages deploy.
3. Move the atelier web app (piece views, SVG downloads, projector mode, calibration, geometry tests) into `src/lib/pattern/`, unchanged in behaviour.
4. Write `PyodideEngine` in a Web Worker behind the `Engine` interface; keep chart sizes as precomputed JSON.
5. Write the project model (schema version 1), IndexedDB storage, and `.zip` export and import.
6. Build the inspiration board: add photos, sketches, and swatches by drag and drop; text items; a note per item; the polygon and freehand marker with element type and note per region.
7. Build the palette tool: presets, colour wheel with harmonies, swatch sampling, contrast check.
8. Build the measurement form from the atelier's measurement list, with how-to-measure text and range checks.
9. Write `brief.md` export and import that keep `[client]` and `[proposal]` tags.
10. Move the atelier's `webapp/` out of the atelier (an atelier PR) once the studio version passes the same tests.

Acceptance criteria:

- A board with 5 images, 8 regions, and a 5-colour palette saves, reloads, exports, and imports with no loss (end-to-end test).
- The exported `brief.md` passes `python -m dressgen.brief check` with no parse errors (CI test that runs the atelier).
- D1 to D4 pieces at 110, 122, and 152 match the atelier's JSON exactly; custom measurements draft in the worker and match the Python output within 0.1 mm.
- The projector mode keeps its calibration and keyboard behaviour (existing `geometry_test.js` passes).
- First load without Pyodide is under 1 MB of JavaScript (inferred target); Pyodide loads only when the user asks for custom measurements.
- The layout works from 1280 px wide down to 768 px wide (phone layout comes in phase 8).

## 9. Licence (decided 29 December 2026)

Decision (owner, 29 December 2026): MIT for code and CC BY 4.0 for patterns, charts, documents, and other content, the same as folk-dress-atelier. The owner wants to keep the option to move to AGPL-3.0 later.

What the decision means for models and data:

- Only permissive models and datasets go into the app: MIT, BSD, Apache 2.0, or CC BY 4.0, with their licence notices and attribution kept in a `THIRD_PARTY.md` file, added with the first model. Every model and dataset in this plan is listed with its licence; the ones that do not fit are marked.
- Do not fit: Ultralytics YOLO (AGPL-3.0 for code and trained models, or a paid Enterprise licence; verified, Ultralytics page); RF-DETR variants under PML 1.0 (verified, Roboflow blog); D-FINE checkpoints trained on Objects365 (verified, Roboflow blog, citing the maintainers).
- To check before use: the original Fashionpedia terms for the images (open question 8), and each repository's own licence file for the Apache 2.0 models listed in section 6.

How to keep the AGPL-3.0 option open (recalled, not legal advice):

- MIT code can be included in an AGPL-3.0 work, so a later switch needs no rewrite of the code.
- The copyright holder can relicense future versions. Versions already published under MIT stay available under MIT to anyone who has them.
- The switch is simple only while the owner holds the copyright in all of the code, or contributors have agreed to relicensing. `CONTRIBUTING.md` asks each contributor to agree, with a sign-off line on each commit (Developer Certificate of Origin, DCO) and an explicit relicensing clause.
- The vision models sit behind their own interfaces (`Segmenter`, `Labeller` in `src/lib/vision/`), so a model can be swapped, for example for an AGPL-3.0 model after a switch, without touching the rest of the app.
- Consequences of a later switch to AGPL-3.0: anyone who runs a changed copy as a network service must publish its source; some companies and contributors avoid AGPL code; GPL-family licences have conflicted with App Store terms in the past (recalled), which matters for the iPhone wrapper in phase 8.

## 10. Open questions

1. **Framework:** Svelte (my recommendation) or React?
2. **Pilot wearer:** for the first dress, which child and which measurements? A tape-measured set is needed before the toile.
3. **Components:** does the pilot user want other necklines, sleeves, or skirts in the first set (section 5)?
4. **Detector training:** train and fine-tune the garment-part detector on your laptop GPU, or skip stage C and rely on click-to-segment plus Claude?
5. **Claude in the app:** chat and Claude Code only, or a small service with an API key later (cost per call, and photos sent to the API)?
6. **Interface language:** English only, or English, Polish, and Spanish from the start? Text in one file per language costs little at the start and much later.
7. **Sharing:** should projects stay on one device with file export, or sync to the NAS later?
8. **Fashionpedia rights:** use it only if the original terms allow model training and redistribution of trained weights; I could not read the original terms page.

## 11. Risks and what I could not verify

- **Component format (high impact, medium likelihood, inferred):** the engine's garments mix drafting and design choices. Splitting them into components with clean seams may need more than one pass; the D1 to D4 regression keeps this honest.
- **Recognition quality (high impact, high likelihood, inferred):** small models trained on fashion photos will miss children's folk dress, sketches, and illustrations. Mitigation: manual marker first, confirm every estimate, collect labelled boards for fine-tuning.
- **Pyodide on phones (medium, inferred):** the atelier's notes give about 20 MB for Pyodide plus numpy and shapely (recorded by an earlier session, not measured here, because the CDN was not reachable from this environment). Plus about 45 MB of segmentation models. Mitigation: load on demand, cache, `HttpEngine` for phones.
- **LiDAR from a web page (medium confidence that it is not possible):** I found WebXR in Safari on visionOS only, and an Apple forum reply that the `immersive-ar` mode is not supported there; I found no sign of WebXR AR or depth sensing in Safari on iOS. So body scanning needs a native wrapper, such as Capacitor with an ARKit plugin (recalled). Check again before phase 8.
- **Scan accuracy (low confidence, little data):** one study of a smartphone app (Prism Labs, iPhone 13 Pro Max and 14 Pro) scanned 131 adults in minimal form-fitting clothing; it reports body fat against DXA and cites a repeatability of about 0.5 cm for circumferences, not agreement with a tape. I found no data for children or for scans through normal clothes. Scans should suggest values; a tape confirms them.
- **Colour (certain):** screen colour does not equal dyed fabric or thread; every match is a suggestion to check on a physical card.
- **Not checked:** EfficientSAM licence and size; MobileSAM speed on phones; SAM 2.1 tiny file sizes; Fashionpedia image rights; current Claude API prices; current Pyodide download size.

## Sources

- MobileSAM ONNX model card (licence, file sizes): https://huggingface.co/comet3d/mobile-sam-onnx
- SAM 2 Hiera tiny ONNX model card (licence, WebGPU timings): https://huggingface.co/SharpAI/sam2-hiera-tiny-onnx
- Fashionpedia (images, categories, parts): https://fashionpedia.github.io/home
- Fashionpedia on Hugging Face (licence listed, class names): https://huggingface.co/datasets/detection-datasets/fashionpedia
- Ultralytics licence page (AGPL-3.0, trained models): https://www.ultralytics.com/license
- Roboflow, commercially usable detection models (RF-DETR, RT-DETR, D-FINE, YOLOX licences): https://roboflow.com/blog/best-commercially-usable-object-detection-models
- WebGPU in major browsers (Safari 26): https://web.dev/blog/webgpu-supported-major-browsers
- WebXR status, 2026 (visionOS only for Safari): https://vr.org/articles/webxr-interop-2026-cross-browser-standard
- Apple developer forum, WebXR AR module: https://developer.apple.com/forums/thread/826845
- Smartphone 3D scan study (Prism Labs, adults): https://www.frontiersin.org/articles/10.3389/fmed.2024.1485450/full
