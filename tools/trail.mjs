import c from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  args: c.args,
  executablePath: await c.executablePath(),
});
try {
  const p = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  p.on("pageerror", (e) => {
    console.error(e);
    errors.push(String(e));
  });
  p.setDefaultTimeout(45000);
  if (!process.argv[2])
    await p.route("**/*", (r) =>
      r.fulfill({
        path: resolve(
          "apps/web/dist",
          new URL(r.request().url()).pathname.slice(1) || "index.html",
        ),
      }),
    );
  await p.goto(process.argv[2] || "https://localhost/");
  if (process.env.CAPTURE) await p.screenshot({ path: "/tmp/title18.png" });
  await p.tap("#quick");
  const journal = p.locator("#camp");
  const tap = (name) =>
    journal.getByRole("button", { name, exact: true }).tap();
  await p.waitForFunction(
    () => document.querySelector("#world").dataset.profile,
  );
  assert.equal(
    await p.locator("#world button:visible:not(#beacon)").count(),
    3,
  );
  for (const [n, id] of [
    "forage",
    "freshwater_access",
    "loose_stone",
    "P-M1",
    "r_stone_blank",
    "camp_work_area",
  ].entries()) {
    const mark = p.locator('#beacon[data-task="' + id + '"]');
    await mark.waitFor();
    await p.waitForTimeout(500);
    if (process.env.CAPTURE)
      await p.screenshot({ path: "/tmp/field18-" + n + ".png" });
    const box = await mark.boundingBox();
    console.log("Marker", id, box);
    assert(box && box.x >= 0 && box.x + box.width <= 390);
    await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await p.waitForFunction(
      (id) =>
        document.querySelector("#objective").hidden ||
        document.querySelector("#objective").dataset.task !== id,
      id,
    );
    if (n < 3) {
      const item = ["wild_food", "water", "raw_stone"][n];
      const tally = p.locator('#resources [data-item="' + item + '"] b');
      await p
        .locator("#reward")
        .getByText(["+1 Wild food", "+1 Water", "+1 Stone"][n], { exact: true })
        .waitFor();
      if (process.env.CAPTURE)
        await p.screenshot({ path: "/tmp/pickup19-" + n + ".png" });
      if (n === 2) {
        const before = Number(
          await p.locator("#world").getAttribute("data-props"),
        );
        await p
          .locator("#stopGather")
          .waitFor({ state: "hidden", timeout: 60000 });
        assert.equal(await tally.innerText(), "12");
        assert.equal(
          Number(await p.locator("#world").getAttribute("data-props")),
          before - 1,
        );
        assert.match(await p.innerText("#reward"), /Depleted/);
      } else {
        await p.waitForFunction(
          (item) =>
            Number(
              document.querySelector('#resources [data-item="' + item + '"] b')
                .textContent,
            ) >= 2,
          item,
        );
        await p.tap("#stopGather");
        await p.locator("#stopGather").waitFor({ state: "hidden" });
        const stopped = await tally.innerText();
        await p.waitForTimeout(1700);
        assert.equal(await tally.innerText(), stopped);
      }
    }
    assert(await journal.isHidden());
    console.log("Completed", id);
  }
  await p.locator("#objective").waitFor({ state: "hidden" });
  await p.tap("#campOpen");
  await tap("All");
  await tap("Guide");
  await journal.getByText(/First camp complete/).waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS six in-world objectives without opening Camp");
} finally {
  await browser.close();
}
