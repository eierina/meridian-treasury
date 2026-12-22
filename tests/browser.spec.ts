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
  await expect(page.getByRole("button", { name: "Refresh" })).toBeEnabled({
    timeout: 18000,
  });
}

async function startRead(page: Page) {
  await page.getByRole("button", { name: "I already have cUSDC" }).click();
  await expect(
    page.getByRole("button", { name: "Reveal balances", exact: true }),
  ).toBeEnabled({ timeout: 18000 });
}

async function fits(page: Page, cta?: string) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
  if (cta) {
    const box = await page
      .getByRole("button", { name: cta, exact: true })
      .boundingBox();
    expect(box).toBeTruthy();
    expect(box!.y + box!.height).toBeLessThanOrEqual(
      page.viewportSize()!.height,
    );
  }
}

test("Getting started works without a wallet on phone, tablet and desktop", async ({
  page,
}, info) => {
  for (const [width, height] of [
    [1280, 800],
    [769, 797],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/#live");
    await expect(page.getByText(/No wallet detected/)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open guided replay" }),
    ).toHaveAttribute("href", "/demo.html#intro");
    await fits(page);
    await page.screenshot({
      path: info.outputPath("welcome-" + width + ".png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Steakhouse USDC" }).click();
    await expect(page.getByRole("dialog")).toContainText(
      "A batch with one deposit",
    );
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});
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
  await expect(page.getByText("Reveal balances")).toHaveCount(0);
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
  await page.screenshot({
    path: info.outputPath("prepare.png"),
    fullPage: true,
  });
  await startRead(page);
  for (const [width, height] of [
    [1280, 800],
    [769, 797],
    [390, 844],
    [360, 740],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => scrollTo(0, 0));
    await fits(page, height >= 740 ? "Reveal balances" : undefined);
    await page.screenshot({
      path: info.outputPath("vault-" + width + ".png"),
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(errors).toEqual([]);
  await page
    .getByRole("button", { name: "Reveal balances", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Private read · No gas");
  await page.getByText("Continue to wallet").click();
  await expect(page.getByText("Hide balances")).toBeVisible({ timeout: 14000 });
  await expect(page.locator(".balances .gas")).toContainText("ETH for gas");
  await expect(page.getByLabel("Deposit amount")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Deposit 350/ }),
  ).toBeDisabled();
  await page.screenshot({
    path: info.outputPath("deposit.png"),
    fullPage: true,
  });
  await page.getByRole("link", { name: "Auditor" }).click();
  await expect(page.getByText("Inspect shares")).toBeVisible();
  await expect(page.locator(".role-notice")).toContainText("0x4111…1116");
  await page
    .getByPlaceholder("0x…")
    .fill("0x1222222222222222222222222222222222222222");
  await expect(page.getByRole("button", { name: "Verify access" })).toBeVisible(
    { timeout: 16000 },
  );
  await page.getByRole("button", { name: "Verify access" }).click();
  await expect(
    page.getByText(/No active grant\. The permission/),
  ).toBeVisible();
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
  const tx = page.getByRole("button", { name: /^(Mint|Approve|Shield) [0-9]/ });
  await expect(tx).toBeVisible({ timeout: 18000 });
  if (await tx.isEnabled()) {
    await tx.click();
    await expect(page.getByRole("dialog")).toContainText(
      "On-chain transaction · Gas required",
    );
    await page.keyboard.press("Escape");
    expect(calls).toEqual([]);
  }
  await startRead(page);
  const reveal = page.getByRole("button", {
    name: "Reveal balances",
    exact: true,
  });
  await reveal.click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  expect(calls).toEqual([]);
  for (let i = 0; i < 2; i++) {
    await reveal.click();
    await page.getByText("Continue to wallet").click();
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

test("A reloaded verification shows the missing private read and protects the grant", async ({
  page,
}, info) => {
  const calls: string[] = [];
  page.on("console", (m) => {
    if (m.text().startsWith("Blocked test wallet call")) calls.push(m.text());
  });
  await page.addInitScript((run) => {
    const claim = run.events.find((e) => e.kind === "claim")!;
    const events = run.events
      .filter((e) => e.at <= claim.at)
      .map((e) => (e.kind === "join" ? { ...e, amount: undefined } : e));
    const check = {
      actor: run.owner,
      at: claim.at + 1000,
      kind: "verify",
      batchId: claim.batchId,
    };
    localStorage.setItem(
      "meridian:v1:" +
        run.chainId +
        ":" +
        run.batcher +
        ":" +
        run.owner.toLowerCase(),
      JSON.stringify({
        chainId: run.chainId,
        batcher: run.batcher,
        vaultId: run.vaultId,
        owner: run.owner,
        events: [...events, check],
      }),
    );
  }, activity);
  await connectReadOnly(page, activity.owner);
  await expect(page.getByText("Verify again to grant access")).toBeVisible();
  const verify = page.getByRole("button", { name: "Verify share credit" });
  await expect(verify).toBeEnabled({ timeout: 18000 });
  await page.screenshot({
    path: info.outputPath("resume.png"),
    fullPage: true,
  });
  await verify.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Private read · No gas");
  await expect(dialog).toContainText("several Decryption signatures");
  await page.screenshot({
    path: info.outputPath("signatures.png"),
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Auditor access" }).click();
  const address = page.getByLabel("Auditor address");
  await address.fill(activity.owner);
  await expect(page.getByText(/This is the connected wallet/)).toBeVisible();
  await address.fill("0x1222222222222222222222222222222222222222");
  await expect(page.getByText("Return to verification")).toBeVisible({
    timeout: 15000,
  });
  await expect(page.getByRole("button", { name: /^Grant access/ })).toHaveCount(
    0,
  );
  await page.getByText("Return to verification").click();
  await expect(verify).toBeVisible();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await expect(dialog).toContainText("Keep the JSON private");
  expect(calls).toEqual([]);
});

test("A returning owner sees a completed audit without disclosing balances or repeating a check", async ({
  page,
}) => {
  await page.addInitScript((run) => {
    const events = run.events.map((e) =>
      e.kind === "join" ? { ...e, amount: undefined } : e,
    );
    const batchId = events.find((e) => e.kind === "claim")!.batchId;
    const checks = run.observations
      .filter((e) => e.kind === "verify" || e.kind === "recheck")
      .map(({ kind, at }) => ({ kind, at, actor: run.owner, batchId }));
    localStorage.setItem(
      "meridian:v1:" +
        run.chainId +
        ":" +
        run.batcher +
        ":" +
        run.owner.toLowerCase(),
      JSON.stringify({
        chainId: run.chainId,
        batcher: run.batcher,
        vaultId: run.vaultId,
        owner: run.owner,
        events: [...events, ...checks].sort((a, b) => a.at - b.at),
      }),
    );
  }, activity);
  await connectReadOnly(page, activity.owner);
  await expect(
    page.getByRole("heading", { name: "Owner access confirmed" }),
  ).toBeVisible();
  await expect(page.locator(".progress .done")).toHaveCount(7);
  await expect(page.locator(".balances .hidden-balance")).toHaveCount(2);
  await expect(
    page.getByText(
      /Private amounts were cleared|Deposit queued\.|Verify share credit/,
    ),
  ).toHaveCount(0);
  for (const [width, height] of [
    [390, 844],
    [769, 797],
  ]) {
    await page.setViewportSize({ width, height });
    await fits(page, "Manage auditor access");
  }
  await page.getByRole("button", { name: "Steakhouse USDC" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("38 min in this run");
  await expect(dialog).not.toContainText("Last cash reading");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await expect(dialog).toContainText("without private amounts");
});

test("An auditor returning after revocation sees the recorded checks, never the old amount", async ({
  page,
}, info) => {
  const auditor = "0x4111111111111111111111111111111111111116";
  const treasury = "0x1222222222222222222222222222222222222222";
  const calls: string[] = [];
  page.on("console", (m) => {
    if (m.text().startsWith("Blocked test wallet call")) calls.push(m.text());
  });
  await page.addInitScript(
    ({ auditor, treasury, run }) => {
      const events = run.observations
        .filter((e) => e.kind === "read" || e.kind === "denied")
        .map(({ kind, at, outcome }) => ({
          actor: auditor,
          peer: treasury,
          kind,
          at,
          outcome,
        }));
      localStorage.setItem(
        "meridian:v1:" +
          run.chainId +
          ":" +
          run.batcher +
          ":" +
          auditor.toLowerCase(),
        JSON.stringify({
          chainId: run.chainId,
          batcher: run.batcher,
          vaultId: run.vaultId,
          owner: auditor,
          events,
        }),
      );
    },
    { auditor, treasury, run: activity },
  );
  await connectReadOnly(page, auditor);
  await page.getByRole("link", { name: "Auditor" }).click();
  await expect(page.getByText("Access ended")).toBeVisible({ timeout: 18000 });
  await expect(page.getByLabel("Recorded checks").locator("strong")).toHaveText(
    ["No access", "Read allowed", "No access"],
  );
  await expect(page.getByText("Reveal treasury shares")).toHaveCount(0);
  await expect(page.getByText("350 shares")).toHaveCount(0);
  await expect(page.locator(".peer code")).toHaveText("0x1222…2222");
  await page.getByRole("button", { name: "Dismiss wallet reminder" }).click();
  await page.screenshot({
    path: info.outputPath("revoked.png"),
    fullPage: true,
  });
  for (const [width, height] of [
    [769, 797],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await fits(page, "Verify access");
  }
  await page.getByLabel("Treasury address").fill(auditor);
  await expect(page.getByLabel("Recorded checks")).toHaveCount(0);
  await expect(page.getByText("Verify access")).toHaveCount(0);
  await page.getByRole("link", { name: "Treasury", exact: true }).click();
  await expect(page.locator(".role-notice")).toContainText(
    "Same wallet · 0x4111…1116",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(calls).toEqual([]);
});
