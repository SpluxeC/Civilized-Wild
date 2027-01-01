import c from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import { villageFixture } from "./village-fixture.mjs";
import { encode, decode } from "../packages/simulation/checkpoint.ts";

const browser = await chromium.launch({
  args: c.args,
  executablePath: await c.executablePath(),
});
try {
  const result = [];
  const sample = await decode(
    await villageFixture(true, 7, true, true, true, true, true, true),
  );
  for (const mobile of [false, true]) {
    const viewport = mobile
      ? { width: 390, height: 844 }
      : { width: 1152, height: 720 };
    const context = await browser.newContext({ viewport, hasTouch: mobile });
    const p = await context.newPage(),
      errors = [];
    p.setDefaultTimeout(60000);
    p.on("pageerror", (e) => errors.push(String(e)));
    let site = "apps/web/dist";
    await p.route("**/*", async (r) => {
      const path = new URL(r.request().url()).pathname.slice(1) || "index.html";
      try {
        await r.fulfill({ path: resolve(site, path) });
      } catch {
        errors.push(path);
        await r.abort();
      }
    });
    const home = "https://localhost/";
    await p.goto(home);
    await p.click("#resume");
    await p.setInputFiles("#file", {
      name: "demo.json",
      mimeType: "application/json",
      buffer: Buffer.from(await encode({ ...sample, detail: Number(mobile) })),
    });
    const world = p.locator("#world");
    await world.waitFor();
    await p.waitForFunction(
      () =>
        JSON.parse(document.querySelector("#world").dataset.metrics || "{}")
          .samples >= 5,
    );
    const v = JSON.parse(await world.getAttribute("data-metrics"));
    assert.equal(v.rate, mobile ? 30 : 60);
    assert(
      v.triangles > 0 &&
        v.triangles <= v.tris &&
        v.draws > 0 &&
        v.draws <= v.drawLimit &&
        v.mib <= v.memory,
    );
    result.push({ viewport, ...v, diagnosticOnly: true });
    console.log(result.at(-1));
    await p.click("#campOpen");
    await p
      .locator("#camp")
      .getByRole("button", { name: "Index", exact: true })
      .click();
    const field = p.locator("#field");
    await field.getByText("32 of 1218 entries").waitFor();
    await field.getByText("Show more").click();
    assert.equal(await field.locator(".badge").count(), 64);
    for (const [group, n] of [
      ["Items", 689],
      ["Buildings", 369],
      ["Workforce", 160],
    ]) {
      await field.locator("select").selectOption({ label: group });
      await field.getByText("32 of " + n + " entries").waitFor();
    }
    await field.locator("input").pressSequentially("environmental_analyst");
    await field.getByText("1 of 1 entries").waitFor();
    assert(
      await field
        .locator(".badge")
        .evaluate((e) =>
          getComputedStyle(e).backgroundImage.includes("page4.webp"),
        ),
    );
    assert(await field.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    await p.evaluate(async () => {
      for (let page = 0; page < 5; page++) {
        const img = new Image();
        img.src = "./icons/page" + page + ".webp";
        await img.decode();
        if (img.width !== 768 || img.height !== 768) throw Error("Atlas size");
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 768;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        for (let i = 0; i < 256 && page * 256 + i < 1218; i++) {
          const data = ctx.getImageData(
            (i % 16) * 48,
            Math.floor(i / 16) * 48,
            48,
            48,
          ).data;
          if (!data.some((v, k) => k % 4 === 3 && v > 100))
            throw Error("Empty icon " + page + "/" + i);
        }
      }
    });
    await p.keyboard.press("Escape");
    if (await p.locator("#menu").count()) await p.click("#menu");
    await p.click("#exit");
    await p.locator("#title").waitFor();
    if (!mobile && process.env.ROLLBACK_DIST) {
      for (const [dir, label] of [
        [process.env.ROLLBACK_DIST, "A12"],
        ["apps/web/dist", "A13"],
      ]) {
        site = dir;
        await p.reload();
        await p.locator("#title small").getByText(new RegExp(label)).waitFor();
        await p.click("#resume");
        await p.locator("#slots button").first().click();
        if (await p.locator("#menu").count()) await p.click("#menu");
        await p.getByText("Digital · 7", { exact: true }).waitFor();
        await p.click("#exit");
        await p.locator("#title").waitFor();
        console.log("Recovered Digital save on", label);
      }
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
  const notices = readFileSync("apps/web/dist/licenses.txt", "utf8");
  for (const name of ["@babylonjs/core", "@babylonjs/loaders", "zod"])
    assert(notices.includes(name + " "));
  writeFileSync(".generated/metrics.json", JSON.stringify(result, null, 2));
  console.log(
    "PASS populated Digital scenes, index, 1218 decoded icons and notices",
  );
} finally {
  await browser.close();
}
