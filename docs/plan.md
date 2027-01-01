# atelier-studio: plan

Status: approved by the owner, 30 December 2026. Milestones 1a and 1b, engine work E1, and phase 2 (section 10.3) are built; the app reads the engine through `dressgen.api`. Phase 3, the pilot, is being prepared: the pilot guide, the seam allowances to confirm, and the feedback form are in [pilot.md](pilot.md). Section 15, import from Pinterest and similar services, is a proposal for the owner's review.

Labels: **verified** means read in a source or computed here; **recalled** means from memory, not checked today; **inferred** means my reasoning. Confidence (high, medium, low) is given where it matters. Sources are listed at the end.

## 1. Goal and users

atelier-studio is a design app that turns inspiration into practical sewing patterns. A user collects written descriptions, sketches, photos, fabric swatches, and colour palettes, marks the elements they like ("the neckline from this photo, the skirt shape from that one"), chooses parametric components, and gets a garment graded to real measurements, with seam checks, assembly instructions, and patterns ready for print, plotter, or projector.

Users, in order: (1) the project owner and a pilot user who is a keen home dressmaker; (2) other home dressmakers and seamstresses; (3) later, people who only want to design and hand the files to a seamstress.

Scope order: children's dresses first, then children's separates, then adult garments. Windows and Linux desktop browsers first (Chrome, Edge, and Firefox), because those are the computers the first users have; the same code later runs on phones as an installed web app, and later still in a thin native iPhone wrapper for LiDAR body measurement.

What the app is not: a tracer. Tracing a photo never gives a pattern that sews. The user (and later a model) identifies an element, maps it to a component with parameters, and confirms each estimate.

## 2. What exists today (verified by reading the repositories)

- **Engine:** `folk-dress-atelier/dressgen`, Python, with the JSON entry point `dressgen.api` (folk-dress-atelier docs/api.md). Blocks (bodice, sleeve, circle radius, skirt length), the component library and spec format (section 8; folk-dress-atelier docs/spec.md), sizes from the Ottobre charts plus custom drafting for children 104 to 152 cm, safety checks, seam checks, the tolerance stack-up, assembly steps, the design brief (`brief.md` with [client] and [proposal] tags, tracing, palette sampling), booklets, embroidery charts, and machine files. D1 to D4 are specs. The engine tests pass, including the golden-file regression (section 8.3).
- **Web app:** atelier-studio (this repository) is the web app. folk-dress-atelier has no web app of its own: it provides the engine and the precomputed chart drafts in `data/api/`.
- **Skills and agents:** seven skills and five agents. They stay in the atelier and keep working without the app.

## 3. What the engine emits for sewing (verified, read in the code and the JSON)

| Item | Engine | Gap for the app |
|---|---|---|
| Seam allowance | Per edge (`Edge.sa`, cm); cutting outline offset with mitred corners. Values: 1.0 cm general and on armholes, 1.5 cm on side and centre-back seams (growth), 0.6 cm on bound necklines, hems 1 to 4 cm. | The allowance stays as drafted; a flag shows when it is below the minimum of the edge's seam type. |
| Seam types | Per edge from the user's equipment (`dressgen/sewing.py`), with fallbacks (overlocker, then zigzag, then hand). | None. |
| Notches | Per edge as arc-length positions, grouped into single, double, and triple notches, each paired with its mate on the other piece across a 1:1 join. | None. |
| Grainline | Per piece, two points; the cut record says bias. | None. |
| Fold lines | Per edge (`fold`), plus internal lines of style `fold`. | None. |
| Other lines and marks | Internal lines `place` (placement), `gather`, `adjust` (lengthen or shorten); marks `button`, `hook`, `buttonhole` (with its length), and `dot` (a padded embroidered dot, with its diameter). | No dart lines yet (no darts in D1 to D4). |
| Cut counts | Structured cut record: count, mirror, on fold, bias, lining, and interfacing layers, plus the English text as a code. | None. |
| Piece labels and messages | Codes with parameters; the English table is `data/api/strings_en.json`. | None. |
| Ease | Ease table per draft (body and finished values); the defaults are `EASE` in `dressgen/garments.py`. | None. |
| Fabric requirement | `layout.yardage()`: width and shrinkage from the user's fabric (width guessed from the fabric name when not given, and flagged), shelf packing with 1 cm gaps, a 5 cm frame around embroidered pieces, plus 10 %, rounded up to 0.1 m. | None. |
| Seam finishes | Per edge: the seam type of each joint, from its component or the spec's seam choice, with the allowance of that type. | None. |
| Assembly steps | Ordered steps generated from the components, as codes, with pieces, joined edges, notches, seam type, and a figure flag (section 6). | The app draws the figures from the piece geometry. |
| Checks | Safety and fit checks (head through every pulled-on opening, hem clearance 15 cm, tie ends 35 cm, gorset straps inside the blouse shoulder), seam checks (section 8.2), the tolerance stack-up (section 5.4), and assembly checks (section 6); messages as codes. | None. |
| A4 tiles | `tile_pdf()`: A4 portrait, 1 cm printer margin, 1 cm overlap with dashed guides, tile names A1, A2, and so on, a 10 cm test square on tile A1. | A4 only. The app tiles on any page size the user picks (section 7.1). |
| Plotter | `a0_pdf()` writes the whole packed sheet at 1:1. The sheets are 132 to 197 cm wide and 134 to 277 cm long (computed from the SVG headers of D1 to D4). | Larger than A0 (84.1 × 118.9 cm, ISO 216; recalled, high), the size print houses use. Needs sheets laid out by the user (section 7.1). |

## 4. Architecture

### 4.1 Key decisions

1. **Two repositories.** atelier-studio (the app, TypeScript) uses folk-dress-atelier (the engine, Python) as a git submodule at `engine/`, pinned to a tested commit. Engine changes are made in the atelier with their own PR; the app then moves the pointer.
2. **Engine stays in Python.** The geometry (shapely, numpy) and the tests would take weeks to port, with new bugs. The app calls the engine through one TypeScript interface, `Engine`, with `PyodideEngine` (in a Web Worker) now and `HttpEngine` (a small Python service) later for phones.
3. **Engine returns codes, not prose.** Every flag, piece name, step, and label comes back as a code with parameters, for example `{code: "safety.hem_clearance", values: {cm: 15.2, min: 15}}`. The app turns codes into text through i18next. The atelier's booklets keep their own English text through the same code table.
4. **Design data stays on the device.** Projects live in the browser (IndexedDB) and leave only by an explicit export or, later, an explicit "Ask Claude" action that names what is sent.

### 4.2 Front end: React, TypeScript, Vite

| Need | Choice | Licence | Note |
|---|---|---|---|
| Framework | React with TypeScript, built by Vite | MIT (recalled, high) | Large ecosystem and wide use. |
| Pattern pieces, flats, assembly figures | Plain SVG in React components | n/a | Pieces are vector data in cm; SVG prints and exports at true size. |
| Inspiration board and marker | Konva through react-konva; strokes from perfect-freehand | MIT (verified, npm) | Canvas only where it helps: many images, masks, freehand strokes. |
| State | Zustand, persisted to IndexedDB | MIT (verified, npm) | Image blobs are stored in their own IndexedDB store, not in the state, so the state stays small. idb-keyval (Apache 2.0, verified, npm) for storage. |
| Colour | culori for colour spaces and OKLCH; react-colorful for the picker | MIT (verified, npm) | |
| Workers | Comlink | Apache 2.0 (verified, npm) | Each worker (engine, vision) is a module-level singleton, created once. React StrictMode mounts components twice in development; a worker made inside a component would load Pyodide twice (recalled, high). |
| Installable app | vite-plugin-pwa | MIT (verified, npm) | Offline cache for the app shell, chart data, Pyodide, and models. |
| Text | i18next and react-i18next | MIT (verified for i18next, npm) | English only now; all strings behind keys. |
| Tests | Vitest for units; Playwright for end-to-end in Chromium and Firefox on Linux and Windows runners | MIT and Apache 2.0 (recalled, high) | |

Budget: the first load, before Pyodide or any model, is at most 1 MB of JavaScript, measured gzipped. Pyodide and models load only when the user needs them.

### 4.3 Repository layout

```
atelier-studio/
  engine/                 git submodule: folk-dress-atelier (Python engine, skills, agents)
  src/
    model/                project data model, schema, migrations
    engine/               Engine interface, PyodideEngine (worker), HttpEngine (later)
    pattern/              piece views (SVG), labels, legend, downloads
    output/               print (page size, fit or tile, sheet layout), projector (area, calibration, multi-piece view)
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
  ready(): Promise<void>;                                   // loads Pyodide and the engine once
  draft(req: DraftRequest): Promise<ApiDraft | ApiError>;   // example design or spec; size or measurements;
                                                            // equipment, fabric widths, output
  transfer(key: string, scale: number, spec: DesignRef, size: string | Measurements): Promise<string>;
}

interface Draft {
  pieces: Piece[];                  // section 5.2
  seams: Seam[];                    // joined edge pairs, lengths, difference
  ease: EaseRow[];                  // body measure, ease added, finished measure, per location
  fabrics: FabricNeed[];            // per fabric: width, length, buy length
  assembly: Step[];                 // section 6
  tolerances: ToleranceRow[];       // section 5.4
  checks, seamChecks, assemblyChecks, flags;  // codes with parameters, rendered
  flat: Flat;                       // front flat for the live view
}
```

The Python side has one entry point, `dressgen.api`, that takes and returns JSON, so the worker, a future HTTP service, and the command line call the same function. The component catalogue (`components.json`) and the chart sizes of D1 to D4 with the default equipment are precomputed JSON, so the app shows them without loading Pyodide.

### 4.5 Hosting: Cloudflare Workers

- **Reason:** the vision stages need cross-origin isolation, and GitHub Pages cannot set custom response headers (recalled, high). Multi-threaded ONNX Runtime Web needs the page to be cross-origin isolated, which needs the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers; without them ONNX Runtime Web runs single-threaded (verified for the condition, ONNX Runtime docs; the headers are recalled, high). Pyodide itself does not need cross-origin isolation (recalled, high).
- **Cloudflare, free plan:** a `_headers` file sets any header for any path, up to 100 rules (verified, Cloudflare Pages docs; Workers static assets read the same file, recalled, high); 25 MiB per file (verified for Pages, Cloudflare docs; the same limit for Workers static assets is recalled, high). The repository is a Cloudflare Worker with Workers Builds: each push to `main` updates the live site, https://atelier-studio.s5fjt2rvcn.workers.dev, and each pull request gets a preview build. `wrangler.jsonc` serves the static assets from `dist/` with the `_headers` file; pull request builds run `wrangler versions upload`, which needs that file (verified with wrangler 4.177.0, dry run). No API token passes through Claude sessions.
- **Consequence of the 25 MiB limit:** the MobileSAM encoder is 28.0 MB (26.7 MiB, computed), over the limit. Quantised to 8 bits it is about a quarter of that (inferred). Plan: quantise models, and fetch any large file from Hugging Face with CORS, which cross-origin isolation allows (recalled, medium).
- **Pyodide files:** self-host the Pyodide core and the numpy and shapely wheels with the app, so the engine does not depend on a CDN and the files fall under the same headers. The Pyodide npm package is 13.9 MB unpacked (verified, npm registry, version 314.0.8, MPL-2.0); the numpy and shapely wheels were not measured.

### 4.6 Data model of a design project

- **project:** id, title, schema version, created and modified times, freedom level (strict, guided, open, as in the atelier brief).
- **wearer:** label (no child's name in shared files), age group, and a saved measurement profile: every measurement in cm with its source (tape, scan, size-table suggestion, or estimate), its status (confirmed or suggested), and the date. Scan values never overwrite tape values. A project can hold several wearers; a wearer profile can be reused across projects (section 5.5).
- **equipment:** sewing machine (straight and zigzag), overlocker (3 or 4 thread), coverstitch, hand only. It sets which seam types the app offers (section 5.3).
- **fabrics:** per role (main, contrast, lining, interfacing): fibre, weight, width in cm, nap or one-way print, pre-wash shrinkage in % (measured or default).
- **inspiration[]:** id, kind (photo, sketch, swatch, text), source tag (client or proposal), position and size on the board, image reference (blob id in the image store, type, pixel size, file name) or text, the user's note, and regions[].
- **region:** id, number within the image, polygon or freehand outline (points as fractions of the image size; the freehand input stroke is kept), element type (neckline, collar, sleeve, bodice, waist, skirt, hem, trim, motif, colour), note, source (user, segmenter, labeller, Claude), confidence, status (proposed or confirmed), mean colour (colour regions), and width in mm at size 110 (motif regions).
- **palette:** swatches[] (name, sRGB hex, role, source, status proposed or confirmed). OKLCH values, harmonies, contrast, and the nearest thread are computed from the hex code, not stored.
- **spec:** garment type, components[] (slot, type, parameters with units, `fromRegion` link), seam choices per joint, allowance overrides, tolerance settings, closures.
- **checks:** the flags from the last draft, each with status open, fixed, or accepted. The app never hides a safety flag.
- **output settings:** print: page size (preset or custom width and length), orientation, printer margin, tile overlap, sheet layout, and the test-square result per printer and page size; projector: area width and length in cm, usable area, four-corner calibration, grid-test result, and selected pieces.
- **brief lines:** other brief items (occasion, traditions, must keep, must avoid, and so on), kept as written.
- **brief export:** every board image, note, region, and confirmed swatch or measurement becomes a `[client]` line in `brief.md` (images in the Inspiration, Sketches, and Palette sections; regions in Garments, Motifs, or Palette by element type); every value the user has not confirmed becomes a `[proposal]` line. The `.zip` project file holds `brief.md`, the images in `brief/`, crops of motif regions, and `project.json` (the whole project and its wearer), so it is also a complete atelier design folder.

## 5. Sewing outputs on every pattern

### 5.1 Terms (one term per concept)

- **Sewing line:** the line the needle follows. The engine drafts pieces as sewing lines.
- **Seam allowance:** the distance from the sewing line to the cutting line, per edge. It depends on the seam type.
- **Cutting allowance:** extra fabric outside the cutting line for pieces that are rough-cut first: a 5 cm frame margin around a piece that is embroidered before cutting (engine today), and a shrinkage allowance when the fabric is not pre-washed.
- **Layout margin:** the gap between pieces in a cutting layout or on a print sheet (1 cm in the engine's yardage layout, 2 cm on the pattern sheet; verified), and the contingency added to the fabric length (10 % today; verified).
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

The user's equipment decides which seam types the app offers; each type sets a default seam allowance and a finish. The pilot user has an overlocker, so overlocked finishes are available in the pilot. The values below are the engine's defaults and minimums (folk-dress-atelier `dressgen/sewing.py`, `DEFAULT_SA` and `SEAM_TYPES`; verified, read in the code), which are recalled home-sewing practice (medium confidence). A component can give one edge its own allowance, for example 1.5 cm on growth seams. The pilot user confirms the table before the pilot toile ([pilot.md](pilot.md), section 8).

| Seam type | Equipment | Default allowance (cm) | Minimum (cm) | Use |
|---|---|---|---|---|
| Plain seam, edges overlocked | overlocker (else zigzag, else hand) | 1.0 | 0.6 | Skirt seams, armholes |
| Plain seam, pressed open, edges overlocked | overlocker (else pinked or zigzagged) | 1.5 | 1.0 | Seams with an opening or growth room |
| French seam | machine | 1.0 | 1.0 | Lawn, voile, linen blouses |
| Flat-felled seam | machine | 1.5 | 1.5 | Strong seams on linen and cotton |
| Gathered seam, overlocked | overlocker (else zigzag) | 1.0 | 1.0 | Skirt to bodice, frills, tiers |
| Enclosed in a waistband or band | machine | 1.0 | 0.6 | Waist edges under a band |
| Plain seam inside a lining | machine | 1.0 | 0.6 | Gorset, inset band |
| Bias-bound edge | machine | 0.6 | 0.6 | Necklines, armholes |
| Faced or lined (bagged) edge | machine | 0.6 | 0.6 | Gorset, huipil, collars |
| Edge turned under and topstitched | machine | 1.0 | 0.6 | Bands |
| Hem: double fold, rolled, catch-stitched, or lined | machine or hand | 2.0, 1.0, 4.0, or 2.5 | 1.0, 1.0, 2.0, or 1.0 | All hems |

When a seam type changes, the engine recomputes the cutting outline, the seam lengths, the fabric requirement, and the assembly steps.

### 5.4 Ease, fabric requirement, and tolerances

- **Ease table:** for each garment and age group, the ease added at chest, waist, hip, upper arm, and sleeve cap, with the body measure and the finished measure. Children's ease defaults come from the engine; the adult table comes in phase 8.
- **Fabric requirement:** per fabric, from the user's fabric width (not guessed from the name), with nap direction, cutting allowances, pre-wash shrinkage, layout margins, and the 10 % contingency; shown as a cutting layout and a buy length rounded up to 0.1 m.
- **Tolerances:** each step has a stated tolerance. The engine adds them up for the measures that must fit (head through the neck opening, chest, waist) and flags a design whose margin is smaller than the stack-up.

| Step | Tolerance (proposed) | Label |
|---|---|---|
| Drafting (engine numerics) | 0.1 mm | inferred |
| Print scale (any page size) | 100 mm test square on each sheet and on the first page of each tiled set within 0.5 mm | inferred |
| Projector | 100 mm grid within 1 mm at the centre and at the four corners of the usable area | inferred |
| Cutting | 2 mm off the cutting line | inferred |
| Stitching | 3 mm off the sewing line | inferred |

Example (computed from the proposed values): two side seams cross the chest; each seam moves both pieces, so the girth changes by twice the stitching error per seam. With 3 mm per seam the worst case is ±12 mm and the root-sum-square is ±8.5 mm. That is small against 80 to 100 mm of chest ease, but large against a neck opening that must clear the head by 50 mm, so the head check uses the worst case.

### 5.5 Body measurements are user inputs

Head, neck, upper arm, chest, waist, leg lengths, wrist, and every other body measurement are entered by the user. None is hard-coded for a wearer.

- **Engine (verified, `dressgen/sizes.py`):** custom drafting requires height, chest, waist, hip, back waist length, arm length, shoulder length, and waist to floor. Neck, upper arm, wrist, and head are optional; when they are missing, the engine estimates them from chest or height and adds a warning. Range checks (`RANGES`) and consistency checks (waist against chest, hip against waist, back waist against height) exist.
- **Fields:** height, chest, waist, hip, back waist length (C7 to waist), shoulder length, arm length, upper arm, wrist, neck, head, waist to floor, and the finished skirt length; later, for separates and adults, inside leg, waist to knee, crotch depth, and bust measurements. The form shows only the fields the current garment needs, and lists any field that a later step will need.
- **How to measure:** each field has a short instruction (the engine's text today) and a figure that shows where the tape goes, drawn for the app.
- **Standard sizes as a starting point:** the user can pick a standard children's size by height. The app fills every field with that size's values as greyed suggestions, and the user confirms or replaces each one. European children's sizes are named by body height in cm (EN 13402; recalled, medium) and come in 6 cm steps: 92, 98, 104, 110, 116, 122, 128, 134, 140, and so on. Sizes such as 120 are not steps, so the picker shows the steps clearly. It also takes any height, in which case values are interpolated between the two nearest sizes and marked as interpolated.
- **Size table source:** the engine's sizes come from the Ottobre design size charts: pre-schoolers 92 to 122 cm and girls 128 to 170 cm (verified, `dressgen/sizes.py` and the girls chart: 128 to 170 cm in 6 cm steps, with chest, waist, hip, back waist length, arm length, outside leg length, and shoulder length). The engine holds every row of both charts. Neck, upper arm, wrist, and head are not in the charts; the engine derives them from chest or height (inferred formulas), so they always show as estimates, never as table values.
- **Size range:** the picker offers 104 to 140 cm first, the range that custom drafting is tested on today; sizes outside it open after the regression grid (section 8.3) covers them.
- **Suggestions:** a value from a size table, or an engine estimate, appears greyed with its source and needs one action from the user to confirm or replace it. The app drafts with suggested values for a preview, but every pattern view, sheet, and projector session shows a "measurement not confirmed" flag until all the values that the garment uses are confirmed.
- **Checks:** range checks and consistency checks run as the user types; a value outside the range gives a warning, not a block. A value that differs by more than a set step from the last saved value of the same wearer asks for a second look (growth is expected; a typing error is more likely, inferred).
- **Profiles:** measurements are saved per wearer, with the date, so a later project for the same child starts from the last values and shows how old they are.
- **Engine report (E1):** the engine reports, for every draft, which values it used and the source of each (user, size table, estimate, or default rule), so the app never draws a pattern from an estimate without saying so.

## 6. Assembly instructions with figures

- **Source:** each component brings its own assembly steps as data: action code, pieces, edges joined, notches to match, seam type and allowance, press instruction, and finish. The engine orders the steps from a dependency graph (for example: stay-stitch, darts, shoulder seams, collar, neckline finish, sleeves, side seams, skirt, waist join, closure, hem).
- **Figures:** each step gets an SVG figure drawn from the real piece geometry: the pieces in the step, right side and wrong side shown by tone, the joined edges highlighted, the matching notches marked, and an arrow for the stitching direction. A step with no useful figure (for example "press the seam open") says so and shows the result of the previous figure.
- **Text:** steps in Simplified Technical English, one action per step, rendered from codes through i18next.
- **Outputs:** on screen beside the pieces, and as an A4 PDF assembly booklet.
- **Checks:** every piece appears in at least one step; every seam edge is joined exactly once; every notch named in a step exists on both pieces; the seam type in the step matches the edge.
- **D1 to D4:** their current text steps (`seamstress.SEWING`) become the first step library and the regression reference for wording.

## 7. Getting the pattern onto fabric

### 7.1 Print at 1:1 on any page size

One print output serves home printers, plotters, and print houses: the user picks a page size, and the app puts each selected piece on one page where it fits or tiles it across several pages of that size. One dialog keeps the rules for scale, margins, and test squares the same on every printer.

- **Page size:** A4, A3, A2, A1, or A0 (ISO 216; A0 = 84.1 × 118.9 cm; recalled, high), or a custom width and length in cm (for example a 91.4 cm roll). Portrait or landscape: the app picks the orientation that needs fewer pages, and the user can change it. The app keeps the last choice per printer; the first default is A4, because most home dressmakers print at home (inferred).
- **Printer margin:** the unprinted edge of the page, 1 cm by default (the engine's value), set by the user per printer.
- **Pieces:** the user chooses which pieces to print, so a single piece can be printed alone.
- **Fit or tile:** a piece whose cutting outline fits inside the printable area of one page goes on one page. A piece that does not fit is tiled across several pages of the same size, with a 1 cm overlap, dashed overlap guides, match marks, tile names (column letter and row number, for example A1, B2), and a tile map on the first page of the set. Pieces are never scaled.
- **Several pieces per sheet:** the app proposes a nesting of the pieces that fit on a page, on as few pages as it can, with the layout margin; the user moves pieces between sheets, moves and turns them on a sheet (grainline kept visible), and adds or removes sheets.
- **Test squares:** a 10 cm test square on every output: on each sheet, and on the first page of each tiled set (the page with the tile map, so the square never covers pattern lines), measured before the rest is used. A sheet whose pieces leave no free corner says which page of the job carries the square. Every page also carries a 10 cm scale bar, so a page printed at the wrong scale is found before it is cut. The app records the measured value per printer and page size and warns at more than 0.5 mm error.
- **On every page:** the page number (for example 2 of 9), the design title and size, the legend, and the label of each piece on it.
- **Long rectangles:** a sash, waistband, or ruffle strip can be given as cutting dimensions only, with no paper piece, instead of being tiled.
- **Output:** one PDF per print job (one page per sheet or tile, at true size) and SVG; the app tells the user to print at 100 % (actual size) and to measure the test square.
- **Today's D1 to D4:** at size 152, every piece fits one A0 sheet except two long rectangles: the D1 sash (138.0 × 33.3 cm) and the D3 ruffle strip (138.0 × 20.1 cm, cut 3) (computed from the cutting outlines in the chart JSON). Both suit cutting dimensions.

### 7.2 Projector

- **Projection area:** the user marks the corners of the area the projector covers on the cutting table (for example with tape), measures its width and length in cm, and enters them. The app stores the area with the calibration in the output settings, so the same table setup is used again.
- **Calibration:** the user drags the four projected corners onto the four marks; the app maps the entered area to them. A larger area gives a smaller scale error for the same corner error (inferred). Four-corner calibration corrects keystone only. It does not correct lens distortion (recalled, high).
- **Acceptance test:** project a 100 mm grid, measure it on the table with a steel rule, and accept when every 100 mm square is within 1 mm at the centre and at the four corners of the usable area. The app guides the test and stores the result with the calibration.
- **Usable area:** when the corners fail the grid test, the user shrinks the usable area, for example to the centre, by entering a smaller width and length or by dragging its edges; the grid test then runs on the usable area. Layout and sections use the usable area; the calibration stays as it is.
- **Pieces in the area:** the user selects one piece or several pieces; the app places them within the usable area at 1:1. Each can be moved, turned, and mirrored; the app keeps them from overlapping and inside the area, and shows the grainline of each one, so they can be laid on the fabric grain. When the selected pieces do not fit together, the app shows the ones that fit and lists the rest as the next set.
- **A piece larger than the area:** the app splits it into sections that fit the usable area and share 3 cm, with chalk crosses every 10 cm, so the user cuts one section, moves the fabric, and lines up the shared strip.

Cutting workflow, inspired by Notch, a browser projector app by Good Morning Pins (https://notch.goodmorningpins.com, public feature page). The ideas below come from its feature description; no code, text, or images are copied, and its calibration method and accuracy are not published, so our calibration and grid test stay as above.

- **Show selected or all:** show only the selected pieces, or the whole pattern, on the table.
- **Tick off cut pieces:** a piece marked as cut fades, so the user sees what is left; the cut list follows the cut record (for example the second of "Cut 2 (mirror)" stays open until it is cut).
- **Single-piece mode:** choosing a piece moves the others aside; the piece moves, turns in small steps (for example 1° or 2°, to match the fabric grain), and flips for the mirror piece.
- **Open a fold piece:** a piece cut on the fold can be shown opened out (both halves mirrored along the fold line), for single-layer cutting and for placing embroidery or a print. Our pieces already carry their fold edges (section 3), so the app does this without the user drawing the fold.
- **Fade to see the fabric:** one key or tap fades the projection to show the fabric and the chalk marks; the next brings it back.
- **Resume:** the app keeps which pieces are cut, their positions, and the current section, and resumes after a break.
- **Local only:** projector sessions stay in the browser like the rest of the project (section 4.1).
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

Collar neck edge against bodice neckline (difference under 0.3 cm, inferred); sleeve cap against armhole with cap ease within a range per sleeve type; skirt waist after gathers against bodice waist; a separate skirt against its waistband (gathers at least 1.3 : 1, other skirts within the waist tolerance); head circumference through the neckline plus closure opening, and through a cut neck opening such as the huipil's, with the tolerance stack-up (section 5.4); hem clearance and ribbon length (existing checks). The engine's docs/api.md lists every check with its code.

### 8.3 Regression rule

1. Golden JSON in folk-dress-atelier `tests/golden/` holds the approved patterns: every piece of D1 to D4 at sizes 110, 122, and 152, plus custom drafts at 104, 116, 128, and 140 cm. A pattern change replaces only the pieces it changes, after the owner approves it.
2. When D1 to D4 are written as specs, each piece must meet all of these against the golden JSON: symmetric Hausdorff distance at most 1 mm between the sewing outlines and between the cutting outlines; each seam length within 0.5 mm; notch positions within 1 mm; grain angle within 0.5°; cut records, fold flags, and seam allowances identical.
3. New combinations: the first component set has 4 × 6 × 3 × 6 × 4 × 5 × 3 = 25,920 combinations, or 129,600 drafts at five sizes (computed). That is too many to run on every change. Instead: a compatibility table removes invalid pairs (for example a frill collar on a boat neck); pairwise sampling covers every pair of component types (about 40 combinations, inferred); a size grid covers 104 to 140 cm in 6 cm steps plus the chart sizes. Every sampled draft must pass the seam checks and the assembly checks.

## 9. Element recognition (vision), after the pilot

The pilot needs no model: the manual marker plus a manual choice of components is enough to make a toile. The vision stages stay in the plan but start only when the pilot shows where they would help.

- **Stage A, manual marker (milestone 1b):** the user draws a polygon or freehand outline and picks the element type. No download; gives labelled data for later testing.
- **Stage B, click-to-segment (phase 4, if the pilot asks for it):** a promptable segmenter returns a mask for a click. Candidates: MobileSAM (Apache 2.0; ONNX encoder 28.0 MB, decoder 16.5 MB; verified, model card) and SAM 2.1 Hiera tiny (Apache 2.0; encoder 2 to 3 s, decoder 0.1 to 0.5 s per point in Chrome with WebGPU; verified, model card). Runs in a worker with ONNX Runtime Web (MIT, verified, npm), WebGPU where available, WebAssembly otherwise.
- **Stage C, garment-part labels (phase 5, if the pilot asks for it):** a permissive detector (RF-DETR Seg or RT-DETR, Apache 2.0 per a vendor blog; check each licence file) fine-tuned on Fashionpedia (48,825 images, 27 categories, 19 parts; verified) and on our own labelled boards, without images from other sites unless their licence allows it (section 15.6). Not Ultralytics YOLO (AGPL-3.0, including trained models; verified, Ultralytics page).
- **Stage D, region to parameters (phase 5):** pose landmarks (for example MediaPipe Pose, Apache 2.0, recalled) give ratios such as neckline depth over shoulder-to-waist; the app maps ratios to component parameters with a confidence and a slider. Nothing is used until the user confirms it.
- **Claude as an optional helper:** now, export the board and work on it in Claude Code with the atelier skills (Claude writes `[proposal]` lines into `brief.md`); later, a small service holds an API key and the user presses "Ask Claude" on one item after seeing what will be sent.
- **WebGPU on the target platforms:** support in Chrome on Linux and in Firefox on Windows and Linux was not checked (recalled, low); the WebAssembly path must work everywhere.

## 10. Phases

Each phase ends with a PR, tests, and a short demo note. Engine changes are made in folk-dress-atelier first.

| Phase | Delivers | Tested by |
|---|---|---|
| 0. Plan | This document | owner's review |
| 1a. Studio core | React scaffold, engine submodule, D1 to D4 patterns migrated, `PyodideEngine`, measurement form, print output on any page size (fit or tile, sheets laid out by the user), projector with a measured area and several pieces, display of the sewing outputs the engine already has | section 10.1 |
| E1. Engine refactor (beside 1a) | Golden JSON frozen; `dressgen.api` JSON entry point; codes in place of English strings; a report of the measurement values used and their source; structured cut records, notch kinds and pairs, seam types per edge; ease table and fabric requirement from fabric width | golden-file regression (section 8.3); existing 33 tests |
| 1b. Studio inspiration | Inspiration board, manual marker, palettes, `brief.md` export and import, project file export and import | section 10.2 |
| 2. Component library: children's dresses | Spec format, components, seam checks, assembly steps with figures, tolerance stack-up, equipment-based seam types; component picker and live flat in the app; D1 to D4 as specs | regression rule (section 8.3); assembly checks (section 6) |
| 3. Pilot | The pilot user designs one child's dress from her own board with the manual marker and manual component choice; toile; seamstress-consultant review | the toile; every review finding is fixed; a note on whether vision would have helped |
| 4. Click-to-segment (only if the pilot asks) | Stage B in a worker | timing on the target desktops; mask overlap against hand-drawn masks on 30 test images |
| 5. Labels and parameters (only if the pilot asks) | Stages C and D | precision and recall per class; parameter error on 30 hand-measured images |
| 6. Children's separates | Tops, skirts, and trousers as components | as phase 2 |
| 7. Phone | Responsive layout, touch marker, installable app, `HttpEngine` option; later a native iPhone wrapper for LiDAR measurement suggestions | device tests; scan against tape |
| 8. Adults | Women's measurement set, adult blocks, adult ease table, grading; toile always required | as phase 2, plus a pilot toile |

Order note: phases 7 and 8 can swap if the pilot user wants adult garments before a phone app.

### 10.1 Milestone 1a in detail: studio core

Tasks:

1. Add folk-dress-atelier as the submodule `engine/`; add a build step that copies the engine files and the precomputed chart JSON.
2. Scaffold React, TypeScript, and Vite; ESLint, Prettier, Vitest, Playwright; i18next with `en.json`; GitHub Actions for tests; the `_headers` file for Cloudflare; a note in README.md with the build settings for the owner's Git connection.
3. Port the atelier web app into `src/pattern/` and `src/output/` as React components: piece views (SVG), downloads, projector, calibration, and the geometry tests.
4. Write `PyodideEngine` as a Comlink worker singleton; self-host Pyodide, numpy, and shapely; chart sizes stay precomputed JSON.
5. Build the measurement form and wearer profiles (section 5.5): user inputs for every field the garment needs, how-to-measure text and figure, size-table values as suggestions only, range and consistency checks, the "measurement not confirmed" flag, and saved profiles per wearer.
6. Show the sewing outputs that exist: seam allowances, notches, grainline, fold lines, cut text, ease values, and fabric requirement; show the engine's construction text for D1 to D4.
7. Build the print output of section 7.1: page size (A4 to A0 or custom), orientation, printer margin, pieces chosen by the user, fit on one page or tile across several, proposed nesting that the user can rearrange, cutting dimensions for long rectangles, test squares, scale bars, and the tile map.
8. Extend the projector as in section 7.2: projection area entered by the user and stored with the calibration, usable area, several selected pieces at once within it, sections for pieces larger than the area, the cutting workflow (tick off, single-piece mode, opened fold pieces, fade, resume), and the guided 100 mm grid test.

Acceptance criteria:

- D1 to D4 at 110, 122, and 152 match the atelier's JSON exactly; custom measurements draft in the worker and match the Python output within 0.1 mm.
- For A4, A3, A0, and one custom size, an automated test checks that every page keeps its content inside the printable area and that the tiles of each piece, joined at their overlaps, rebuild the piece outline within 0.1 mm.
- D1 at size 152 tiled on A4 prints a test square of 100 mm within 0.5 mm on the owner's printer.
- D1 at size 152 lays out on A0 sheets with every piece at true size; the sash is offered as cutting dimensions or tiles; a 100 mm test square on each sheet measures within 0.5 mm on a print-house print.
- With the owner's measured area entered, the projector shows three selected pieces at once inside it, shows a piece larger than the area in sections that fit, and passes the 100 mm grid test within 1 mm at the centre and the corners of the usable area on the owner's projector.
- First load is at most 1 MB of JavaScript, gzipped, before Pyodide is loaded.
- End-to-end tests pass in Chromium and Firefox on Linux and Windows.
- The layout works from 1920 px down to 1280 px wide.

### 10.2 Milestone 1b in detail: studio inspiration

Tasks: project model (schema version 1) in Zustand persisted to IndexedDB, images in their own store; `.zip` export and import; inspiration board (drag and drop photos, sketches, and swatches; text items; a note per item); manual marker with polygon and freehand (perfect-freehand), element type, and note per region; palette tool (presets, colour wheel with OKLCH harmonies, swatch sampling, contrast check, nearest thread colours with the physical-card warning); `brief.md` export and import with `[client]` and `[proposal]` tags; move the atelier's `webapp/` out of the atelier (an atelier PR) once the studio version passes the same tests.

Acceptance criteria: a board with 5 images, 8 regions, and a 5-colour palette saves, reloads, exports, and imports with no loss; the exported `brief.md` passes `python -m dressgen.brief check` in CI.

### 10.3 Phase 2 in detail: component library for children's dresses

Engine tasks (folk-dress-atelier, first):

1. Spec format version 1 (folk-dress-atelier docs/spec.md): an outfit of garments (dress, blouse, vest, overblouse, skirt, petticoat, sash, band), each with components per slot, parameters, fabric, and seam choices per joint; validation with codes; a compatibility table (`excludes`, `needs`).
2. Components of section 8.1 as parametric functions with ranges and defaults, explicit joins, and their own assembly steps; the D1 to D4 garments as components (blouse, princess vest, peplum tabs, huipil, waistband, placket, petticoat, rebozo sash, ring band).
3. Seam checks (section 8.2), the opening over the head and the waist over the shoulders for every pulled-on garment, and tie ends for every tie.
4. Tolerance stack-up (section 5.4): root-sum-square against the ease for girths, worst case against the margin for openings; print or projector scale.
5. Assembly steps (section 6) ordered by phase, with pieces, joined edges, notches, seam type, and a figure flag; assembly checks.
6. Seam types from the equipment, with the allowance of the chosen type on both joined edges.
7. A generic front flat from the pieces, for the live view.
8. D1 to D4 rewritten as specs; regression rule 8.3 items 2 and 3 in the tests (pairwise sample, size grid 104 to 140 cm in 6 cm steps plus 152 cm).

App tasks (atelier-studio):

1. Project schema version 2: the project's spec, equipment, and fabric widths; projects of version 1 open and gain an empty spec.
2. Design view: start from an example design or a blank dress; per garment, a choice per slot from the catalogue, the parameters with their units and ranges, the compatibility errors at once, and the safety limits; a live front flat drafted in the worker after each change; the checks, seam checks, and tolerance rows beside it.
3. Equipment (machine, overlocker, coverstitch, hand) and fabric widths per project; every draft sends them, so seam types and the fabric requirement follow them.
4. The pattern, print, and projector views draft the project's design at a chart size or for a wearer, in the worker.
5. Assembly view: ordered steps with a figure per step drawn from the piece geometry (section 6): the pieces of the first join, right side and wrong side by tone, joined edges highlighted, matching notches marked, and an arrow for the stitching direction; steps without a figure say so.
6. Tolerance table, seam checks, and assembly checks in the pattern view; no check is hidden.

Acceptance criteria:

- Engine: D1 to D4 drafted from their specs meet regression rule 8.3 item 2 at every golden size; every pairwise sample passes the checks, seam checks, tolerance rows, and assembly checks on the size grid; the step wording of D1 to D4 matches its golden file.
- App: a dress made in the Design view from components saves, reloads, exports, and imports with no loss; changing a slot or a parameter redraws the flat; an incompatible choice shows the engine's error code text; the assembly view draws a figure for every step that has one; unit tests cover the spec editing, the figure placement, and the schema migration; the end-to-end tests pass in Chromium and Firefox on Linux and Windows; first load stays at most 1 MB of JavaScript, gzipped.

Not in phase 2: a back view of the flat; figures drawn by hand; the `fromRegion` link from a component to a board region; allowance overrides apart from the seam choice; fibre, weight, nap, and shrinkage per fabric role; and toiles of the new components (phase 3).

## 11. Palettes

- **Sources:** presets (folk palettes from the atelier, seasonal), text ("warm earth tones with one bright accent", parsed by keyword rules first), the colour wheel, and colours sampled from a swatch photo (k-means, as in the atelier's `brief palette`).
- **Harmonies:** complementary, split-complementary, analogous, triadic, tetradic, and monochrome, computed in OKLCH so lightness steps look even (inferred choice).
- **Checks:** contrast between neighbouring parts (embroidery on ground, trim on body), with a warning when the lightness difference is too small to read at arm's length; a simulated colour-vision-deficiency view.
- **Matching:** nearest thread colours (DMC, recalled values that must be checked on a physical card) and fabric colour names. Screen colour never equals dyed colour; the app says so next to every match.

## 12. Licences

MIT for code and CC BY 4.0 for patterns, charts, documents, and other content. The option to move to AGPL-3.0 later stays open.

- **Allowlist for what we add:** MIT, BSD, Apache 2.0, and CC BY 4.0, each listed in `THIRD_PARTY.md`. The PSF licence is also allowed for unmodified bundled libraries, such as the CPython standard library inside Pyodide.
- **Exception for unmodified runtime libraries:** the engine runs on Pyodide (MPL-2.0; verified, npm) and shapely, whose GEOS library is LGPL-2.1 (recalled, high). Both are used unmodified and loaded as separate files, which these licences allow in an MIT app if their notices and source links are kept (recalled, medium; not legal advice). They are listed in `THIRD_PARTY.md` with links to their source. Any change to these libraries, or any other copyleft licence, needs the owner's approval first.
- **Not allowed:** Ultralytics YOLO (AGPL-3.0 for code and trained models; verified); RF-DETR variants under PML 1.0 and D-FINE checkpoints trained on Objects365 (verified, vendor blog).
- **Keeping the AGPL-3.0 option open:** the owner can relicense code he wrote; versions already published under MIT stay MIT. A sign-off line (DCO) certifies where a change comes from but is a weak licence grant (recalled, medium). So: write a short contributor licence agreement (CLA) that grants the right to relicense, and accept outside pull requests only after it is in place. Until then, the relicensing clause in `CONTRIBUTING.md` stays as a statement of intent.
- **Models:** vision models sit behind the `Segmenter` and `Labeller` interfaces, so a model can be swapped without touching the rest of the app.

## 13. Decisions for later

These wait for evidence from the pilot (phase 3): more components for the first set; whether to train a garment-part detector on the owner's laptop GPU; whether to add an "Ask Claude" service; whether to sync projects to the NAS; and whether the Fashionpedia image terms allow training and sharing weights.

## 14. Risks and what I could not verify

- **Component format (high impact, medium likelihood, inferred):** splitting garments into components with clean seams may need more than one pass; the golden-file regression keeps this honest.
- **Assembly figures (medium impact, medium likelihood, inferred):** generated figures can be hard to read for complex steps (collars, plackets). Mitigation: a hand-drawn figure can replace a generated one per step.
- **Recognition quality (high impact, high likelihood, inferred):** small models trained on adult fashion photos will miss children's folk dress, sketches, and illustrations. Mitigation: pilot first, manual marker, confirm every estimate.
- **Pyodide size and speed (medium, inferred):** 13.9 MB for the Pyodide package (verified, npm), plus numpy and shapely wheels (not measured). Mitigation: load on demand, cache offline.
- **Projector lens distortion (medium, recalled):** keystone calibration does not fix it; the grid test shows it. If corners fail the 1 mm test, the user shrinks the usable area to the centre (section 7.2); large pieces then show in more sections.
- **Print scale (low, inferred):** a printer driver or print house can scale to fit by mistake, and paper can stretch with humidity; the test square and the scale bar on each page catch both.
- **Colour (certain):** screen colour does not equal dyed fabric or thread.
- **Not checked:** numpy and shapely wheel sizes for Pyodide; WebGPU support in Chrome on Linux and in Firefox; Hugging Face CORS headers under cross-origin isolation; EfficientSAM licence and size; current Claude API prices.

## 15. Importing inspiration from Pinterest and similar services (proposal for the owner's review)

Status: proposal of 1 January 2027, not approved, no code. It answers the owner's question: can the app import the images and notes that the pilot user keeps on her Pinterest boards, and which similar services do people use? The board today takes image files by "Add images" or by a drop of files (`BoardView.tsx` reads only `dataTransfer.files`; verified, code read), so the pilot can already use a Pinterest image that she first saves as a file.

### 15.1 Pinterest API: what it allows

- **What it returns:** API v5 lists the user's boards (`GET /boards`), the pins on a board (`GET /boards/{board_id}/pins`), and the user's pins (`GET /pins`), with the scopes `boards:read` and `pins:read`, plus `boards:read_secret` and `pins:read_secret` for secret boards (verified, OpenAPI description 5.32.0 and the scopes page). A pin has a title (at most 100 characters), a description (at most 800), the source link, alt text, the board and board-section ids, the dominant colour, the parent pin, and images at 150×150, 400×300, 600 px wide, and 1200 px wide; no original-size image (verified, OpenAPI 5.32.0). The pin object has no field for the Pinner's own private note, so the API cannot return her notes (verified that the field is absent; high confidence).
- **Access and limits:** a new app needs Pinterest's review for Trial access, which allows reads at 1,000 requests per day per app, then a demo video for Standard access, which allows 1,000 `org_read` requests per minute per user per app (verified, access-tier and rate-limit pages). Apps registered on or after 14 September 2026 "may receive HTTP 403" `PINNER_DATA_ACCESS_DENIED` when they read a board or pin of a non-business user without Pinterest's authorization (verified, access-tier page). Whether this blocks a personal account reading its own boards is not stated (medium uncertainty; cause: the linked changelog was not readable here; a Trial app test or a Pinterest support answer resolves it).
- **Sign-in:** OAuth authorization code; the token request uses HTTP Basic authentication with the app ID and the app secret; access tokens last 30 days and refresh tokens 60 days (verified, authentication page). The OpenAPI description documents no PKCE (verified). So a browser-only app cannot sign in without a server that holds the secret (inferred, high). Whether api.pinterest.com allows calls from a browser (CORS) was not checked.
- **Storage rule:** the Developer Guidelines, section "The basics", say that "you may not store any information accessed through any Pinterest Materials including the API", apart from campaign analytics, and to call the API each time the information is needed (verified). An app that shows Pinterest content must link pins back to Pinterest, must "Not cover or obscure content from Pinterest", and must "Not create new content from Pins" (verified, section "Publishing content"). Scraping and training AI models on Pinterest Materials without permission are not allowed (verified, section "What not to do"). Asked in November 2026 whether a whiteboard app may keep imported pins, Pinterest staff answered "it depends" and pointed to a case-by-case review (verified, developer forum).
- **Result (inferred, high):** the board keeps each image as a blob for the marker, the palette sampler, and the project `.zip`, and the marker draws over the image. API images kept that way break the storage rule and come close to "obscure" and "create new content". The API route also needs our server between her browser and Pinterest, against plan decision 4.1.4. I recommend not using the Pinterest API.

### 15.2 Pinterest without the API

- **Her own data export:** Settings, Privacy and data, Request your data; Pinterest emails a download link within 48 hours (verified, Pinterest help). The help page does not list what the archive holds (verified). Third-party guides say JSON files with boards, board sections, pins with titles, descriptions, source links, and image URLs, but no image files (low confidence: no guide says it tested an export). Her own export resolves this.
- **One image, saved or copied:** Pinterest's terms (effective 12 November 2026) give every user a licence from each uploader to use their User Content, including to download it (verified, section 3(b)). Many pins are images from other sites, whose uploader may not own them (inferred), so the original owner's copyright still applies. Keeping an image on one's own computer as a design reference is the usual private use (inferred; not legal advice). The terms forbid scraping and other automated access (verified, section 2(a)); one image that the user chooses is not automated (inferred, high).
- **Copy and paste:** an image copied in the browser ("Copy image") reaches a web page's paste event as an image file, with no network request (recalled, high).
- **Drag from a Pinterest tab:** the drop carries the image address as `text/uri-list` and the dragged HTML as `text/html`; whether it also carries an image file depends on the browser and the system (recalled, medium; to test in Chrome, Edge, and Firefox on Windows and Linux). When only an address arrives, the app must fetch the image from i.pinimg.com, which works only if that host allows it (CORS; not checked, because this environment cannot reach the host).
- **A pasted pin link:** reading the pin page to get its image is scraping (inferred, high). The app keeps a pasted link as a link; the user adds the image by paste or file.
- **Browser extension:** one click could send the open pin (image, link, title) to the app. It needs an extension for Chrome and for Firefox, store reviews, and its own privacy statement (inferred, large effort). Not now.

### 15.3 Other services that people use for sewing and fashion inspiration

Seamwork's list of planning tools for sewists names Pinterest, Milanote, Trello, Google Drive, and Procreate (verified, Seamwork, 2022). Which of these the pilot user uses besides Pinterest is an open question (section 15.9).

| Service | Import route | Label |
|---|---|---|
| Instagram saved posts | No API for them: the Basic Display API ended on 4 December 2024 and its replacements serve business and creator accounts (verified, Meta blog); neither reads saved posts (recalled, medium). The account data download holds saved content as JSON (third-party guide, low); whether it holds the images is not stated. Route: copy or drag one image, or keep the post link. | mixed |
| Milanote | Boards export to PDF, PNG, Word, Markdown, or plain text, and "Generate ZIP" exports all images and files of a board (verified, Milanote help). No official API found, only an unofficial one (verified by search, medium). Route: import the ZIP, and the Markdown as text items. | verified |
| Google Keep | Google Takeout gives HTML, JSON, and image files (verified, ghacks, without detail); one JSON per note with its text and attachment file names (recalled, medium). Route: import the Takeout folder or `.zip`. | medium |
| Google Drive, Trello, Procreate, Apple Freeform, Miro | Images in a folder, or a board exported as images or PDF (recalled, medium). Route: import the folder, or add the images as files. | recalled |
| Are.na | Public API version 3 with OAuth; channel contents respect visibility (verified, Are.na developer pages). Whether public channels need a token, CORS, and image sizes were not checked. Route: later, if asked. | partly verified |
| Savee | A read-only API to a user's own saves and boards with a personal token or OAuth, as described in a third-party catalogue copied from Savee's own description (low; not checked at Savee); it may need a subscription. Route: later, if asked. | low |
| Cosmos | No official API found, only third-party scrapers (verified by search, medium). Route: copy or drag one image. | medium |
| Threadloop, Ravelry, Houzz | Threadloop is a sewing community with stash, pattern catalogue, and project journals; no export or API mentioned (verified, Substack, 2025). Ravelry is for knitting and crochet; Houzz is for interiors (recalled, high). Not inspiration sources for this app. | mixed |

### 15.4 Recommended routes, in order

1. **Paste and drop, with the source (first).** Ctrl+V on the board adds a copied image. A drop adds image files as today; it also reads the page link and the image address from the drag data. When a drop brings only an address, the app keeps it and asks the user to paste the image; it fetches the address itself only after the user confirms and only if the host allows it. Each image item keeps its source (site, page link, board name), filled from the drag data where present and editable by the user.
2. **Link items.** A new item kind for a link: address, title typed by the user, and note. The card shows the site name and opens the page in a new tab. The app fetches nothing, so no preview image.
3. **Import an export or a folder.** "Import board…" takes a `.zip` or a folder and recognises: a plain folder of images; a Milanote ZIP; a Google Keep Takeout; and a Pinterest data export. The Pinterest reader waits until a session reads a real export (section 15.9), because the format is not documented.
4. **Phone share (with phase 7).** The installed web app as a share target, so "Share" in the Pinterest or Instagram app sends the image to the board (Web Share Target API: Android browsers, not iOS Safari; recalled, medium). On iPhone, a share extension in the native wrapper (inferred).

Not recommended: the Pinterest API (section 15.1), reading pin pages, and a browser extension for now.

### 15.5 What each route imports

| Route | Image | Link | Note or description | Board name | Attribution |
|---|---|---|---|---|---|
| Paste | yes (as copied, often 600 to 1200 px wide on Pinterest; inferred) | no, unless the user types it | user types it | user types it | site and link typed by the user |
| Drop | yes when the drop has a file; else after paste or a confirmed fetch | yes, from the drag data (inferred) | user types it | user types it | site and link from the drag data |
| Link item | no | yes | user types it | user types it | the link |
| Milanote ZIP | yes | links inside the Markdown (inferred) | Markdown text as text items | ZIP name | file names |
| Google Keep Takeout | attached images | links in the note text | note text | label names (recalled, medium) | none beyond the note |
| Pinterest export | only if the export holds files; else a pending item that asks for the image | source link and pin link (third-party guide, low) | pin title and description (third-party guide, low); her own notes unknown | board and section names (third-party guide, low) | pin link and source link |

### 15.6 Privacy and licence handling

- **On the device:** paste, drop, link items, and file imports send nothing off the device. The one exception is the fetch of a dropped image address: it runs only after the user confirms, and the prompt names the host that receives the request.
- **Source kept:** every imported item keeps its source. `brief.md` adds the site and link to the image line, and the `.zip` keeps them in `project.json`. The `brief.md` line format must still pass `python -m dressgen.brief check --strict` (to check in the engine).
- **Third-party images:** the export dialog says that imported images belong to their owners and that the `.zip` is for private design work, for example with a seamstress. The app offers no public sharing and no posting back to Pinterest.
- **User names in links:** a Pinterest board link holds the Pinner's user name (recalled, high). The app keeps the board name and the pin link, not the board link.
- **Vision training (section 9, stage C):** images that came from another site do not go into a training set unless their licence allows it. Pinterest forbids training on Pinterest Materials without permission (verified, Developer Guidelines).
- **Libraries:** the routes need no new library. fflate (MIT, already in the app) reads the `.zip` files.

### 15.7 Entry points on the Board view

- **Toolbar:** "Add images" (as today), "Add link", and "Import board…". Ctrl+V works on the whole board; a short hint under the toolbar says so.
- **Drop zone:** a hint "Drop images or links here" while something is dragged over the board.
- **Item panel:** a "Source" group with site, link, and board name, and an "Open source" link.
- **Import dialog:** the detected format, a list of items with tick boxes, the board name, and a list of items that still need an image, each with a "Paste image" action. Imported items land in a grid where the board is empty.
- **Pending item:** a grey card with the title and link, marked "image needed", until the user pastes or adds the image.

### 15.8 Effort and risks

Effort is my estimate for one session, with review and tests (inferred, low confidence).

| Work | Effort | Main risk |
|---|---|---|
| Item source field, project schema 3 with migration, `brief.md` source line | 1 day | the brief check rejects the new line; fix in the engine first |
| Paste and drop with source; confirmed fetch | 1 to 2 days | drag data differs by browser and system; the fetch fails without CORS, so paste is the fallback |
| Link items | 0.5 day | none known |
| Folder, Milanote, and Google Keep readers | 2 days | export formats change without notice; tests use small sample exports that we make ourselves |
| Pinterest export reader | 1 to 2 days after a real export is read | the export may hold no images, so each pin needs a paste; the format can change |
| Phone share target | with phase 7 | iOS needs the native wrapper |

Other risks: a large import (hundreds of images of about 0.2 to 1 MB each; inferred) can reach the browser's storage quota, so the dialog shows the total size before import; a second import of the same board duplicates items, so the reader skips items whose link or image hash is already on the board.

### 15.9 Open questions for the owner

1. Which "details" does the pilot user keep on Pinterest: her own notes on pins, the pin descriptions, board sections, or comments? The API cannot return her notes; her export may.
2. Will she request her Pinterest data export, so a session can read its file list and one pin record (no images) and fit the reader to the real format?
3. Which other services does she use: Instagram saves, Milanote, Google Keep, or others?
4. Do you agree to drop the Pinterest API route?
5. When: routes 1 and 2 during the pilot, as a pilot fix, or after the pilot? Without them she can save a Pinterest image as a file and add it with "Add images" or a file drop.

## Sources

- Cloudflare Pages limits (25 MiB per file, 20,000 files, 500 builds per month): https://developers.cloudflare.com/pages/platform/limits/
- Cloudflare Pages headers (`_headers`, 100 rules): https://developers.cloudflare.com/pages/configuration/headers/
- ONNX Runtime Web env flags (multi-threading needs `crossOriginIsolated`): https://onnxruntime.ai/docs/tutorials/web/env-flags-and-session-options.html
- npm registry metadata (licences and versions of pyodide, onnxruntime-web, konva, react-konva, perfect-freehand, culori, react-colorful, zustand, idb-keyval, comlink, i18next, vite-plugin-pwa): https://www.npmjs.com/
- MobileSAM ONNX model card: https://huggingface.co/comet3d/mobile-sam-onnx
- SAM 2 Hiera tiny ONNX model card: https://huggingface.co/SharpAI/sam2-hiera-tiny-onnx
- Fashionpedia: https://fashionpedia.github.io/home
- Fashionpedia on Hugging Face: https://huggingface.co/datasets/detection-datasets/fashionpedia
- Ultralytics licence page: https://www.ultralytics.com/license
- Roboflow, commercially usable detection models: https://roboflow.com/blog/best-commercially-usable-object-detection-models
- WebGPU in major browsers: https://web.dev/blog/webgpu-supported-major-browsers
- Notch by Good Morning Pins (projector cutting workflow, inspiration only): https://notch.goodmorningpins.com
- Engine code read: folk-dress-atelier main (`geom.py`, `layout.py`, `sewing.py`, `api.py`, `sizes.py`, `pattern_out.py`, `web.py`, `seamstress.py`, `checks.py`); sheet sizes computed from the SVG headers in multicultural-dress-designs `designs/*/patterns/*/`.
- Pinterest API access tiers (Trial and Standard, `PINNER_DATA_ACCESS_DENIED` for apps registered on or after 14 September 2026): https://developers.pinterest.com/docs/key-concepts/access-tiers/
- Pinterest API rate limits (`org_read`: 1,000 per day on Trial, 1,000 per minute per user per app on Standard): https://developers.pinterest.com/docs/reference/rate-limits/
- Pinterest API scopes: https://developers.pinterest.com/docs/getting-started/scopes/
- Pinterest authentication (token exchange with the app secret, token lifetimes): https://developers.pinterest.com/docs/getting-started/set-up-authentication-and-authorization/
- Pinterest OpenAPI description 5.32.0 (pin fields, image sizes, board and pin endpoints; no PKCE): https://raw.githubusercontent.com/pinterest/api-description/main/v5/openapi.json
- Pinterest Developer Guidelines (storage, publishing, and "What not to do" rules): https://policy.pinterest.com/en/developer-guidelines
- Pinterest developer forum, storing imported pins in a whiteboard app (November 2026): https://community.pinterest.biz/t/can-an-approved-app-keep-imported-pins-on-a-users-whiteboard-questions-on-storing-sharing-and-saving-pins/52813
- Pinterest Terms of Service (effective 12 November 2026): https://policy.pinterest.com/en/terms-of-service
- Pinterest help, download your data: https://help.pinterest.com/en/article/download-your-pinterest-data
- Third-party guide to the Pinterest export (not a test of it): https://takeoutday.org/guides/how-to-export-pinterest-data
- Third-party guide to the Instagram export: https://takeoutday.org/guides/how-to-export-instagram-data
- Meta, end of the Instagram Basic Display API: https://developers.facebook.com/blog/post/2024/09/04/update-on-instagram-basic-display-api
- Milanote help, exporting your work: https://help.milanote.com/en/articles/111395-exporting-your-work
- Google Keep notes in Takeout: https://www.ghacks.net/2021/08/09/how-to-download-and-convert-google-keep-notes/
- Are.na developer API: https://www.are.na/developers/explore
- Savee API in a third-party catalogue: https://apis.io/apis/savee/savee-saves-api/
- Seamwork, digital tools for planning your sewing (2022): https://www.seamwork.com/articles/the-5-best-digital-tools-for-planning-your-sewing
- Threadloop for sewists (2025): https://sewyouhaveaquestion.substack.com/p/threadloop-is-bringing-back-the-delight
