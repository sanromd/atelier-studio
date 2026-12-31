import { expect, test, type Page } from "@playwright/test";

async function start(page: Page) {
  await page.goto("/");
  await page.getByTestId("nav-pattern").click();
  await expect(page.getByTestId("piece-cards")).toBeVisible();
}

test("shows the D1 to D4 pieces at the chart sizes", async ({ page }) => {
  await start(page);
  await expect(page.getByTestId("piece-cards").locator(".card")).toHaveCount(15);
  await page.getByTestId("design").selectOption("D3");
  await page.getByTestId("size").selectOption("chart:152");
  await expect(page.getByTestId("piece-D3-H-1")).toBeVisible();
});

test("layout fits from 1920 px down to 1280 px wide", async ({ page }) => {
  for (const width of [1920, 1600, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await start(page);
    for (const v of ["board", "palette", "design", "pattern", "measure", "print", "project"]) {
      await page.getByTestId(`nav-${v}`).click();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${v} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test("measurements: suggestions are flagged until confirmed, and the worker drafts them", async ({ page }) => {
  await start(page);
  await page.getByTestId("nav-measure").click();
  await page.getByTestId("add-wearer").click();
  await page.getByTestId("fill-suggestions").click();
  await page.getByTestId("m-chest").fill("61");
  await page.getByTestId("use-wearer").click();
  await expect(page.getByTestId("not-confirmed")).toBeVisible();
  // the engine runs in the Pyodide worker: first load downloads Pyodide, numpy, and shapely
  await expect(page.getByTestId("draft-size")).toContainText("Size custom", { timeout: 150_000 });
  await expect(page.getByTestId("piece-cards").locator(".card")).toHaveCount(15);
  // the flag is printed on every page and shown in the projection too
  await page.getByTestId("nav-print").click();
  await expect(page.locator(".pagepreview")).toContainText("Measurement not confirmed");
  await page.getByTestId("nav-project").click();
  await page.getByTestId("calibrate").click();
  await page.getByTestId("save-calibration").click();
  await page.getByTestId("open-projector").click();
  await expect(page.getByTestId("proj-not-confirmed")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByTestId("nav-measure").click();
  for (const k of [
    "height",
    "waist",
    "hip",
    "back_waist",
    "arm",
    "shoulder",
    "outside_leg",
    "neck",
    "upper_arm",
    "wrist",
    "head",
  ])
    await page.getByTestId(`confirm-${k}`).click();
  await expect(page.getByTestId("not-confirmed")).toHaveCount(0);
});

test("print: A4 tiles and A0 sheets, with a PDF", async ({ page }) => {
  await start(page);
  await page.getByTestId("size").selectOption("chart:152");
  await page.getByTestId("nav-print").click();
  await expect(page.getByTestId("print-summary")).toContainText("tiled pages");
  await page.getByTestId("page-size").selectOption("A0");
  await expect(page.getByTestId("print-summary")).toContainText("0 tiled pages");
  await page.getByText(/Pieces to print/).click();
  await page.getByTestId("dims-D1-S").uncheck();
  await expect(page.getByTestId("print-summary")).toContainText("1 tile maps");
  const download = page.waitForEvent("download");
  await page.getByTestId("download-pdf").click();
  expect((await download).suggestedFilename()).toMatch(/^D1_152_A0_1to1\.pdf$/);
});

test("projector: measured area, three pieces at once, and sections", async ({ page }) => {
  await start(page);
  await page.getByTestId("nav-project").click();
  await page.getByTestId("area-w").fill("100");
  await page.getByTestId("area-h").fill("60");
  await page.getByTestId("calibrate").click();
  await page.getByTestId("save-calibration").click();
  await page.getByTestId("open-projector").click();
  await expect(page.getByTestId("proj-status")).toContainText("Set 1 of");
  await page.getByTestId("single").selectOption("D1-S");
  await expect(page.getByTestId("proj-status")).toContainText("section A1");
  await page.keyboard.press("n");
  await expect(page.getByTestId("proj-status")).toContainText("section A2");
});

test("design: a dress from components, with its flat, checks, and assembly figures", async ({ page }) => {
  // an uncaught error in the page unmounts the app: none may occur, and each is reported with a failure
  const pageErrors: string[] = [];
  page.on("pageerror", (e) => pageErrors.push(e.stack ?? e.message));
  await page.goto("/");
  await page.getByTestId("nav-design").click();
  await page.getByTestId("new-project").click();
  await page.getByTestId("start-blank").click();
  // the engine drafts in the Pyodide worker: the first load downloads Pyodide, numpy, and shapely
  await expect(page.getByTestId("flat")).toBeVisible({ timeout: 150_000 });
  await expect(page.getByTestId("tolerances")).toBeVisible();
  await page.getByTestId("slot-A-skirt").selectOption("circle");
  await page.getByTestId("slot-A-neckline").selectOption("boat");
  await page.getByTestId("slot-A-collar").selectOption("frill");
  await expect(page.getByTestId("spec-problems")).toContainText("does not combine with");
  await page.getByTestId("slot-A-collar").selectOption("none");
  await expect(page.getByTestId("spec-problems")).toHaveCount(0);
  await expect(page.getByTestId("seam-checks")).toBeVisible({ timeout: 60_000 });
  await page.getByTestId("nav-pattern").click();
  // editing a design selects it for the pattern, print, and projector views
  await expect(page.getByTestId("design"))
    .toHaveValue("project")
    .catch((e: Error) => {
      throw new Error(`${e.message}\nPage errors:\n${pageErrors.join("\n")}`, { cause: e });
    });
  await expect(page.getByTestId("piece-P1-A-1")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("assembly-checks")).toBeVisible();
  await expect(page.locator("svg.stepfig").first()).toBeVisible();
  // the design is saved with the project
  await page.reload();
  await page.getByTestId("nav-design").click();
  await expect(page.getByTestId("slot-A-skirt")).toHaveValue("circle");
  await expect(page.getByTestId("slot-A-neckline")).toHaveValue("boat");
  expect(pageErrors).toEqual([]);
});
