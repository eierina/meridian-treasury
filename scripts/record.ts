import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { batchWindow, confirm, inspect, follow } from "../src/chain.ts";
import { assemble, checkRun } from "../src/recording.ts";
import { contracts as c, same, txLink, utc } from "../src/network.ts";
import { labels, merge, type Entry } from "../src/ledger.ts";
import reference from "../src/recordings/reference.json" with { type: "json" };

const args = process.argv.slice(2);
const files = args.filter((x) => x !== "--save");
if (files.length < 1)
  throw Error(
    "Provide the paths to the treasury and auditor exports after npm run record --",
  );
const run = assemble(
  files.map((path) => JSON.parse(readFileSync(path, "utf8"))),
);
if (same(run.owner, reference.owner))
  throw Error("The public reference cannot be used as a treasury run.");
await inspect();
const targets = {
  mint: c.usdc,
  approve: c.usdc,
  wrap: c.asset,
  join: c.asset,
  grant: c.acl,
  revoke: c.acl,
} as const;
const verified: Entry[] = [];
for (const item of run.events) {
  if (!item.hash) {
    const { kind, at, actor, batchId, amount, handle, peer, outcome, expiry } =
      item;
    verified.push({
      kind,
      at,
      actor,
      batchId,
      amount,
      handle,
      peer,
      outcome,
      expiry,
    });
    continue;
  }
  const step = await confirm(run.owner, item.kind, item.hash, item.batchId);
  if (
    step.index === undefined ||
    step.status !== "confirmed" ||
    step.block !== item.block ||
    !same(step.actor, item.actor) ||
    !same(step.target, item.target)
  )
    throw Error("Receipt mismatch for " + item.kind);
  if (
    Object.hasOwn(targets, item.kind) &&
    (!same(step.actor, run.owner) ||
      !same(step.target, targets[item.kind as keyof typeof targets]))
  )
    throw Error(
      "Unexpected transaction sender or destination for " + item.kind,
    );
  if (item.kind === "join") {
    if (
      !step.handle ||
      !step.batchId ||
      !same(step.handle, item.handle) ||
      step.batchId !== item.batchId
    )
      throw Error("Deposit handle or batch mismatch.");
    step.amount = item.amount;
    Object.assign(step, await batchWindow(step.batchId));
  }
  if (
    ["grant", "revoke"].includes(item.kind) &&
    (!same(step.peer, item.peer) || step.expiry !== item.expiry)
  )
    throw Error("Invalid share delegation log.");
  verified.push(step);
}
const join = verified.find((e) => e.kind === "join");
if (!join) throw Error("Missing deposit.");
// Also recover events emitted while the browser was closed. Always scan from Joined.
for (const e of await follow(join, run.owner, [join])) {
  if (!verified.some((v) => v.hash === e.hash && v.kind === e.kind))
    verified.push(e);
}
const ordered = verified.reduce<Entry[]>((all, e) => merge(all, e), []);
const checked = checkRun({ ...run, events: ordered });
for (const e of checked.events) {
  console.log(
    "| " +
      utc(e.at) +
      " | " +
      labels[e.kind] +
      " | " +
      e.actor +
      " | " +
      (e.hash
        ? "[" + e.hash + "](" + txLink(e.hash) + ")"
        : "Off-chain observation") +
      " |",
  );
}
if (args.includes("--save")) {
  mkdirSync("local-recordings", { recursive: true });
  writeFileSync(
    "local-recordings/treasury.json",
    JSON.stringify(checked, null, 2) + "\n",
    { mode: 0o600 },
  );
  console.log(
    "Saved local-recordings/treasury.json. Use Load recording in the explorer to inspect it.",
  );
} else
  console.log(
    "Verified receipts and cross-checked local reads. No files written.",
  );
