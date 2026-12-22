import { test, expect, type Page } from "@playwright/test";
import reference from "../src/recordings/reference.json" with { type: "json" };
import activity from "../src/recordings/demo.json" with { type: "json" };
import { CHAIN, contracts } from "../src/network.ts";

test("The guided replay works without a wallet or external requests", async ({
  page,
  baseURL,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("request", (req) => {
    if (!req.url().startsWith(baseURL!)) errors.push(req.url());
  });
  for (const [width, height] of [
    [1280, 800],
    [769, 797],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.getByText("Start guided replay").click();
    await expect(page.locator("#planTitle")).toContainText("Earn on USDC.");
    await page.locator("#begin").click();
    for (const route of [
      "balance",
      "approve",
      "wrap",
      "read",
      "join",
      "dispatch",
      "finalize",
      "claim",
      "verify",
      "audit",
    ]) {
      await expect(page).toHaveURL(new RegExp("/demo.html#" + route + "$"));
      const next = page.locator("#next");
      await expect(next).toBeVisible();
      const bounds = await next.boundingBox();
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (route === "read") {
        await expect(page.locator("#prompt .verified")).toHaveText(
          "Check recorded",
        );
        await next.click();
        await expect(page.locator("dialog p")).toContainText(
          "This preview omits the amounts.",
        );
        await page.locator("#reject").click();
        await expect(page.locator("#prompt .simulated")).toHaveText(
          "Error preview",
        );
        await next.click();
        await page.locator("#accept").click();
      } else if (route !== "audit") await next.click();
    }
    await expect(page.locator(".access-badge")).toHaveText("Up to 24h");
    await expect(page.locator("#prompt h2")).toHaveText("Revoked after 6 min");
    await expect(page.locator("#insight")).toContainText(
      "Saved copies remain.",
    );
    for (const [view, cells] of [
      ["Auditor", ["No access", "350 shares", "No access"]],
      ["Public", ["Encrypted", "Encrypted", "Encrypted"]],
      ["Treasury", ["350 shares", "Owner access", "350 shares"]],
    ] as const) {
      const role = page.getByRole("button", { name: view, exact: true });
      await role.click();
      await expect(page.locator(".moment strong")).toHaveText([...cells]);
      await page.locator(".moment").nth(1).click();
      await expect(page.locator("dialog")).toContainText(cells[1]);
      await page.locator("#close").click();
      await expect(role).toHaveAttribute("aria-pressed", "true");
    }
    await page.locator("#ledger").click();
    const links = page.locator(".transactions a");
    await expect(links).toHaveCount(9);
    for (const [index, entry] of activity.events.entries()) {
      await expect(links.nth(index)).toHaveAttribute(
        "href",
        "https://eth-sepolia.blockscout.com/tx/" + entry.hash,
      );
    }
    await page.locator("#close").click();
    await page.locator("#next").click();
    await expect(page.locator("#begin")).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("The receipt explorer is wallet-free at desktop and mobile widths", async ({
  page,
  baseURL,
}, info) => {
  const failures: string[] = [];
  page.on("pageerror", (err) => failures.push(err.message));
  page.on("request", (req) => {
    if (!req.url().startsWith(baseURL!)) failures.push(req.url());
  });
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Private Earn" }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("home-" + width + ".png"),
      fullPage: true,
    });
    await page.goto("/#replay");
    await expect(page.getByRole("heading", { name: /replay/i })).toBeVisible();
    await expect(
      page.getByText("Recorded on Sepolia", { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByText("View transaction", { exact: false }),
    ).toHaveAttribute("href", /blockscout.com\/tx\/0x[0-9a-f]{64}$/);
    await page.screenshot({
      path: info.outputPath("replay-" + width + ".png"),
      fullPage: true,
    });
    await page.getByText("Public view").click();
    for (const [index, entry] of activity.events.entries()) {
      await page.locator(".steps button").nth(index).click();
      await expect(
        page.getByText("View transaction", { exact: false }),
      ).toHaveAttribute(
        "href",
        "https://eth-sepolia.blockscout.com/tx/" + entry.hash,
      );
      if (entry.kind === "join") {
        await expect(
          page.getByText("Encrypted", { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByText("#" + entry.batchId, { exact: true }),
        ).toBeVisible();
        await expect(page.getByText("Minimum wait at entry")).toBeVisible();
        await page.screenshot({
          path: info.outputPath("join-" + width + ".png"),
          fullPage: true,
        });
      }
      if (entry.kind === "dispatch")
        await expect(page.getByText("Actual wait in queue")).toBeVisible();
    }
    await page.getByRole("link", { name: "Replay", exact: true }).click();
    await page
      .getByLabel("Load recording files")
      .setInputFiles("src/recordings/reference.json");
    await expect(
      page.getByText("Local recording / Batch " + reference.events[0].batchId),
    ).toBeVisible();
    for (const [index, entry] of reference.events.entries()) {
      if (index) await page.getByRole("button", { name: "Next" }).click();
      await expect(
        page.getByText("View transaction", { exact: false }),
      ).toHaveAttribute(
        "href",
        "https://eth-sepolia.blockscout.com/tx/" + entry.hash,
      );
      if (entry.kind === "finalize")
        await expect(
          page
            .locator("dl div")
            .filter({ hasText: "Shares per USDC" })
            .locator("dd"),
        ).toHaveText("1");
    }
    await page.getByRole("button", { name: "Restart" }).click();
    await page.getByText("Public view").click();
    await expect(page.getByText("Encrypted", { exact: true })).toBeVisible();
    await page.getByText("Technical details").click();
    await expect(page.getByText(reference.events[0].handle!)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  expect(failures).toEqual([]);
});

async function connectReadOnly(
  page: Page,
  address: string,
  chainId = CHAIN as number,
) {
  await page.addInitScript(
    ({ address, chainId }) => {
      const accounts = [address];
      Object.assign(window, {
        ethereum: {
          isMetaMask: true,
          on() {},
          removeListener() {},
          request: async ({
            method,
            params,
          }: {
            method: string;
            params: string[];
          }) => {
            if (method === "eth_chainId") return "0x" + chainId.toString(16);
            if (method === "eth_accounts" || method === "eth_requestAccounts")
              return accounts;
            if (method === "wallet_requestPermissions")
              return [
                {
                  caveats: [
                    { type: "restrictReturnedAccounts", value: accounts },
                  ],
                },
              ];
            if (method === "eth_signTypedData_v4") {
              const { domain, primaryType, message } = JSON.parse(params[1]);
              // Only observe the public scope. Do not retain the permit or its key.
              console.info(
                "Read scope " +
                  JSON.stringify({
                    name: domain.name,
                    chain: domain.chainId,
                    primaryType,
                    contracts: message.contractAddresses,
                  }),
              );
            }
            console.info("Blocked test wallet call " + method);
            throw Object.assign(Error("User rejected the request"), {
              code: 4001,
            });
          },
        },
      });
    },
    { address, chainId },
  );
  await page.goto("/#live");
  await page.getByRole("button", { name: "Connect browser wallet" }).click();
  if (chainId !== CHAIN) return;
  await expect(
    page.getByText("Ethereum Sepolia · 11155111").first(),
  ).toBeVisible();
  await expect(
    page.getByText("Deposit amount", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("Reveal balances to deposit")).toBeEnabled({
    timeout: 18000,
  });
}
test("A wallet connected to Base Sepolia cannot sign or deposit here", async ({
  page,
}) => {
  const calls: string[] = [];
  page.on("console", (m) => {
    if (m.text().startsWith("Blocked test wallet call")) calls.push(m.text());
  });
  await connectReadOnly(page, reference.owner, 84532);
  await expect(
    page.getByRole("heading", { name: "Switch to Ethereum Sepolia" }),
  ).toBeVisible();
  await expect(page.getByText(/reported chain 84532/)).toBeVisible();
  await expect(page.getByText("Reveal balances to deposit")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Switch network" }),
  ).toBeEnabled();
  expect(calls).toEqual([]);
});
test("Isolated read-only wallet on Sepolia can view the deposit form", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await connectReadOnly(page, "0x4111111111111111111111111111111111111116");
  await page.screenshot({ path: info.outputPath("vault.png"), fullPage: true });
  expect(errors).toEqual([]);
  await page.getByText("Reveal balances to deposit").click();
  await expect(page.getByText("Hide balances")).toBeVisible({ timeout: 14000 });
  await page.getByRole("link", { name: "Auditor" }).click();
  await expect(page.getByText("Inspect shares")).toBeVisible();
  await page
    .getByPlaceholder("0x…")
    .fill("0x1222222222222222222222222222222222222222");
  await expect(page.getByRole("button", { name: "Verify access" })).toBeVisible(
    { timeout: 16000 },
  );
  await page.getByRole("button", { name: "Verify access" }).click();
  await expect(page.getByText(/No active grant/)).toBeVisible();
  await page.screenshot({
    path: info.outputPath("auditor.png"),
    fullPage: true,
  });
});

test("Production WASM reaches EIP-712, rejects safely and never sends funds", async ({
  page,
}) => {
  const calls: string[] = [];
  const scopes: unknown[] = [];
  page.on("console", (m) => {
    if (m.text().startsWith("Blocked test wallet call"))
      calls.push(m.text().split(" ").at(-1)!);
    if (m.text().startsWith("Read scope "))
      scopes.push(JSON.parse(m.text().slice("Read scope ".length)));
  });
  page.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url().split("?")[0]);
  });
  page.on("requestfailed", (r) => console.log("failed", r.url().split("?")[0]));
  await connectReadOnly(page, reference.owner);
  for (const name of ["Reveal balances to deposit", "Reveal balances"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator(".alert.warn")).toContainText(
      "The wallet declined",
      { timeout: 32000 },
    );
  }
  const expected = {
    name: "Decryption",
    chain: CHAIN,
    primaryType: "UserDecryptRequestVerification",
    contracts: [contracts.asset],
  };
  expect(scopes).toEqual([expected, expected]);
  expect(calls).toEqual(["eth_signTypedData_v4", "eth_signTypedData_v4"]);
});
