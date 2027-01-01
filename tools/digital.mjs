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
    buffer: Buffer.from(
      await villageFixture(true, 3, true, true, true, true, true),
    ),
  });
  await p.locator("#world:visible").waitFor();
  await p.waitForFunction(
    () => document.querySelector("#world").dataset.profile,
  );
  await p.waitForTimeout(2500);
  if (process.env.CAPTURE) await p.screenshot({ path: "/tmp/village11.png" });
  await p.click("#campOpen");
  const click = (name) =>
    p.locator("#camp").getByRole("button", { name, exact: true }).click();
  await click("Age");
  await p.getByText(/0 of 5 milestones/).waitFor();
  await click("Town");
  for (const facility of [
    "Industrial research institute",
    "Municipal treatment works",
  ]) {
    const card = p.locator("#camp article").filter({ hasText: facility });
    await card.getByRole("button", { name: /Assign Mira/ }).click();
    await card.getByText(/1 \/ /).first().waitFor();
  }
  await click("Age");
  await p.getByText(/3 of 5 milestones/).waitFor();
  await click("Enter the Digital Era");
  await p.getByText(/Digital entry complete/).waitFor();
  await p.keyboard.press("Escape");
  await p.click("#menu");
  await p.click("#exit");
  await p.locator("#title:visible").waitFor();
  await p.reload();
  await p.click("#resume");
  await p.locator("#slots button").first().click();
  await p.click("#menu");
  await p.getByText("Digital · 3", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS Electrical distribution, water and training, Digital entry and save restore",
  );
} finally {
  await b.close();
}
