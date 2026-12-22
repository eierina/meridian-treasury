import type { Address, Hex } from "viem";
import { CHAIN, contracts as c, same, VAULT_ID } from "./network.ts";

export const labels = {
  mint: "Test USDC minted",
  approve: "Wrapper approved",
  wrap: "USDC shielded",
  join: "Deposit queued",
  dispatch: "Batch dispatched",
  finalize: "Batch settled",
  claim: "Shares distributed",
  quit: "Deposit returned",
  cancel: "Batch canceled",
  grant: "Auditor authorized",
  revoke: "Auditor access revoked",
  reveal: "Opening shares checked",
  verify: "Shares verified",
  recheck: "Owner read after revocation",
  read: "Auditor read shares",
  denied: "Auditor access checked",
  excluded: "USDC access checked",
};
export type Kind = keyof typeof labels;
export type Entry = {
  kind: Kind;
  at: number;
  actor: Address;
  hash?: Hex;
  target?: Address;
  block?: string;
  index?: number;
  batchId?: string;
  openedAt?: number;
  earliestDispatch?: number;
  handle?: Hex;
  amount?: string;
  rate?: string;
  expiry?: number;
  peer?: Address;
  outcome?: "inactive" | "denied" | "active";
  grants?: Address[];
  status?: "pending" | "confirmed" | "reverted";
};
export type Run = {
  chainId: typeof CHAIN;
  vaultId: typeof VAULT_ID;
  batcher: typeof c.batcher;
  owner: Address;
  events: Entry[];
};
export const emptyRun = (owner: Address): Run => ({
  chainId: CHAIN,
  vaultId: VAULT_ID,
  batcher: c.batcher,
  owner,
  events: [],
});
export function merge(events: Entry[], entry: Entry) {
  const old = events.findIndex((e) =>
    entry.hash
      ? e.hash === entry.hash && e.kind === entry.kind
      : !e.hash &&
        e.at === entry.at &&
        e.kind === entry.kind &&
        e.actor === entry.actor,
  );
  const next = [...events];
  if (old < 0) next.push(entry);
  else next[old] = { ...events[old], ...entry };
  return next.sort((a, b) => a.at - b.at || (a.index ?? 0) - (b.index ?? 0));
}
export function findEvent(events: Entry[], kind: Kind) {
  return events
    .filter(
      (e) =>
        e.kind === kind && e.status !== "reverted" && e.status !== "pending",
    )
    .at(-1);
}
export function progress(events: Entry[]) {
  const submission = events
    .filter((e) => e.kind === "join" && e.status !== "reverted")
    .at(-1);
  if (!submission) return "ready";
  if (!submission.batchId) return "submitted";
  const current = events.filter((e) => e.batchId === submission.batchId);
  if (findEvent(current, "quit")) return "returned";
  if (findEvent(current, "cancel")) return "canceled";
  if (
    findEvent(current, "verify") &&
    findEvent(current, "claim") &&
    findEvent(current, "finalize")
  )
    return "received";
  if (findEvent(current, "finalize") || findEvent(current, "claim"))
    return "awaiting";
  if (findEvent(current, "dispatch")) return "processing";
  return "queued";
}
const prefix = "meridian:v1:" + CHAIN + ":" + c.batcher + ":";
const key = (addr: Address) => prefix + addr.toLowerCase();
export function loadHistory(owner: Address): Entry[] {
  const stored = localStorage.getItem(key(owner));
  if (!stored) return [];
  const run = JSON.parse(stored) as Run;
  if (
    run.chainId !== CHAIN ||
    !same(c.batcher, run.batcher) ||
    !same(run.owner, owner) ||
    run.vaultId !== VAULT_ID ||
    !Array.isArray(run.events)
  )
    throw Error(
      "Invalid local deposit record. Check your transaction history before continuing.",
    );
  return run.events;
}
// Only persist public references. A decrypted amount lives in memory until explicitly exported.
export function persist(owner: Address, entry: Entry) {
  const { amount, ...fields } = entry;
  const safe = ["mint", "approve", "wrap", "finalize"].includes(entry.kind)
    ? entry
    : fields;
  const events = merge(loadHistory(owner), safe);
  localStorage.setItem(
    key(owner),
    JSON.stringify({ ...emptyRun(owner), events }),
  );
}
export function writeDownload(run: Run) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(run, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "meridian-" + run.owner.slice(0, 8) + "-" + Date.now() + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
