const { test, expect } = require("@playwright/test");
const path = require("path");
const fs = require("fs");

test.describe("Restaurant billing smoke tests", () => {
  test.beforeEach(async ({ page }) => {
    page.on("pageerror", (err) => {
      // Fail fast by re-throwing (Playwright will surface this).
      throw err;
    });

    await page.addInitScript(() => {
      try {
        window.__printed = false;
        window.print = () => {
          window.__printed = true;
        };
        localStorage.clear();
        sessionStorage.clear();
      } catch (e) {
        // Ignore if storage is blocked.
      }
    });
  });

  test("add item -> click tile -> totals update + statement CSV download", async ({ page }) => {
    await page.goto("http://127.0.0.1:5501/index.html");

    await page.fill("#itemName", "Burger");
    await page.fill("#itemPrice", "100");
    await page.click("#addItemBtn");

    // Tile should be rendered.
    await expect(page.locator("#menuGrid .menu-tile").first()).toBeVisible();

    // Click tile once to add to bill.
    await page.locator("#menuGrid .menu-tile").first().click();

    // Badge should show qty and line total.
    const badgeText = await page.locator(".menu-tile.has-qty .menu-qty-badge").first().innerText();
    expect(badgeText).toContain("Qty 1");

    // Download statement CSV.
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#downloadStatementCsvBtn"),
    ]);

    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const csvText = fs.readFileSync(downloadPath, "utf8");
    expect(csvText).toContain("ReceiptId");
    expect(csvText).toContain("Burger");
  });

  test("save bill -> history row -> download history JSON", async ({ page }) => {
    await page.goto("http://127.0.0.1:5501/index.html");

    await page.fill("#itemName", "Tea");
    await page.fill("#itemPrice", "30");
    await page.click("#addItemBtn");

    await page.locator("#menuGrid .menu-tile").first().click();
    await page.click("#saveBillBtn");

    await expect(page.locator("#historyTableBody tr")).toHaveCount(1);

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#downloadHistoryJsonBtn"),
    ]);

    const downloadPath = await download.path();
    expect(downloadPath).toBeTruthy();
    const jsonText = fs.readFileSync(downloadPath, "utf8");
    expect(jsonText).toContain("receipts");
  });

  test("auto image match + other statement/history downloads (Excel/JSON/PDF)", async ({ page }) => {
    await page.goto("http://127.0.0.1:5501/index.html");

    await page.fill("#itemName", "Pasta");
    await page.fill("#itemPrice", "150");
    await page.click("#addItemBtn");

    const imgSrc = await page.locator("#menuGrid .menu-tile img").first().getAttribute("src");
    expect(imgSrc).toBeTruthy();
    expect(String(imgSrc)).toContain("unsplash");

    await page.locator("#menuGrid .menu-tile").first().click();

    // Statement Excel (TSV)
    const [downloadExcel] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#downloadStatementExcelBtn"),
    ]);
    const tsvText = fs.readFileSync(await downloadExcel.path(), "utf8");
    expect(tsvText).toContain("ReceiptId");

    // Statement JSON
    const [downloadJson] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#downloadStatementJsonBtn"),
    ]);
    const jsonText = fs.readFileSync(await downloadJson.path(), "utf8");
    expect(jsonText).toContain("receipts");

    // Statement PDF (via print dialog stub)
    expect(await page.evaluate(() => window.__printed)).toBe(false);
    await page.click("#downloadStatementPdfBtn");
    expect(await page.evaluate(() => window.__printed)).toBe(true);

    // Save and test history PDF
    await page.click("#saveBillBtn");
    await page.click("#downloadHistoryPdfBtn");
    expect(await page.evaluate(() => window.__printed)).toBe(true);
  });
});

