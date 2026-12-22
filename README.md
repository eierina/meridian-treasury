# Meridian Treasury

[**Home**](https://meridian-treasury-sepolia.edoardo-ierina.workers.dev/) · [**Video (6:33)**](https://github.com/eierina/meridian-treasury#video-walkthrough) · [**Guided replay**](https://meridian-treasury-sepolia.edoardo-ierina.workers.dev/demo.html#intro) · [**Live app**](https://meridian-treasury-sepolia.edoardo-ierina.workers.dev/#live) · [**Auditor**](https://meridian-treasury-sepolia.edoardo-ierina.workers.dev/#auditor) · [**Public explorer**](https://meridian-treasury-sepolia.edoardo-ierina.workers.dev/#public)

**Private Earn** lets a treasury team invest idle USDC and give an auditor temporary access to the vault share balance. The auditor can verify the investment without receiving permission to read the cash balance or move funds.

## Video walkthrough

**Turn on sound** for the English narration. Follow a 350 USDC deposit on Ethereum Sepolia from the treasury wallet to the auditor’s independent check.

https://github.com/user-attachments/assets/eeeab2f8-2080-4ff4-9576-422c1d04f691

Explore the same deposit in the [guided replay](https://meridian-treasury-sepolia.edoardo-ierina.workers.dev/demo.html#intro) without connecting a wallet. Switch between the treasury, a public observer and the auditor. The [live app](https://meridian-treasury-sepolia.edoardo-ierina.workers.dev/#live) uses separate test wallets for the treasury and the auditor.

## Follow a deposit

Imagine your business has **1,000 USDC**. You need 650 for payroll and want to invest 350. A supplier you paid last week knows your wallet address. What can they see? What could an auditor verify if you gave them permission?

Meridian is a self-custody business wallet built around this decision. Its single-vault workflow shows the planned cash reserve before the treasurer commits funds. A separate verification step checks how many shares actually arrived before the treasurer can grant access.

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

The [treasury workspace](https://meridian-treasury-sepolia.edoardo-ierina.workers.dev/#live) and [auditor workspace](https://meridian-treasury-sepolia.edoardo-ierina.workers.dev/#auditor) use **Ethereum Sepolia** (chain ID 11155111). Use separate test accounts and Sepolia ETH for gas. Switching roles keeps the same wallet connected. Change accounts in your wallet and check the signing address before continuing. The demonstration funds have no monetary value and earn no real yield. Withdrawals and unwrapping are outside this workspace.

The [public explorer](https://meridian-treasury-sepolia.edoardo-ierina.workers.dev/#public) works without a wallet. You can also load a recording from your device. Treat exported files as private because they may include decrypted amounts.

## Sepolia integration

Meridian uses `@zama-fhe/sdk` 3.10.0 and `@zama-fhe/react-sdk` 3.10.0 on Ethereum Sepolia.

<details>
<summary>Vault and token contracts</summary>

| Contract | Sepolia address |
| --- | --- |
| Steakhouse USDC vault | [`0x8c309e5F28CA7fAdE124ac2436F8d476bd6C6f74`](https://eth-sepolia.blockscout.com/address/0x8c309e5F28CA7fAdE124ac2436F8d476bd6C6f74) |
| USDC | [`0x9b5Cd13b8eFbB58Dc25A05CF411D8056058aDFfF`](https://eth-sepolia.blockscout.com/address/0x9b5Cd13b8eFbB58Dc25A05CF411D8056058aDFfF) |
| cUSDC wrapper | [`0x7c5BF43B851c1dff1a4feE8dB225b87f2C223639`](https://eth-sepolia.blockscout.com/address/0x7c5BF43B851c1dff1a4feE8dB225b87f2C223639) |
| Vault shares (cbbqUSDC) | [`0x9A4Ae4951A756B4742ba3a330911af6c1502eA70`](https://eth-sepolia.blockscout.com/address/0x9A4Ae4951A756B4742ba3a330911af6c1502eA70) |
| Deposit batcher | [`0x5964855395836727Cf62E32d534B54Ccd855eB03`](https://eth-sepolia.blockscout.com/address/0x5964855395836727Cf62E32d534B54Ccd855eB03) |
| Access control | [`0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D`](https://eth-sepolia.blockscout.com/address/0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D) |

</details>

<details>
<summary>Nine transaction receipts for the recorded run</summary>

| Step | Sender | Transaction hash |
| --- | --- | --- |
| Mint USDC | [Treasury](https://eth-sepolia.blockscout.com/address/0xf33c7ddf676e7bc589d7ab052a9739fa1354aa92) | [`0x4fa95d0d7dd2fb9ee19ae0f12d0dc82af5d62155b9b879f17d2bc7c59f8dc10f`](https://eth-sepolia.blockscout.com/tx/0x4fa95d0d7dd2fb9ee19ae0f12d0dc82af5d62155b9b879f17d2bc7c59f8dc10f) |
| Set the conversion limit | [Treasury](https://eth-sepolia.blockscout.com/address/0xf33c7ddf676e7bc589d7ab052a9739fa1354aa92) | [`0x93bdcf4fefb569f7d03f5c2dc40026670c6a07516714f65ec13dae566b0c4dde`](https://eth-sepolia.blockscout.com/tx/0x93bdcf4fefb569f7d03f5c2dc40026670c6a07516714f65ec13dae566b0c4dde) |
| Shield USDC | [Treasury](https://eth-sepolia.blockscout.com/address/0xf33c7ddf676e7bc589d7ab052a9739fa1354aa92) | [`0x625f06eec43de95a8fecd590ae9f011a41d2dad5ba9d87c260c1c98859f8fdea`](https://eth-sepolia.blockscout.com/tx/0x625f06eec43de95a8fecd590ae9f011a41d2dad5ba9d87c260c1c98859f8fdea) |
| Queue the deposit | [Treasury](https://eth-sepolia.blockscout.com/address/0xf33c7ddf676e7bc589d7ab052a9739fa1354aa92) | [`0x454012283fc4b63ed837c25ea2fffcc0666eda49f1a59874d2fbdda9cc6f08c0`](https://eth-sepolia.blockscout.com/tx/0x454012283fc4b63ed837c25ea2fffcc0666eda49f1a59874d2fbdda9cc6f08c0) |
| Close the batch | [0xa90b…78b7](https://eth-sepolia.blockscout.com/address/0xa90b53dd02b09eb978764ac136a6c59326bf78b7) | [`0x72cde37d1582953b884be52397403d0a812aecc1ca72a6c81af2352d9c869f71`](https://eth-sepolia.blockscout.com/tx/0x72cde37d1582953b884be52397403d0a812aecc1ca72a6c81af2352d9c869f71) |
| Settle the batch | [0x974b…f828](https://eth-sepolia.blockscout.com/address/0x974b27af6914f9a5976c777d840ff5f406f3f828) | [`0x229ac99c33730782290706a4c650992f906ff3c6941dccd7eeffff63098478ac`](https://eth-sepolia.blockscout.com/tx/0x229ac99c33730782290706a4c650992f906ff3c6941dccd7eeffff63098478ac) |
| Deliver shares | [0xa90b…78b7](https://eth-sepolia.blockscout.com/address/0xa90b53dd02b09eb978764ac136a6c59326bf78b7) | [`0x59755719ee6b919d22664f07b22cda32ab058c3ced6ae505652d8b4fc5262ec8`](https://eth-sepolia.blockscout.com/tx/0x59755719ee6b919d22664f07b22cda32ab058c3ced6ae505652d8b4fc5262ec8) |
| Grant auditor access | [Treasury](https://eth-sepolia.blockscout.com/address/0xf33c7ddf676e7bc589d7ab052a9739fa1354aa92) | [`0x3bb93d80779a94307cc00c542720b660e11214e0e3d9e82f335e2a8892bd3992`](https://eth-sepolia.blockscout.com/tx/0x3bb93d80779a94307cc00c542720b660e11214e0e3d9e82f335e2a8892bd3992) |
| Revoke auditor access | [Treasury](https://eth-sepolia.blockscout.com/address/0xf33c7ddf676e7bc589d7ab052a9739fa1354aa92) | [`0xb71307d7727464417a60ec2ecf9fd450712fb40930fde0d18267fdf92ce357ba`](https://eth-sepolia.blockscout.com/tx/0xb71307d7727464417a60ec2ecf9fd450712fb40930fde0d18267fdf92ce357ba) |

</details>

## Development

| Command                | Purpose                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `npm test`             | Check deposit state, receipt decoding and recording validation.                                         |
| `npm run build`        | Generate the standalone replay, type-check the app and build `dist/`.                                   |
| `npm run preview`      | Serve the production build at [localhost](http://127.0.0.1:4187/).                                      |
| `npm run test:browser` | Test the production build in Chrome. The live checks use a simulated wallet and require network access. |

The guided replay lives in `demo/`. Its recording is in `src/recordings/demo.json`. The workspace, wallet integration and transaction explorer live in `src/`. To use another public Sepolia RPC endpoint, set `VITE_SEPOLIA_RPC_URL` in `.env.local`. Browser configuration is visible to visitors, so keep credentials out of this URL.

---

© 2026 Edoardo Ierina. Third-party components and fonts retain their respective licenses.
