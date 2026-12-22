import { useState, useEffect, useRef, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  EyeOff,
  History as HistoryIcon,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  Wallet,
  Zap,
} from "lucide-react";
import { Scene, assets, type Diagram } from "./art";
import {
  Account,
  ActionTitle,
  Dialog,
  Heading,
  Request,
  Scope,
  Steps,
  Timeline,
} from "./Workspace";
import {
  fundingCopy,
  deliveryTime,
  fundingStep,
  nextStep,
  position,
  resumeAccess,
  type FundingChoice,
} from "./guidance";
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
  findEvent,
  emptyRun,
  writeDownload,
} from "./ledger";
import { Access } from "./Access";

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
    return "The wallet declined the request. Confirm the selected account and retry when ready.";
  if (err.code === "SIGNING_FAILED")
    return [
      "The wallet could not sign. Unlock the wallet, check the selected account and Ethereum Sepolia for this site, then try this step again.",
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
  const cache = useQueryClient();
  const client = useVaultClient();
  const deposit = useDeposit();
  const wallet = useWriteContract();
  const [amount, setAmount] = useState("350");
  const [shield, setShield] = useState(() => {
    const entry = entries
      .filter(
        (e) =>
          e.status === "confirmed" &&
          (e.kind === "mint" || e.kind === "approve"),
      )
      .at(-1);
    return entry?.amount ? units(entry.amount).replaceAll(",", "") : "1000";
  });
  const [mode, setMode] = useState<FundingChoice>("auto");
  const [manage, setManage] = useState(
    () => !auditor && resumeAccess(entries, Date.now()),
  );
  const [mask, setMask] = useState(false);
  const [ownerRead, setOwnerRead] = useState<bigint>();
  const [privateFunds, setPrivate] = useState<{
    asset: bigint;
    share: bigint;
  }>();
  const [busy, setBusy] = useState("");
  const lock = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [details, setDetails] = useState(false);
  // Session is keyed by wallet. A role switch alone keeps the same signer.
  const previousRole = useRef(auditor);
  const [roleChanged, setRoleChanged] = useState(false);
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
  const pos = position(entries);
  const { join, batchId, stage, needsRecheck } = pos;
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
  const isOpen = pos.open;
  const canDeposit =
    !mask &&
    privateFunds &&
    a > 0n &&
    privateFunds.asset >= a &&
    isOpen &&
    open.data?.[0] &&
    !open.data[0].paused &&
    !setup.data?.paused;
  const refresh = async () => {
    setError("");
    await Promise.all([
      setup.refetch(),
      ...(!auditor ? [balances.refetch(), open.refetch()] : []),
      ...(auditor || manage
        ? [cache.invalidateQueries({ queryKey: ["acl", owner] })]
        : []),
      ...(batchRef && !auditor ? [batch.refetch()] : []),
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
      if (batchRef && !auditor) void batch.refetch();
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
    if (previousRole.current !== auditor) {
      previousRole.current = auditor;
      setRoleChanged(true);
    }
    setPrivate(undefined);
    setMode("auto");
    setManage(!auditor && resumeAccess(entries, Date.now()));
    setDetails(false);
    setOwnerRead(undefined);
    setError("");
    setNotice("");
  }, [auditor]);
  async function reveal() {
    setBusy("Reading your cUSDC balance");
    const asset = await sdk.createToken(c.asset).balanceOf(owner);
    setBusy("Reading your vault shares");
    const share = await sdk.createToken(c.share).balanceOf(owner);
    const handle = await handleOf(owner, c.share);
    setMask(false);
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
    setOwnerRead(share);
    setMask(false);
    record({
      kind: "recheck",
      actor: owner,
      at: Date.now(),
      handle,
      amount: String(share),
      batchId,
    });
    setManage(false);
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
    if (kind === "wrap") {
      setPrivate(undefined);
      setMode("auto");
    }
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
    setBusy("Checking your encrypted deposit");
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
    setBusy("Comparing the opening share balance");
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
  const page = nextStep(pos, mode, !!privateFunds);
  const funding = fundingStep(info, s);
  const copy = fundingCopy[funding];
  const noGas = info?.gas === 0n;
  const accessOpen = auditor || manage;
  const checking = setup.isPending || (!auditor && balances.isPending);
  const batchDone = pos.delivered;
  const completed = pos.ownerChecked && stage === "received";
  const ownerVisible = !mask && ownerRead !== undefined;
  const unblock = !auditor && !manage && stage === "received" && needsRecheck;
  const stageNumber =
    needsRecheck || completed
      ? 6
      : { prepare: 1, read: 2, deposit: 3, settle: 4, verify: 5, verified: 6 }[
          page
        ];
  const selected = pos.events;
  const claimable = !pos.claim && current?.actions.includes("claim");

  const activeError =
    error ||
    (!auditor && syncErr) ||
    (sent
      ? "Deposit submitted. The receipt is missing its batch ID. Do not send it again."
      : setup.error
        ? explain(setup.error)
        : !auditor &&
            (balances.isError ||
              (open.isError && isOpen) ||
              (batch.isError && batchRef))
          ? "Could not load vault data. Refresh to try again."
          : "");
  const waiting = pending[0];
  const changeMode = (choice: FundingChoice) => {
    setPrivate(undefined);
    setError("");
    setNotice("");
    setMode(choice);
  };
  function accessPanel(show: boolean) {
    setError("");
    setNotice("");
    setManage(show);
  }
  const status = (
    <>
      {roleChanged && (
        <div className="role-notice" role="status">
          <Wallet size={16} />
          <div>
            <strong>Same wallet · {short(owner)}</strong>
            <span>To use another account, switch it in your wallet.</span>
          </div>
          <button
            type="button"
            className="quiet"
            aria-label="Dismiss wallet reminder"
            onClick={() => setRoleChanged(false)}
          >
            OK
          </button>
        </div>
      )}
      {activeError && (
        <div role="alert" className="alert warn">
          {activeError}
        </div>
      )}
      {(busy || waiting) && (
        <div className="alert waiting" role="status">
          <LoaderCircle className="spin" size={17} />
          <div>
            {waiting ? "Transaction submitted" : busy}
            <small>
              {waiting
                ? "Waiting for a receipt. Do not send again."
                : busy.startsWith("Checking ") && auditor
                  ? "Checking permissions. No signature needed."
                  : "Watch your wallet for a request. Wait for this step to finish."}
            </small>
          </div>
        </div>
      )}
      {!busy && !waiting && !activeError && notice && (
        <div role="status" className="alert success">
          <Check size={16} />
          {notice}
        </div>
      )}
    </>
  );
  const confirmed =
    ownerRead !== undefined ? String(ownerRead) : pos.credit?.amount;
  const paid = join?.amount;
  const shown = !mask && privateFunds;
  const unitsOrDash = (value: bigint) => (value > 0n ? units(value) : "—");
  const fundingAmount = unitsOrDash(s) + " USDC";
  const hiddenBalance = (
    <span
      className="hidden-balance"
      title="Private balance hidden. Read it again to see the amount."
    >
      <LockKeyhole size={13} /> Hidden
    </span>
  );
  const showCash = shown ? units(shown.asset) : hiddenBalance;
  const showShares = shown
    ? units(shown.share)
    : ownerRead !== undefined && !mask
      ? units(ownerRead)
      : hiddenBalance;
  const planning =
    page === "prepare" && (funding === "approve" || funding === "wrap");
  const allocation = planning
    ? s
    : page === "deposit" && shown
      ? shown.asset
      : undefined;
  const diagram: Diagram =
    page === "prepare"
      ? {
          caption: copy.caption,
          status: "Public",
          from: [
            "cash",
            funding === "mint" ? "Mint amount" : "Public USDC",
            funding === "mint"
              ? fundingAmount
              : info
                ? units(info.balance) + " USDC"
                : "Checking…",
          ],
          to: [
            copy.asset,
            funding === "approve"
              ? "Approval limit"
              : funding === "wrap"
                ? "You receive"
                : "Destination",
            funding === "approve"
              ? fundingAmount
              : funding === "wrap"
                ? unitsOrDash(s) + " cUSDC"
                : "Your wallet",
          ],
        }
      : page === "read"
        ? {
            caption: "Private balance check",
            status: "Read only",
            from: ["encrypted", "cUSDC & shares", "Encrypted"],
            to: ["permit", "Your wallet", "Read access"],
          }
        : page === "deposit"
          ? {
              caption: "Private deposit",
              status: "Encrypted",
              from: ["encrypted", "Deposit amount", unitsOrDash(a) + " cUSDC"],
              to: ["vault", "Destination", "USDC vault"],
            }
          : page === "settle"
            ? {
                caption: "Deposit progress",
                status: batchId ? "Batch #" + batchId : "Submitted",
                from: [
                  "batch",
                  "Your deposit",
                  paid && !mask ? units(paid) + " cUSDC" : "Encrypted",
                ],
                to: [
                  pos.settled ? "shares" : "vault",
                  pos.settled ? "Vault shares" : "USDC vault",
                  stage === "canceled"
                    ? "Canceled"
                    : stage === "queued"
                      ? "In queue"
                      : stage === "submitted"
                        ? "Submitting"
                        : pos.settled
                          ? "Awaiting delivery"
                          : "Processing",
                ],
              }
            : {
                caption:
                  pos.verified || completed
                    ? "Private verification"
                    : "Share delivery",
                status: completed
                  ? "Owner checked"
                  : pos.verified
                    ? "Verified"
                    : "Delivered",
                from: [
                  "vault",
                  "Your deposit",
                  paid && !mask ? units(paid) + " cUSDC" : "Encrypted",
                ],
                to: [
                  "shares",
                  "Vault balance",
                  confirmed && !mask
                    ? units(confirmed) + " shares"
                    : "Encrypted",
                ],
              };
  const submitDisabled = disabled || balances.isError || !!noGas || !info;
  const showDepositError = !a
    ? "Enter an amount with up to 6 decimals."
    : privateFunds && a > privateFunds.asset
      ? "Insufficient cUSDC. Lower the amount or shield more USDC."
      : setup.data?.paused || open.data?.[0]?.paused
        ? "Deposits are paused."
        : !open.data?.[0]
          ? "Waiting for an open deposit batch."
          : "";
  const requestRead = (
    <Request
      owner={owner}
      secondary={!isOpen}
      title="Reveal balances"
      scope="cUSDC and vault shares"
      multi
      disabled={disabled}
      explanation="Read your own balances privately. The amounts stay in this session unless you export them. A deposit requires a separate transaction."
      onConfirm={() =>
        run("Revealing balances", async () => {
          await reveal();
        })
      }
    />
  );
  const verification = (
    <Request
      owner={owner}
      label={completed && manage ? "Verify for a new grant" : undefined}
      title={batchDone ? "Verify share credit" : "Verify deposit amount"}
      multi
      scope={
        batchDone ? "Deposit, cash and shares" : "Deposit and queued position"
      }
      disabled={
        disabled || !batchRef || !join?.handle || !current || batch.isError
      }
      explanation={
        batchDone
          ? "Check the deposit and compare your share balances before and after settlement."
          : "Read the amount recorded for your deposit. This will not speed up settlement."
      }
      onConfirm={() => run("Verifying position", verify)}
    />
  );
  const recheck = (
    <Request
      owner={owner}
      title="Check owner access"
      disabled={disabled}
      scope="Vault shares (cbbqUSDC)"
      explanation="Reset saved read permissions and read only your shares. Your cash balance will be hidden."
      onConfirm={() => run("Confirming owner access", checkOwner)}
    />
  );
  const primary = () => {
    if (page === "prepare")
      return (
        <>
          <ActionTitle label="Prepare funds" title={copy.title}>
            {copy.text}
          </ActionTitle>
          <Amount
            label={funding === "mint" ? "Amount to mint" : "Amount to shield"}
            value={shield}
            set={setShield}
            unit="USDC"
            disabled={!!busy || !!waiting}
          />
          {!s ? (
            <small className="warn">
              Enter a positive amount with up to 6 decimals.
            </small>
          ) : noGas ? (
            <small className="warn">
              This wallet needs Sepolia ETH for gas.
            </small>
          ) : (
            <small className="hint">
              <Zap size={14} />
              Public transaction · Sepolia gas
            </small>
          )}
          {funding === "checking" ? (
            <button className="accent full" disabled>
              Checking wallet…
            </button>
          ) : (
            <Request
              owner={owner}
              title={
                funding === "mint"
                  ? "Mint " + fundingAmount
                  : funding === "approve"
                    ? "Approve " + fundingAmount
                    : "Shield " + fundingAmount
              }
              scope={
                funding === "mint"
                  ? "Test USDC to your wallet"
                  : funding === "approve"
                    ? "USDC wrapper · " + short(c.asset)
                    : "USDC to confidential USDC"
              }
              target={funding === "wrap" ? c.asset : c.usdc}
              explanation={
                funding === "mint"
                  ? "Create test USDC on Ethereum Sepolia. The amount and your address are public."
                  : funding === "approve"
                    ? "Allow the wrapper to use this amount of USDC. Conversion requires a separate transaction."
                    : "Convert this amount into cUSDC in your own wallet. Anyone can see the amount converted."
              }
              disabled={submitDisabled || !s}
              onConfirm={() => run(copy.title, () => publicStep(funding))}
            />
          )}
          <button
            className="minor-link"
            disabled={!!busy || !!waiting}
            onClick={() => changeMode("existing")}
          >
            I already have cUSDC <ArrowRight size={14} />
          </button>
        </>
      );
    if (page === "read")
      return (
        <>
          <ActionTitle label="Private read" title="Check your balance">
            Read cash and shares. You approve the deposit separately.
          </ActionTitle>
          <div className="facts">
            <div>
              <LockKeyhole size={16} />
              Read-only signatures · No gas
            </div>
          </div>
          {requestRead}
          <button
            className="minor-link"
            disabled={!!busy || !!waiting}
            onClick={() => changeMode("prepare")}
          >
            Shield more USDC
          </button>
        </>
      );
    if (page === "deposit")
      return (
        <>
          <ActionTitle label="Confidential deposit" title="Queue a deposit">
            A single deposit reveals its size in the public total.
          </ActionTitle>
          <Amount
            label="Deposit amount"
            value={amount}
            set={setAmount}
            unit="cUSDC"
            disabled={!!busy || !!waiting}
            max={privateFunds?.asset}
          />
          {showDepositError ? (
            <small className="warn">{showDepositError}</small>
          ) : (
            <small className="hint">
              After deposit · {units(privateFunds!.asset - a)} cUSDC available
            </small>
          )}
          <Request
            owner={owner}
            title={"Deposit " + unitsOrDash(a) + " cUSDC"}
            disabled={submitDisabled || !canDeposit || open.isError}
            target={c.asset}
            scope="Steakhouse USDC · Deposit batch"
            explanation="Queue the encrypted amount for the next available batch. Your address, the vault, timing and batch total are public. A recent conversion or a single deposit can reveal its size."
            onConfirm={() => run("Encrypting deposit", enter)}
          />
          {noGas && (
            <small className="warn">
              Add Sepolia ETH for gas before depositing.
            </small>
          )}
          <button
            className="minor-link"
            disabled={!!busy || !!waiting}
            onClick={() => changeMode("prepare")}
          >
            Shield more USDC
          </button>
        </>
      );
    if (page === "settle") {
      const cancel = stage === "canceled" || current?.state === "canceled";
      const inQueue = stage === "queued" && current?.state !== "finalized";
      const close = stage === "processing" && !pos.settled;
      return (
        <>
          <ActionTitle
            label={
              cancel
                ? "Batch canceled"
                : claimable
                  ? "Delivery available"
                  : "Automatic settlement"
            }
            title={
              cancel
                ? "Recover your deposit"
                : stage === "submitted"
                  ? "Waiting for receipt"
                  : claimable
                    ? "Shares ready to claim"
                    : inQueue
                      ? "Deposit queued"
                      : close
                        ? "Batch processing"
                        : "Waiting for shares"
            }
          >
            {cancel
              ? "The vault did not accept this batch. Return your cUSDC to your wallet."
              : stage === "submitted"
                ? "Keep this page open while we locate the deposit. Do not submit a second transaction."
                : claimable
                  ? "Delivery is normally automatic. You can also claim the shares yourself for gas."
                  : "Keepers deliver shares automatically. No signature needed."}
          </ActionTitle>
          {pos.settled?.amount && (
            <div className="mini-line">
              Public batch total <b>{units(pos.settled.amount)} USDC</b>
            </div>
          )}
          {current?.state === "finalized" && (
            <div className="mini-line">
              Shares per USDC <b>{units(current.exchangeRate.rate)}</b>
            </div>
          )}
          {claimable && batchRef && (
            <Request
              owner={owner}
              target={c.batcher}
              title="Claim shares"
              scope={"Batch #" + batchId}
              disabled={submitDisabled}
              explanation="Deliver the settled shares to the treasury. You will still need to verify the amount privately."
              onConfirm={() =>
                run("Claiming shares", async () => {
                  const r = await client.claim(batchRef, owner);
                  await wait("claim", r.txHash);
                })
              }
            />
          )}
          {!cancel && stage !== "submitted" && (
            <small className="hint">
              <Clock size={15} />
              You can return with this wallet in the same browser.
            </small>
          )}
          {!cancel &&
            !claimable &&
            stage !== "submitted" &&
            !pos.settled &&
            !pos.claim &&
            current?.state !== "finalized" &&
            verification}
          {batchRef && current?.actions.includes("quit") && (
            <Request
              owner={owner}
              target={c.batcher}
              title={cancel ? "Recover cUSDC" : "Cancel queued deposit"}
              disabled={submitDisabled}
              secondary={!cancel}
              scope={"Batch #" + batchId}
              explanation="Remove your position from this batch and return the funds to your wallet as cUSDC."
              onConfirm={() =>
                run("Returning deposit", async () => {
                  const r = await client.quit(batchRef);
                  await wait("quit", r.txHash);
                })
              }
            />
          )}
          {noGas && (claimable || cancel) && (
            <small className="warn">
              Wallet transactions require Sepolia ETH for gas.
            </small>
          )}
        </>
      );
    }
    if (unblock)
      return (
        <>
          <ActionTitle label="After revocation" title="Confirm your access">
            Check that your own wallet can still read the shares.
          </ActionTitle>
          {recheck}
          <button
            className="minor-link"
            disabled={!!busy}
            onClick={() => accessPanel(true)}
          >
            Manage auditor access
          </button>
        </>
      );
    if (completed)
      return (
        <>
          <ActionTitle label="After revocation" title="Owner access confirmed">
            {ownerVisible && !shown
              ? "You read your shares after revocation. Cash stays hidden."
              : "Your wallet could still read shares after revocation."}
          </ActionTitle>
          {ownerVisible && (
            <button
              className="accent full"
              disabled={!!busy || !!waiting}
              onClick={() => setDetails(true)}
            >
              Export this session <ArrowDownToLine size={16} />
            </button>
          )}
          <button
            className={ownerVisible ? "minor-link" : "accent full"}
            disabled={disabled}
            onClick={() => accessPanel(true)}
          >
            Manage auditor access <ArrowRight size={16} />
          </button>
        </>
      );
    if (page === "verify")
      return (
        <>
          <ActionTitle
            label={pos.missing ? "Resume session" : "Delivered on-chain"}
            title={
              pos.missing
                ? "Verify again to grant access"
                : "Verify your shares"
            }
          >
            {pos.missing
              ? "Deposit saved. Read hidden amounts again to grant access."
              : "Delivery confirmed. Check how many shares arrived."}
          </ActionTitle>
          <div className="facts">
            <div>
              <LockKeyhole size={16} />
              Private read · No gas
            </div>
            <div>
              <ShieldCheck size={16} />
              Several signatures may be needed
            </div>
          </div>
          {verification}
        </>
      );
    return (
      <>
        <ActionTitle label="Deposit verified" title="Shares received">
          Grant read-only access to vault shares (cbbqUSDC).
        </ActionTitle>
        <button
          className="accent full"
          disabled={disabled}
          onClick={() => accessPanel(true)}
        >
          Manage auditor access <ArrowRight size={16} />
        </button>
        <button
          className="minor-link"
          disabled={!!busy || !!waiting}
          onClick={() => setDetails(true)}
        >
          <ArrowDownToLine size={14} /> Export this session
        </button>
      </>
    );
  };
  return (
    <>
      <Heading
        auditor={auditor}
        cash={!auditor && shown ? shown.asset : undefined}
        delivery={!auditor ? deliveryTime(join?.at, pos.claim?.at) : undefined}
      >
        <div className="tools row">
          {!auditor && (
            <button
              className="outline small"
              disabled={!!busy || !!waiting}
              onClick={() => accessPanel(!manage)}
            >
              <ShieldCheck size={16} />
              {manage ? "My deposit" : "Auditor access"}
            </button>
          )}
          <button
            className="square"
            title="Refresh"
            aria-label="Refresh"
            disabled={!!busy || checking}
            onClick={() => void refresh()}
          >
            <RefreshCw size={16} className={checking ? "spin" : ""} />
          </button>
          <button
            className="outline small"
            disabled={!entries.length || !!busy || !!waiting}
            onClick={() => setDetails(true)}
          >
            <ArrowDownToLine size={15} />
            Export
          </button>
        </div>
      </Heading>
      {!auditor && (
        <Steps
          step={stageNumber}
          complete={completed && !manage}
          skipped={!pos.prepared}
        />
      )}
      {!auditor && (
        <section className="balances" aria-label="Treasury balances">
          <div>
            <img src={assets.cash} alt="" />
            <span>
              Public USDC<strong>{info ? units(info.balance) : "—"}</strong>
            </span>
          </div>
          <div>
            <img src={assets.encrypted} alt="" />
            <span>
              Available cUSDC<strong>{showCash}</strong>
            </span>
          </div>
          <div>
            <img src={assets.shares} alt="" />
            <span>
              Vault shares<strong>{showShares}</strong>
            </span>
          </div>
          <div className="balance-tools">
            <span className="gas">
              {info
                ? Number(formatEther(info.gas)).toFixed(5) + " ETH for gas"
                : "Checking Sepolia"}
            </span>
            {shown || ((confirmed || paid) && !mask) ? (
              <button
                disabled={!!busy}
                className="quiet small"
                onClick={() => {
                  setPrivate(undefined);
                  setOwnerRead(undefined);
                  setMask(true);
                  setNotice("");
                  setMode("existing");
                }}
              >
                <EyeOff size={15} />
                {ownerVisible && !shown ? "Hide shares" : "Hide balances"}
              </button>
            ) : !isOpen &&
              !manage &&
              !unblock &&
              (page !== "verify" || completed) ? (
              <div className="balance-read">{requestRead}</div>
            ) : null}
          </div>
        </section>
      )}
      {accessOpen ? (
        <Access
          key={String(auditor)}
          {...{ owner, auditor, entries, record, run, disabled }}
          onExport={() => setDetails(true)}
          ready={pos.verified}
          hasGas={!noGas && !!info && !balances.isError}
          status={status}
          back={() => accessPanel(false)}
          clearMessage={() => {
            setNotice("");
            setError("");
          }}
          needsRecheck={needsRecheck}
          recheck={recheck}
          verifyForGrant={completed && !pos.verified ? verification : undefined}
          resume={pos.missing}
        />
      ) : (
        <div className="workspace-grid">
          <Scene {...diagram}>
            {!isOpen && batchId ? (
              <Timeline
                entries={selected}
                earliest={
                  current && current.state === "pending"
                    ? Number(current.dispatchableAt) * 1000
                    : join?.earliestDispatch
                }
              />
            ) : allocation !== undefined && a > 0n && allocation >= a ? (
              <Allocation total={allocation} deposit={a} planning={planning} />
            ) : (
              <Scope>
                {page === "prepare"
                  ? funding === "mint"
                    ? "USDC arrives in your wallet"
                    : "Choose how much USDC to shield"
                  : page === "read"
                    ? "A private read leaves no public receipt"
                    : page === "deposit"
                      ? "The vault receives a public batch total"
                      : "Your wallet controls who can read your shares"}
              </Scope>
            )}
          </Scene>
          <section className="panel action-panel" aria-label="Next action">
            {status}
            {primary()}
          </section>
        </div>
      )}
      <div className="journal-row">
        <details className="journal">
          <summary>
            <HistoryIcon size={17} /> Activity{" "}
            <span className="count">{entries.length}</span>{" "}
            <ChevronDown size={16} />
          </summary>
          <History entries={entries} />
        </details>
        <div className="account-foot">
          <Account address={owner} />
          <a
            href={explorer + "/address/" + owner}
            title="Open account on Blockscout"
            aria-label="Open account on Blockscout"
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink size={14} />
          </a>
        </div>
      </div>
      {details && (
        <Dialog title="Export this session" close={() => setDetails(false)}>
          <div className="kicker">
            {entries.length} events · {short(owner)}
          </div>
          <p>
            {entries.some(
              (e) =>
                e.amount !== undefined &&
                ["join", "verify", "recheck", "read", "reveal"].includes(
                  e.kind,
                ),
            )
              ? "This export includes private amounts in plain text."
              : "This export contains activity without private amounts."}{" "}
            Keep the JSON private.
          </p>
          <p>
            Refreshing or switching accounts clears revealed amounts from this
            session. The public receipts remain in this browser.
          </p>
          <button
            className="accent full"
            disabled={!!busy || !!waiting}
            onClick={() => {
              writeDownload({ ...emptyRun(owner), events: entries });
              setDetails(false);
            }}
          >
            Download JSON <ArrowDownToLine size={16} />
          </button>
        </Dialog>
      )}
    </>
  );
}

function Allocation({
  total,
  deposit,
  planning,
}: {
  total: bigint;
  deposit: bigint;
  planning: boolean;
}) {
  return (
    <div className="allocation">
      <div>
        {planning
          ? "Example split · Choose your deposit later"
          : "After deposit"}
      </div>
      <div className="split-bar" aria-hidden="true">
        <i style={{ width: Number((deposit * 10000n) / total) / 100 + "%" }} />
      </div>
      <div className="split-values">
        <span>
          Vault <b>{units(deposit)} cUSDC</b>
        </span>
        <span>
          Wallet <b>{units(total - deposit)} cUSDC</b>
        </span>
      </div>
    </div>
  );
}

function Amount({
  label,
  value,
  set,
  unit,
  max,
  disabled,
}: {
  label: string;
  value: string;
  set: (s: string) => void;
  unit: string;
  max?: bigint;
  disabled: boolean;
}) {
  return (
    <div className="amount-field">
      <label htmlFor="funds">{label}</label>
      <div className="amount">
        <input
          id="funds"
          inputMode="decimal"
          maxLength={20}
          autoComplete="off"
          disabled={disabled}
          value={value}
          onChange={(e) => set(e.target.value.replace(",", "."))}
        />
        {max !== undefined && max > 0n && (
          <button
            className="max"
            type="button"
            disabled={disabled}
            onClick={() => set(units(max).replaceAll(",", ""))}
          >
            Max
          </button>
        )}
        <img src={unit === "USDC" ? assets.cash : assets.encrypted} alt="" />
        <b>{unit}</b>
      </div>
    </div>
  );
}
export function History({ entries }: { entries: Entry[] }) {
  return (
    <section className="card">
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
