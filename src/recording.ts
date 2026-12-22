import type { Address, Hex } from "viem";
import { CHAIN, contracts as c, same, VAULT_ID } from "./network.ts";
import {
  emptyRun,
  labels,
  merge,
  type Run,
  type Entry,
  type Kind,
} from "./ledger.ts";

function address(a: unknown): Address {
  if (typeof a !== "string" || !/^0x[0-9a-f]{40}$/i.test(a))
    throw Error("An address in this record is invalid.");
  return a as Address;
}
function hex(h: unknown): Hex {
  if (typeof h !== "string" || !/^0x[0-9a-f]{64}$/i.test(h))
    throw Error("Invalid transaction hash or handle.");
  return h as Hex;
}
function numberText(value: unknown) {
  if (typeof value !== "string" || !/^\d{1,78}$/.test(value))
    throw Error("Invalid numeric field.");
  return value;
}
const offchain: Kind[] = [
  "verify",
  "reveal",
  "recheck",
  "read",
  "denied",
  "excluded",
];
export function sanitizeEntry(e: Entry): Entry {
  if (
    !e ||
    !Object.hasOwn(labels, e.kind) ||
    !Number.isSafeInteger(e.at) ||
    e.at < 1 ||
    e.at > 8e15
  )
    throw Error("Unknown activity.");
  const item: Entry = { kind: e.kind, at: e.at, actor: address(e.actor) };
  // Strict allowlist: ignore unknown fields, SDK responses, raw logs and signatures.
  if (e.peer) item.peer = address(e.peer);
  if (e.batchId) item.batchId = numberText(e.batchId);
  if (
    e.kind === "join" &&
    e.openedAt !== undefined &&
    e.earliestDispatch !== undefined
  ) {
    if (
      !Number.isSafeInteger(e.openedAt) ||
      !Number.isSafeInteger(e.earliestDispatch) ||
      e.openedAt < 1 ||
      e.openedAt > e.at ||
      e.earliestDispatch < e.openedAt ||
      e.earliestDispatch > 8e15
    )
      throw Error("Invalid batch schedule.");
    item.openedAt = e.openedAt;
    item.earliestDispatch = e.earliestDispatch;
  }
  if (e.block) item.block = numberText(e.block);
  if (e.handle) item.handle = hex(e.handle);
  if (e.amount !== undefined) item.amount = numberText(e.amount);
  if (e.rate) item.rate = numberText(e.rate);
  if (e.grants) item.grants = e.grants.map(address);
  if (e.index !== undefined && Number.isSafeInteger(e.index))
    item.index = e.index;
  if (e.expiry && Number.isSafeInteger(e.expiry) && e.expiry < 8e12)
    item.expiry = e.expiry;
  if (e.outcome && ["inactive", "denied", "active"].includes(e.outcome))
    item.outcome = e.outcome;
  if (!offchain.includes(item.kind)) {
    if (e.status !== "confirmed" || !item.block)
      throw Error("Wait for transaction confirmation before exporting.");
    item.hash = hex(e.hash);
    item.target = address(e.target);
    item.status = "confirmed";
  }
  return item;
}
export function parseRun(data: unknown) {
  const input = data as Run;
  if (
    input.chainId !== CHAIN ||
    input.vaultId !== VAULT_ID ||
    !same(input.batcher, c.batcher) ||
    !Array.isArray(input.events) ||
    input.events.length > 500
  )
    throw Error("Use a Meridian Sepolia export for this vault.");
  const run = emptyRun(address(input.owner));
  run.events = input.events
    .filter((e) => e.status !== "reverted")
    .map(sanitizeEntry);
  return run;
}

export function assemble(inputs: unknown[]): Run {
  const runs = inputs.map(parseRun);
  const treasury = runs.find((r) =>
    r.events.some(
      (e) => e.kind === "join" && e.batchId && same(e.actor, r.owner),
    ),
  );
  if (!treasury)
    throw Error("Include a treasury export with a confirmed deposit.");
  const { owner } = treasury;
  // An early treasury export can predate the grant. Read peers from every
  // capture of this same account so file selection order does not matter.
  const peers = runs
    .filter((r) => same(r.owner, owner))
    .flatMap((r) => r.events)
    .flatMap((e) =>
      e.kind === "grant" &&
      e.peer &&
      same(e.actor, owner) &&
      same(e.target, c.acl)
        ? [e.peer]
        : [],
    );
  const out = emptyRun(owner);
  for (const run of runs) {
    if (!same(run.owner, owner) && !peers.some((p) => same(p, run.owner)))
      throw Error("These files do not describe the same treasury and auditor.");
    for (const e of run.events) {
      if (
        !same(run.owner, owner) &&
        (!same(e.peer, owner) ||
          !same(e.actor, run.owner) ||
          !["read", "denied", "excluded"].includes(e.kind))
      )
        continue;
      out.events = merge(out.events, e);
    }
  }
  return out;
}

// Only the intended sequence and actors can enter the publishable recording.
// Receipts are independently fetched by scripts/record.ts. Local reads remain self-reported.
export function checkRun(run: Run): Run {
  const { owner, events } = run;
  const out = emptyRun(owner);
  const one = (kind: Kind) => {
    const matches = events.filter((e) => e.kind === kind);
    if (matches.length !== 1)
      throw Error(
        "Expected exactly one confirmed step for " + labels[kind] + ".",
      );
    return matches[0];
  };
  const join = one("join");
  const grant = one("grant");
  const revoke = one("revoke");
  const auditor = grant.peer;
  const credit = events.find(
    (e) =>
      e.kind === "verify" &&
      same(e.actor, owner) &&
      e.batchId === join.batchId &&
      e.at < grant.at &&
      e.amount,
  );
  if (!join.batchId || !join.amount || BigInt(join.amount) <= 0n)
    throw Error("Missing verified deposit amount.");
  if (!credit?.handle || !credit.amount || BigInt(credit.amount) <= 0n)
    throw Error(
      "Export the verified treasury share balance before granting access.",
    );
  if (
    !auditor ||
    same(owner, auditor) ||
    !same(revoke.peer, auditor) ||
    !same(grant.target, c.acl) ||
    !same(revoke.target, c.acl) ||
    !grant.expiry ||
    grant.expiry * 1000 <= grant.at ||
    grant.expiry * 1000 > grant.at + 86520000
  )
    throw Error("Invalid grant, expiry or revocation.");
  // Reloading drops the plaintext. If the auditor checked access in between
  // owner reads, preserve both timestamps and require the second, full read.
  const firstDenial = events.find(
    (e) =>
      e.kind === "denied" &&
      e.outcome === "inactive" &&
      same(e.actor, auditor) &&
      same(e.peer, owner) &&
      same(e.handle, credit.handle) &&
      e.at < credit.at,
  );
  const firstCheck =
    firstDenial &&
    events.find(
      (e) =>
        e.kind === "verify" &&
        e.amount === undefined &&
        same(e.actor, owner) &&
        e.batchId === join.batchId &&
        same(e.handle, credit.handle) &&
        e.at < firstDenial.at,
    );
  const beforeGrant: Kind[] = firstCheck
    ? ["verify", "denied", "verify"]
    : ["verify", "denied"];
  const ordered: Kind[] = [
    "mint",
    "approve",
    "wrap",
    "reveal",
    "join",
    "dispatch",
    "finalize",
    "claim",
    ...beforeGrant,
    "grant",
    "read",
    "excluded",
    "revoke",
    "denied",
    "recheck",
  ];
  for (const e of events) {
    if (e.kind !== ordered[out.events.length]) continue;
    if (
      ["join", "dispatch", "finalize", "claim", "verify", "recheck"].includes(
        e.kind,
      ) &&
      e.batchId !== join.batchId
    )
      continue;
    if (["denied", "read", "excluded"].includes(e.kind)) {
      if (!same(auditor, e.actor) || !same(e.peer, owner)) continue;
      if (
        e.kind === "read"
          ? e.outcome !== "active" ||
            e.at >= grant.expiry * 1000 ||
            e.expiry !== grant.expiry
          : e.outcome !== "inactive"
      )
        continue;
    } else if (
      !["dispatch", "finalize", "claim"].includes(e.kind) &&
      !same(e.actor, owner)
    )
      continue;
    if (
      ["verify", "read", "recheck", "denied"].includes(e.kind) &&
      !same(e.handle, credit.handle)
    )
      continue;
    if (
      ["verify", "read", "recheck"].includes(e.kind) &&
      e !== firstCheck &&
      e.amount !== credit.amount
    )
      continue;
    if (
      ["mint", "wrap", "approve", "finalize"].includes(e.kind) &&
      (!e.amount || BigInt(e.amount) <= 0n)
    )
      continue;
    out.events.push(e);
  }
  if (out.events.length !== ordered.length)
    throw Error(
      "Missing or inconsistent step: " +
        labels[ordered[out.events.length]] +
        ".",
    );
  return out;
}
