// Milestone 1b acceptance in the browser (plan section 10.2): a board with 5 images, 8 regions, and a 5-colour
// palette saves, reloads, exports, and imports with no loss.
import fs from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { strFromU8, unzipSync, zipSync } from "fflate";
import { png } from "../png";

const RED: [number, number, number] = [164, 22, 26];
const GREEN: [number, number, number] = [30, 123, 74];
const file = (name: string, a = RED, b = GREEN) => ({
  name,
  mimeType: "image/png",
  buffer: Buffer.from(png(200, 150, a, b)),
});

async function polygon(page: Page, stage: Locator, dx: number) {
  await page.getByTestId("marker-tool-polygon").click();
  const box = (await stage.boundingBox())!;
  const cx = box.x + box.width / 2 + dx;
  const cy = box.y + box.height / 2;
  for (const [x, y] of [
    [-30, -30],
    [30, -30],
    [0, 40],
  ])
    await page.mouse.click(cx + x, cy + y);
  await page.getByTestId("marker-close").click();
}

async function freehand(page: Page, stage: Locator, dx: number) {
  await page.getByTestId("marker-tool-freehand").click();
  const box = (await stage.boundingBox())!;
  const cx = box.x + box.width / 2 + dx;
  const cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy - 40);
  await page.mouse.down();
  for (let a = 0; a <= 360; a += 20)
    await page.mouse.move(cx + 35 * Math.sin((a * Math.PI) / 180), cy - 40 * Math.cos((a * Math.PI) / 180), {
      steps: 2,
    });
  await page.mouse.up();
}

/** Mark regions on board item `i`: [shape, element type, note, motif width]. */
async function mark(page: Page, i: number, regions: ["polygon" | "freehand", string, string, number?][]) {
  await page.getByTestId(`board-item-${i}`).click();
  await page.getByTestId("board-mark").click();
  const stage = page.getByTestId("marker-stage");
  await expect(stage.locator("canvas").first()).toBeVisible();
  for (const [k, [shape, type, note, width]] of regions.entries()) {
    const dx = (k - 1) * 90;
    if (shape === "polygon") await polygon(page, stage, dx);
    else await freehand(page, stage, dx);
    const n = k + 1;
    await expect(page.getByTestId(`region-type-${n}`)).toBeVisible();
    await page.getByTestId(`region-type-${n}`).selectOption(type);
    await page.getByTestId(`region-note-${n}`).fill(note);
    if (width) await page.getByTestId(`region-width-${n}`).fill(String(width));
  }
  await page.getByTestId("marker-done").click();
}

async function exported(page: Page): Promise<Record<string, Uint8Array>> {
  const dl = page.waitForEvent("download");
  await page.getByTestId("export-zip").click();
  const d = await dl;
  return unzipSync(new Uint8Array(fs.readFileSync((await d.path())!)));
}

test("board, regions, and palette save, reload, export, and import with no loss", async ({ page }, info) => {
  await page.goto("/");
  await page.getByTestId("nav-board").click();
  await page.getByTestId("new-project").click();
  await page.getByTestId("project-title").fill("Parade dress");

  // 5 images: 3 photos, 1 sketch, 1 swatch
  await page
    .getByTestId("board-add-images")
    .setInputFiles([file("photo-1.png"), file("photo-2.png"), file("photo-3.png")]);
  await expect(page.getByTestId("board-items").locator("li")).toHaveCount(3);
  await page.getByTestId("board-drop-kind").selectOption("sketch");
  await page.getByTestId("board-add-images").setInputFiles([file("sketch.png", [240, 240, 240], [20, 20, 20])]);
  await page.getByTestId("board-drop-kind").selectOption("swatch");
  await page.getByTestId("board-add-images").setInputFiles([file("swatch.png")]);
  await expect(page.getByTestId("board-items").locator("li")).toHaveCount(5);
  await page.getByTestId("board-item-0").click();
  await page.getByTestId("item-note").fill("the square neckline");
  await page.getByTestId("board-add-text").click();
  await page.getByTestId("item-text").fill("The skirt should swing when she turns");

  // 8 regions
  await mark(page, 0, [
    ["polygon", "neckline", "square neckline"],
    ["freehand", "sleeve", "wide band on the sleeve"],
  ]);
  await mark(page, 1, [
    ["polygon", "skirt", "two tiers"],
    ["polygon", "hem", "scalloped hem"],
    ["freehand", "trim", "zigzag braid"],
  ]);
  await mark(page, 3, [
    ["polygon", "collar", "flat round collar"],
    ["freehand", "motif", "flower spray", 80],
  ]);
  await mark(page, 4, [["polygon", "colour", "ground of the swatch"]]);
  await page.getByTestId("board-item-4").click();
  await page.getByTestId("board-mark").click();
  await expect(page.getByTestId("region-colour-1")).toHaveText(/^#[0-9a-f]{6}$/);
  await page.getByTestId("marker-done").click();

  // 5 colours: 3 typed, 2 sampled from the swatch photo
  await page.getByTestId("nav-palette").click();
  for (const hex of ["#f2ead8", "#6fa8dc", "#f2961e"]) {
    await page.getByTestId("palette-hex").fill(hex);
    await page.getByTestId("palette-add-hex").click();
  }
  await page.getByTestId("palette-sample-from").selectOption({ label: "swatch.png" });
  await page.getByTestId("palette-sample-k").fill("2");
  await page.getByTestId("palette-sample").click();
  await expect(page.getByTestId("palette-swatches").locator("tbody tr")).toHaveCount(5);
  await expect(page.getByTestId("thread-warning")).toBeVisible();
  await page.getByTestId("swatch-status-3").click();
  await page.getByTestId("palette-vision").selectOption("deuteranopia");
  await expect(page.getByTestId("palette-contrast").locator("tbody tr")).toHaveCount(10);
  await page.getByTestId("palette-preset").selectOption("season-autumn");
  await page.getByTestId("palette-harmony").selectOption("triadic");
  await expect(page.getByTestId("palette-wheel").locator("circle")).toHaveCount(3);

  // reload: everything is still there (wait for the last IndexedDB write first)
  await expect(page.getByTestId("save-state")).toHaveAttribute("data-state", "saved");
  await page.reload();
  await page.getByTestId("nav-board").click();
  await expect(page.getByTestId("board-items").locator("li")).toHaveCount(6, { timeout: 20_000 });
  await expect(page.getByTestId("project-title")).toHaveValue("Parade dress");
  const a = await exported(page);
  const pa = JSON.parse(strFromU8(a["project.json"]));
  expect(pa.project.items.filter((it: { image: unknown }) => it.image)).toHaveLength(5);
  expect(pa.project.items.flatMap((it: { regions: unknown[] }) => it.regions)).toHaveLength(8);
  expect(pa.project.palette).toHaveLength(5);
  const brief = strFromU8(a["brief.md"]);
  expect(brief).toContain("- [client] neckline: square neckline, from inspiration/01-photo.png region 1");
  expect(brief).toMatch(
    /- \[client\] motif: 04-sketch-r2, brief\/regions\/04-sketch-r2\.png, width_mm 80, flower spray/,
  );
  expect(a["brief/regions/04-sketch-r2.png"]?.length).toBeGreaterThan(100);
  // delete, then import the exported file
  const zipPath = info.outputPath("parade-dress-a.zip");
  fs.writeFileSync(zipPath, zipSync(a));
  await page.getByTestId("delete-project").click();
  await page.getByTestId("confirm-delete").click();
  await expect(page.getByTestId("project-title")).toHaveCount(0);
  await page.getByTestId("import-file").setInputFiles(zipPath);
  await expect(page.getByTestId("project-message")).toContainText("8 regions, 5 colours");
  const b = await exported(page);
  expect(JSON.parse(strFromU8(b["project.json"]))).toEqual(pa);
  expect(strFromU8(b["brief.md"])).toBe(brief);
  for (const name of Object.keys(a)) expect(b[name], name).toEqual(a[name]);
});
