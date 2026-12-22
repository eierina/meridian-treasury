// Exercise the real event decoder using an existing public batch.
// This fixture is never represented as the team's run and contains no private reads.
import { mkdirSync, writeFileSync } from "node:fs";
import { confirm, inspect, follow } from "../src/chain.ts";
import { emptyRun } from "../src/ledger.ts";
import { same } from "../src/network.ts";
import type { Address, Hex } from "viem";
const payer: Address = "0xFD3B4A4b07cC015B7f513Eff7fF0CBDbfC2BA88B";
const txs = {
  join: "0x96e3732258eb91cf8e40fb4f1d40f06f433d4d1e877d79110ff4708d6b89464b",
  dispatch:
    "0xcf8e09d8c885d9355094ed71a129eb52b59594adebacc67be5e17f0a2db59053",
  finalize:
    "0x64ea682844cb31432399f6d3dc429869a50a59cc4f58bb61e5837ea3ffd45fde",
  claim: "0x4871d2b2c5138fc3de7de2a75dadef3e1b2dff752e0b0c0600d72752bd3a3192",
} as const;
const run = emptyRun(payer);
await inspect();
for (const [kind, hash] of Object.entries(txs)) {
  const step = await confirm(
    payer,
    kind as keyof typeof txs,
    hash as Hex,
    "2437",
  );
  if (
    step.status !== "confirmed" ||
    step.batchId !== "2437" ||
    (kind === "join" && !same(step.actor, payer))
  )
    throw Error("Missing receipt for " + kind);
  run.events.push(step);
  console.log(step.kind, step.block, step.index, step.grants?.length);
}
const recovered = await follow(run.events[0], payer, [run.events[0]]);
if (
  recovered.length !== 3 ||
  !recovered.every((e, i) => e.hash === run.events[i + 1].hash)
)
  throw Error("Recovery did not reconstruct this batch.");
mkdirSync("src/recordings", { recursive: true });
writeFileSync(
  "src/recordings/reference.json",
  JSON.stringify(run, null, 2) + "\n",
);
