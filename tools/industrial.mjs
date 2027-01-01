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
    buffer: Buffer.from(await villageFixture(true, 1, true, true, true)),
  });
  await p.locator("#world:visible").waitFor();
  await p.waitForFunction(
    () => document.querySelector("#world").dataset.profile,
  );
  await p.waitForTimeout(2500);
  if (process.env.CAPTURE) await p.screenshot({ path: "/tmp/village9.png" });
  await p.click("#campOpen");
  const click = (name) =>
    p.locator("#camp").getByRole("button", { name, exact: true }).click();
  await click("Trade");
  await click("Sell Machine part · 8");
  await p.getByText(/completed trades 1/).waitFor();
  await click("Research");
  await click("Assign Mira · R-A2");
  await p.getByText(/Concurrent research · 1 active/).waitFor();
  await click("Assign Sage · R-M2");
  await p.getByText(/Concurrent research · 2 active/).waitFor();
  for (let k = 0; k < 7; k++) {
    const before = await p.locator("#camp small").first().innerText();
    await click("Rest 8 h");
    await p.waitForFunction(
      (old) => document.querySelector("#camp small").innerText !== old,
      before,
    );
  }
  await p.getByText(/Concurrent research · 0 active/).waitFor();
  await click("Age");
  await p.getByText(/3 of 5 milestones/).waitFor();
  await click("Enter the Industrial Age");
  await p.getByText(/Industrial entry complete/).waitFor();
  await p.keyboard.press("Escape");
  await p.click("#menu");
  await p.click("#exit");
  await p.locator("#title:visible").waitFor();
  await p.reload();
  await p.click("#resume");
  await p.locator("#slots button").first().click();
  await p.click("#menu");
  await p.getByText("Industrial · 1", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS Renaissance trade, parallel research, Industrial entry and save restore",
  );
} finally {
  await b.close();
}
