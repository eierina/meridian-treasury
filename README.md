# Meridian Treasury

**Private Earn** lets a treasury team invest idle USDC and give an auditor temporary access to the vault share balance. The auditor can verify the investment without receiving permission to read the cash balance or move funds.

[Run the guided replay](#run-locally) · [Explore the evidence](#what-the-recording-shows) · [Try the workspace](#try-the-workspace)

## Follow a deposit

Imagine your business has **1,000 USDC**. You need 650 for payroll and want to invest 350. A supplier you paid last week knows your wallet address. What can they see? What could an auditor verify if you gave them permission?

The guided replay follows one deposit into the Steakhouse USDC vault from three perspectives. You can switch between them at any step without connecting a wallet.

| View         | What to look for                                                                      |
| ------------ | ------------------------------------------------------------------------------------- |
| **Treasury** | Protect the full balance, deposit 350 cUSDC and verify that 350 vault shares arrived. |
| **Public**   | Follow the receipts and see what the batch total reveals about this deposit.          |
| **Auditor**  | Compare access before the grant, during the review and after revocation.              |

The auditor used a separate wallet. The treasurer granted read access for up to 24 hours and revoked it after six minutes.

| Auditor access           | Before the grant | During the review   | After revocation |
| ------------------------ | ---------------- | ------------------- | ---------------- |
| New share balance checks | Blocked          | 350 shares verified | Blocked          |
| Cash balance             | Private          | Private             | Private          |
| Spending rights          | None             | None                | None             |

The permission applies to the share contract and can cover eligible historical values. Revocation stops new reads once the change takes effect. It cannot erase copies the auditor already saved.

## Run locally

The demo requires Node.js 22.13 or later and npm. Run these commands from the repository root.

```sh
npm ci --ignore-scripts
npm run dev
```

Open the [guided replay](http://127.0.0.1:5187/demo.html#intro) and choose **Follow the deposit**. To jump straight to the comparison, open the [auditor view](http://127.0.0.1:5187/demo.html#audit).

For an offline presentation, run `npm run build:demo` after installing the dependencies and open `public/demo.html` in a browser. The replay includes its own fonts, visuals and recorded data. Opening external transaction links requires an internet connection.

## What the recording shows

Meridian uses Zama to compute on encrypted balances. The treasury converts USDC into confidential USDC (cUSDC). The vault receives the batch total in ordinary USDC. The treasury can then read its own share balance and authorize another wallet to check it.

- **Public evidence.** The nine receipts cover funding, conversion, deposit, settlement, delivery and the two permission changes. The conversion amount and batch total are public. Batch 2459 had a single deposit, so an observer can infer its size.
- **Wallet evidence.** The treasury and auditor checked the share balance privately. The replay includes selected results from those checks. The receipts alone cannot establish the decrypted balance. The signature prompt is a preview.

## Try the workspace

The [treasury workspace](http://127.0.0.1:5187/#live) and [auditor workspace](http://127.0.0.1:5187/#auditor) use **Ethereum Sepolia** (chain ID 11155111). Use separate test accounts and Sepolia ETH for gas. The demonstration funds have no monetary value and earn no real yield.

The [public explorer](http://127.0.0.1:5187/#public) works without a wallet. You can also load a recording from your device. Treat exported files as private because they may include decrypted amounts.

## Development

| Command                | Purpose                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `npm test`             | Check deposit state, receipt decoding and recording validation.                                         |
| `npm run build`        | Generate the standalone replay, type-check the app and build `dist/`.                                   |
| `npm run preview`      | Serve the production build at [localhost](http://127.0.0.1:4187/).                                      |
| `npm run test:browser` | Test the production build in Chrome. The live checks use a simulated wallet and require network access. |

The guided replay lives in `demo/`. Its recording is in `src/recordings/demo.json`. The workspace, wallet integration and transaction explorer live in `src/`. To use another public Sepolia RPC endpoint, set `VITE_SEPOLIA_RPC_URL` in `.env.local`. Browser configuration is visible to visitors, so keep credentials out of this URL.
