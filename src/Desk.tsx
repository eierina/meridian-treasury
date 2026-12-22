import { useState, useEffect, useRef, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useWriteContract } from "wagmi";
import { useZamaSDK } from "@zama-fhe/react-sdk";
import {
  useBatch,
  useDeposit,
  useOpenBatches,
  useVaultClient,
} from "@zama-fhe/react-sdk/vaults";
import { zeroHash, formatEther, type Hex, type Address } from "viem";
import {
  ArrowDownToLine,
  ExternalLink,
  Eye,
  EyeOff,
  ShieldCheck,
  RefreshCw,
  LockKeyhole,
  Clock,
  LoaderCircle,
} from "lucide-react";
import { inspect, funds, publicAbi, confirm, handleOf, follow } from "./chain";
import {
  CHAIN,
  contracts as c,
  short,
  amountIn,
  units,
  txLink,
  utc,
  vault,
  same,
  explorer,
} from "./network";
import {
  labels,
  type Entry,
  type Kind,
  progress,
  findEvent,
  emptyRun,
  writeDownload,
} from "./ledger";
import { Access } from "./Access";

const stages = {
  ready: "Ready to deposit",
  submitted: "Submitted",
  queued: "Queued",
  processing: "Processing",
  awaiting: "Awaiting verification",
  received: "Shares received",
  canceled: "Check refund",
  returned: "Deposit returned",
};
export type Operation = (name: string, task: () => Promise<void>) => void;
type Props = {
  owner: Address;
  auditor: boolean;
  entries: Entry[];
  record: (entry: Entry) => void;
};
function explain(e: unknown) {
  const err = e as {
    code?: string | number;
    rpcCode?: number;
    walletErrorName?: string;
    shortMessage?: string;
    message?: string;
  };
  if (
    err.code === 4001 ||
    err.code === "SIGNING_REJECTED" ||
    err.rpcCode === 4001 ||
    /user rejected|denied by user/i.test(err.message ?? "")
  )
    return "The wallet declined the request. Check for an open prompt and confirm your Ethereum Sepolia account before retrying.";
  if (err.code === "SIGNING_FAILED")
    return [
      "The wallet could not sign. Check the active account and Ethereum Sepolia network for this site. Reload if your wallet shows no prompt.",
      err.walletErrorName,
      err.rpcCode,
    ]
      .filter(Boolean)
      .join(" · ");
  if (err.code === "VAULT_JOIN_UNCONFIRMED")
    return "Deposit sent. Check the receipt before doing anything else. Do not send it again.";
  if (err.code === "DELEGATION_NOT_PROPAGATED")
    return "Permission is still syncing. Try a fresh read in a moment.";
  return [
    err.code,
    err.shortMessage ||
      err.message?.split("\n")[0]?.slice(0, 200) ||
      "Unable to complete this step. Check your connection.",
  ]
    .filter(Boolean)
    .join(" · ");
}
export function Desk({ owner, auditor, entries, record }: Props) {
  const sdk = useZamaSDK();
  const client = useVaultClient();
  const deposit = useDeposit();
  const wallet = useWriteContract();
  const [amount, setAmount] = useState("350");
  const [shield, setShield] = useState("1000");
  const [privateFunds, setPrivate] = useState<{
    asset: bigint;
    share: bigint;
  }>();
  const [busy, setBusy] = useState("");
  const lock = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [details, setDetails] = useState(false);
  const setup = useQuery({
    queryKey: ["contracts", CHAIN],
    queryFn: inspect,
    refetchInterval: 60000,
  });
  const balances = useQuery({
    queryKey: ["funds", owner],
    queryFn: () => funds(owner),
    refetchInterval: 30000,
    enabled: !auditor,
  });
  const open = useOpenBatches(vault, "deposit", { enabled: !auditor });
  const info = balances.data;
  const join = findEvent(entries, "join");
  const batchId = join?.batchId;
  const batchRef = useMemo(
    () =>
      batchId
        ? { batchId: BigInt(batchId), chainId: CHAIN, batcher: c.batcher }
        : undefined,
    [batchId],
  );
  const batch = useBatch(batchRef, {
    account: owner,
    enabled: !!batchRef && !auditor,
  });
  const stage = progress(entries);
  const [syncErr, setSyncErr] = useState("");
  const pending = entries.filter((e) => e.status === "pending");
  const sent = entries.find(
    (e) => e.kind === "join" && e.status === "confirmed" && !e.batchId,
  );
  const baseline = findEvent(entries, "reveal");
  const disabled =
    !!busy || pending.length > 0 || !!sent || !setup.data || setup.isError;
  const a = amountIn(amount),
    s = amountIn(shield);
  const current = batch.data;
  const isOpen = stage === "ready" || stage === "returned";
  const canDeposit =
    privateFunds &&
    a > 0n &&
    privateFunds.asset >= a &&
    isOpen &&
    open.data?.[0] &&
    !open.data[0].paused &&
    !setup.data?.paused;
  const prepared = findEvent(entries, "wrap");
  const revoked = findEvent(entries, "revoke");
  const needsRecheck =
    revoked &&
    revoked.at > (findEvent(entries, "recheck")?.at ?? 0) &&
    revoked.at > (findEvent(entries, "grant")?.at ?? 0);
  const refresh = async () => {
    await Promise.all([
      setup.refetch(),
      balances.refetch(),
      open.refetch(),
      ...(batchRef ? [batch.refetch()] : []),
    ]);
  };
  const run: Operation = async (name, task) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(name);
    setError("");
    setNotice("");
    try {
      await task();
    } catch (e) {
      setError(explain(e));
    } finally {
      if (!auditor) await balances.refetch();
      if (batchRef) void batch.refetch();
      lock.current = false;
      setBusy("");
    }
  };
  async function wait(kind: Kind, hash: Hex) {
    record({ kind, hash, actor: owner, at: Date.now(), status: "pending" });
    const receipt = await confirm(owner, kind, hash);
    record(receipt);
    if (receipt.status === "reverted")
      throw Error("Transaction reverted. Open the receipt for details.");
    return receipt;
  }
  useEffect(() => {
    if (auditor || busy) return;
    let stale = false,
      checking = false;
    async function sync() {
      if (checking) return;
      checking = true;
      try {
        for (const e of pending) {
          if (!e.hash) return;
          const resolved = await confirm(owner, e.kind, e.hash);
          if (!stale) record(resolved);
        }
        if (join?.batchId && stage !== "received" && stage !== "returned") {
          const items = await follow(join, owner, entries);
          if (!stale) items.forEach(record);
        }
        if (!stale) setSyncErr("");
      } catch {
        if (!stale)
          setSyncErr(
            "Receipt sync delayed. The app will retry. Do not repeat a submitted transaction.",
          );
      } finally {
        checking = false;
      }
    }
    void sync();
    const id = window.setInterval(sync, 20000);
    return () => {
      stale = true;
      clearInterval(id);
    };
  }, [auditor, busy, entries, owner, record, join, stage]);
  useEffect(() => {
    setPrivate(undefined);
    setError("");
    setNotice("");
  }, [auditor]);
  async function reveal() {
    const asset = await sdk.createToken(c.asset).balanceOf(owner);
    const share = await sdk.createToken(c.share).balanceOf(owner);
    const handle = await handleOf(owner, c.share);
    setPrivate({ asset, share });
    if (
      isOpen &&
      (!baseline || !same(baseline.handle, handle) || !baseline.amount)
    )
      record({
        kind: "reveal",
        actor: owner,
        at: Date.now(),
        handle,
        amount: String(share),
      });
    return { asset, share, handle };
  }
  async function checkOwner() {
    setPrivate(undefined);
    await sdk.permits.clear();
    const handle = await handleOf(owner, c.share);
    const share = await sdk.createToken(c.share).balanceOf(owner);
    if (!share || !same(handle, await handleOf(owner, c.share)))
      throw Error(
        "The share balance changed. Please reconcile it before exporting.",
      );
    record({
      kind: "recheck",
      actor: owner,
      at: Date.now(),
      handle,
      amount: String(share),
      batchId,
    });
    setNotice(
      "Confirmed after revocation · " +
        units(share) +
        " cbbqUSDC. Export this session before closing the page.",
    );
  }
  async function publicStep(kind: "mint" | "approve" | "wrap") {
    if (!s) throw Error("Choose a positive amount with at most six decimals.");
    await inspect();
    const hash = await wallet.mutateAsync({
      abi: publicAbi,
      address: kind === "wrap" ? c.asset : c.usdc,
      functionName: kind,
      args: [kind === "approve" ? c.asset : owner, s],
      chainId: CHAIN,
      account: owner,
    });
    const receipt = await wait(kind, hash);
    if (receipt.amount !== String(s))
      throw Error(
        "The transfer or approval differs from the requested amount. Inspect the receipt before continuing.",
      );
    if (kind === "wrap") setPrivate(undefined);
    setNotice(labels[kind] + ".");
  }
  async function enter() {
    if (!canDeposit || !privateFunds) return;
    const checks = await inspect();
    if (checks.paused) throw Error("The vault is paused.");
    const initial = await handleOf(owner, c.share);
    if (!baseline || initial !== baseline.handle)
      record({
        kind: "reveal",
        actor: owner,
        at: Date.now(),
        handle: initial,
        amount: String(privateFunds.share),
      });
    const result = await deposit.mutateAsync({
      vault,
      amount: a,
      onJoinSubmitted: (hash) =>
        record({
          kind: "join",
          actor: owner,
          at: Date.now(),
          hash,
          status: "pending",
        }),
    });
    setPrivate(undefined);
    const receipt = await confirm(owner, "join", result.txHashes[0]);
    record(receipt);
    if (receipt.batchId !== String(result.batches[0].batchId))
      throw Error("Check the batch ID on your receipt before continuing.");
    setNotice(
      "Deposit queued. You can leave this page and return in the same browser.",
    );
  }
  async function verify() {
    if (!join?.handle || !batchRef)
      throw Error("A confirmed deposit is needed.");
    const b = await client.readBatch(batchRef, owner);
    const position = b.deposit;
    const inputs = [
      join.handle,
      ...(position && position !== zeroHash ? [position] : []),
    ].map((encryptedValue) => ({ encryptedValue, contractAddress: c.batcher }));
    const values = await sdk.decryption.decryptValues(inputs);
    const paid = values[join.handle];
    if (typeof paid !== "bigint" || paid <= 0n)
      throw Error(
        "The deposit transferred zero. Verify the balance before depositing again.",
      );
    record({ ...join, amount: String(paid) });
    setNotice(
      "Verified " + units(paid) + " cUSDC in batch " + batchRef.batchId + ".",
    );
    if (b.state !== "finalized") return;
    const items = await follow(join, owner, entries);
    items.forEach(record);
    const claim = [...entries, ...items].find(
      (e) =>
        e.kind === "claim" && e.batchId === batchId && e.status === "confirmed",
    );
    if (
      !claim ||
      !position ||
      (position !== zeroHash && values[position] !== 0n)
    )
      throw Error(
        "Shares have not been verified yet. Refresh once the claim has settled.",
      );
    const { share, handle } = await reveal();
    const initial =
      entries.filter((e) => e.kind === "reveal" && e.at <= join.at).at(-1)
        ?.handle ?? baseline?.handle;
    if (!initial)
      throw Error(
        "Missing opening share balance. Check your original receipt.",
      );
    const start =
      initial === zeroHash
        ? 0n
        : (
            await sdk.decryption.decryptValues([
              { encryptedValue: initial, contractAddress: c.share },
            ])
          )[initial];
    const expected =
      (paid * b.exchangeRate.rate) / 10n ** BigInt(b.exchangeRate.decimals);
    if (
      typeof start !== "bigint" ||
      expected === 0n ||
      share - start !== expected
    )
      throw Error(
        "Share increase does not match the settled deposit. Review any other activity on this account.",
      );
    record({
      kind: "verify",
      at: Date.now(),
      actor: owner,
      handle,
      amount: String(share),
      batchId,
    });
    setNotice(
      "Verified " +
        units(expected) +
        " new shares. You can now grant auditor access.",
    );
  }
  const publicKind =
    info && info.balance >= s
      ? info.allowance >= s
        ? "wrap"
        : "approve"
      : "mint";
  const pendingMsg =
    busy || pending.length ? "Waiting for wallet or receipt" : "";
  return (
    <>
      <div className="spread title">
        <div>
          <div className="eyebrow">
            Meridian Treasury / {auditor ? "Read only" : "USDC vault"}
          </div>
          <div className="mobile-network">Ethereum Sepolia · {CHAIN}</div>
          <h1>{auditor ? "Auditor access" : "Private Earn"}</h1>
        </div>
        <div className="row">
          <button className="quiet" onClick={() => void refresh()}>
            <RefreshCw size={15} />
            Refresh
          </button>
          <button
            className="quiet"
            disabled={!entries.length}
            onClick={() => setDetails(!details)}
          >
            <ArrowDownToLine size={16} />
            Export
          </button>
        </div>
      </div>
      {details && (
        <div className="alert">
          Export public references and revealed test figures for a replay.
          Anyone with the file can read those figures.{" "}
          <button
            className="small"
            disabled={!!pending.length || !!busy}
            onClick={() =>
              writeDownload({ ...emptyRun(owner), events: entries })
            }
          >
            Download JSON
          </button>
        </div>
      )}
      {(busy || pending.length > 0) && (
        <div className="alert" role="status">
          <LoaderCircle className="spin" size={16} />
          {busy || pendingMsg} · Check the wallet and wait for confirmation.
        </div>
      )}
      {notice && (
        <div className="alert" role="status">
          {notice}
        </div>
      )}
      {(error || setup.error || syncErr || sent) && (
        <div role="alert" className="alert warn">
          {error ||
            syncErr ||
            (sent
              ? "Deposit receipt missing its Joined event. Do not resubmit."
              : explain(setup.error))}
        </div>
      )}
      {!auditor && isOpen && prepared && (
        <div className="alert">
          <ShieldCheck size={18} />
          {privateFunds
            ? "Balances are visible. Review the deposit amount, then confirm the deposit transaction."
            : "USDC shielded. Reveal your balances next. This step requests a signed message and costs no gas. Your deposit starts only when you confirm a separate transaction."}
        </div>
      )}
      {!auditor && needsRecheck && (
        <div className="alert">
          After the auditor has checked revocation, discard local permits and
          sign a fresh owner read.{" "}
          <button
            className="small"
            disabled={disabled}
            onClick={() => run("Confirming owner access", checkOwner)}
          >
            Check owner access
          </button>
        </div>
      )}
      {!auditor && (
        <section className="balance">
          <div>
            <small>Public USDC</small>
            <strong>{info ? units(info.balance) : "—"}</strong>
            <span>
              {info
                ? Number(formatEther(info.gas)).toFixed(5) + " ETH for gas"
                : "Checking Sepolia"}
            </span>
          </div>
          <div>
            <small>Available cUSDC</small>
            <strong>
              {privateFunds ? units(privateFunds.asset) : "••••••"}
            </strong>
            <span>Confidential liquidity</span>
          </div>
          <div>
            <small>Vault shares</small>
            <strong>
              {privateFunds ? units(privateFunds.share) : "••••••"}
            </strong>
            <span>cbbqUSDC</span>
          </div>
          <button
            className="outline"
            disabled={disabled}
            onClick={() =>
              privateFunds
                ? setPrivate(undefined)
                : run("Revealing balances", revealVoid)
            }
          >
            {privateFunds ? <EyeOff size={17} /> : <Eye size={17} />}
            {privateFunds ? "Hide balances" : "Reveal balances"}
          </button>
        </section>
      )}
      <div className="columns">
        <div className="stack">
          {!auditor && (
            <article className="card">
              <div className="spread">
                <h2>USDC vault</h2>
                <span className="badge">{stages[stage]}</span>
              </div>
              <p className="muted">
                Steakhouse High Yield · Sepolia test deployment
              </p>
              {isOpen ? (
                <>
                  <details open={!prepared}>
                    <summary>
                      {prepared
                        ? "1. Funds prepared · View funding options"
                        : "1. Prepare test funds"}
                    </summary>
                    <p>
                      Mint test USDC, approve the exact amount, then shield it.
                      The conversion amount is public.
                    </p>
                    <Amount
                      label="Amount to shield"
                      value={shield}
                      set={setShield}
                      unit="USDC"
                    />
                    <button
                      className="full"
                      disabled={
                        disabled || !info || !s || !info.gas || balances.isError
                      }
                      onClick={() =>
                        run("Preparing funds", () => publicStep(publicKind))
                      }
                    >
                      {publicKind === "mint"
                        ? "Mint test USDC"
                        : publicKind === "approve"
                          ? "Approve wrapper"
                          : "Shield USDC"}
                    </button>
                    {info?.gas === 0n && (
                      <p role="alert">Your wallet needs Sepolia ETH for gas.</p>
                    )}
                  </details>
                  <div className="step">2. Deposit confidentially</div>
                  <Amount
                    label="Deposit amount"
                    value={amount}
                    set={setAmount}
                    unit="cUSDC"
                  />
                  <div className="note">
                    <LockKeyhole size={18} />
                    <span>
                      Observers see your address, the vault, time and batch
                      total. A recent conversion or a single depositor can
                      reveal the amount.
                    </span>
                  </div>
                  {privateFunds ? (
                    <button
                      className="full"
                      disabled={disabled || !canDeposit}
                      onClick={() => run("Encrypting deposit", enter)}
                    >
                      {!a
                        ? "Enter a valid amount"
                        : a > privateFunds.asset
                          ? "Insufficient cUSDC"
                          : setup.data?.paused || open.data?.[0]?.paused
                            ? "Vault paused"
                            : !open.data?.[0]
                              ? "Checking batch"
                              : "Deposit " + units(a) + " cUSDC"}
                    </button>
                  ) : (
                    <button
                      className="full"
                      disabled={disabled}
                      onClick={() => run("Revealing balances", revealVoid)}
                    >
                      Reveal balances to deposit
                    </button>
                  )}
                  {(balances.error || open.error) && (
                    <p role="alert">
                      Could not load vault data. Check your RPC and refresh.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <div className="note">
                    <Clock size={20} />
                    <span>
                      Batch {batchId ?? "pending"} ·{" "}
                      {current?.state ?? "confirming"}
                      {current && (
                        <>
                          <br />
                          Opened {utc(Number(current.createdAt) * 1000)}
                        </>
                      )}
                      {current?.state === "pending" ? (
                        <>
                          <br />
                          Earliest dispatch{" "}
                          {utc(Number(current.dispatchableAt) * 1000)}
                        </>
                      ) : (
                        ""
                      )}
                    </span>
                  </div>
                  {findEvent(entries, "finalize")?.amount && (
                    <p>
                      Batch total ·{" "}
                      {units(findEvent(entries, "finalize")!.amount!)} USDC
                    </p>
                  )}
                  {current?.state === "finalized" && (
                    <p>Shares per USDC · {units(current.exchangeRate.rate)}</p>
                  )}
                  <p>
                    {stage === "received"
                      ? "Check the auditor’s access before granting it. Export your verified figures before refreshing."
                      : "Settlement is automatic in the normal flow. We check the credit separately from batch finalization."}
                  </p>
                  <div className="row wrap">
                    {batchRef && current && current.state !== "canceled" && (
                      <button
                        disabled={disabled}
                        onClick={() => run("Verifying position", verify)}
                      >
                        <ShieldCheck size={18} />
                        {current.state === "finalized"
                          ? "Verify share credit"
                          : "Verify deposit amount"}
                      </button>
                    )}
                    {batchRef &&
                      current?.actions.includes("claim") &&
                      !entries.some(
                        (e) => e.kind === "claim" && e.batchId === batchId,
                      ) && (
                        <button
                          disabled={disabled}
                          className="quiet"
                          onClick={() =>
                            run("Claiming", async () => {
                              const r = await client.claim(batchRef, owner);
                              await wait("claim", r.txHash);
                            })
                          }
                        >
                          Claim shares
                        </button>
                      )}
                    {batchRef && current?.actions.includes("quit") && (
                      <button
                        disabled={disabled}
                        className="quiet"
                        onClick={() =>
                          run("Returning deposit", async () => {
                            const r = await client.quit(batchRef);
                            await wait("quit", r.txHash);
                          })
                        }
                      >
                        {current.state === "pending"
                          ? "Cancel queued deposit"
                          : "Recover cUSDC"}
                      </button>
                    )}
                  </div>
                </>
              )}
            </article>
          )}
          <Access
            key={String(auditor)}
            {...{
              owner,
              auditor,
              entries,
              record,
              run,
              disabled,
              ready:
                stage === "received" && !!findEvent(entries, "verify")?.amount,
            }}
          />
        </div>
        <aside className="stack">
          <History entries={entries} />
          <article className="card">
            <div className="eyebrow">About this position</div>
            <p>
              USDC enters a public vault in one aggregate transfer. The rate is
              public. Your share balance stays encrypted.
            </p>
            <a
              className="link"
              href={explorer + "/address/" + owner}
              rel="noreferrer"
              target="_blank"
            >
              Inspect my public transactions <ExternalLink size={14} />
            </a>
          </article>
        </aside>
      </div>
    </>
  );
  async function revealVoid() {
    await reveal();
  }
}
function Amount({
  label,
  value,
  set,
  unit,
}: {
  label: string;
  value: string;
  set: (s: string) => void;
  unit: string;
}) {
  return (
    <label>
      {label}
      <div className="amount">
        <input
          inputMode="decimal"
          maxLength={20}
          value={value}
          onChange={(e) => set(e.target.value)}
        />
        <b>{unit}</b>
      </div>
    </label>
  );
}
export function History({ entries }: { entries: Entry[] }) {
  return (
    <section className="card">
      <div className="spread">
        <h2>Activity</h2>
        <span className="mono">{entries.length} events</span>
      </div>
      {!entries.length && (
        <p>Your transactions and access checks will appear here.</p>
      )}
      {[...entries].reverse().map((e) => (
        <div className="item" key={e.kind + (e.hash || e.at)}>
          <div>
            <b>
              {e.status === "pending"
                ? "Submitted"
                : e.status === "reverted"
                  ? "Reverted"
                  : labels[e.kind]}
            </b>
            <small>
              {utc(e.at)} {e.batchId ? "· #" + e.batchId : ""}
            </small>
          </div>
          {e.hash ? (
            <a
              className="link"
              href={txLink(e.hash)}
              target="_blank"
              rel="noreferrer"
            >
              {short(e.hash)} <ExternalLink size={13} />
            </a>
          ) : (
            <span className="mono">Off-chain</span>
          )}
        </div>
      ))}
    </section>
  );
}
