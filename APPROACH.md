# Building Meridian Treasury

I built Meridian around a question a treasurer might ask before payroll. Can I let an auditor verify an investment without giving them access to the cash balance I keep for salaries?

My Sepolia run also showed the limits of confidentiality. I was the only depositor in the batch, so anyone could infer my deposit from the public total. With a temporary grant, my auditor wallet could read the 350 vault shares. It had no permission to read the cUSDC balance.

## Product feedback for the vault SDK

My 350 cUSDC deposit on Ethereum Sepolia exposed a two-minute gap. On 22 December 2026, [batch 2459 settled at 00:27 UTC](https://eth-sepolia.blockscout.com/tx/0x229ac99c33730782290706a4c650992f906ff3c6941dccd7eeffff63098478ac). A keeper, an automated account, [claimed the shares for my wallet at 00:29](https://eth-sepolia.blockscout.com/tx/0x59755719ee6b919d22664f07b22cda32ab058c3ced6ae505652d8b4fc5262ec8). If Meridian had shown “Shares received” at settlement, it would have been two minutes early.

I spent time tracing the SDK’s polling logic and matching contract events to my wallet. In `@zama-fhe/sdk` 3.10.0, the default polling in `batchQueryOptions` stops when the batch reaches `finalized`. A wallet still needs to detect a later claim, even if the user closed the tab and another account submitted the transaction.

Meridian [saves a reference to the deposit](src/ledger.ts#L119). When the treasurer returns, it [looks for a `Claimed` event](src/chain.ts#L301) matching the batch ID and beneficiary. The treasurer can then [privately compare the opening and closing share balances](src/Desk.tsx#L375). This check assumes no other transfers of the same share token during the deposit.

I’d add a **“Resume after settlement”** example to the SDK’s deposit guide. Start with a saved batch reference, find the beneficiary’s claim and refresh the position. A helper that returns the claim receipt alongside the batch state would let wallets show delivery promptly while leaving decryption under the user’s control.

## How I used AI

I used Codex to inspect the SDK, implement and test the app, deploy it and draft documentation. I asked Gemini for an independent partner proposal and for usability reviews of the replay and a simulated version of the live app. I chose the scope, directed the design and operated both Sepolia wallets.

An early AI-generated replay assumed nine decimal places for the exchange rate. It would have displayed **0.001 shares per USDC**. The batcher’s `exchangeRateDecimals()` returned six, so the recorded rate of 1,000,000 meant **one share per USDC**. Meridian now [checks the contract’s precision](src/chain.ts#L119) and uses the SDK’s decimals to calculate the expected credit. A [browser test](tests/browser.spec.ts#L167) checks the displayed rate.

## Where the time went

The deposit took 38 minutes to reach delivery. Beyond that wait, I spent extra time testing recovery after a reload, checking auditor access before, during and after delegation with a second wallet, and refining the [replay](https://meridian-treasury-sepolia.edoardo-ierina.workers.dev/demo#intro) so a product manager could follow it without a presenter.
