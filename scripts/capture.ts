// Save public receipts only. Personal reads and the auditor flow require review via record.ts.
import { mkdirSync, writeFileSync } from "node:fs";
import { isHash } from "viem";
import {
  batchWindow,
  confirm,
  inspect,
  follow,
  rpc,
  eventsAbi,
} from "../src/chain.ts";
import { contracts as c, same } from "../src/network.ts";
import { emptyRun } from "../src/ledger.ts";

const inputs = process.argv.slice(2);
if (inputs.length !== 3 || !inputs.every((x) => isHash(x)))
  throw Error(
    "Supply the mint, approve and wrap transaction hashes, in that order.",
  );
await inspect();
const run = emptyRun(
  (await rpc.getTransactionReceipt({ hash: inputs[0] })).from,
);
for (const [i, kind] of (["mint", "approve", "wrap"] as const).entries()) {
  const receipt = await confirm(run.owner, kind, inputs[i]);
  if (
    receipt.status !== "confirmed" ||
    !same(receipt.actor, run.owner) ||
    !same(receipt.target, i === 2 ? c.asset : c.usdc) ||
    !receipt.amount ||
    BigInt(receipt.amount) <= 0n ||
    receipt.at < (run.events.at(-1)?.at ?? 0)
  )
    throw Error("Invalid " + kind + " receipt.");
  run.events.push(receipt);
}
const end = await rpc.getBlockNumber();
for (let start = BigInt(run.events[2].block!); start <= end; start += 1000n) {
  const deposits = await rpc.getLogs({
    address: c.batcher,
    event: eventsAbi[0],
    args: { account: run.owner },
    fromBlock: start,
    toBlock: start + 999n > end ? end : start + 999n,
    strict: true,
  });
  if (deposits.length > 1)
    throw Error("Use an explicit export for multiple deposits.");
  if (!deposits.length) continue;
  const joined = await confirm(run.owner, "join", deposits[0].transactionHash);
  if (
    joined.status !== "confirmed" ||
    !joined.batchId ||
    !same(joined.actor, run.owner) ||
    !same(joined.target, c.asset)
  )
    throw Error("Unexpected deposit receipt.");
  const schedule = await batchWindow(joined.batchId);
  run.events.push(
    { ...joined, ...schedule },
    ...(await follow(joined, run.owner, [joined])),
  );
  break;
}
console.table(
  run.events.map(({ kind, block, batchId, amount }) => ({
    kind,
    block,
    batchId,
    amount,
  })),
);
mkdirSync("local-recordings", { recursive: true });
writeFileSync(
  "local-recordings/activity.json",
  JSON.stringify(run, null, 2) + "\n",
);
