const assert = require("node:assert/strict");
const test = require("node:test");

const base = process.env.SLAB_URL;

test("mixer loads real stems on one clock", {skip: !base}, async () => {
  let chromium;
  try {
    ({chromium} = require("playwright"));
  } catch {
    test.skip("playwright is not installed");
    return;
  }
  const browser = await chromium.launch({headless: true, channel: process.env.SLAB_CHROME || "chrome"});
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  try {
    await page.goto(base, {waitUntil: "domcontentloaded"});
    await page.getByRole("button", {name: "Stem mixer"}).click();
    await page.waitForSelector("#slab-song");
    await page.waitForFunction(() => {
      const status = document.getElementById("slab-song-status");
      return status && /stems loaded/.test(status.textContent || "");
    }, null, {timeout: 120000});
    const status = await page.locator("#slab-song-status").innerText();
    assert.match(status, /6 stems loaded/);
    await page.locator("#slab-play").click();
    await page.waitForFunction(() => document.getElementById("slab-play")?.textContent === "Pause");
    const guitar = page.locator('[data-fx="guitar"]');
    await guitar.selectOption("saturate");
    await page.waitForFunction(() => /guitar saturate/.test(document.getElementById("slab-song-status")?.textContent || ""), null, {timeout: 60000});
    await page.locator('[data-fx="master"]').selectOption("bass");
    await page.waitForFunction(() => /master bass/.test(document.getElementById("slab-song-status")?.textContent || ""), null, {timeout: 60000});
    const readout = await page.locator("#slab-master-readout").innerText();
    assert.match(readout, /Peak/);
    assert.match(readout, /RMS/);
    assert.match(readout, /LUFS/);
  } finally {
    await browser.close();
  }
});
