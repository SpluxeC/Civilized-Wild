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
    buffer: Buffer.from(await villageFixture(true, 1, true, true)),
  });
  await p.locator("#world:visible").waitFor();
  await p.waitForFunction(
    () => document.querySelector("#world").dataset.profile,
  );
  await p.waitForTimeout(2500);
  if (process.env.CAPTURE) await p.screenshot({ path: "/tmp/village8.png" });
  await p.click("#campOpen");
  const click = (name) =>
    p.locator("#camp").getByRole("button", { name, exact: true }).click();
  await click("Town");
  for (const [name, n] of [
    ["Learning hall", 1],
    ["Administration hall", 1],
    ["Administration hall", 2],
  ]) {
    const article = p.locator("#camp article").filter({ hasText: name + " ·" });
    await article.getByRole("button", { name: /Assign Mira/ }).click();
    await article.getByText(new RegExp(name + " · " + n + " /")).waitFor();
  }
  await click("Age");
  await p.getByText(/3 of 5 milestones/).waitFor();
  await click("Enter the Renaissance");
  await p.getByText(/Renaissance entry complete/).waitFor();
  await p.keyboard.press("Escape");
  await p.click("#menu");
  await p.click("#exit");
  await p.locator("#title:visible").waitFor();
  await p.reload();
  await p.click("#resume");
  await p.locator("#slots button").first().click();
  await p.click("#menu");
  await p.getByText("Renaissance · 1", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS Medieval education, administration, reserves, Renaissance entry and save restore",
  );
} finally {
  await b.close();
}
