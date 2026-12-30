# atelier-studio: plan for review

Status: revision 2, 30 December 2026, for review. Revision 1 was approved and merged on 30 December 2026 (PR #1). This revision adds the owner's decisions of 30 December 2026 and an independent review. Nothing is built yet. Building starts only after this revision is approved.

Labels: **verified** means read in a source or computed here; **recalled** means from memory, not checked today; **inferred** means my reasoning. Confidence (high, medium, low) is given where it matters. Sources are listed at the end.

## 0. What changed in revision 2

- **Framework:** React, TypeScript, and Vite replace Svelte (owner, 30 December 2026). Library choices are in section 4.2.
- **Interface language:** English only for the first part, with every string behind an i18next key from the first commit, so Polish and Spanish can follow (owner).
- **Hosting:** Cloudflare Pages in place of GitHub Pages, because it can send the cross-origin isolation headers (section 4.5). The owner created a Cloudflare account on 30 December 2026.
- **Platforms:** Windows and Linux desktops first, in Chrome, Edge, and Firefox (owner). Mac and phones later.
- **Outputs:** three ways to get a pattern onto fabric: A4 tiled print (optional), large-format print at 1:1 where the user chooses the pieces on each sheet and the sheet size (A0 at a print house by default), and projector with one or several selected pieces at once (owner; section 7). The projector gets a cutting workflow inspired by Notch (owner's suggestion; section 7.3).
- **Measurements:** every body measurement is a user input (owner, 30 December 2026); size-table values and estimates are only suggestions that the user confirms or replaces (section 5.5).
- **Sewing outputs:** every pattern carries seam allowance, seam and finish type, notches, grainline, fold lines, cut counts, piece labels, ease, fabric requirement, cutting allowances and margins, and tolerances (owner and review; section 5).
- **Assembly instructions:** every pattern has itemized assembly steps with a figure for each step where possible (owner; section 6).
- **Phase order:** the pilot dress now comes before the vision stages; milestone 1 is split into 1a and 1b; the engine refactor runs beside 1a (review; section 10).
- **Regression rule:** golden JSON frozen before the refactor; Hausdorff distance and seam-length limits; sampled combinations instead of all of them (review; section 8.3).
- **Licences:** the allowlist is extended for unmodified runtime libraries (Pyodide, GEOS); a contributor licence agreement (CLA) is planned before outside contributions (review; section 12).

### Independent review and how it was used

An independent review of revision 1 (30 December 2026) found the plan sound with changes. I adopted all of its points. I changed two details: the hosting choice is Cloudflare Pages for every phase, not only for the vision phases, so the headers are in place before they are needed; and large-format output gets sheets laid out by the user, because the engine's current plotter sheets are larger than A0 (section 3).

## 1. Goal and users

atelier-studio is a design app that turns inspiration into practical sewing patterns. A user collects written descriptions, sketches, photos, fabric swatches, and colour palettes, marks the elements they like ("the neckline from this photo, the skirt shape from that one"), chooses parametric components, and gets a garment graded to real measurements, with seam checks, assembly instructions, and patterns ready for print, plotter, or projector.

Users, in order: (1) the project owner and a pilot user who is a keen home dressmaker; (2) other home dressmakers and seamstresses; (3) later, people who only want to design and hand the files to a seamstress.

Scope order, as decided: children's dresses first, then children's separates, then adult garments. Windows and Linux desktop browsers first; the same code later runs on phones as an installed web app, and later still in a thin native iPhone wrapper for LiDAR body measurement.

What the app is not: a tracer. Tracing a photo never gives a pattern that sews. The user (and later a model) identifies an element, maps it to a component with parameters, and confirms each estimate.

## 2. What exists today (verified by reading the repositories on 30 December 2026)

- **Engine:** `folk-dress-atelier/dressgen` at commit 937d298, Python, about 6800 lines. Blocks (bodice, sleeve, circle radius, skirt length), garments (blouse, flat collar, gorset, huipil, waistband, placket, circle, gathered and gored skirts, ruffle, petticoat, apron, sash, ring band), sizes 110, 122, and 152 from charts plus custom drafting for children 104 to 140 cm, safety checks, the design brief (`brief.md` with [client] and [proposal] tags, tracing, palette sampling), booklets, embroidery charts, and machine files. 33 tests passed on 29 December 2026.
- **Main limitation:** the four designs D1 to D4 are hard-coded in `designs.pieces()` as Python branches. There is no data format that says "this bodice with this neckline and this skirt". The component library (section 8) fixes this.
- **Web app:** `folk-dress-atelier/webapp`, plain JavaScript, about 44 kB, plus 432 kB of precomputed JSON for D1 to D4 at three sizes. It drafts custom measurements with Pyodide, downloads true-size SVG, and has a projector mode with four-corner calibration. It moves to atelier-studio as the starting point.
- **Skills and agents:** seven skills and five agents. They stay in the atelier and keep working without the app.

## 3. What the engine already emits for sewing (verified, read in the code and the JSON)

| Item | Engine today | Gap for the app |
|---|---|---|
| Seam allowance | Per edge (`Edge.sa`, cm); cutting outline offset with mitred corners. Values in the booklet: 1.0 cm general, 1.5 cm on side and centre-back seams (growth), 0.6 cm on necklines and armholes, hems 1 to 4 cm. | No seam type per edge; the allowance is a bare number, not derived from the seam type. |
| Notches | Per edge as arc-length positions; the web JSON gives position and normal. The booklet convention is single notch = front, double = back. | The JSON does not say single or double, and does not pair a notch with its partner on the other piece. |
| Grainline | Per piece, two points; the cutting layout turns pieces to the selvedge. | Bias and cross-grain are only in the cut text. |
| Fold lines | Per edge (`fold`), plus internal lines of style `fold` (63 in the chart JSON). | None. |
| Other lines and marks | Internal lines `place` (placement), `gather`, `adjust` (lengthen or shorten); marks such as `button`. | No dart lines yet (no darts in D1 to D4). |
| Cut counts | Free text, for example "Cut 2 (mirror)", "Cut 1 on fold", "Cut 4 (one per quarter)", "+ 1 lining"; `layout.copies()` reads the number with a regular expression. | Needs a structured record: count, mirror, on fold, bias, layer (self, lining, interfacing). |
| Piece labels | Code (for example D1-B1), name, size, and a seam-allowance summary, as English strings. | Strings must become codes plus parameters for i18n. |
| Ease | Block parameters: chest ease 8 cm by default, 10 cm on the blouse, sleeve-cap ease 1.2 cm. | No ease table in the output. |
| Fabric requirement | `layout.yardage()`: fabric width 140 or 150 cm guessed from the fabric name, shelf packing with 1 cm gaps, a 5 cm frame margin around embroidered pieces, plus 10 %, rounded up to 0.1 m. | Width should come from the user's fabric; no shrinkage allowance. |
| Seam finishes | `seamstress.SEAM_FINISH`: one line of text per garment. | Not per seam; not structured. |
| Assembly steps | `seamstress.SEWING`: steps in Simplified Technical English per garment type, listed per design in `GARMENT_STEPS` (D1 to D4 only). | No figures; not generated from components; English text only. |
| Checks | Head through the huipil neck (head + 5 cm), hem clearance 15 cm, ribbon ends 35 cm, gorset straps inside the blouse shoulder. | Messages are English strings; no tolerance budget. |
| A4 tiles | `tile_pdf()`: A4 portrait, 1 cm printer margin, 1 cm overlap with dashed guides, tile names A1, A2, and so on, a 10 cm test square on tile A1. | Meets the owner's needs; port to the app (section 7.1). |
| Plotter | `a0_pdf()` writes the whole packed sheet at 1:1. The sheets are 132 to 197 cm wide and 134 to 277 cm long (computed from the SVG headers of D1 to D4). | Larger than A0 (84.1 × 118.9 cm, ISO 216; recalled, high), the size the owner's print houses use. Needs sheets chosen by the user (section 7.2). |
| Projector | One piece at a time; a large piece is split into sections that share 3 cm. | The owner wants one or several selected pieces at once (section 7.3). |

## 4. Architecture

### 4.1 Key decisions

1. **Two repositories.** atelier-studio (the app, TypeScript) uses folk-dress-atelier (the engine, Python) as a git submodule at `engine/`, pinned to a tested commit. Engine changes are made in the atelier with their own PR; the app then moves the pointer.
2. **Engine stays in Python.** The geometry (shapely, numpy) and the tests would take weeks to port, with new bugs. The app calls the engine through one TypeScript interface, `Engine`, with `PyodideEngine` (in a Web Worker) now and `HttpEngine` (a small Python service) later for phones.
3. **Engine returns codes, not prose.** Every flag, piece name, step, and label comes back as a code with parameters, for example `{code: "safety.hem_clearance", values: {cm: 15.2, min: 15}}`. The app turns codes into text through i18next. The atelier's booklets keep their own English text through the same code table.
4. **Design data stays on the device.** Projects live in the browser (IndexedDB) and leave only by an explicit export or, later, an explicit "Ask Claude" action that names what is sent.

### 4.2 Front end: React, TypeScript, Vite

| Need | Choice | Licence | Note |
|---|---|---|---|
| Framework | React with TypeScript, built by Vite | MIT (recalled, high) | Owner's choice. |
| Pattern pieces, flats, assembly figures | Plain SVG in React components | n/a | Pieces are vector data in cm; SVG prints and exports at true size. |
| Inspiration board and marker | Konva through react-konva; strokes from perfect-freehand | MIT (verified, npm) | Canvas only where it helps: many images, masks, freehand strokes. |
| State | Zustand, persisted to IndexedDB | MIT (verified, npm) | Image blobs are stored in their own IndexedDB store, not in the state, so the state stays small. idb-keyval (Apache 2.0, verified, npm) for storage. |
| Colour | culori for colour spaces and OKLCH; react-colorful for the picker | MIT (verified, npm) | |
| Workers | Comlink | Apache 2.0 (verified, npm) | Each worker (engine, vision) is a module-level singleton, created once. React StrictMode mounts components twice in development; a worker made inside a component would load Pyodide twice (review; recalled, high). |
| Installable app | vite-plugin-pwa | MIT (verified, npm) | Offline cache for the app shell, chart data, Pyodide, and models. |
| Text | i18next and react-i18next | MIT (verified for i18next, npm) | English only now; all strings behind keys. |
| Tests | Vitest for units; Playwright for end-to-end in Chromium and Firefox on Linux and Windows runners | MIT and Apache 2.0 (recalled, high) | |

Budget: the first load, before Pyodide or any model, is at most 1 MB of JavaScript, measured gzipped (review). Pyodide and models load only when the user needs them.

### 4.3 Repository layout

```
atelier-studio/
  engine/                 git submodule: folk-dress-atelier (Python engine, skills, agents)
  src/
    model/                project data model, schema, migrations
    engine/               Engine interface, PyodideEngine (worker), HttpEngine (later)
    pattern/              piece views (SVG), labels, legend, downloads
    output/               A4 tiles, large-format sheets, projector (calibration, multi-piece view)
    assembly/             assembly steps and figures
    board/                inspiration board, marker tool (Konva)
    palette/              colour maths (OKLCH), harmonies, contrast, thread matching
    vision/               Segmenter and Labeller interfaces (phase 4 and later)
    i18n/                 en.json now; pl.json and es.json later
    app/                  routes, layout, stores
  public/data/            precomputed chart-size JSON from the engine
  tests/                  Vitest unit tests, Playwright end-to-end tests, golden files
  tools/                  scripts: build engine bundle, refresh golden JSON, check brief round trip
  docs/                   plan, decisions, references
```

### 4.4 Engine interface

```ts
interface Engine {
  ready(): Promise<void>;                                     // loads Pyodide and the engine once
  draft(spec: GarmentSpec, m: Measurements, e: Equipment): Promise<Draft>;
  check(spec: GarmentSpec, m: Measurements): Promise<Flag[]>;
  components(): Promise<ComponentCatalogue>;                  // types, parameters, ranges, defaults, seams
  transfer(motif: string, m: Measurements): Promise<Svg>;     // embroidery transfer at 1:1
}

interface Draft {
  engineVersion: string;            // submodule commit
  pieces: Piece[];                  // section 5.2
  seams: Seam[];                    // joined edge pairs, lengths, difference, seam type
  ease: EaseRow[];                  // body measure, ease added, finished measure, per location
  fabric: FabricNeed[];             // per fabric: width, length, buy length, layout
  assembly: Step[];                 // section 6
  tolerances: ToleranceRow[];       // section 5.4
  flags: Flag[];                    // safety, fit, seams, sewing; codes with parameters
}
```

The Python side gets one entry point, `dressgen.api`, that takes and returns JSON, so the worker, a future HTTP service, and the command line call the same function. Chart sizes stay precomputed JSON, so the app shows them without loading Pyodide.

### 4.5 Hosting: Cloudflare Pages (decided)

- **Why not GitHub Pages:** GitHub Pages cannot set custom response headers (recalled, high). Multi-threaded ONNX Runtime Web needs the page to be cross-origin isolated, which needs the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers; without them ONNX Runtime Web runs single-threaded (verified for the condition, ONNX Runtime docs; the headers are recalled, high). Pyodide itself does not need cross-origin isolation (recalled, high), so milestones 1a and 1b would work on GitHub Pages; the vision phases would not get threads.
- **Cloudflare Pages, free plan:** a `_headers` file sets any header for any path, up to 100 rules (verified, Cloudflare docs); 25 MiB per file, 20,000 files per site, 500 builds per month (verified, Cloudflare docs); a preview address for each branch (recalled, high). Deploy with Cloudflare's Git integration: Cloudflare builds each push to `main` for the live site and each pull request for a preview address. No API token is needed and none passes through Claude sessions.
- **Consequence of the 25 MiB limit:** the MobileSAM encoder is 28.0 MB (26.7 MiB, computed), over the limit. Quantised to 8 bits it is about a quarter of that (inferred). Plan: quantise models, and fetch any large file from Hugging Face with CORS, which cross-origin isolation allows (recalled, medium).
- **Pyodide files:** self-host the Pyodide core and the numpy and shapely wheels with the app, so the engine does not depend on a CDN and the files fall under the same headers. The Pyodide npm package is 13.9 MB unpacked (verified, npm registry, version 314.0.8, MPL-2.0); the numpy and shapely wheels were not measured.
- **Fallback:** GitHub Pages with coi-serviceworker (MIT, verified, npm), a service worker that adds the headers. It costs one reload on the first visit and has to be merged with the PWA service worker (inferred). Netlify's free plan also reads a `_headers` file (recalled, medium).
- **Account and connection (owner):** the owner created the account on 30 December 2026. When milestone 1a has its first build, the owner connects the repository in the Cloudflare dashboard (Workers and Pages, create a Pages project, connect to Git, choose `sanromd/atelier-studio`) with build command `npm run build`, output folder `dist`, and production branch `main`. The menu names are recalled (medium) and are checked when that step comes. The `_headers` file in the repository sets the cross-origin isolation headers, so no dashboard setting is needed for them.

### 4.6 Data model of a design project

- **project:** id, title, schema version, created and modified times, freedom level (strict, guided, open, as in the atelier brief).
- **wearer:** label (no child's name in shared files), age group, and a saved measurement profile: every measurement in cm with its source (tape, scan, size-table suggestion, or estimate), its status (confirmed or suggested), and the date. Scan values never overwrite tape values. A project can hold several wearers; a wearer profile can be reused across projects (section 5.5).
- **equipment:** sewing machine (straight and zigzag), overlocker (3 or 4 thread), coverstitch, hand only. It sets which seam types the app offers (section 5.3).
- **fabrics:** per role (main, contrast, lining, interfacing): fibre, weight, width in cm, nap or one-way print, pre-wash shrinkage in % (measured or default).
- **inspiration[]:** id, kind (photo, sketch, swatch, text), image blob reference, the user's note, and regions[].
- **region:** id, polygon or mask, element type (neckline, collar, sleeve, bodice, waist, skirt, hem, trim, motif, colour), note, source (user, segmenter, labeller, Claude), confidence, status (proposed or confirmed).
- **palette:** swatches[] (name, sRGB hex and OKLCH, role, source), harmony rule, contrast results, nearest thread and fabric colours.
- **spec:** garment type, components[] (slot, type, parameters with units, `fromRegion` link), seam choices per joint, allowance overrides, tolerance settings, closures.
- **checks:** the flags from the last draft, each with status open, fixed, or accepted. The app never hides a safety flag.
- **output settings:** printer test-square result, large-format sheet size and sheet layout, projector calibration and selected pieces.
- **brief export:** every region note and confirmed component becomes a `[client]` line in `brief.md`; every estimate the user has not confirmed becomes a `[proposal]` line.

## 5. Sewing outputs on every pattern

### 5.1 Terms (one term per concept)

- **Sewing line:** the line the needle follows. The engine drafts pieces as sewing lines.
- **Seam allowance:** the distance from the sewing line to the cutting line, per edge. It depends on the seam type.
- **Cutting allowance:** extra fabric outside the cutting line for pieces that are rough-cut first: a 5 cm frame margin around a piece that is embroidered before cutting (engine today), and a shrinkage allowance when the fabric is not pre-washed.
- **Layout margin:** the gap between pieces in a cutting layout or on a large-format sheet (1 cm in the engine's yardage layout, 2 cm on the pattern sheet; verified), and the contingency added to the fabric length (10 % today; verified).
- **Tolerance (error margin):** how far a real result may differ from the drafted value and still fit, per process step (section 5.4).

### 5.2 Per piece and per edge

Each piece in a `Draft` carries:

- code, name code, size, and fabric role;
- cut record: count, mirror pair (yes or no), on fold, bias or cross-grain, layer (self, lining, interfacing), and nap direction;
- grainline (two points) and, for bias pieces, the angle;
- sewing outline and cutting outline (both in cm), and the cutting-allowance outline where one applies;
- per edge: name, points, seam type, seam allowance, fold flag, and notches with kind (single, double, triple) and the id of the matching notch on the other piece;
- internal lines: fold, placement, gather, lengthen or shorten, dart legs, buttonholes, and button marks;
- label block printed on the piece: code, name, size, cut record, grainline arrow, seam-allowance summary, and the design title.

### 5.3 Seam and finish types

The user's equipment decides which seam types the app offers; each type sets a default seam allowance and a finish. The pilot user has an overlocker (owner, 30 December 2026), so overlocked finishes are available in the pilot. The defaults below are the engine's current values or common home-sewing practice (recalled, medium); the pilot user confirms them before the pilot toile.

| Seam type | Equipment | Default allowance | Use |
|---|---|---|---|
| Plain seam, pressed open, edges overlocked | overlocker | 1.0 cm (1.5 cm on growth seams) | Skirts, side seams |
| Plain seam, edges zigzagged or pinked | machine only | 1.0 cm | As above without an overlocker |
| French seam | machine | 1.0 cm (0.5 + 0.5) | Lawn, voile, linen blouses |
| Flat-felled seam | machine | 1.5 cm | Strong seams on linen and cotton |
| Overlocked (4-thread) construction seam | overlocker | 0.6 cm | Knits and quick seams (not for growth seams) |
| Bias-bound edge | machine | 0.6 cm, or none when the binding replaces the allowance | Necklines, armholes |
| Faced or lined (bagged) edge | machine | 0.6 cm | Gorset, huipil |
| Hem: double-fold, rolled, or faced | machine or hand | 1 to 4 cm, by fabric and growth | All hems |

When a seam type changes, the engine recomputes the cutting outline, the seam lengths, the fabric requirement, and the assembly steps.

### 5.4 Ease, fabric requirement, and tolerances

- **Ease table:** for each garment and age group, the ease added at chest, waist, hip, upper arm, and sleeve cap, with the body measure and the finished measure. Children's ease defaults come from the engine; the adult table comes in phase 8.
- **Fabric requirement:** per fabric, from the user's fabric width (not guessed from the name), with nap direction, cutting allowances, pre-wash shrinkage, layout margins, and the 10 % contingency; shown as a cutting layout and a buy length rounded up to 0.1 m.
- **Tolerances:** each step has a stated tolerance. The engine adds them up for the measures that must fit (head through the neck opening, chest, waist) and flags a design whose margin is smaller than the stack-up.

| Step | Tolerance (proposed) | Label |
|---|---|---|
| Drafting (engine numerics) | 0.1 mm | inferred |
| A4 print scale | 100 mm test square within 0.5 mm | inferred |
| Large-format print scale | 100 mm test square on each sheet within 0.5 mm | inferred |
| Projector | 100 mm grid within 1 mm at the centre and at the four corners | review |
| Cutting | 2 mm off the cutting line | inferred |
| Stitching | 3 mm off the sewing line | inferred |

Example (computed from the proposed values): two side seams cross the chest; each seam moves both pieces, so the girth changes by twice the stitching error per seam. With 3 mm per seam the worst case is ±12 mm and the root-sum-square is ±8.5 mm. That is small against 80 to 100 mm of chest ease, but large against a neck opening that must clear the head by 50 mm, so the head check uses the worst case.

### 5.5 Body measurements are user inputs

Decision (owner, 30 December 2026): head, neck, upper arm, chest, waist, leg lengths, wrist, and every other body measurement are entered by the user. None is hard-coded for a wearer.

- **Engine today (verified, `dressgen/sizes.py` at 937d298):** custom drafting requires height, chest, waist, hip, back waist length, arm length, shoulder length, and waist to floor. Neck, upper arm, wrist, and head are optional; when they are missing, the engine estimates them from chest or height and adds a warning. Range checks (`RANGES`) and consistency checks (waist against chest, hip against waist, back waist against height) already exist.
- **Fields:** height, chest, waist, hip, back waist length (C7 to waist), shoulder length, arm length, upper arm, wrist, neck, head, waist to floor, and the finished skirt length; later, for separates and adults, inside leg, waist to knee, crotch depth, and bust measurements. The form shows only the fields the current garment needs, and lists any field that a later step will need.
- **How to measure:** each field has a short instruction (the engine's text today) and a figure that shows where the tape goes, drawn for the app.
- **Standard sizes as a starting point (owner, 30 December 2026):** the user can pick a standard children's size by height. The app fills every field with that size's values as greyed suggestions, and the user confirms or replaces each one. European children's sizes are named by body height in cm (EN 13402; recalled, medium) and come in 6 cm steps: 92, 98, 104, 110, 116, 122, 128, 134, 140, and so on. The owner wrote "110, 120"; 120 is not a step, so the picker shows the steps clearly and also takes any height, in which case values are interpolated between the two nearest sizes and marked as interpolated.
- **Size table source:** the engine's sizes come from the Ottobre design size charts: pre-schoolers 92 to 122 cm and girls 128 to 170 cm (verified, `dressgen/sizes.py`; the girls chart was read again on 30 December 2026: 128 to 170 cm in 6 cm steps, with chest, waist, hip, back waist length, arm length, outside leg length, and shoulder length). The engine holds only 110, 122, and 152 today; E1 adds every row of both charts. Neck, upper arm, wrist, and head are not in the charts; the engine derives them from chest or height (inferred formulas), so they always show as estimates, never as table values.
- **Size range:** the picker offers 104 to 140 cm first, the range that custom drafting is tested on today; sizes outside it open after the regression grid (section 8.3) covers them.
- **Suggestions:** a value from a size table, or an engine estimate, appears greyed with its source and needs one action from the user to confirm or replace it. The app drafts with suggested values for a preview, but every pattern view, sheet, and projector session shows a "measurement not confirmed" flag until all the values that the garment uses are confirmed.
- **Checks:** range checks and consistency checks run as the user types; a value outside the range gives a warning, not a block. A value that differs by more than a set step from the last saved value of the same wearer asks for a second look (growth is expected; a typing error is more likely, inferred).
- **Profiles:** measurements are saved per wearer, with the date, so a later project for the same child starts from the last values and shows how old they are.
- **Engine change (part of E1):** the engine reports, for every draft, which values it used and whether each was given or estimated, so the app never draws a pattern from an estimate without saying so.

## 6. Assembly instructions with figures

- **Source:** each component brings its own assembly steps as data: action code, pieces, edges joined, notches to match, seam type and allowance, press instruction, and finish. The engine orders the steps from a dependency graph (for example: stay-stitch, darts, shoulder seams, collar, neckline finish, sleeves, side seams, skirt, waist join, closure, hem).
- **Figures:** each step gets an SVG figure drawn from the real piece geometry: the pieces in the step, right side and wrong side shown by tone, the joined edges highlighted, the matching notches marked, and an arrow for the stitching direction. A step with no useful figure (for example "press the seam open") says so and shows the result of the previous figure.
- **Text:** steps in Simplified Technical English, one action per step, rendered from codes through i18next.
- **Outputs:** on screen beside the pieces, and as an A4 PDF assembly booklet.
- **Checks:** every piece appears in at least one step; every seam edge is joined exactly once; every notch named in a step exists on both pieces; the seam type in the step matches the edge.
- **D1 to D4:** their current text steps (`seamstress.SEWING`) become the first step library and the regression reference for wording.

## 7. Getting the pattern onto fabric

### 7.1 A4 tiled print (optional)

- A4 portrait tiles with a 1 cm printer margin, 1 cm overlap with dashed guides, tile names (A1, A2, and so on), and a tile map on the first page; port of the engine's `tile_pdf()`.
- A 10 cm test square on tile A1, measured before the rest is used; the app records the measured value and warns at more than 0.5 mm error.
- The user chooses the pieces to tile, so a single piece can be printed alone.

### 7.2 Large-format print at 1:1 (plotter or print house)

The owner prints large patterns at commercial print houses, at about A0 width (owner, 30 December 2026). Each pattern piece is separate, so the user lays out the sheets the same way as the projector selection.

- **Sheet size:** presets A4, A3, A2, A1, and A0 (A0 = 84.1 × 118.9 cm; recalled, high), plus a custom width and length for roll printers (for example 91.4 cm wide). A0 is the default.
- **Layout:** the app proposes a nesting of the selected pieces on as few sheets as it can, with the layout margin and a margin for the printer's unprinted edge; the user moves pieces between sheets, moves and turns them on a sheet (grainline kept visible), and adds or removes sheets. Pieces are never scaled.
- **On every sheet:** a 10 cm test square, a 10 cm ruler, the sheet number (for example 2 of 3), the design title and size, the legend, and each piece's label.
- **A piece larger than the sheet:** the app warns and offers two ways: split that piece along a marked line with a 3 cm overlap and match marks (the same rule as projector sections), or tile it on A4. A long rectangle (for example a sash or a ruffle strip) can instead be given as cutting dimensions only, with no paper piece.
- **Output:** one PDF per sheet size (one page per sheet, at true size) and SVG; the app tells the user to print at 100 % (actual size) and to measure the test square.
- **Today's D1 to D4:** at size 152, every piece fits A0 except two long rectangles: the D1 sash (193.0 × 33.3 cm) and the D3 ruffle strip (138.0 × 20.1 cm, cut 3) (computed from the chart JSON, cutting outlines with a 1 cm margin per side). Both suit cutting dimensions.

### 7.3 Projector

- The user selects one piece or several pieces; the selected pieces are shown together at 1:1 in the calibrated area. Each can be moved, turned, and mirrored; the app keeps them from overlapping and shows the grainline of each one, so they can be laid on the fabric grain.
- A large piece is shown in sections that share 3 cm, with chalk crosses every 10 cm (existing behaviour).
- Calibration: four-corner calibration corrects keystone only. It does not correct lens distortion (recalled, high).
- Acceptance test: project a 100 mm grid, measure it on the table with a steel rule, and accept when every 100 mm square is within 1 mm at the centre and at the four corners. The app guides the test and stores the result with the calibration.

Cutting workflow, inspired by Notch, a browser projector app by Good Morning Pins (https://notch.goodmorningpins.com, public page read on 30 December 2026). The ideas below come from its feature description; no code, text, or images are copied, and its calibration method and accuracy are not published, so our calibration and grid test stay as above.

- **Show selected or all:** show only the selected pieces, or the whole pattern, on the table.
- **Tick off cut pieces:** a piece marked as cut fades, so the user sees what is left; the cut list follows the cut record (for example the second of "Cut 2 (mirror)" stays open until it is cut).
- **Single-piece mode:** choosing a piece moves the others aside; the piece moves, turns in small steps (for example 1° or 2°, to match the fabric grain), and flips for the mirror piece.
- **Open a fold piece:** a piece cut on the fold can be shown opened out (both halves mirrored along the fold line), for single-layer cutting and for placing embroidery or a print. Our pieces already carry their fold edges (section 3), so the app does this without the user drawing the fold.
- **Fade to see the fabric:** one key or tap fades the projection to show the fabric and the chalk marks; the next brings it back.
- **Resume:** the app keeps which pieces are cut, their positions, and the current section, and resumes after a break.
- **Local only:** projector sessions stay in the browser like the rest of the project (section 4.4).
- **Not adopted now:** Notch finds pieces in a PDF pattern by its lines. Our pieces come from the engine as vector data, so this is not needed for our patterns. Projecting a PDF pattern that the user already owns could be a later feature (not in any phase yet).

## 8. Component library (engine work, in folk-dress-atelier)

### 8.1 Components

Each component is a parametric function with named parameters, ranges in cm or as ratios, defaults per age group, seam interfaces, and its own assembly steps. Components join only at standard seams: neckline edge, armhole, side seam, shoulder seam, waist seam, and hem. When two components share a seam, the engine compares their lengths and reports the difference.

First set, children's dresses (inferred list, for the pilot user to extend):

- **Bodice:** fitted, yoke with gathered body, dropped waist, empire.
- **Neckline:** round, square, V, boat, keyhole (with a safe closure), sweetheart.
- **Collar:** none, flat round (Peter Pan), frill.
- **Sleeve:** sleeveless, cap, flutter, short puff, three-quarter puff, long with cuff.
- **Waist treatment:** plain seam, waistband, sash (length capped by the safety rule), elastic casing.
- **Skirt:** circle (fraction 0.25 to 1.0), gathered (ratio 1.5 to 3.0), gored (4 to 12 gores), A-line, tiered (2 to 3 tiers).
- **Closure:** back buttons, back zip, side placket. Neck cords are not offered under 7 years (EN 14682, recalled).

### 8.2 Seam checks

Collar neck edge against bodice neckline (difference under 0.3 cm, inferred); sleeve cap against armhole with cap ease within a range per sleeve type; skirt waist after gathers against bodice waist; head circumference through the neckline plus closure opening, with the tolerance stack-up (section 5.4); hem clearance and ribbon length (existing checks).

### 8.3 Regression rule

1. Before the refactor starts, freeze golden JSON from the engine at a fixed commit: every piece of D1 to D4 at sizes 110, 122, and 152, plus custom drafts at 104, 116, 128, and 140 cm.
2. After the refactor, D1 to D4 are written as specs, and each piece must meet all of these: symmetric Hausdorff distance at most 1 mm between old and new sewing outlines and between old and new cutting outlines; each seam length within 0.5 mm; notch positions within 1 mm; grain angle within 0.5°; cut records, fold flags, and seam allowances identical.
3. New combinations: the first component set has 4 × 6 × 3 × 6 × 4 × 5 × 3 = 25,920 combinations, or 129,600 drafts at five sizes (computed). That is too many to run on every change. Instead: a compatibility table removes invalid pairs (for example a frill collar on a boat neck); pairwise sampling covers every pair of component types (about 40 combinations, inferred); a size grid covers 104 to 140 cm in 6 cm steps plus the chart sizes. Every sampled draft must pass the seam checks and the assembly checks.

## 9. Element recognition (vision), after the pilot

The review showed that the pilot needs no model: the manual marker plus a manual choice of components is enough to make a toile. The vision stages stay in the plan but start only when the pilot shows where they would help.

- **Stage A, manual marker (milestone 1b):** the user draws a polygon or freehand outline and picks the element type. No download; gives labelled data for later testing.
- **Stage B, click-to-segment (phase 4, if the pilot asks for it):** a promptable segmenter returns a mask for a click. Candidates: MobileSAM (Apache 2.0; ONNX encoder 28.0 MB, decoder 16.5 MB; verified, model card) and SAM 2.1 Hiera tiny (Apache 2.0; encoder 2 to 3 s, decoder 0.1 to 0.5 s per point in Chrome with WebGPU; verified, model card). Runs in a worker with ONNX Runtime Web (MIT, verified, npm), WebGPU where available, WebAssembly otherwise.
- **Stage C, garment-part labels (phase 5, if the pilot asks for it):** a permissive detector (RF-DETR Seg or RT-DETR, Apache 2.0 per a vendor blog; check each licence file) fine-tuned on Fashionpedia (48,825 images, 27 categories, 19 parts; verified) and on our own labelled boards. Not Ultralytics YOLO (AGPL-3.0, including trained models; verified, Ultralytics page).
- **Stage D, region to parameters (phase 5):** pose landmarks (for example MediaPipe Pose, Apache 2.0, recalled) give ratios such as neckline depth over shoulder-to-waist; the app maps ratios to component parameters with a confidence and a slider. Nothing is used until the user confirms it.
- **Claude as an optional helper:** now, export the board and work on it in Claude Code with the atelier skills (Claude writes `[proposal]` lines into `brief.md`); later, a small service holds an API key and the user presses "Ask Claude" on one item after seeing what will be sent.
- **WebGPU on the target platforms:** support in Chrome on Linux and in Firefox on Windows and Linux was not checked (recalled, low); the WebAssembly path must work everywhere.

## 10. Phases

Each phase ends with a PR, tests, and a short demo note. Engine changes are made in folk-dress-atelier first.

| Phase | Delivers | Tested by |
|---|---|---|
| 0. Plan | Revision 1 (merged) and this revision 2 | review |
| 1a. Studio core | React scaffold, engine submodule, D1 to D4 patterns migrated, `PyodideEngine`, measurement form, A4 tiles, large-format sheets laid out by the user, projector with several pieces, display of the sewing outputs the engine already has | section 10.1 |
| E1. Engine refactor (beside 1a) | Golden JSON frozen; `dressgen.api` JSON entry point; codes in place of English strings; a report of the measurement values used and their source; structured cut records, notch kinds and pairs, seam types per edge; ease table and fabric requirement from fabric width | golden-file regression (section 8.3); existing 33 tests |
| 1b. Studio inspiration | Inspiration board, manual marker, palettes, `brief.md` export and import, project file export and import | section 10.2 |
| 2. Component library: children's dresses | Spec format, components, seam checks, assembly steps with figures, tolerance stack-up, equipment-based seam types; component picker and live flat in the app; D1 to D4 as specs | regression rule (section 8.3); assembly checks (section 6) |
| 3. Pilot | The pilot user designs one child's dress from her own board with the manual marker and manual component choice; toile; seamstress-consultant review | the toile; review findings become issues; a note on whether vision would have helped |
| 4. Click-to-segment (only if the pilot asks) | Stage B in a worker | timing on the target desktops; mask overlap against hand-drawn masks on 30 test images |
| 5. Labels and parameters (only if the pilot asks) | Stages C and D | precision and recall per class; parameter error on 30 hand-measured images |
| 6. Children's separates | Tops, skirts, and trousers as components | as phase 2 |
| 7. Phone | Responsive layout, touch marker, installable app, `HttpEngine` option; later a native iPhone wrapper for LiDAR measurement suggestions | device tests; scan against tape |
| 8. Adults | Women's measurement set, adult blocks, adult ease table, grading; toile always required | as phase 2, plus a pilot toile |

Order note: phases 7 and 8 can swap if the pilot user wants adult garments before a phone app.

### 10.1 Milestone 1a in detail: studio core

Tasks:

1. Add folk-dress-atelier as the submodule `engine/`; add a build step that copies the engine files and the precomputed chart JSON.
2. Scaffold React, TypeScript, and Vite; ESLint, Prettier, Vitest, Playwright; i18next with `en.json`; GitHub Actions for tests; the `_headers` file for Cloudflare Pages; a note in README.md with the build settings for the owner's Git connection.
3. Port the atelier web app into `src/pattern/` and `src/output/` as React components: piece views (SVG), downloads, projector, calibration, and the geometry tests.
4. Write `PyodideEngine` as a Comlink worker singleton; self-host Pyodide, numpy, and shapely; chart sizes stay precomputed JSON.
5. Build the measurement form and wearer profiles (section 5.5): user inputs for every field the garment needs, how-to-measure text and figure, size-table values as suggestions only, range and consistency checks, the "measurement not confirmed" flag, and saved profiles per wearer.
6. Show the sewing outputs that exist: seam allowances, notches, grainline, fold lines, cut text, ease values, and fabric requirement; show the engine's construction text for D1 to D4.
7. Build A4 tiled output (pieces chosen by the user) and large-format output (sheet size, proposed nesting that the user can rearrange, split or tiling for oversize pieces, cutting dimensions for long rectangles), both with test squares.
8. Extend the projector to show several selected pieces at once, with the cutting workflow of section 7.3 (tick off, single-piece mode, opened fold pieces, fade, resume), and add the guided 100 mm grid test.

Acceptance criteria:

- D1 to D4 at 110, 122, and 152 match the atelier's JSON exactly; custom measurements draft in the worker and match the Python output within 0.1 mm.
- The A4 PDF prints a test square of 100 mm within 0.5 mm on the owner's printer.
- D1 at size 152 lays out on A0 sheets with every piece at true size; the sash is offered as cutting dimensions or a marked split; a 100 mm test square on each sheet measures within 0.5 mm on a print-house print.
- The projector shows three selected pieces at once; the 100 mm grid test passes within 1 mm at the centre and the corners on the owner's projector.
- First load is at most 1 MB of JavaScript, gzipped, before Pyodide is loaded.
- End-to-end tests pass in Chromium and Firefox on Linux and Windows.
- The layout works from 1920 px down to 1280 px wide.

### 10.2 Milestone 1b in detail: studio inspiration

Tasks: project model (schema version 1) in Zustand persisted to IndexedDB, images in their own store; `.zip` export and import; inspiration board (drag and drop photos, sketches, and swatches; text items; a note per item); manual marker with polygon and freehand (perfect-freehand), element type, and note per region; palette tool (presets, colour wheel with OKLCH harmonies, swatch sampling, contrast check, nearest thread colours with the physical-card warning); `brief.md` export and import with `[client]` and `[proposal]` tags; move the atelier's `webapp/` out of the atelier (an atelier PR) once the studio version passes the same tests.

Acceptance criteria: a board with 5 images, 8 regions, and a 5-colour palette saves, reloads, exports, and imports with no loss; the exported `brief.md` passes `python -m dressgen.brief check` in CI.

## 11. Palettes

- **Sources:** presets (folk palettes from the atelier, seasonal), text ("warm earth tones with one bright accent", parsed by keyword rules first), the colour wheel, and colours sampled from a swatch photo (k-means, as in the atelier's `brief palette`).
- **Harmonies:** complementary, split-complementary, analogous, triadic, tetradic, and monochrome, computed in OKLCH so lightness steps look even (inferred choice).
- **Checks:** contrast between neighbouring parts (embroidery on ground, trim on body), with a warning when the lightness difference is too small to read at arm's length; a simulated colour-vision-deficiency view.
- **Matching:** nearest thread colours (DMC, recalled values that must be checked on a physical card) and fabric colour names. Screen colour never equals dyed colour; the app says so next to every match.

## 12. Licences

Decision (owner, 29 December 2026): MIT for code and CC BY 4.0 for patterns, charts, documents, and other content. The owner wants to keep the option to move to AGPL-3.0 later.

- **Allowlist for what we add:** MIT, BSD, Apache 2.0, and CC BY 4.0, each listed in `THIRD_PARTY.md`.
- **Extension for unmodified runtime libraries (review):** the engine runs on Pyodide (MPL-2.0; verified, npm) and shapely, whose GEOS library is LGPL-2.1 (recalled, high). Both are used unmodified and loaded as separate files, which these licences allow in an MIT app if their notices and source links are kept (recalled, medium; not legal advice). They are listed in `THIRD_PARTY.md` with links to their source. Any change to these libraries, or any other copyleft licence, needs the owner's approval first.
- **Not allowed:** Ultralytics YOLO (AGPL-3.0 for code and trained models; verified); RF-DETR variants under PML 1.0 and D-FINE checkpoints trained on Objects365 (verified, vendor blog).
- **Keeping the AGPL-3.0 option open:** the owner can relicense code he wrote; versions already published under MIT stay MIT. The review noted that a sign-off line (DCO) certifies where a change comes from but is a weak licence grant (recalled, medium). Plan: write a short contributor licence agreement (CLA) that grants the right to relicense, and accept outside pull requests only after it is in place. Until then, the relicensing clause in `CONTRIBUTING.md` stays as a statement of intent.
- **Models:** vision models sit behind the `Segmenter` and `Labeller` interfaces, so a model can be swapped without touching the rest of the app.

## 13. Open questions

None for this revision.

Answered on 30 December 2026: hosting is Cloudflare Pages; the owner created the account and connects the repository when milestone 1a has a build (section 4.5). The pilot user has an overlocker (section 5.3). Large prints go to print houses at about A0, with sheets laid out by the user (section 7.2). All body measurements are user inputs, with size-table values only as suggestions (section 5.5).

Deferred until after the pilot (from revision 1): extra components for the first set, detector training on your laptop GPU, Claude in the app, syncing projects to the NAS, and Fashionpedia image rights.

## 14. Risks and what I could not verify

- **Component format (high impact, medium likelihood, inferred):** splitting garments into components with clean seams may need more than one pass; the golden-file regression keeps this honest.
- **Assembly figures (medium impact, medium likelihood, inferred):** generated figures can be hard to read for complex steps (collars, plackets). Mitigation: a hand-drawn figure can replace a generated one per step.
- **Recognition quality (high impact, high likelihood, inferred):** small models trained on adult fashion photos will miss children's folk dress, sketches, and illustrations. Mitigation: pilot first, manual marker, confirm every estimate.
- **Pyodide size and speed (medium, inferred):** 13.9 MB for the Pyodide package (verified, npm), plus numpy and shapely wheels (not measured). Mitigation: load on demand, cache offline.
- **Projector lens distortion (medium, recalled):** keystone calibration does not fix it; the grid test shows it. If corners fail the 1 mm test, use the centre area or sections.
- **Large-format scale (low, inferred):** a print house can scale to fit by mistake, and paper can stretch with humidity; the test square on each sheet catches both.
- **Colour (certain):** screen colour does not equal dyed fabric or thread.
- **Not checked:** numpy and shapely wheel sizes for Pyodide; WebGPU support in Chrome on Linux and in Firefox; Hugging Face CORS headers under cross-origin isolation; EfficientSAM licence and size; current Claude API prices.

## Sources

- Cloudflare Pages limits (25 MiB per file, 20,000 files, 500 builds per month): https://developers.cloudflare.com/pages/platform/limits/
- Cloudflare Pages headers (`_headers`, 100 rules): https://developers.cloudflare.com/pages/configuration/headers/
- ONNX Runtime Web env flags (multi-threading needs `crossOriginIsolated`): https://onnxruntime.ai/docs/tutorials/web/env-flags-and-session-options.html
- npm registry metadata, read 30 December 2026 (licences and versions of pyodide, onnxruntime-web, konva, react-konva, perfect-freehand, culori, react-colorful, zustand, idb-keyval, comlink, i18next, vite-plugin-pwa, coi-serviceworker): https://www.npmjs.com/
- MobileSAM ONNX model card: https://huggingface.co/comet3d/mobile-sam-onnx
- SAM 2 Hiera tiny ONNX model card: https://huggingface.co/SharpAI/sam2-hiera-tiny-onnx
- Fashionpedia: https://fashionpedia.github.io/home
- Fashionpedia on Hugging Face: https://huggingface.co/datasets/detection-datasets/fashionpedia
- Ultralytics licence page: https://www.ultralytics.com/license
- Roboflow, commercially usable detection models: https://roboflow.com/blog/best-commercially-usable-object-detection-models
- WebGPU in major browsers: https://web.dev/blog/webgpu-supported-major-browsers
- Notch by Good Morning Pins (projector cutting workflow, inspiration only): https://notch.goodmorningpins.com
- Engine code read: folk-dress-atelier at commit 937d298 (`geom.py`, `layout.py`, `pattern_out.py`, `web.py`, `seamstress.py`, `checks.py`, `webapp/`); sheet sizes computed from the SVG headers in multicultural-dress-designs `designs/*/patterns/*/`.
