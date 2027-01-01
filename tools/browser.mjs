import c from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
const b = await chromium.launch({
  args: c.args,
  executablePath: await c.executablePath(),
});
const p = await b.newPage();
p.setDefaultTimeout(60000);
const errors = [];
p.on("pageerror", (e) => {
  console.log(String(e));
  errors.push(e);
});
p.on("console", (m) => {
  if (m.type() === "error") console.log(m.text().slice(0, 300));
});
await p.route("**/*", async (route) => {
  const file =
    new URL(route.request().url()).pathname.replace("/Civilized-Wild/", "") ||
    "index.html";
  try {
    await route.fulfill({ path: resolve("apps/web/dist", file) });
  } catch {
    console.log("missing", file);
    await route.abort();
  }
});
for (const [width, height] of [
  [1366, 768],
  [390, 844],
]) {
  await p.setViewportSize({ width, height });
  await p.goto("https://localhost/Civilized-Wild/");
  await p.click("#starts summary");
  await p.locator("#enter:enabled").waitFor();
  const click = (id) => p.click("#" + id);
  await click("enter");
  await p.waitForFunction(
    () => !document.querySelector("#hint").textContent.includes("Loading"),
  );
  await p.waitForTimeout(700);
  assert.match(await p.innerText("#hint"), /drag to rotate/i);
  console.log(width, await p.innerText("#hint"));
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    width,
  );
  for (const label of [
    "Reserve materials",
    "Begin crafting",
    "Work 15 minutes",
  ])
    await p.getByText(label, { exact: true }).click();
  await p.getByText("15 min", { exact: true }).waitFor();
  await click("save");
  await p.getByText("Checkpoint saved", { exact: false }).waitFor();
  await click("cancel");
  await p.locator("#cancel").waitFor({ state: "hidden" });
  await click("load");
  await p.getByText("Work 15 minutes", { exact: true }).click();
  await p.getByText("30 min", { exact: true }).waitFor();
  assert.equal(await p.locator("#stock strong").last().innerText(), "1");
  console.log("PASS", width);
}
await b.close();
assert.equal(errors.length, 0);
