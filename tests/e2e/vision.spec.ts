// ML selection in the browser (plan section 10.5) with the fixture segmenter (tests/fixtures/vision): a tiny ONNX
// model that selects dark areas, served through the same manifest format and code path as the real model, so CI
// needs no outside host. The ONNX Runtime files are the real ones from this site.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { strFromU8, unzipSync, zipSync } from "fflate";
import { png } from "../png";

const FIX = "tests/fixtures/vision";
const bundled = JSON.parse(fs.readFileSync("src/vision/manifest.json", "utf8"));
const info = JSON.parse(fs.readFileSync(`${FIX}/model.json`, "utf8"));
const enc = fs.readFileSync(`${FIX}/encoder.onnx`);
const dec = fs.readFileSync(`${FIX}/decoder.onnx`);
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const OTHER = "https://models.example.test";
// the ONNX Runtime files of the installed package (the build copies them only when it has a model)
const ORT = "node_modules/onnxruntime-web/dist";
const mjs = fs.readFileSync(`${ORT}/ort-wasm-simd-threaded.mjs`);
const wasm = fs.readFileSync(`${ORT}/ort-wasm-simd-threaded.wasm`);

function fixtureManifest(decoderHost = "") {
  return {
    runtime: bundled.runtime,
    model: info,
    files: [
      { key: "runtime-mjs", url: "/vision-fixture/ort-wasm-simd-threaded.mjs", bytes: mjs.length, sha256: sha(mjs) },
      {
        key: "runtime-wasm",
        url: "/vision-fixture/ort-wasm-simd-threaded.wasm",
        bytes: wasm.length,
        sha256: sha(wasm),
      },
      { key: "encoder", url: "/vision-fixture/encoder.onnx", bytes: enc.length, sha256: sha(enc) },
      { key: "decoder", url: `${decoderHost}/vision-fixture/decoder.onnx`, bytes: dec.length, sha256: sha(dec) },
    ],
  };
}

/** Requests of every page and worker in the context, service workers included. */
function record(context: BrowserContext): string[] {
  const seen: string[] = [];
  context.on("request", (r) => seen.push(r.url()));
  return seen;
}

/** `gate`: the ONNX Runtime WebAssembly file is held until it resolves, to see the download in progress. */
async function setup(context: BrowserContext, decoderHost = "", gate?: Promise<void>) {
  const m = fixtureManifest(decoderHost);
  await context.addInitScript((mf) => {
    (globalThis as Record<string, unknown>).__ATELIER_VISION_MANIFEST__ = mf;
  }, m);
  const serve =
    (body: Buffer, contentType = "application/octet-stream") =>
    (route: import("@playwright/test").Route) =>
      route.fulfill({
        body,
        contentType,
        headers: { "Cross-Origin-Resource-Policy": "cross-origin", "Access-Control-Allow-Origin": "*" },
      });
  await context.route("**/vision-fixture/encoder.onnx", serve(enc));
  await context.route("**/vision-fixture/decoder.onnx", serve(dec));
  await context.route("**/vision-fixture/ort-wasm-simd-threaded.mjs", serve(mjs, "text/javascript"));
  await context.route("**/vision-fixture/ort-wasm-simd-threaded.wasm", async (route) => {
    await gate;
    await serve(wasm, "application/wasm")(route);
  });
  return m;
}

const LIGHT: [number, number, number] = [235, 235, 235];
const DARK: [number, number, number] = [20, 20, 20];
/** 400 x 200 photo with two dark squares: [50, 50, 150, 150] and [250, 50, 350, 150]. */
const photo = (name: string) => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from(
    png(400, 200, LIGHT, LIGHT, [
      [50, 50, 150, 150, DARK],
      [250, 50, 350, 150, DARK],
    ]),
  ),
});

async function newBoard(page: Page, files = [photo("dress.png")]) {
  await page.goto("/");
  await page.getByTestId("nav-board").click();
  await page.getByTestId("new-project").click();
  await page.getByTestId("project-title").fill("Selection test");
  await page.getByTestId("board-add-images").setInputFiles(files);
  await expect(page.getByTestId("board-items").locator("li")).toHaveCount(files.length);
}

async function openMarker(page: Page, i = 0) {
  await page.getByTestId(`board-item-${i}`).click();
  await page.getByTestId("board-mark").click();
  await expect(page.getByTestId("marker-stage").locator("canvas").first()).toBeVisible();
}

/** Click at a fraction of the 400 x 200 photo, as the marker places it (20 px margin, height 640). */
async function clickPhoto(page: Page, fx: number, fy: number, modifiers: "Shift"[] = []) {
  await page.getByTestId("marker-stage").scrollIntoViewIfNeeded();
  const box = (await page.getByTestId("marker-stage").boundingBox())!;
  const k = Math.min((box.width - 40) / 400, (640 - 40) / 200);
  const ox = (box.width - 400 * k) / 2;
  const oy = (640 - 200 * k) / 2;
  await page.mouse.move(box.x + ox + fx * 400 * k, box.y + oy + fy * 200 * k);
  if (modifiers.length) await page.keyboard.down("Shift");
  await page.mouse.down();
  await page.mouse.up();
  if (modifiers.length) await page.keyboard.up("Shift");
}

async function exported(page: Page): Promise<Record<string, Uint8Array>> {
  const dl = page.waitForEvent("download");
  await page.getByTestId("export-zip").click();
  return unzipSync(new Uint8Array(fs.readFileSync((await (await dl).path())!)));
}

const cacheKeys = (page: Page) =>
  page.evaluate(async () =>
    (await caches.has("atelier-vision")) ? (await (await caches.open("atelier-vision")).keys()).map((r) => r.url) : [],
  );

test("ML selection: download at first use, two elements with notes, offline use, export, import, and turning it off", async ({
  page,
  context,
}, testInfo) => {
  let release = () => {};
  const gate = new Promise<void>((r) => (release = r));
  const m = await setup(context, "", gate);
  const seen = record(context);
  const manifestPaths = m.files.map((f) => f.url);
  await newBoard(page);

  // a new install: the switch is on, and no manifest file is requested before the marker tool opens a photo
  expect(seen.filter((u) => manifestPaths.some((p) => u.endsWith(p)))).toEqual([]);
  await openMarker(page);
  await expect(page.getByTestId("ml-switch")).toBeChecked();
  const total = (m.files.reduce((s, f) => s + f.bytes, 0) / 1e6).toFixed(1);
  await expect(page.getByTestId("ml-status")).toContainText(`ML selection: downloading`);
  await expect(page.getByTestId("ml-status")).toContainText(`of ${total} MB`);
  await expect(page.getByTestId("ml-progress")).toBeVisible();

  // the manual marker works during the download: one drawn polygon
  await page.getByTestId("marker-tool-polygon").click();
  for (const [x, y] of [
    [0.45, 0.8],
    [0.55, 0.8],
    [0.5, 0.95],
  ])
    await clickPhoto(page, x, y);
  await page.getByTestId("marker-close").click();
  await expect(page.getByTestId("region-type-1")).toBeVisible();
  release();
  await expect(page.getByTestId("ml-status")).toHaveText(`ML selection: ready`, { timeout: 60_000 });
  for (const p of manifestPaths)
    expect(
      seen.filter((u) => u.endsWith(p)),
      p,
    ).toHaveLength(1);
  expect(
    seen.every((u) => new URL(u).origin === "http://localhost:4173" || u.startsWith("blob:") || u.startsWith("data:")),
  ).toBe(true);
  expect((await cacheKeys(page)).length).toBe(m.files.length + 1);

  // offline from here: the selection runs from the model cache
  await context.setOffline(true);
  await page.getByTestId("marker-tool-segment").click();
  await clickPhoto(page, 0.25, 0.5);
  await expect(page.getByTestId("region-source-2")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("region-type-2").selectOption("neckline");
  await page.getByTestId("region-note-2").fill("left square");
  // Enter on a focused toolbar button presses that button; it does not end the element
  await page.getByTestId("marker-add-area").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("marker-new-element")).toBeEnabled();
  await page.getByTestId("marker-new-element").click();
  await expect(page.getByTestId("marker-new-element")).toBeDisabled();
  await clickPhoto(page, 0.75, 0.5);
  await expect(page.getByTestId("region-source-3")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("region-type-3").selectOption("motif");
  await page.getByTestId("region-note-3").fill("right square");
  await page.getByTestId("marker-photo-note").fill("two squares");
  await context.setOffline(false);
  await page.getByTestId("marker-done").click();

  const a = await exported(page);
  const pj = JSON.parse(strFromU8(a["project.json"]));
  const regions = pj.project.items[0].regions;
  expect(regions).toHaveLength(3);
  // the same region format for drawn and selected outlines
  expect(Object.keys(regions[1]).sort()).toEqual(Object.keys(regions[0]).sort());
  expect(regions[0]).toMatchObject({ source: "user", status: "confirmed", shape: "polygon" });
  for (const r of regions.slice(1)) {
    expect(r).toMatchObject({ source: "segmenter", status: "proposed", shape: "polygon", stroke: [] });
    expect(r.confidence).toBeGreaterThan(0);
  }
  const xs = regions[1].points.map((p: number[]) => p[0]);
  expect(Math.min(...xs)).toBeGreaterThan(0.1);
  expect(Math.max(...xs)).toBeLessThan(0.4);
  // the device setting is not in the project file
  expect(strFromU8(a["project.json"])).not.toContain("atelier-vision");
  const brief = strFromU8(a["brief.md"]);
  expect(brief).toContain("- [client] image: brief/inspiration/01-photo.png, photo, note: two squares");
  expect(brief).toContain("- [proposal] neckline: left square, from inspiration/01-photo.png region 2");
  expect(brief).toMatch(/- \[proposal\] motif: 01-photo-r3, .*right square, from inspiration\/01-photo\.png region 3/);

  // import brings the regions and notes back unchanged
  const zipPath = testInfo.outputPath("selection.zip");
  fs.writeFileSync(zipPath, zipSync(a));
  await page.getByTestId("delete-project").click();
  await page.getByTestId("confirm-delete").click();
  await page.getByTestId("import-file").setInputFiles(zipPath);
  const b = await exported(page);
  expect(JSON.parse(strFromU8(b["project.json"]))).toEqual(pj);

  // the switch off: ends the worker, empties the cache, says what it freed, keeps the selected regions
  await openMarker(page);
  await page.getByTestId("ml-switch").uncheck();
  await expect(page.getByTestId("ml-status")).toContainText("MB freed");
  expect(await cacheKeys(page)).toEqual([]);
  await expect(page.getByTestId("marker-tool-segment")).toHaveCount(0);
  await expect(page.getByTestId("region-source-2")).toBeVisible();

  // the setting survives a reload, and the manual marker still works
  await page.reload();
  await page.getByTestId("nav-board").click();
  await openMarker(page);
  await expect(page.getByTestId("ml-switch")).not.toBeChecked();
  const before = seen.length;
  await page.getByTestId("marker-tool-polygon").click();
  for (const [x, y] of [
    [0.1, 0.9],
    [0.2, 0.9],
    [0.15, 0.97],
  ])
    await clickPhoto(page, x, y);
  await page.getByTestId("marker-close").click();
  await expect(page.getByTestId("region-type-4")).toBeVisible();
  expect(seen.slice(before).filter((u) => manifestPaths.some((p) => u.endsWith(p)))).toEqual([]);
});

test("ML selection: a file on another host waits for the user's yes", async ({ page, context }) => {
  await setup(context, OTHER);
  const seen = record(context);
  await newBoard(page);
  await openMarker(page);
  const dialog = page.getByTestId("ml-host-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("models.example.test");
  expect(seen.filter((u) => u.startsWith(OTHER))).toEqual([]);
  // keyboard only: the dialog opens with focus on "Not now"; Shift+Tab moves to "Download"
  await expect(page.getByTestId("ml-host-cancel")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByTestId("ml-host-allow")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("ml-status")).toHaveText("ML selection: ready", { timeout: 60_000 });
  expect(seen.filter((u) => u.startsWith(OTHER))).toHaveLength(1);
});

test("ML selection: turning it off in one tab ends it in the other", async ({ page, context }) => {
  await setup(context);
  await newBoard(page);
  await openMarker(page);
  await expect(page.getByTestId("ml-status")).toHaveText("ML selection: ready", { timeout: 60_000 });
  const other = await context.newPage();
  await other.goto("/");
  await other.getByTestId("nav-board").click();
  await expect(other.getByTestId("board-item-0")).toBeVisible({ timeout: 20_000 });
  await openMarker(other);
  await expect(other.getByTestId("ml-status")).toHaveText("ML selection: ready", { timeout: 60_000 });
  await page.getByTestId("ml-switch").uncheck();
  await expect(other.getByTestId("ml-switch")).not.toBeChecked();
  await expect(other.getByTestId("marker-tool-segment")).toHaveCount(0);
});

test("ML selection: disabled with its reason without WebAssembly SIMD", async ({ page, context }) => {
  await setup(context);
  await context.addInitScript(() => {
    WebAssembly.validate = () => false;
  });
  await newBoard(page);
  await openMarker(page);
  await expect(page.getByTestId("ml-switch")).toBeDisabled();
  await expect(page.getByTestId("ml-status")).toContainText("WebAssembly SIMD");
  await expect(page.getByTestId("marker-tool-polygon")).toBeVisible();
});

test("ML selection: works on one thread where the page is not cross-origin isolated", async ({ page, context }) => {
  await setup(context);
  // serve the app without the isolation headers
  await context.route(
    (url) => url.pathname === "/" || url.pathname.endsWith(".html"),
    async (route) => {
      const res = await route.fetch();
      const headers = { ...res.headers() };
      delete headers["cross-origin-opener-policy"];
      delete headers["cross-origin-embedder-policy"];
      await route.fulfill({ response: res, headers });
    },
  );
  await newBoard(page);
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);
  await openMarker(page);
  await expect(page.getByTestId("ml-bar")).toContainText("one thread");
  await expect(page.getByTestId("ml-status")).toHaveText("ML selection: ready", { timeout: 60_000 });
  await clickPhoto(page, 0.25, 0.5);
  await expect(page.getByTestId("region-source-1")).toBeVisible({ timeout: 60_000 });
});
