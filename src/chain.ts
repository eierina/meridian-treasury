import {
  createPublicClient,
  http,
  parseAbi,
  parseEventLogs,
  zeroAddress,
  type Address,
  type Hex,
  type TransactionReceipt,
} from "viem";
import { sepolia } from "viem/chains";
import { CHAIN, contracts as c, same } from "./network.ts";
import type { Entry, Kind } from "./ledger";

export const url =
  import.meta.env?.VITE_SEPOLIA_RPC_URL ||
  "https://ethereum-sepolia-rpc.publicnode.com";
export const rpc = createPublicClient({
  chain: sepolia,
  transport: http(url, { retryCount: 1, timeout: 14000 }),
  batch: { multicall: true },
});
export const publicAbi = parseAbi([
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function wrap(address to, uint256 amount) returns (bytes32)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function confidentialBalanceOf(address) view returns (bytes32)",
  "function decimals() view returns (uint8)",
  "function exchangeRateDecimals() view returns (uint8)",
  "function fromToken() view returns (address)",
  "function toToken() view returns (address)",
  "function underlying() view returns (address)",
  "function vault() view returns (address)",
  "function paused() view returns (bool)",
  "function currentBatchId() view returns (uint256)",
  "function batchCreatedAt(uint256 batchId) view returns (uint256)",
  "function batchMinBatchAge(uint256 batchId) view returns (uint256)",
]);
export const eventsAbi = parseAbi([
  "event Joined(uint256 indexed batchId,address indexed account,bytes32 amount)",
  "event BatchDispatched(uint256 indexed batchId)",
  "event BatchFinalized(uint256 indexed batchId,uint64 exchangeRate)",
  "event BatchCanceled(uint256 indexed batchId)",
  "event Claimed(uint256 indexed batchId,address indexed account,bytes32 amount)",
  "event Quit(uint256 indexed batchId,address indexed account,bytes32 amount)",
]);
const extraAbi = parseAbi([
  "event Allowed(address indexed caller,address indexed account,bytes32 handle)",
  "event Wrap(address indexed to,uint256 amount,bytes32 handle)",
  "event UnwrapRequested(address indexed receiver,bytes32 indexed requestId,bytes32 handle)",
  "event UnwrapFinalized(address indexed receiver,bytes32 indexed requestId,bytes32 handle,uint64 amount)",
  "event DelegatedForUserDecryption(address indexed delegator,address indexed delegate,address contractAddress,uint64 counter,uint64 oldExpiry,uint64 newExpiry)",
  "event RevokedDelegationForUserDecryption(address indexed delegator,address indexed delegate,address contractAddress,uint64 counter,uint64 oldExpiry)",
  "event Transfer(address indexed from,address indexed to,uint256 value)",
  "event Approval(address indexed owner,address indexed spender,uint256 value)",
]);
export async function inspect() {
  const [
    id,
    asset,
    share,
    vault,
    usdc,
    underlying,
    paused,
    decimals,
    usdcDecimals,
    assetDecimals,
    rateDecimals,
  ] = await Promise.all([
    rpc.getChainId(),
    rpc.readContract({
      address: c.batcher,
      abi: publicAbi,
      functionName: "fromToken",
    }),
    rpc.readContract({
      address: c.batcher,
      abi: publicAbi,
      functionName: "toToken",
    }),
    rpc.readContract({
      address: c.batcher,
      abi: publicAbi,
      functionName: "vault",
    }),
    rpc.readContract({
      address: c.asset,
      abi: publicAbi,
      functionName: "underlying",
    }),
    rpc.readContract({
      address: c.share,
      abi: publicAbi,
      functionName: "underlying",
    }),
    rpc.readContract({
      address: c.batcher,
      abi: publicAbi,
      functionName: "paused",
    }),
    rpc.readContract({
      address: c.share,
      abi: publicAbi,
      functionName: "decimals",
    }),
    rpc.readContract({
      address: c.usdc,
      abi: publicAbi,
      functionName: "decimals",
    }),
    rpc.readContract({
      address: c.asset,
      abi: publicAbi,
      functionName: "decimals",
    }),
    rpc.readContract({
      address: c.batcher,
      abi: publicAbi,
      functionName: "exchangeRateDecimals",
    }),
  ]);
  if (
    id !== CHAIN ||
    !same(asset, c.asset) ||
    !same(share, c.share) ||
    !same(vault, c.vault) ||
    !same(usdc, c.usdc) ||
    !same(underlying, c.vault) ||
    [decimals, usdcDecimals, assetDecimals, rateDecimals].some((d) => d !== 6)
  )
    throw Error("Sepolia contract check failed. Signing is disabled.");
  return { paused };
}
export async function funds(owner: Address) {
  const [balance, allowance, gas] = await Promise.all([
    rpc.readContract({
      address: c.usdc,
      abi: publicAbi,
      functionName: "balanceOf",
      args: [owner],
    }),
    rpc.readContract({
      address: c.usdc,
      abi: publicAbi,
      functionName: "allowance",
      args: [owner, c.asset],
    }),
    rpc.getBalance({ address: owner }),
  ]);
  return { balance, allowance, gas };
}
// Fetch the schedule set for this exact batch. Future batches may have different ages.
export async function batchWindow(batchId: string) {
  const [created, age] = await Promise.all(
    (["batchCreatedAt", "batchMinBatchAge"] as const).map((functionName) =>
      rpc.readContract({
        address: c.batcher,
        abi: publicAbi,
        functionName,
        args: [BigInt(batchId)],
      }),
    ),
  );
  return {
    openedAt: Number(created) * 1000,
    earliestDispatch: Number(created + age) * 1000,
  };
}
export const handleOf = (owner: Address, token: Address) =>
  rpc.readContract({
    address: token,
    abi: publicAbi,
    functionName: "confidentialBalanceOf",
    args: [owner],
  });
const kinds = {
  Joined: "join",
  BatchDispatched: "dispatch",
  BatchFinalized: "finalize",
  BatchCanceled: "cancel",
  Claimed: "claim",
  Quit: "quit",
} as const;
export function decodeReceipt(
  receipt: TransactionReceipt,
  owner: Address,
  kind: Kind,
  at: number,
  batchId?: string,
): Entry {
  const e: Entry = {
    kind,
    actor: receipt.from,
    hash: receipt.transactionHash,
    target: receipt.to ?? undefined,
    at,
    block: String(receipt.blockNumber),
    status: receipt.status === "success" ? "confirmed" : "reverted",
  };
  if (e.status === "reverted") return e;
  const logs = receipt.logs.filter((l) => same(l.address, c.batcher));
  const batchLog = parseEventLogs({ abi: eventsAbi, logs }).find(
    (l) =>
      kinds[l.eventName] === kind &&
      (!("account" in l.args) || same(l.args.account, owner)) &&
      (!batchId || String(l.args.batchId) === batchId),
  );
  const extra = parseEventLogs({ abi: extraAbi, logs: receipt.logs });
  if (batchLog) {
    e.index = batchLog.logIndex;
    e.batchId = String(batchLog.args.batchId);
    if ("amount" in batchLog.args) {
      e.handle = batchLog.args.amount;
    }
    if ("exchangeRate" in batchLog.args)
      e.rate = String(batchLog.args.exchangeRate);
  }
  for (const log of extra) {
    if (same(log.address, c.asset)) {
      if (
        kind === "wrap" &&
        log.eventName === "Wrap" &&
        same(log.args.to, owner)
      )
        e.handle = log.args.handle;
      if (
        ((kind === "dispatch" && log.eventName === "UnwrapRequested") ||
          (kind === "finalize" && log.eventName === "UnwrapFinalized")) &&
        same(log.args.receiver, c.batcher)
      )
        e.handle = log.args.handle;
    }
    if (
      !same(log.address, c.acl) ||
      !("delegator" in log.args) ||
      !same(log.args.delegator, owner) ||
      !same(log.args.contractAddress, c.share)
    )
      continue;
    if (kind === "grant" && log.eventName === "DelegatedForUserDecryption")
      e.expiry = Number(log.args.newExpiry);
    else if (
      kind !== "revoke" ||
      log.eventName !== "RevokedDelegationForUserDecryption"
    )
      continue;
    e.index = log.logIndex;
    e.peer = log.args.delegate;
  }
  if (e.handle)
    e.grants = extra.flatMap((l) =>
      l.eventName === "Allowed" &&
      same(l.address, c.acl) &&
      same(l.args.handle, e.handle)
        ? [l.args.account]
        : [],
    );
  const transfer = extra.find(
    (l) =>
      same(l.address, c.usdc) &&
      (l.eventName === "Approval"
        ? kind === "approve" &&
          same(l.args.owner, owner) &&
          same(l.args.spender, c.asset)
        : l.eventName === "Transfer" &&
          ((kind === "wrap" &&
            same(l.args.from, owner) &&
            same(l.args.to, c.asset)) ||
            (kind === "mint" &&
              same(l.args.to, owner) &&
              same(l.args.from, zeroAddress)) ||
            (kind === "finalize" &&
              same(l.args.from, c.asset) &&
              same(l.args.to, c.batcher)))),
  );
  if (transfer && "value" in transfer.args) {
    e.amount = String(transfer.args.value);
    e.index ??= transfer.logIndex;
  }
  return e;
}
export async function confirm(
  owner: Address,
  kind: Kind,
  hash: Hex,
  batchId?: string,
) {
  const receipt = await rpc.waitForTransactionReceipt({ hash, timeout: 90000 });
  const block = await rpc.getBlock({ blockNumber: receipt.blockNumber });
  return decodeReceipt(
    receipt,
    owner,
    kind,
    Number(block.timestamp) * 1000,
    batchId,
  );
}
export async function follow(join: Entry, owner: Address, known: Entry[]) {
  if (!join.batchId || !join.block) return [];
  const complete = (kind: Kind) =>
    known.some(
      (e) =>
        e.batchId === join.batchId &&
        e.status === "confirmed" &&
        e.kind === kind,
    );
  if (
    complete("quit") ||
    (complete("claim") && complete("finalize") && complete("dispatch"))
  )
    return [];
  const end = await rpc.getBlockNumber();
  const steps: Entry[] = [];
  for (let start = BigInt(join.block); start <= end; start += 1000n) {
    const logs = await rpc.getLogs({
      address: c.batcher,
      events: eventsAbi,
      fromBlock: start,
      toBlock: start + 999n > end ? end : start + 999n,
      strict: true,
    });
    for (const log of logs) {
      const kind = kinds[log.eventName];
      if (
        String(log.args.batchId) !== join.batchId ||
        kind === "join" ||
        ("account" in log.args && !same(log.args.account, owner))
      )
        continue;
      if (
        known.some(
          (e) =>
            e.hash === log.transactionHash &&
            e.kind === kind &&
            e.status === "confirmed",
        )
      )
        continue;
      steps.push(await confirm(owner, kind, log.transactionHash, join.batchId));
    }
    if (steps.some((e) => e.kind === "claim" || e.kind === "quit")) break;
  }
  return steps;
}
