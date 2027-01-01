import c from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { resolve } from "node:path";
const b = await chromium.launch({
  args: c.args,
  executablePath: await c.executablePath(),
});
const context = await b.newContext({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  acceptDownloads: true,
});
context.setDefaultTimeout(60000);
const errors = [];
context.on("page", (p) =>
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e);
  }),
);
await context.route("**/*", async (r) => {
  const file =
    new URL(r.request().url()).pathname.replace("/Civilized-Wild/", "") ||
    "index.html";
  await r.fulfill({ path: resolve("apps/web/dist", file) });
});
const url = "https://localhost/Civilized-Wild/";
const p = await context.newPage();
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
const journal = (p, name) =>
  p.locator("#camp").getByRole("button", { name, exact: true }).click();
async function slots(p) {
  await p.goto(url);
  await p.click("#resume");
  await p.locator("#slots button").first().waitFor();
}
async function resume(p) {
  await slots(p);
  await p.locator("#slots button").first().click();
  await p.locator("#world:visible").waitFor();
  await p.keyboard.press("c");
  await journal(p, "Save");
}
async function inspect(p, action) {
  return p.evaluate(async (action) => {
    const db = await new Promise((resolve) => {
      const req = indexedDB.open("civilized-wild-valley");
      req.onsuccess = () => resolve(req.result);
    });
    const tx = db.transaction("worlds", "readwrite"),
      store = tx.objectStore("worlds");
    const row = await new Promise((resolve) => {
      const r = store.getAll();
      r.onsuccess = () => resolve(r.result[0]);
    });
    if (action === "break") store.put({ ...row, latest: "broken" });
    await new Promise((resolve) => (tx.oncomplete = resolve));
    db.close();
    return row;
  }, action);
}
await p.goto(url);
await p.tap("#starts summary");
await p.tap("#learn");
await p.getByText("Lesson 1 of 146", { exact: true }).waitFor();
if (process.env.CAPTURE) await p.screenshot({ path: "/tmp/A5-390.png" });
const step = async (i) => {
  const current = p.locator("#camp article").first();
  await current.getByText("Lesson " + i + " of 146", { exact: true }).waitFor();
  await current.locator("button.primary").click();
};
await step(1);
await journal(p, "Save");
await journal(p, "Save now");
await p
  .locator("#camp")
  .getByText(/Saved ·/)
  .waitFor();
const row = await inspect(p);
assert(row.previous && JSON.parse(JSON.parse(row.latest).body).camp.work);
const download = p.waitForEvent("download");
await journal(p, "Export copy");
const path = await (await download).path();
console.log("Portable checkpoint downloaded");
const q = await context.newPage();
await resume(q);
await journal(q, "Save now");
await q
  .getByText(/Saved ·/)
  .first()
  .waitFor();
await p.bringToFront();
await journal(p, "Save now");
await p
  .locator("#camp")
  .getByText(/Another tab/)
  .waitFor();
assert.equal((await inspect(p)).sequence, row.sequence + 1);
console.log("Protected competing writer");
await q.close();
await inspect(p, "break");
await resume(p);
await p
  .locator("#camp")
  .getByText(/Recovered the previous/)
  .waitFor();
console.log("Recovered prior generation");
await p.evaluate(() => {
  IDBObjectStore.prototype.put = () => {
    throw new DOMException("Full", "QuotaExceededError");
  };
});
await journal(p, "Save now");
await p
  .locator("#camp")
  .getByText(/Storage full/)
  .waitFor();
assert.equal((await inspect(p)).latest, "broken");
console.log("Preserved backup on quota failure");
await slots(p);
await p.setInputFiles("#file", {
  name: "bad.json",
  mimeType: "application/json",
  buffer: Buffer.from("{}"),
});
await p.getByText(/Invalid, oversized/).waitFor();
await p.setInputFiles("#file", path);
await p.locator("#world:visible").waitFor();
await p.tap("#campOpen");
for (let i = 2; i <= 146; i++) {
  await step(i);
  if (i % 25 === 0) console.log("Guide", i);
}
await p.getByText("Welcome to the Neolithic", { exact: true }).waitFor();
await journal(p, "Village");
await p.getByText("Fields and workshops", { exact: true }).waitFor();
await journal(p, "Study");
await p.getByText(/14 \/ 80 studied/).waitFor();
await journal(p, "Age");
await p.getByText("Bronze entry", { exact: true }).waitFor();
await journal(p, "Enter the Bronze Age");
await p.getByText(/Complete Bronze research/).waitFor();
if (process.env.CAPTURE) await p.screenshot({ path: "/tmp/bronze5.png" });
await p.keyboard.press("Escape");
await p.waitForFunction(() => document.querySelector("#world").dataset.profile);
await p.waitForTimeout(3500);
console.log("Neolithic", await p.getAttribute("#world", "data-profile"));
if (process.env.CAPTURE) await p.screenshot({ path: "/tmp/neolithic.png" });
await p.click("#menu");
await p.click("#exit");
await p.click("#resume");
await p.waitForFunction(
  () => document.querySelectorAll("#slots button").length === 2,
);
assert.equal(errors.length, 0);
console.log("PASS imported separate world and completed tutorial");
await b.close();
