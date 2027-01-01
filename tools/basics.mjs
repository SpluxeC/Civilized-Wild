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
  await p.tap("#starts summary");
  await p.tap("#new");
  await p.tap("#play");
  const journal = p.locator("#camp");
  const tap = (name) =>
    journal.getByRole("button", { name, exact: true }).tap();
  const jobs = [
    "Forage",
    "Freshwater access",
    "Loose stone",
    "Stone Selection",
    "Stone blank",
    "Camp work area",
  ];
  for (const [n, name] of jobs.entries()) {
    const objective = p.locator("#objective");
    await objective.waitFor();
    assert((await objective.innerText()).includes(n + 1 + " / 6"));
    await objective.tap();
    if (process.env.CAPTURE)
      await p.screenshot({ path: "/tmp/goals" + n + ".png" });
    assert(await journal.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));

    if (n < 3) {
      await p
        .locator("#tileActions")
        .getByRole("button", { name: new RegExp("^" + name, "i") })
        .tap();
      const item = ["wild_food", "water", "raw_stone"][n];
      await p
        .locator('#resources [data-item="' + item + '"] b')
        .filter({ hasText: /^2$/ })
        .waitFor();
      await p.tap("#stopGather");
      continue;
    }
    await tap("Begin " + name);
    await tap("Finish");
    await journal
      .getByRole("button", { name: "Finish", exact: true })
      .waitFor({ state: "hidden" });
    console.log("Finished", name);
    await p.tap("#closeCamp");
  }
  await p.locator("#objective").waitFor({ state: "hidden" });
  await p.tap("#campOpen");
  await tap("All");
  await tap("Guide");
  await journal.getByText(/First camp complete/).waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS free play starter objectives");
} finally {
  await browser.close();
}
