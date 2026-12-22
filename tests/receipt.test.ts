import { describe, expect, it } from "vitest";
import {
  encodeAbiParameters,
  encodeEventTopics,
  parseAbi,
  parseAbiParameters,
  type TransactionReceipt,
} from "viem";
import { decodeReceipt } from "../src/chain";
import { contracts as c } from "../src/network";

const abi = parseAbi([
  "event DelegatedForUserDecryption(address indexed delegator,address indexed delegate,address contractAddress,uint64 counter,uint64 oldExpiry,uint64 newExpiry)",
  "event RevokedDelegationForUserDecryption(address indexed delegator,address indexed delegate,address contractAddress,uint64 counter,uint64 oldExpiry)",
  "event Joined(uint256 indexed batchId,address indexed account,bytes32 amount)",
]);
const owner = "0x1111111111111111111111111111111111111111";
const auditor = "0x2222222222222222222222222222222222222222";
function receipt(address: string, topics: unknown, data: string) {
  return {
    status: "success",
    transactionHash: "0x" + "aa".repeat(32),
    from: owner,
    to: address,
    blockNumber: 13000000n,
    logs: [{ address, topics, data, logIndex: 9 }],
  } as unknown as TransactionReceipt;
}
describe("Receipt decoding", () => {
  it("only accepts the share delegation from the configured ACL", () => {
    const topics = encodeEventTopics({
      abi,
      eventName: "DelegatedForUserDecryption",
      args: { delegator: owner, delegate: auditor },
    });
    const grant = (asset: typeof c.asset | typeof c.share, address: string) =>
      decodeReceipt(
        receipt(
          address,
          topics,
          encodeAbiParameters(
            parseAbiParameters("address,uint64,uint64,uint64"),
            [asset, 1n, 0n, 1800000000n],
          ),
        ),
        owner,
        "grant",
        5,
      );
    expect(grant(c.share, c.acl)).toMatchObject({
      peer: auditor,
      index: 9,
      expiry: 1800000000,
    });
    expect(grant(c.asset, c.acl).peer).toBeUndefined();
    expect(grant(c.share, c.asset).peer).toBeUndefined();
  });
  it("recovers the peer from a revocation after reload", () => {
    const topics = encodeEventTopics({
      abi,
      eventName: "RevokedDelegationForUserDecryption",
      args: { delegator: owner, delegate: auditor },
    });
    const r = receipt(
      c.acl,
      topics,
      encodeAbiParameters(parseAbiParameters("address,uint64,uint64"), [
        c.share,
        2n,
        1800000000n,
      ]),
    );
    expect(decodeReceipt(r, owner, "revoke", 7)).toMatchObject({
      peer: auditor,
      index: 9,
    });
    expect(decodeReceipt(r, auditor, "revoke", 7).peer).toBeUndefined();
  });
  it("requires a matching contract, address and batch on a join", () => {
    const topics = encodeEventTopics({
      abi,
      eventName: "Joined",
      args: { account: owner, batchId: 2n },
    });
    const value = "0x" + "77".repeat(32);
    const r = receipt(c.batcher, topics, value);
    expect(decodeReceipt(r, owner, "join", 9)).toMatchObject({
      batchId: "2",
      handle: value,
      index: 9,
    });
    expect(decodeReceipt(r, auditor, "join", 9).batchId).toBeUndefined();
    expect(decodeReceipt(r, owner, "join", 9, "3").batchId).toBeUndefined();
    expect(
      decodeReceipt(receipt(c.share, topics, value), owner, "join", 9).batchId,
    ).toBeUndefined();
  });
});
