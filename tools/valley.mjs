import c from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
const b = await chromium.launch({
  args: c.args,
  executablePath: await c.executablePath(),
});
const p = await b.newPage();
p.setDefaultTimeout(12000);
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
p.setDefaultTimeout(60000);
for (const [width, height] of [
  [1100, 680],
  [390, 844],
]) {
  await p.setViewportSize({ width, height });
  if (width === 390)
    await p.addInitScript(() =>
      Object.defineProperty(navigator, "maxTouchPoints", { get: () => 1 }),
    );
  await p.goto("https://localhost/Civilized-Wild/");
  await p.click("#new");
  await p.selectOption("#detail", { index: width === 390 ? 1 : 0 });
  await p.click("#play");
  await p.locator("#world:visible").waitFor();
  await p.waitForFunction(
    () => document.querySelector("#world").dataset.profile,
  );
  await p.waitForTimeout(3200);
  console.log(
    "Render sample",
    width,
    await p.getAttribute("#world", "data-profile"),
  );
  const at = () => p.getAttribute("#world", "data-at");
  const origin = await at();
  console.log("loaded", width, origin);
  await p.click("#campOpen");
  const press = async (name) =>
    p.locator("#camp").getByRole("button", { name, exact: true }).click();
  await press("Begin Forage");
  await press("Finish");
  await p
    .locator("#camp")
    .getByText("Finish", { exact: true })
    .waitFor({ state: "hidden" });
  await press("Pack");
  await p.getByText(/× 2/).first().waitFor();
  await press("Guide");
  if (process.env.CAPTURE)
    await p.screenshot({ path: "/tmp/guide" + width + ".png" });
  await press("People");
  await p.getByText("Next visitors").waitFor();
  if (process.env.CAPTURE)
    await p.screenshot({ path: "/tmp/people" + width + ".png" });
  await press("Stores");
  await p.getByText("Stock targets").waitFor();
  await press("Study");
  await press("Begin Wild Food Knowledge");
  await press("Work 15 min");
  await p.getByText(/15 min left/).waitFor();
  if (process.env.CAPTURE)
    await p.screenshot({ path: "/tmp/study-" + width + ".png" });
  await press("Finish");
  await p
    .locator("#camp")
    .getByText("Finish", { exact: true })
    .waitFor({ state: "hidden" });
  await p.getByText(/1 \/ 40 studied/).waitFor();
  await press("Build");
  await press("Begin Camp work area");
  await press("Finish");
  await p
    .locator("#camp")
    .getByText("Finish", { exact: true })
    .waitFor({ state: "hidden" });
  await p.getByText(/100% •/).waitFor();
  await p.click("#closeCamp");
  if (process.env.CAPTURE)
    await p.screenshot({ path: "/tmp/world" + width + ".png" });
  await p.click("#plan");
  assert.match(await p.innerText("#readout"), /2 × 2 shelter/);
  await p.click("#rotate");
  await p.click("#plan");
  await p.click("#turn");
  await p.click("#resetView");
  if (width === 390) {
    await p.mouse.click(195, 405);
    await p.keyboard.down("w");
    await p.waitForTimeout(450);
    await p.keyboard.up("w");
    assert.equal(await at(), origin);
    assert.match(await p.innerText("#readout"), /m\s+·/);
    const box = await p.locator("#stick").boundingBox();
    await p.mouse.move(box.x + 56, box.y + 56);
    await p.mouse.down();
    await p.mouse.move(box.x + 95, box.y + 56);
  } else {
    // Click a clear tile slightly right of the founder. Wait for its order before testing keys.
    await p.mouse.click(width / 2 + 106, height / 2);
    await p.waitForFunction(
      (i) => document.querySelector("#world").dataset.at !== i,
      origin,
    );
    await p.waitForTimeout(900);
    const afterClick = await at();
    await p.keyboard.down("d");
    await p.waitForFunction(
      (i) => document.querySelector("#world").dataset.at !== i,
      afterClick,
    );
  }
  await p.waitForFunction(
    (i) => document.querySelector("#world").dataset.at !== i,
    origin,
  );
  await p.mouse.up();
  await p.keyboard.up("d");
  console.log("moved", width, await at());
  await p.click("#exit");
}
await b.close();
assert.equal(errors.length, 0);
