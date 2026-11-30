const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("http://localhost:3000/", { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "/tmp/kamecos-hero.png" });
  const heroText = await page.locator("section").first().innerText();
  console.log("=== HERO TEXT ===");
  console.log(heroText);
  console.log("=== CONSOLE ERRORS ===");
  console.log(errors.length ? errors.join("\n") : "(none)");
  await browser.close();
})();
