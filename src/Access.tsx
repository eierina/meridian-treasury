import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useZamaSDK } from "@zama-fhe/react-sdk";
import { WILDCARD_CONTRACT } from "@zama-fhe/sdk";
import {
  isAddress,
  zeroAddress,
  zeroHash,
  getAddress,
  type Address,
} from "viem";
import { ShieldCheck } from "lucide-react";
import { confirm, handleOf } from "./chain";
import { contracts as c, same, units, utc } from "./network";
import type { Entry } from "./ledger";
import type { Operation } from "./Desk";
type Props = {
  owner: Address;
  auditor: boolean;
  entries: Entry[];
  record: (entry: Entry) => void;
  run: Operation;
  disabled: boolean;
  ready: boolean;
};

export function Access(props: Props) {
  const { owner, entries, auditor, disabled, ready } = props;
  const [address, setAddress] = useState(
    () =>
      entries
        .filter(
          (e) => e.peer && (auditor ? e.kind === "read" : e.kind === "grant"),
        )
        .at(-1)?.peer ?? ("" as string),
  );
  const peer =
    isAddress(address) &&
    ![owner, zeroAddress, WILDCARD_CONTRACT, c.share].some((a) =>
      same(a, address),
    )
      ? getAddress(address)
      : null;
  return (
    <article className="card">
      <div className="spread">
        <h2>{auditor ? "Inspect shares" : "Auditor access"}</h2>
        <ShieldCheck size={23} />
      </div>
      <p>
        {auditor
          ? "Enter the treasury address. Your own signature requests access to its encrypted shares."
          : "Share the right to decrypt authorized values of this share token for 24 hours. This may include past activity. The auditor cannot spend funds."}
      </p>
      <label>
        {auditor ? "Treasury address" : "Auditor address"}
        <input
          value={address}
          disabled={disabled}
          onChange={(e) => setAddress(e.target.value.trim())}
          placeholder="0x…"
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      {!auditor && !ready && (
        <small>Verify your share credit before granting access.</small>
      )}
      {address && !peer && (
        <small role="alert">Use a different, valid test wallet address.</small>
      )}
      {peer && <Permission key={peer + auditor} {...props} peer={peer} />}
    </article>
  );
}
function Permission({
  owner,
  peer,
  record,
  auditor,
  disabled,
  run,
  ready,
}: Props & { peer: Address }) {
  const sdk = useZamaSDK();
  const [review, setReview] = useState(false);
  const [result, setResult] = useState<{ value: bigint; expiry: bigint }>();
  const [check, setCheck] = useState("");
  const pair = {
    delegatorAddress: auditor ? peer : owner,
    delegateAddress: auditor ? owner : peer,
  };
  async function status() {
    const [shares, asset, all] = await Promise.all(
      [c.share, c.asset, WILDCARD_CONTRACT].map((contractAddress) =>
        sdk.delegations.getStatus({ ...pair, contractAddress }),
      ),
    );
    return { shares, asset, all };
  }
  const access = useQuery({
    queryFn: status,
    queryKey: ["acl", owner, peer, auditor],
    refetchInterval: 10000,
    staleTime: 0,
    retry: 1,
  });
  const active = access.data?.shares.isActive && !access.isError;
  const expiry = access.data?.shares.expiryTimestamp;
  useEffect(() => {
    setCheck("");
  }, [active]);
  useEffect(() => {
    if (!active || !expiry || result?.expiry !== expiry) {
      setResult(undefined);
      return;
    }
    const left = Number(expiry) * 1000 - Date.now();
    const id = window.setTimeout(
      () => setResult(undefined),
      Math.min(2147483647, Math.max(0, left)),
    );
    return () => clearTimeout(id);
  }, [active, expiry, result]);
  async function change(grant: boolean) {
    const before = await status();
    if (grant && (before.all.isActive || before.asset.isActive))
      throw Error("Use an auditor without existing global or cUSDC access.");
    if (before.shares.isActive === grant)
      throw Error("Permissions changed. Refresh before continuing.");
    const target = { contractAddress: c.share, delegateAddress: peer };
    const expires = Math.floor(Date.now() / 1000) + 86400;
    const tx = grant
      ? await sdk.delegations.delegateDecryption({
          ...target,
          expirationDate: new Date(expires * 1000),
        })
      : await sdk.delegations.revokeDelegation(target);
    const entry = await confirm(owner, grant ? "grant" : "revoke", tx.txHash);
    record(entry);
    if (
      entry.status !== "confirmed" ||
      !same(peer, entry.peer) ||
      (grant && entry.expiry !== expires)
    )
      throw Error(
        "Permission could not be confirmed from the ACL receipt. Check the transaction.",
      );
    setReview(false);
    await access.refetch();
  }
  async function read() {
    setResult(undefined);
    setCheck("");
    const s = await status();
    const at = Date.now();
    if (s.all.isActive)
      throw Error(
        "A global permission is already active. Use an isolated test account.",
      );
    const handle = await handleOf(peer, c.share);
    if (!s.shares.isActive) {
      record({
        kind: "denied",
        outcome: "inactive",
        at,
        actor: owner,
        peer,
        handle,
      });
      setCheck(
        "No active grant. The ACL check stopped the request before decryption.",
      );
      return;
    }
    if (handle === zeroHash)
      throw Error("No share balance has been initialized for this treasury.");
    const value = await sdk
      .createToken(c.share)
      .decryptBalanceAs({ delegatorAddress: peer });
    const now = await status();
    if (
      now.all.isActive ||
      !now.shares.isActive ||
      now.shares.expiryTimestamp !== s.shares.expiryTimestamp ||
      !same(handle, await handleOf(peer, c.share))
    )
      throw Error("Permission or balance changed. Check again.");
    record({
      kind: "read",
      actor: owner,
      peer,
      at: Date.now(),
      outcome: "active",
      handle,
      amount: String(value),
      expiry: Number(s.shares.expiryTimestamp),
    });
    setResult({ value, expiry: s.shares.expiryTimestamp });
  }
  async function checkAsset() {
    const s = await status();
    if (s.asset.isActive || s.all.isActive)
      throw Error(
        "This auditor already has access to cUSDC. Use another test account.",
      );
    const handle = await handleOf(peer, c.asset);
    record({
      kind: "excluded",
      outcome: "inactive",
      at: Date.now(),
      actor: owner,
      peer,
      handle,
    });
    setCheck(
      "ACL checked. No cUSDC permission. No balance was requested. Export this session before refreshing.",
    );
  }
  if (!access.data || access.isError)
    return (
      <p>
        {access.isError
          ? "Unable to read permissions. Retrying…"
          : "Checking permissions…"}
      </p>
    );
  const all = access.data.all.isActive;
  return (
    <div className="access">
      <div className="item">
        <b>Vault shares</b>
        <span className="badge">{active ? "Active" : "No access"}</span>
      </div>
      {active && expiry !== undefined && (
        <small>
          Expires{" "}
          {expiry > 9999999999n
            ? "without a fixed date"
            : utc(Number(expiry) * 1000)}
        </small>
      )}
      {all ? (
        <p role="alert">
          This address has a global grant. Select a different auditor to isolate
          this vault.
        </p>
      ) : auditor ? (
        <>
          <div className="row wrap">
            <button
              disabled={disabled}
              onClick={() => run("Checking share access", read)}
            >
              {active ? "Reveal treasury shares" : "Verify access"}
            </button>
            <button
              disabled={disabled}
              className="quiet"
              onClick={() => run("Checking USDC access", checkAsset)}
            >
              Check cUSDC scope
            </button>
          </div>
          {active && result && result.expiry === expiry && (
            <div className="alert">
              {units(result.value)} cbbqUSDC · Authorized read
            </div>
          )}
          {check && <p role="status">{check}</p>}
        </>
      ) : active ? (
        <button
          className="danger"
          disabled={disabled}
          onClick={() => run("Revoking access", () => change(false))}
        >
          Revoke access
        </button>
      ) : (
        <>
          <small>Share contract · {c.share}</small>
          <label className="accept">
            <input
              type="checkbox"
              checked={review}
              onChange={(e) => setReview(e.target.checked)}
            />
            I checked the auditor address. This grant is public and applies only
            to cbbqUSDC.
          </label>
          <button
            disabled={
              disabled || !review || !ready || access.data.asset.isActive
            }
            onClick={() => run("Granting share access", () => change(true))}
          >
            Grant access for 24 hours
          </button>
          {access.data.asset.isActive && (
            <p role="alert">
              This auditor already has cUSDC access. Choose a fresh account.
            </p>
          )}
        </>
      )}
      <small>
        Revocation stops future authorized reads once synced. It cannot erase
        information already seen.
      </small>
    </div>
  );
}
