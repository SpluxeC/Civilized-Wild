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
  await p.click("#starts summary");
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
  const actions = p.locator("#tileActions");
  const select = async (dx, dy) => {
    await p.mouse.click(width / 2 + dx, height / 2 + dy);
    await actions.waitFor();
  };
  const choose = async (name) => actions.getByRole("button", { name }).click();
  await select(-85, -170);
  console.log("Rock menu", await actions.innerText());
  await actions.getByText("Rock outcrop").waitFor();
  await choose(/^Loose stone/i);
  await p
    .locator('#resources [data-item="raw_stone"] b')
    .filter({ hasText: /^2$/ })
    .waitFor();
  await p.click("#stopGather");
  assert.equal(await at(), origin);
  await p.click("#campOpen");
  const press = async (name) =>
    p.locator("#camp").getByRole("button", { name, exact: true }).click();
  assert.equal(await p.innerText("#camp h2"), "Study");
  assert.equal(
    await p.locator("#camp nav button").first().innerText(),
    "Study",
  );
  assert.equal(
    await p
      .locator("#camp nav button")
      .filter({ hasText: /^(Gather|Stores)$/ })
      .count(),
    0,
  );
  if (process.env.CAPTURE)
    await p.screenshot({ path: "/tmp/camp20-" + width + ".png" });
  assert.match(await p.innerText("#camp .statusLine"), /Food.*Water.*Rest.*HP/);
  await press("Show on map");
  await choose(/^Forage/i);
  await p
    .locator('#resources [data-item="wild_food"] b')
    .filter({ hasText: /^2$/ })
    .waitFor();
  await p.click("#stopGather");
  await p.click("#campOpen");
  await press("Pack");
  await p.getByText(/× 2/).first().waitFor();
  await p
    .getByText(/Eat from Pack to restore 50 food/)
    .first()
    .waitFor();
  await press("Guide");
  if (process.env.CAPTURE)
    await p.screenshot({ path: "/tmp/guide" + width + ".png" });
  await press("People");
  await p.getByText("Next visitors").waitFor();
  if (process.env.CAPTURE)
    await p.screenshot({ path: "/tmp/people" + width + ".png" });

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
  await p
    .getByText(/Stand within three tiles to study shelters/)
    .first()
    .waitFor();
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
  await p.click("#menu");
  await p.click("#plan");
  assert.match(await p.innerText("#readout"), /2 × 2 shelter/);
  await p.click("#rotate");
  await p.click("#endPlan");
  await p.click("#menu");
  await p.click("#turn");
  await p.click("#menu");
  await p.click("#resetView");
  if (width === 390) {
    await p.mouse.click(195, 405);
    await p.keyboard.down("w");
    await p.waitForTimeout(450);
    await p.keyboard.up("w");
    assert.equal(await at(), origin);
    await actions.waitFor();
    await choose("Close tile");
    const box = await p.locator("#stick").boundingBox();
    await p.mouse.move(box.x + 56, box.y + 56);
    await p.mouse.down();
    await p.mouse.move(box.x + 95, box.y + 56);
  } else {
    // Click a clear tile slightly right of the founder. Wait for its order before testing keys.
    await select(106, 0);
    assert.equal(await at(), origin);
    await p.evaluate(() => {
      window.strides = [];
      const panel = document.querySelector("#world");
      new MutationObserver(() =>
        window.strides.push(Number(panel.dataset.stride)),
      ).observe(panel, { attributes: true, attributeFilter: ["data-stride"] });
    });
    await choose(/^Walk here/);
    await actions.waitFor();
    const stride = await p.evaluate(() => window.strides);
    console.log("Stride", stride);
    assert(stride.filter((x) => x > 0 && x < 1).length >= 5);
    assert.equal(stride.at(-1), 1);
    await choose("Close tile");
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
  await p.click("#menu");
  await p.click("#exit");
}
await b.close();
assert.equal(errors.length, 0);
