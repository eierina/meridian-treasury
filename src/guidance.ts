import { findEvent, progress, type Entry } from "./ledger";
import { same, units } from "./network";
import type { Diagram } from "./art";

export type FundingChoice = "auto" | "prepare" | "existing";
export type Funding = { balance: bigint; allowance: bigint; gas: bigint };

export function position(entries: Entry[]) {
  const stage = progress(entries);
  const join = findEvent(entries, "join");
  const batchId = join?.batchId;
  const events = batchId ? entries.filter((e) => e.batchId === batchId) : [];
  const claim = findEvent(events, "claim");
  const settled = findEvent(events, "finalize");
  const credit = findEvent(events, "verify");
  const verified = stage === "received" && !!credit?.amount;
  const missing = stage === "received" && !verified;
  const lastGrant = findEvent(entries, "grant");
  const revoked = findEvent(entries, "revoke");
  const lastOwnerRead = findEvent(events, "recheck");
  const afterRevoke =
    !!revoked &&
    revoked.at > (lastGrant?.at ?? 0) &&
    !!join &&
    revoked.at >= join.at;
  const ownerChecked =
    afterRevoke && !!lastOwnerRead && lastOwnerRead.at >= revoked.at;
  const needsRecheck = afterRevoke && !ownerChecked;
  return {
    stage,
    join,
    batchId,
    events,
    claim,
    settled,
    credit,
    verified,
    missing,
    needsRecheck,
    ownerChecked,
    delivered: !!(claim && settled),
    open: stage === "ready" || stage === "returned",
    prepared: !!findEvent(entries, "wrap") || stage === "returned",
  };
}

// Only choose a starting view from the journal. The live permission check
// determines whether a grant is actually active.
export function resumeAccess(entries: Entry[], now: number) {
  const grant = findEvent(entries, "grant");
  return (
    !!grant?.peer &&
    !!grant.expiry &&
    grant.expiry * 1000 > now &&
    !entries.some(
      (e) =>
        e.kind === "revoke" &&
        e.status === "confirmed" &&
        same(e.peer, grant.peer) &&
        e.at >= grant.at,
    )
  );
}
export function auditorChecks(entries: Entry[], peer: string) {
  const checks = entries.filter(
    (e) => same(e.peer, peer) && (e.kind === "read" || e.kind === "denied"),
  );
  const read = checks.map((e) => e.kind).lastIndexOf("read");
  if (read < 0) return [];
  const before = checks
    .slice(0, read)
    .reverse()
    .find((e) => e.kind === "denied");
  const after = checks.slice(read + 1).at(-1);
  return [before, checks[read], after].filter((e): e is Entry => !!e);
}
export function fundingStep(info: Funding | undefined, amount: bigint) {
  if (!info) return "checking";
  if (info.balance === 0n || info.balance < amount) return "mint";
  if (info.allowance === 0n || info.allowance < amount) return "approve";
  return "wrap";
}
export const fundingCopy = {
  checking: {
    title: "Checking funds",
    caption: "Wallet balance",
    asset: "wallet",
    text: "Checking USDC, the conversion limit and Sepolia ETH.",
  },
  mint: {
    title: "Get USDC",
    caption: "Fund your wallet",
    asset: "wallet",
    text: "Get USDC for this Sepolia walkthrough. No real funds.",
  },
  approve: {
    title: "Set a conversion limit",
    caption: "Approval · 1/2",
    asset: "limit",
    text: "Set how much you can shield. Funds stay in your wallet.",
  },
  wrap: {
    title: "Shield your USDC",
    caption: "Conversion · 2/2",
    asset: "encrypted",
    text: "The conversion is public. Zama encrypts your balance.",
  },
} as const;

export function deliveryTime(queued?: number, delivered?: number) {
  if (queued === undefined || delivered === undefined || delivered < queued)
    return;
  const seconds = Math.round((delivered - queued) / 1000);
  return seconds < 60 ? "<1 min" : Math.floor(seconds / 60) + " min";
}

export function nextStep(
  state: ReturnType<typeof position>,
  mode: FundingChoice,
  revealed: boolean,
) {
  if (!state.open) {
    if (state.verified) return "verified";
    if (state.delivered) return "verify";
    return "settle";
  }
  if (mode === "prepare") return "prepare";
  if (revealed) return "deposit";
  return mode === "existing" || state.prepared ? "read" : "prepare";
}

export function auditDiagram(
  auditor: boolean,
  valid: boolean,
  known: boolean,
  active: boolean,
  blocked: boolean,
  amount?: bigint,
): Diagram {
  const visible = active && !blocked && amount !== undefined;
  return {
    caption: auditor ? "Share access" : "Vault permission",
    status: !valid
      ? "Select wallet"
      : !known
        ? "Checking"
        : blocked
          ? "Check scope"
          : active
            ? "Active"
            : "No access",
    from: auditor
      ? ["permit", "Connected as", "Auditor"]
      : ["shares", "Treasury", "Vault shares"],
    to: [
      visible
        ? "shares"
        : active && !blocked
          ? "allowed"
          : known && !blocked
            ? "denied"
            : "encrypted",
      auditor ? "Vault shares" : "Auditor wallet",
      !valid
        ? "Select account"
        : !known
          ? "Checking…"
          : blocked
            ? "Check access"
            : visible
              ? units(amount) + " shares"
              : active
                ? "Read only"
                : "No access",
    ],
  };
}
export function auditorPhase(entries: Entry[], peer: string, active: boolean) {
  if (active) return "Access granted";
  if (entries.some((e) => same(e.peer, peer) && e.kind === "read"))
    return "Access ended";
  return "No active grant";
}
