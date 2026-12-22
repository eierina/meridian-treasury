import { test, expect, type Locator } from "@playwright/test";

const sizes = [
  [1280, 800],
  [769, 797],
  [390, 844],
  [320, 640],
] as const;
const route = {
  balance: "A public balance",
  approve: "A public spending limit",
  wrap: "The conversion is public",
  read: "A private balance check",
  join: "An encrypted deposit",
  dispatch: "The batch closes",
  finalize: "Only 1 deposit",
  claim: "Shares delivered",
  verify: "The balance is encrypted",
  audit: "The grant is public",
};

async function checkCopy(text: Locator) {
  await expect(text).toBeVisible();
  const lines = await text.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const tops = new Set<number>();
    while (walker.nextNode()) {
      range.selectNodeContents(walker.currentNode);
      for (const rect of Array.from(range.getClientRects())) {
        if (rect.width && rect.height) tops.add(Math.round(rect.top));
      }
    }
    return tops.size;
  });
  expect(lines).toBeGreaterThan(0);
  expect(lines, await text.innerText()).toBeLessThanOrEqual(2);
}

for (const [width, height] of sizes) {
  test(`Public follows the same deposit to audit at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/demo.html#intro");
    await page.locator('[data-plan="public"]').click();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await checkCopy(page.locator("#why"));
    await page.getByRole("link", { name: "Follow the public view" }).click();
    const active = page.locator('[data-view][aria-pressed="true"]');
    const next = page.locator("#next");
    for (const [key, title] of Object.entries(route)) {
      await expect(page).toHaveURL(new RegExp("#" + key + "$"));
      await expect(page.locator("#prompt h2")).toHaveText(title);
      await expect(active).toHaveText("Public");
      await checkCopy(page.locator("#insight"));
      await expect(next).toBeInViewport({ ratio: 1 });
      if (key === "read") await expect(next).toHaveText("See the deposit");
      if (key === "finalize") {
        await expect(page.locator(".legend span")).toHaveText([
          "Public total · #2459",
          "Inferred deposit",
        ]);
        await expect(page.locator(".legend strong")).toHaveText([
          "350 USDC",
          "350 cUSDC",
        ]);
      }
      if (key === "audit") {
        await expect(page.locator(".moment strong")).toHaveText([
          "Encrypted",
          "Encrypted",
          "Encrypted",
        ]);
      }
      await next.click();
    }
    await expect(page.locator('[data-plan="owner"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.locator("#vault").click();
    const sheet = page.getByRole("dialog");
    await checkCopy(sheet.locator("p"));
    await expect(sheet).toContainText("38 min in this run");
    await expect(sheet).toContainText("Estimated cash left");
    await expect(sheet).toContainText("650 cUSDC");
    await expect(sheet).toContainText("Not in this demo");
    await expect(sheet.locator("details a").first()).toBeHidden();
    await sheet.getByText("Contract addresses", { exact: true }).click();
    await expect(sheet.locator("details dd a")).toHaveCount(6);
    await expect(sheet.locator("details dd a").first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  });
}

test("Switching perspectives updates the read action and avoids stale error states", async ({
  page,
}) => {
  await page.goto("/demo.html#read");
  await page.locator("#next").click();
  await page.locator("#reject").click();
  await page.locator('[data-view="1"]').click();
  await expect(page.locator("#prompt .error")).toHaveCount(0);
  await expect(page.locator("#next")).toHaveText("See the deposit");
  await page.locator('[data-view="0"]').click();
  await expect(page.locator("#next")).toHaveText("Preview signature request");
  await page.locator("#next").click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
