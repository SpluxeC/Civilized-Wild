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
    buffer: Buffer.from(await villageFixture(true, 3, true, true, true, true)),
  });
  await p.locator("#world:visible").waitFor();
  await p.waitForFunction(
    () => document.querySelector("#world").dataset.profile,
  );
  await p.waitForTimeout(2500);
  if (process.env.CAPTURE) await p.screenshot({ path: "/tmp/village10.png" });
  await p.click("#campOpen");
  const click = (name) =>
    p.locator("#camp").getByRole("button", { name, exact: true }).click();
  await click("Industry");
  await click("Fire · 2 fuel bundles + 2 water");
  await p.getByText("24 units remaining").waitFor();
  await click("Age");
  await p.getByText(/0 of 5 milestones/).waitFor();
  await click("Craft");
  const station = p.locator("#station");
  await station.selectOption("-1");
  assert.equal(
    await p
      .locator("#camp article")
      .filter({ hasText: "Begin Standardized machine part" })
      .count(),
    0,
  );
  await station.selectOption(
    await station
      .locator('option[data-type="steam_workshop"]')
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
  await click("Begin Standardized machine part");
  await click("Finish");
  await click("Industry");
  await p.getByText("18 units remaining").waitFor();
  await click("Town");
  for (const facility of ["Industrial research institute", "Pumping station"]) {
    const card = p.locator("#camp article").filter({ hasText: facility });
    await card.getByRole("button", { name: /Assign Mira/ }).click();
    await card.getByText(/1 \/ /).first().waitFor();
  }
  await click("Age");
  await p.getByText(/3 of 5 milestones/).waitFor();
  await click("Enter the Mechanized Age");
  await p.getByText(/Mechanized entry complete/).waitFor();
  await p.keyboard.press("Escape");
  await p.click("#menu");
  await p.click("#exit");
  await p.locator("#title:visible").waitFor();
  await p.reload();
  await p.click("#resume");
  await p.locator("#slots button").first().click();
  await p.click("#menu");
  await p.getByText("Mechanized · 3", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS Steam manufacturing, water and training, Mechanized entry and save restore",
  );
} finally {
  await b.close();
}
