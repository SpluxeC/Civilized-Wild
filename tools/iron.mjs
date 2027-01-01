import c from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { villageFixture } from "./village-fixture.mjs";
const b = await chromium.launch({
  args: c.args,
  executablePath: await c.executablePath(),
});
try {
  const p = await b.newPage({ viewport: { width: 1152, height: 720 } });
  p.setDefaultTimeout(60000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.route("**/*", async (r) => {
    const file =
      new URL(r.request().url()).pathname.replace("/Civilized-Wild/", "") ||
      "index.html";
    try {
      await r.fulfill({ path: resolve("apps/web/dist", file) });
    } catch {
      errors.push(file);
      await r.abort();
    }
  });
  await p.goto("https://localhost/Civilized-Wild/");
  await p.click("#resume");
  await p.setInputFiles("#file", {
    name: "village.json",
    mimeType: "application/json",
    buffer: Buffer.from(await villageFixture(true)),
  });
  await p.locator("#world:visible").waitFor();
  await p.waitForFunction(
    () => document.querySelector("#world").dataset.profile,
  );
  await p.waitForTimeout(2500);
  if (process.env.CAPTURE) await p.screenshot({ path: "/tmp/village6.png" });
  await p.click("#campOpen");
  const click = (name) =>
    p.locator("#camp").getByRole("button", { name, exact: true }).click();
  await click("Trade");
  await click("Sell Copper ore · 1");
  await click("Sell Copper ore · 1");
  await click("Buy Tin ore · 2");
  await p.getByText(/completed trades 3/).waitFor();
  await click("Craft");
  const station = p.locator("#station");
  await station.selectOption("-1");
  assert.equal(
    await p
      .locator("#camp article")
      .filter({ hasText: "Begin Bronze ingot" })
      .count(),
    0,
  );
  await station.selectOption(
    await station
      .locator('option[data-type="bronze_furnace"]')
      .first()
      .getAttribute("value"),
  );
  assert.equal(
    await p
      .locator("#camp article")
      .filter({ hasText: "Begin Stone blank" })
      .count(),
    0,
  );
  await click("Begin Bronze ingot");
  await click("Finish");
  await p.getByText("Finish", { exact: true }).waitFor({ state: "hidden" });
  await click("Age");
  await p.getByText(/3 of 5 milestones/).waitFor();
  await click("Enter the Iron Age");
  await p.getByText(/Iron entry complete/).waitFor();
  await p.keyboard.press("Escape");
  await p.click("#menu");
  await p.click("#exit");
  await p.locator("#title:visible").waitFor();
  await p.reload();
  await p.click("#resume");
  await p.locator("#slots button").first().click();
  await p.click("#menu");
  await p.getByText("Iron · 1", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS Bronze trading, smelting, Iron entry and save restore");
} finally {
  await b.close();
}
