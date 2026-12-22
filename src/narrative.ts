import type { Kind } from "./ledger";
// Each step pairs its product consequence with the permission or settlement rule.
export const copy: Record<Kind, [string, string, string]> = {
  mint: [
    "Fund the test account",
    "The treasury obtains mock USDC on Sepolia. This test token has no real value.",
    "The mint amount and recipient are public. No decryption is required.",
  ],
  approve: [
    "Authorize the wrapper",
    "The treasury approves the test USDC wrapper for the amount it wants to convert.",
    "This ERC-20 spending approval is public. It does not grant decryption rights.",
  ],
  wrap: [
    "Shield the funds",
    "The wrapper receives public USDC and credits an encrypted cUSDC balance.",
    "The wrapper grants the holder access to the balance. The public conversion can still suggest the size of a later deposit.",
  ],
  reveal: [
    "Check available cash",
    "The treasury checks its token balances before committing capital.",
    "A holder may sign a scoped permit. The key management service checks permissions and returns a result protected for the client. A zero handle needs no decryption.",
  ],
  join: [
    "Enter the deposit queue",
    "The wallet encrypts its amount for the cUSDC contract. The batcher adds the transfer to its encrypted total and records the depositor’s position.",
    "The batcher keeps permission to compute and grants the depositor access to their own entry. The vault, address and timing are public.",
  ],
  dispatch: [
    "Close the batch",
    "Once the minimum age is reached, a caller closes this batch and opens the next. The wrapper starts unwrapping the combined balance.",
    "The batcher lets the wrapper use the aggregate during this transaction. The wrapper makes the aggregate unwrap amount publicly decryptable.",
  ],
  finalize: [
    "Settle the total",
    "The callback checks the proof from the key management service. USDC enters the public vault and the exchange rate is fixed for this batch.",
    "The aggregate becomes public. A single real depositor can be identified by the total even when the individual entry remains encrypted.",
  ],
  claim: [
    "Deliver the shares",
    "The batcher computes the allocation at the fixed rate and transfers encrypted shares to the beneficiary. Anyone can trigger this step.",
    "The share contract assigns permissions to the transfer parties. Sending the claim does not authorize the sender to read the beneficiary’s balance.",
  ],
  verify: [
    "Reconcile the credit",
    "The treasury checks that the share increase matches the batch rate and that the queued position has cleared.",
    "The holder reads the encrypted balance using its own authority. This is a local verification, not a transaction.",
  ],
  recheck: [
    "Confirm owner access",
    "After revocation the treasury checks the same share balance again.",
    "The share token still grants the holder access. Only the delegated permission was revoked.",
  ],
  denied: [
    "Check the access boundary",
    "The auditor checks whether this treasury has granted decryption rights for its share token.",
    "An inactive permission stops the request at the ACL check. No confidential result is returned.",
  ],
  grant: [
    "Grant read access",
    "The treasury grants this auditor time-limited decryption rights for the share contract. The grant is recorded on the public access control list.",
    "This covers eligible values on the share contract, potentially including past activity. It gives no right to spend and excludes the separate cUSDC contract.",
  ],
  read: [
    "Read as auditor",
    "The auditor uses a separate wallet and its own signed permit to check the treasury’s share balance.",
    "The delegate can read eligible values only while the relevant permission is effective. The treasury’s private key never changes hands.",
  ],
  excluded: [
    "Check the boundary",
    "The auditor checks the cUSDC contract separately. Access to the share token does not extend to the cash balance.",
    "The app confirms there is no corresponding decryption permission. No cash balance is requested.",
  ],
  revoke: [
    "End auditor access",
    "The treasury revokes the grant on the access control list. A fresh check follows after propagation.",
    "Revocation stops future authorized decryption through this grant. It cannot erase information already seen.",
  ],
  cancel: [
    "Batch canceled",
    "The batch could not settle. The original deposit is refundable.",
    "A refund goes to the depositor.",
  ],
  quit: [
    "Return the deposit",
    "The encrypted amount is returned to the depositor.",
    "The treasury can read its updated cUSDC balance.",
  ],
};
