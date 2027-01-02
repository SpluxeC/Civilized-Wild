import c from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
const browser = await chromium.launch({
  args: c.args,
  executablePath: await c.executablePath(),
});
try {
  for (const mobile of [true, false]) {
    const width = mobile ? 390 : 1100,
      height = mobile ? 844 : 740;
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
    });
    p.setDefaultTimeout(60000);
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e);
      console.error(e);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 300));
    });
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
    await p.click("#observe");
    await p.locator("#valley[data-camera]").waitFor();
    assert.equal(
      await p.locator("#world,#stick,#camp,#setup,#founder,#quick").count(),
      0,
    );
    const read = async () =>
      (await p.getAttribute("#valley", "data-camera")).split(",").map(Number);
    const start = await read();
    const changed = async (before) =>
      p.waitForFunction(
        (v) =>
          document
            .querySelector("#valley")
            .dataset.camera.split(",")
            .map(Number)
            .join() !== v,
        before.join(),
      );
    await p.waitForFunction(() =>
      [...document.querySelectorAll("#roster button")].some(
        (row, i) =>
          Number(row.dataset.at) !== [2877, 2878, 2876, 3005, 2749][i],
      ),
    );
    await p.waitForFunction(() =>
      /Water [1-9]/.test(document.querySelector("#carried").textContent),
    );
    await p.click("#pause");
    const minute = await p.getAttribute("#clock", "data-minute");
    await p.waitForTimeout(450);
    assert.equal(await p.getAttribute("#clock", "data-minute"), minute);
    await p.click("#speed");
    assert.equal(await p.innerText("#speed"), "3×");
    if (process.env.CAPTURE)
      await p.screenshot({ path: "/tmp/observer" + width + ".png" });
    console.log("Loaded", width, start);
    await p.click("#population");
    await p.getByRole("button", { name: "Aren" }).click();
    await changed(start);
    await p.mouse.click(width / 2, height / 2);
    console.log("Inspect", await p.innerText("#info"));
    await p.getByText(/Aren · Resident/).waitFor();
    assert.match(await p.innerText("#info"), /Food .*Water .*Rest .*HP/);
    await p.click("#info");
    await p.getByText(/Aren · Outgoing/).waitFor();
    assert.match(await p.innerText("#info"), /Mira ·/);
    await p.click("#info");
    await p.click("#home");
    await p.waitForFunction(
      (v) =>
        document
          .querySelector("#valley")
          .dataset.camera.split(",")
          .map(Number)
          .join() === v,
      start.join(),
    );
    if (mobile) {
      const client = await p.context().newCDPSession(p);
      const touch = (type, ...points) =>
        client.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: points.map(([x, y], id) => ({ x, y, id })),
        });
      await touch("touchStart", [190, 400]);
      await touch("touchMove", [100, 520]);
      await touch("touchEnd");
      await changed(start);
      const moved = await read();
      await touch("touchStart", [150, 400], [240, 400]);
      await touch("touchMove", [90, 400], [300, 400]);
      await touch("touchEnd");
      await p.waitForFunction(
        (n) =>
          Number(
            document.querySelector("#valley").dataset.camera.split(",")[2],
          ) < n,
        moved[2],
      );
      assert.deepEqual(
        await p.evaluate(() => [scrollX, scrollY, visualViewport.scale]),
        [0, 0, 1],
      );
    } else {
      await p.keyboard.down("w");
      await changed(start);
      await p.keyboard.up("w");
      await p.mouse.move(width / 2, height / 2);
      await p.mouse.wheel(0, -260);
      await p.waitForFunction(
        (n) =>
          Number(
            document.querySelector("#valley").dataset.camera.split(",")[2],
          ) < n,
        start[2],
      );
      const before = await read();
      await p.mouse.down();
      await p.mouse.move(300, 280, { steps: 4 });
      await p.mouse.up();
      await changed(before);
    }
    await p.click("#right");
    await p.waitForFunction(
      (n) =>
        Number(
          document.querySelector("#valley").dataset.camera.split(",")[3],
        ) !== n,
      start[3],
    );
    await p.click("#overview", { position: { x: 15, y: 12 } });
    await p.waitForFunction(
      () =>
        Number(document.querySelector("#valley").dataset.camera.split(",")[1]) >
        270,
    );
    await p.click("#home");
    await p.waitForFunction(
      (v) =>
        document
          .querySelector("#valley")
          .dataset.camera.split(",")
          .map(Number)
          .join() === v,
      start.join(),
    );
    await p.click("#population");
    assert.equal(await p.locator("#roster button").count(), 5);
    await p.getByRole("button", { name: "Mira" }).click();
    await p.getByText(/Mira · Resident/).waitFor();
    await p.waitForFunction(
      () =>
        Number(
          document.querySelector("#valley").dataset.camera.split(",")[2],
        ) === 12,
    );
    if (process.env.CAPTURE)
      await p.screenshot({ path: "/tmp/focus" + width + ".png" });
    await p.click("#pause");
    await p.waitForFunction(
      (n) =>
        Number(document.querySelector("#clock").dataset.minute) >
        Number(n) + 10,
      minute,
    );
    await p.locator("#chronicle p").first().waitFor({ state: "attached" });
    await p.waitForFunction(() =>
      document.querySelector("#delivery").textContent.includes("+"),
    );
    // Freeze the journal while Playwright scrolls to the newest entry.
    await p.click("#pause");
    await p.click("#population");
    await p.locator("#supplies").scrollIntoViewIfNeeded();
    assert.match(await p.innerText("#delivery"), /brought \+[12]/);
    assert.ok(await p.locator('#roster button:not([data-role=""])').count());
    if (process.env.CAPTURE)
      await p.screenshot({ path: "/tmp/jobs" + width + ".png" });
    await p.locator("#chronicle p").first().scrollIntoViewIfNeeded();
    assert.match(await p.innerText("#chronicle"), /shared|story|argued/);
    if (process.env.CAPTURE)
      await p.screenshot({ path: "/tmp/camp" + width + ".png" });
    await p.click("#population");
    if (await p.locator("#decision").isHidden()) {
      await p.click("#pause");
      await p.locator("#decision").waitFor();
      await p.click("#pause");
    }
    await p.click("#decision");
    await p.locator("#vote[open]").waitFor();
    assert.match(await p.innerText("#proposal"), /Council|Chief|Assembly/);
    const nominee = (await p.innerText("#proposal")).split(" · ")[0];
    await p.click("#vote summary");
    assert.equal((await p.innerText("#ballots")).split("\n").length, 5);
    if (process.env.CAPTURE)
      await p.screenshot({ path: "/tmp/lead" + width + ".png" });
    await p.click(mobile ? "#intervene" : "#accept");
    await p.locator("#decision").waitFor({ state: "hidden" });
    await p.click("#population");
    const outcome = await p.innerText("#government");
    assert.match(outcome, /Council|Chief|Assembly/);
    assert.equal(outcome.includes(nominee), !mobile);
    console.log("R5 leadership", outcome);
    if (mobile) {
      await p.click("#population");
      await p.click("#home");
      await p.click("#speed");
      await p.click("#pause");
      await p.click("#project");
      await p.locator("#options button:enabled").first().click();
      await p.mouse.click(width / 2, height / 2);
      assert.ok(await p.isDisabled("#confirmSite"));
      await p.click("#cancelSite");
      await p.locator("#options button:enabled").first().click();
      // Select a different open tile above camp and check that the controls stay clear.
      await p.mouse.click(width / 2 - 54, height / 2 - 154);
      assert.ok(await p.isEnabled("#confirmSite"));
      const hint = await p.locator("#siteHint").boundingBox();
      const confirm = await p.locator("#confirmSite").boundingBox();
      assert.ok(hint.y + hint.height <= confirm.y);
      if (process.env.CAPTURE) await p.screenshot({ path: "/tmp/site390.png" });
      await p.click("#confirmSite");
    } else {
      await p.locator("#autoBuild").check();
      await p.click("#population");
      await p.click("#home");
      await p.click("#speed");
      await p.click("#pause");
    }
    await p.waitForFunction(
      () => Number(document.querySelector("#progress").dataset.completed) > 0,
    );
    await p.click("#pause");
    console.log("R6 completed", await p.locator("#progress").textContent());
    if (process.env.CAPTURE)
      await p.screenshot({ path: "/tmp/built" + width + ".png" });
    await p.click("#population");
    await p.locator("#autoBuild").check();
    await p.click("#population");
    await p.click("#speed");
    assert.equal(await p.innerText("#speed"), "48×");
    await p.click("#pause");
    await p.waitForFunction(
      () => document.querySelectorAll("#roster button").length > 5,
    );
    await p.click("#pause");
    await p.click("#population");
    await p.locator("#families summary").click();
    await p.getByText(/Luma · Gen 2/).waitFor();
    assert.match(await p.innerText("#lineage"), /Parents ·/);
    await p.getByRole("button", { name: "Luma", exact: true }).click();
    await p.click("#info");
    assert.match(await p.innerText("#info"), /Caregiver ·/);
    if (process.env.CAPTURE)
      await p.screenshot({ path: "/tmp/family" + width + ".png" });
    console.log("R7 family", await p.innerText("#info"));
    await p.click("#home");
    await p.click("#pause");
    if (mobile) {
      await p.locator("#moveNotice").filter({ hasText: "Migration" }).click();
      await p.locator("#migration[open]").waitFor();
      assert.match(await p.innerText("#travelers"), /Follower/);
      if (process.env.CAPTURE)
        await p.screenshot({ path: "/tmp/migration390.png" });
      await p.click("#permit");
    }
    await p.waitForFunction(
      () =>
        /founded Pine Reach/.test(
          document.querySelector("#journeys").textContent,
        ),
      undefined,
      { timeout: 120000 },
    );
    await p.click("#pause");
    await p.click("#population");
    await p.selectOption("#townPicker", "1");
    await p.getByText("Pine Reach", { exact: true }).first().waitFor();
    await p.click("#population");
    assert.ok((await p.locator("#roster button:visible").count()) >= 2);
    console.log("R8", await p.locator("#journeys").textContent());
    if (process.env.CAPTURE)
      await p.screenshot({ path: "/tmp/pine" + width + ".png" });
    await p.selectOption("#townPicker", "0");
    assert.equal(await p.innerText("#townName"), "Alder Bend");
    await p.click("#pause");
    await p.click("#talkNotice");
    assert.match(await p.innerText("#talkTitle"), /Mutual aid/);
    const clock = await p.innerText("#clock");
    if (process.env.CAPTURE)
      await p.screenshot({ path: "/tmp/talks" + width + ".png" });
    assert.equal(await p.innerText("#clock"), clock);
    await p.click(mobile ? "#defer" : "#agree");
    await p.click("#pause");
    await p.click("#population");
    await p.click("#standing");
    assert.match(
      await p.innerText("#diplomaticLog"),
      mobile ? /put on hold/ : /took effect/,
    );
    assert.match(
      await p.innerText("#standing"),
      mobile ? /Neutral/ : /Mutual aid/,
    );
    console.log("R9", await p.innerText("#diplomaticLog"));
    await p.click("#marketTitle");
    await p.getByText(/Barter values/).waitFor();
    assert.match(await p.innerText("#tradeStats"), /Surplus/);
    await p.click("#leave");
    await p.locator("#quick").waitFor();
    if (mobile) {
      await p.goto(
        (process.argv[2] || "https://localhost/").split("?")[0] +
          "?mode=observer&seed=98",
      );
      await p.locator("#valley[data-camera]").waitFor();
      await p.click("#population");
      await p.locator("#autoBuild").check();
      await p.click("#population");
      for (let i = 0; i < 3; i++) await p.click("#speed");
      await p.locator("#raidNotice").click({ timeout: 210000 });
      await p.locator("#invasion[open]").waitFor();
      assert.match(
        await p.innerText("#raidTitle"),
        /Pine Reach plans to invade Alder Bend/,
      );
      if (process.env.CAPTURE)
        await p.screenshot({ path: "/tmp/invasion390.png" });
      await p.click("#watchRaid");
      await p.waitForFunction(
        () =>
          document
            .querySelector("#warLog")
            .textContent.includes("returned home"),
        undefined,
        { timeout: 90000 },
      );
      await p.click("#pause");
      await p.click("#population");
      await p.click("#trailStatus");
      assert.match(await p.innerText("#warLog"), /controls the trail/);
      if (process.env.CAPTURE)
        await p.screenshot({ path: "/tmp/trail390.png" });
      console.log("R10", await p.innerText("#warLog"));
      await p.click("#population");
      await p.click("#claimNotice");
      assert.match(await p.innerText("#claimTitle"), /occupy Alder Bend/);
      if (process.env.CAPTURE)
        await p.screenshot({ path: "/tmp/occupation390.png" });
      await p.click("#allowClaim");
      await p.click("#population");
      assert.match(await p.innerText("#government"), /Occupied by Pine Reach/);
      await p.click("#population");
      await p.click("#pause");
      await p.waitForFunction(
        () =>
          document.querySelector("#controlLog").textContent.includes("annexed"),
        undefined,
        { timeout: 90000 },
      );
      await p.click("#pause");
      await p.click("#population");
      await p.click("#controlTitle");
      assert.match(await p.innerText("#government"), /Annexed by Pine Reach/);
      console.log("R11", await p.innerText("#controlLog"));
      if (process.env.CAPTURE)
        await p.screenshot({ path: "/tmp/annex390.png" });
    }
    if (!mobile) {
      await p.goto(
        (process.argv[2] || "https://localhost/").split("?")[0] +
          "?mode=observer&seed=21",
      );
      await p.locator("#valley[data-camera]").waitFor();
      await p.click("#population");
      await p.locator("#autoBuild").check();
      await p.click("#population");
      for (let i = 0; i < 3; i++) await p.click("#speed");
      await p.locator("#currencyNotice").click({ timeout: 260000 });
      await p.locator("#currency[open]").waitFor();
      if (process.env.CAPTURE)
        await p.screenshot({ path: "/tmp/currency1100.png" });
      await p.click("#issue");
      await p.waitForFunction(
        () =>
          !document
            .querySelector("#marketTitle")
            .textContent.includes("10 beads"),
        undefined,
        { timeout: 100000 },
      );
      await p.click("#pause");
      await p.click("#population");
      await p.click("#marketTitle");
      await p.getByText(/Prices in beads/).waitFor();
      assert.match(await p.innerText("#tradeLog"), /bought/);
      console.log("R12", await p.innerText("#tradeLog"));
      if (process.env.CAPTURE)
        await p.screenshot({ path: "/tmp/market1100.png" });
    }
    assert.deepEqual(errors, []);
    console.log("PASS R12 autonomous residents and camera", width);
    await p.close();
  }
} finally {
  await browser.close();
}
