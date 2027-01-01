import c from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";

const browser = await chromium.launch({
  args: c.args,
  executablePath: await c.executablePath(),
});
try {
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(60000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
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
  const tap = (selector) => p.locator(selector).tap();
  await tap("#starts summary");
  await tap("#new");
  await tap("#play");
  await p.waitForFunction(
    () => document.querySelector("#world").dataset.profile,
  );
  assert.equal(await p.locator("#plus,#minus").count(), 0);
  const client = await p.context().newCDPSession(p);
  const touch = (type, ...points) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  const pinch = async (start, end) => {
    const pair = (d) => [
      [195 - d, 335],
      [195 + d, 335],
    ];
    await touch("touchStart", ...pair(start));
    for (let n = 1; n <= 5; n++)
      await touch("touchMove", ...pair(start + ((end - start) * n) / 5));
    await touch("touchEnd");
  };
  const check = async () => {
    assert.deepEqual(
      await p.evaluate(() => [
        scrollX,
        scrollY,
        visualViewport.scale,
        document.querySelector("#tileActions").hidden,
      ]),
      [0, 0, 1, true],
    );
    console.log("Camera", await p.getAttribute("#world", "data-zoom"));
  };
  const zoom = async (value) =>
    p.waitForFunction(
      (v) =>
        Math.abs(Number(document.querySelector("#world").dataset.zoom) - v) <
        0.04,
      value,
    );
  await pinch(60, 96);
  await zoom(1.6);
  await check();
  await pinch(100, 40);
  await zoom(0.64);
  await check();
  await pinch(100, 20);
  await zoom(1 / 2.4);
  await check();
  await pinch(20, 125);
  await zoom(1 / 0.55);
  await check();
  await tap("#menu");
  await tap("#resetView");
  await zoom(1);
  await touch("touchStart", [160, 400]);
  await touch("touchMove", [160, 250]);
  await touch("touchEnd");
  await touch("touchStart", [105, 300], [275, 300]);
  await touch("touchCancel");
  await check();
  await p.touchscreen.tap(195, 422);
  await p.locator("#tileActions").waitFor();
  await p.getByRole("button", { name: "Close tile" }).tap();
  await tap("#campOpen");
  const camp = p.locator("#camp");
  await camp.getByRole("button", { name: "Index", exact: true }).tap();
  await touch("touchStart", [200, 630]);
  for (let y = 610; y >= 330; y -= 35) await touch("touchMove", [200, y]);
  await touch("touchEnd");
  await p.waitForFunction(() => document.querySelector("#camp").scrollTop > 30);
  await check();
  await tap("#closeCamp");
  const stick = await p.locator("#stick").boundingBox();
  const x = stick.x + stick.width / 2,
    y = stick.y + stick.height / 2;
  const start = await p.getAttribute("#world", "data-at");
  await touch("touchStart", [x, y]);
  await touch("touchMove", [x + 42, y]);
  await p.waitForFunction(
    (i) => document.querySelector("#world").dataset.at !== i,
    start,
  );
  await touch("touchEnd");
  await check();
  await zoom(1);
  await tap("#menu");
  await tap("#exit");
  await p.locator("#title").waitFor();
  assert.equal(
    await p.evaluate(() =>
      document.documentElement.classList.contains("playing"),
    ),
    false,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS pinch limits, reset, swipe, cancellation, tap, joystick, journal scroll and viewport unlock",
  );
} finally {
  await browser.close();
}
