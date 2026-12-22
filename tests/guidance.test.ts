import { describe, expect, it } from "vitest";
import {
  auditDiagram,
  auditorPhase,
  auditorChecks,
  deliveryTime,
  fundingStep,
  nextStep,
  position,
  resumeAccess,
} from "../src/guidance";
import type { Entry } from "../src/ledger";
import { contracts as c } from "../src/network";

const actor = "0x4111111111111111111111111111111111111116";
const peer = "0x1222222222222222222222222222222222222222";
function event(kind: Entry["kind"], changes: Partial<Entry> = {}): Entry {
  return { kind, at: 1, actor, batchId: "58", ...changes };
}
const queued = event("join", { status: "confirmed" });
const delivered = [
  queued,
  event("dispatch"),
  event("finalize"),
  event("claim"),
];
describe("Guided Treasury", () => {
  it("only reports the delivery time of a completed deposit", () => {
    expect(deliveryTime(1000, 2281000)).toBe("38 min");
    expect(deliveryTime(1000, 2100)).toBe("<1 min");
    expect(deliveryTime(1000, 999)).toBeUndefined();
    expect(deliveryTime(1000)).toBeUndefined();
  });
  it("retains a successful owner check without treating it as credit for a new grant", () => {
    const history = [
      ...delivered,
      event("verify"),
      event("grant", { peer, at: 2 }),
      event("revoke", { peer, at: 3 }),
      event("recheck", { at: 4, amount: "350000000" }),
    ];
    expect(position(history)).toMatchObject({
      ownerChecked: true,
      needsRecheck: false,
      verified: false,
    });
    expect(
      position([...history, event("grant", { peer, at: 5 })]).ownerChecked,
    ).toBe(false);
    expect(
      position([...history, event("revoke", { peer, at: 6 })]).needsRecheck,
    ).toBe(true);
  });
  it("selects only the next required funding action", () => {
    const info = { gas: 1n, balance: 1200n, allowance: 700n };
    expect(fundingStep(undefined, 900n)).toBe("checking");
    expect(fundingStep(info, 1300n)).toBe("mint");
    expect(fundingStep(info, 900n)).toBe("approve");
    expect(fundingStep(info, 600n)).toBe("wrap");
  });
  it("supports new funds and existing cUSDC without treating hidden amounts as zero", () => {
    expect(nextStep(position([]), "auto", false)).toBe("prepare");
    expect(nextStep(position([]), "existing", false)).toBe("read");
    const ready = position([event("wrap")]);
    expect(nextStep(ready, "auto", false)).toBe("read");
    expect(nextStep(ready, "auto", true)).toBe("deposit");
    expect(nextStep(ready, "prepare", false)).toBe("prepare");
  });
  it("keeps a pending or canceled deposit out of the funding and deposit flow", () => {
    for (const events of [
      [event("join", { status: "pending", batchId: undefined })],
      [queued],
      [queued, event("cancel")],
      [queued, event("finalize")],
    ]) {
      expect(nextStep(position(events), "prepare", true)).toBe("settle");
    }
    expect(nextStep(position([queued, event("quit")]), "auto", false)).toBe(
      "read",
    );
  });
  it("distinguishes delivery, earlier verification and fresh private credit", () => {
    expect(nextStep(position(delivered), "auto", false)).toBe("verify");
    const resumed = position([...delivered, event("verify")]);
    expect(resumed.missing).toBe(true);
    expect(resumed.verified).toBe(false);
    expect(nextStep(resumed, "auto", false)).toBe("verify");
    const checked = position([
      ...delivered,
      event("verify", { amount: "350000000" }),
    ]);
    expect(nextStep(checked, "auto", true)).toBe("verified");
    const other = position([
      ...delivered,
      event("verify", { batchId: "59", amount: "1" }),
    ]);
    expect(other.verified).toBe(false);
  });
  it("uses only the confirmed revocation to ask for a new owner read", () => {
    const active = [
      ...delivered,
      event("grant", { peer, target: c.acl, expiry: 100 }),
    ];
    expect(resumeAccess(active, 100)).toBe(true);
    expect(resumeAccess(active, 100001)).toBe(false);
    expect(
      position([...active, event("revoke", { peer, at: 2, status: "pending" })])
        .needsRecheck,
    ).toBe(false);
    const ended = [
      ...active,
      event("revoke", { peer, at: 2, status: "confirmed" }),
    ];
    expect(position(ended).needsRecheck).toBe(true);
    expect(resumeAccess(ended, 200)).toBe(false);
    expect(position([...ended, event("recheck", { at: 3 })]).needsRecheck).toBe(
      false,
    );
  });
});
describe("Auditor scene", () => {
  it("updates the last check when an auditor checks again", () => {
    const readings = [
      event("denied", { peer }),
      event("read", { peer, at: 2 }),
      event("denied", { peer, at: 3 }),
      event("denied", { peer, at: 4 }),
    ];
    expect(auditorChecks(readings, peer).map((e) => e.at)).toEqual([1, 2, 4]);
  });
  it("requires a current, scoped permission to display a decrypted figure", () => {
    expect(auditDiagram(true, true, true, true, false, 350000000n).to[2]).toBe(
      "350 shares",
    );
    expect(auditDiagram(true, true, true, true, false).to[2]).toBe("Read only");
    expect(auditDiagram(true, true, true, false, false, 350000000n).to[2]).toBe(
      "No access",
    );
    expect(auditDiagram(true, true, true, true, true, 350000000n).to[2]).toBe(
      "Check access",
    );
    expect(auditDiagram(true, true, false, true, false, 350000000n).to[2]).toBe(
      "Checking…",
    );
  });
  it("only identifies previous access for the selected treasury", () => {
    const entries = [event("read", { peer }), event("denied", { peer, at: 2 })];
    expect(auditorPhase(entries, peer, false)).toBe("Access ended");
    expect(auditorPhase(entries, actor, false)).toBe("No active grant");
    expect(auditorPhase(entries, peer, true)).toBe("Access granted");
    expect(auditorChecks(entries, actor)).toEqual([]);
    expect(
      auditorChecks([event("denied", { peer, at: 0 }), ...entries], peer).map(
        (e) => e.kind,
      ),
    ).toEqual(["denied", "read", "denied"]);
  });
});
