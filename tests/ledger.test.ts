import { afterEach, describe, it, expect, vi } from "vitest";
import {
  emptyRun,
  findEvent,
  progress,
  merge,
  loadHistory,
  persist,
  type Entry,
  type Kind,
  type Run,
} from "../src/ledger";
import { contracts as c, amountIn, units, CHAIN } from "../src/network";
import { assemble, checkRun, parseRun } from "../src/recording";
import reference from "../src/recordings/reference.json";
import type { Address, Hex } from "viem";

const t = "0x1111111111111111111111111111111111111111" as Address;
const r = "0x2222222222222222222222222222222222222222" as Address;
const hash = (n: number) => ("0x" + n.toString(16).padStart(64, "0")) as Hex;
const live = parseRun(reference);
const [join, dispatch, finalize, claim] = live.events;
afterEach(() => vi.unstubAllGlobals());

describe("Six-decimal amounts", () => {
  it("uses exact integer units with no floating point conversion", () => {
    expect(amountIn("350")).toBe(350000000n);
    expect(units("1000000")).toBe("1");
    expect(units(amountIn("1234.560002"))).toBe("1,234.560002");
    expect(units(1n)).toBe("0.000001");
    expect(amountIn("18446744073709.551615")).toBe(2n ** 64n - 1n);
  });
  it("rejects invalid numbers and values beyond uint64", () => {
    for (const a of [
      "",
      "-1",
      "1,000",
      "1e2",
      "1.1234567",
      "18446744073709.551616",
    ])
      expect(amountIn(a)).toBe(0n);
  });
});

describe("Receipt-driven lifecycle", () => {
  it("retains the submitted hash and replaces the same event exactly once", () => {
    const pending: Entry = {
      kind: "join",
      hash: join.hash,
      actor: join.actor,
      at: 1,
      status: "pending",
    };
    expect(progress([pending])).toBe("submitted");
    const events = merge(merge([pending], join), join);
    expect(events).toHaveLength(1);
    expect(progress(events)).toBe("queued");
    expect(progress([{ ...pending, status: "reverted" }])).toBe("ready");
  });
  it("separates settlement, distribution and verification", () => {
    expect(progress([join, dispatch])).toBe("processing");
    expect(progress([join, dispatch, finalize])).toBe("awaiting");
    expect(progress(live.events)).toBe("awaiting");
    const verification: Entry = {
      kind: "verify",
      actor: live.owner,
      at: claim.at + 50,
      batchId: join.batchId,
    };
    expect(progress([...live.events, { ...verification, batchId: "1" }])).toBe(
      "awaiting",
    );
    expect(progress([join, dispatch, finalize, verification])).toBe("awaiting");
    expect(progress([...live.events, verification])).toBe("received");
  });
  it("ignores a claim from a different batch and distinguishes canceled and returned", () => {
    expect(progress([join, { ...claim, batchId: "7" }])).toBe("queued");
    expect(progress([join, { ...dispatch, kind: "cancel" }])).toBe("canceled");
    expect(progress([join, { ...claim, kind: "quit" }])).toBe("returned");
  });
  it("separates identities and does not persist decrypted balances", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", storeStorage(store));
    persist(t, {
      kind: "verify",
      actor: t,
      at: 300,
      batchId: "1234",
      handle: hash(6),
      amount: "98351017",
    });
    expect(loadHistory(t)[0].amount).toBeUndefined();
    expect(loadHistory(t)[0].handle).toBe(hash(6));
    expect(loadHistory(r)).toEqual([]);
    expect([...store.values()].join("")).not.toContain("98351017");
  });
});

function storeStorage(store: Map<string, string>) {
  return {
    getItem: (key: string) => store.get(key),
    setItem: (key: string, value: string) => store.set(key, value),
  };
}

// Synthetic cases are only used by tests. They are never imported by the app.
function example(): [Run, Run] {
  const a = emptyRun(t),
    b = emptyRun(r);
  const stages: Kind[] = [
    "mint",
    "approve",
    "wrap",
    "reveal",
    "join",
    "dispatch",
    "finalize",
    "claim",
    "verify",
    "denied",
    "grant",
    "read",
    "excluded",
    "revoke",
    "denied",
    "recheck",
  ];
  const expiry = 1800086400;
  for (const [index, kind] of stages.entries()) {
    const at = 1800000000000 + index * 1000;
    const shared = { kind, at, handle: hash(63) };
    if (["denied", "read", "excluded"].includes(kind))
      b.events.push({
        ...shared,
        actor: r,
        peer: t,
        ...(kind === "read"
          ? { amount: "99", expiry, outcome: "active" }
          : { outcome: "inactive" }),
      });
    else if (["reveal", "verify", "recheck"].includes(kind))
      a.events.push({
        ...shared,
        actor: t,
        batchId: "22",
        amount: kind === "reveal" ? "0" : "99",
      });
    else
      a.events.push({
        kind,
        at,
        actor: t,
        target: kind === "grant" || kind === "revoke" ? c.acl : c.asset,
        block: "10",
        hash: hash(index + 1),
        status: "confirmed",
        batchId: "22",
        amount: "99",
        peer: r,
        expiry,
      });
  }
  return [a, b];
}

describe("Recording boundaries", () => {
  it("only accepts this deployment and strips unknown data", () => {
    expect(() => parseRun({ ...reference, chainId: 1 })).toThrow();
    expect(() => parseRun({ ...reference, batcher: c.share })).toThrow();
    expect(() =>
      parseRun({ ...reference, events: [{ ...join, status: "pending" }] }),
    ).toThrow();
    const parsed = parseRun({
      ...reference,
      events: [{ ...join, signature: "secret", raw: { secret: 1 } }],
    });
    expect(JSON.stringify(parsed)).not.toContain("secret");
    expect(parsed.chainId).toBe(CHAIN);
  });
  it("combines fresh sessions without losing previous positive reads", () => {
    const [a, b] = example();
    const refreshed = JSON.parse(JSON.stringify(b)) as Run;
    delete findEvent(refreshed.events, "read")!.amount;
    const run = assemble([a, b, refreshed]);
    expect(checkRun(run).events).toHaveLength(16);
    expect(run.events.filter((e) => e.kind === "denied")).toHaveLength(2);
  });
  it("keeps the first private check and the later reading across a wallet switch", () => {
    const [a, b] = example();
    const first = findEvent(a.events, "verify")!;
    const retry = { ...first, at: first.at + 1500 };
    delete first.amount;
    a.events.push(retry);
    const run = checkRun(assemble([b, a]));
    expect(run.events.slice(8, 12).map((e) => e.kind)).toEqual([
      "verify",
      "denied",
      "verify",
      "grant",
    ]);
    expect(run.events[8].amount).toBeUndefined();
    expect(run.events[10]).toMatchObject(retry);
    expect(checkRun(run)).toEqual(run);
  });
  it("requires the same position and an actual owner reading before the grant", () => {
    const [a, b] = example();
    const first = findEvent(a.events, "verify")!;
    const retry = { ...first, at: first.at + 1500 };
    delete first.amount;
    const check = () => checkRun(assemble([a, b]));
    expect(check).toThrow();
    a.events.push(retry);
    for (const change of [
      { handle: hash(90) },
      { actor: r },
      { batchId: "23" },
      { amount: "100" },
      { at: findEvent(a.events, "grant")!.at + 1 },
    ]) {
      a.events[a.events.length - 1] = { ...retry, ...change };
      expect(check).toThrow();
    }
    a.events[a.events.length - 1] = retry;
    first.handle = hash(70);
    expect(check).toThrow();
  });
  it("finds the auditor even if the first export predates the grant", () => {
    const [a, b] = example();
    const before = { ...a, events: a.events.slice(0, 8) };
    for (const files of [
      [before, b, a],
      [a, b, before],
      [b, before, a],
    ]) {
      expect(checkRun(assemble(files)).events).toHaveLength(16);
    }
  });
  it("retains a verified batch schedule and rejects impossible dates", () => {
    const recorded = {
      ...join,
      openedAt: join.at - 1000,
      earliestDispatch: join.at + 150000,
    };
    expect(parseRun({ ...live, events: [recorded] }).events[0]).toMatchObject(
      recorded,
    );
    expect(() =>
      parseRun({
        ...live,
        events: [{ ...recorded, openedAt: join.at + 3000 }],
      }),
    ).toThrow(/schedule/);
  });
  it("rejects an unrelated wallet, an example trace, and a mismatched handle or value", () => {
    const [a, b] = example();
    expect(() => assemble([a, live])).toThrow();
    expect(() => checkRun(live)).toThrow();
    const read = findEvent(b.events, "read")!;
    read.amount = "100";
    expect(() => checkRun(assemble([a, b]))).toThrow();
    read.amount = "99";
    read.handle = hash(80);
    expect(() => checkRun(assemble([a, b]))).toThrow();
  });
  it("requires grant, separate scope check, post-revocation denial and owner read", () => {
    for (const kind of ["grant", "excluded", "denied", "recheck"] as const) {
      const [a, b] = example();
      const target = kind === "grant" || kind === "recheck" ? a : b;
      target.events = target.events.filter(
        (e) => e !== findEvent(target.events, kind),
      );
      expect(() => checkRun(assemble([a, b]))).toThrow();
    }
  });
});
