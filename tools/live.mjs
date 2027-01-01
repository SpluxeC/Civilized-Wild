import c from "@sparticuz/chromium";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const url = new URL(process.argv[2]);
assert.equal(url.protocol, "https:");
const browser = await chromium.launch({
  args: c.args,
  executablePath: await c.executablePath(),
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error));
  const response = await page.goto(url.href);
  assert(response?.ok(), String(response?.status()));
  await page.getByText("Release candidate • A13").waitFor();
  await page.click("#starts summary");
  await page.click("#learn");
  await page.getByText("Lesson 1 of 146", { exact: true }).waitFor();
  await page.locator("#camp article button.primary").first().click();
  await page.getByText("Lesson 2 of 146", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await page.click("#campOpen");
  await page
    .locator("#camp")
    .getByRole("button", { name: "Index", exact: true })
    .click();
  await page.getByText("32 of 1218 entries").waitFor();
  await page.evaluate(async () => {
    const img = new Image();
    img.src = "./icons/page0.webp";
    await img.decode();
  });
  await page.keyboard.press("Escape");
  await page.waitForFunction(
    () => document.querySelector("#world").dataset.profile,
  );
  const box = await page.locator("#land").boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.locator("#tileActions").waitFor();
  await page.getByRole("button", { name: "Close tile" }).click();
  await page.click("#menu");
  await page.click("#exit");
  await page.click("#resume");
  await page.locator("#slots button").first().waitFor();
  assert.equal(errors.length, 0);
  console.log("Live site, guide and save passed", url.href);
} finally {
  await browser.close();
}
