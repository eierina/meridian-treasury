import { useEffect, useState, type ReactNode } from "react";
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
import { Scene } from "./art";
import { Account, Steps, Scope, ActionTitle, Request } from "./Workspace";
import { auditDiagram, auditorPhase, auditorChecks } from "./guidance";
import { confirm, handleOf } from "./chain";
import { contracts as c, same, short, units, utc } from "./network";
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
  status: ReactNode;
  onExport: () => void;
  back: () => void;
  clearMessage: () => void;
  hasGas: boolean;
  needsRecheck: boolean;
  recheck: ReactNode;
  verifyForGrant?: ReactNode;
  resume: boolean;
};

export function Access(props: Props) {
  const { owner, entries, auditor } = props;
  const [address, setAddress] = useState<string>(
    () =>
      entries
        .filter(
          (e) =>
            e.peer &&
            (auditor
              ? ["read", "denied", "excluded"].includes(e.kind)
              : e.kind === "grant" && e.status === "confirmed"),
        )
        .at(-1)?.peer ?? "",
  );
  const peer =
    isAddress(address) &&
    ![owner, zeroAddress, WILDCARD_CONTRACT, c.share].some((a) =>
      same(a, address),
    )
      ? getAddress(address)
      : null;
  return (
    <Permission
      key={peer ?? "empty"}
      {...props}
      peer={peer ?? zeroAddress}
      address={address}
      setAddress={setAddress}
    />
  );
}

function Permission(
  props: Props & {
    peer: Address;
    address: string;
    setAddress: (value: string) => void;
  },
) {
  const {
    owner,
    peer,
    record,
    auditor,
    disabled,
    run,
    ready,
    address,
    setAddress,
    entries,
    hasGas,
  } = props;
  const valid = peer !== zeroAddress;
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
    enabled: valid,
    queryKey: ["acl", owner, peer, auditor],
    refetchInterval: 10000,
    staleTime: 0,
    retry: 1,
  });
  const active = access.data?.shares.isActive && !access.isError;
  const expiry = access.data?.shares.expiryTimestamp;
  useEffect(() => {
    setCheck("");
    setReview(false);
  }, [active, expiry, access.data?.all.isActive, access.data?.asset.isActive]);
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
  async function read(allowRead: boolean) {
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
      await access.refetch();
      setCheck(
        "No active grant. The permission check stopped before decryption.",
      );
      return;
    }
    if (!allowRead) {
      await access.refetch();
      throw Error(
        "Permission changed. Review access before requesting a private read.",
      );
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
    setCheck("No cUSDC permission. No cash balance was requested.");
  }
  const known = valid && !!access.data && !access.isError;
  const all = known && !!access.data?.all.isActive;
  const cash = known && !!access.data?.asset.isActive;
  const readable = known && !all && !!active;
  const visible =
    readable && result && result.expiry === expiry ? result.value : undefined;
  const lastChange = entries
    .filter(
      (e) =>
        same(e.peer, peer) &&
        (e.kind === "grant" || e.kind === "revoke") &&
        e.status === "confirmed",
    )
    .at(-1);
  const revoked = lastChange?.kind === "revoke";
  const checks = auditor && known ? auditorChecks(entries, peer) : [];
  const saveRead = visible !== undefined && !!check;
  const checkScope = visible !== undefined && !cash && !check;
  const phase = auditor
    ? auditorPhase(entries, peer, !!active)
    : active
      ? "Active"
      : revoked
        ? "Access revoked"
        : "No access";
  return (
    <>
      {auditor && <Steps auditor step={readable ? 3 : valid ? 2 : 1} />}
      <div className="workspace-grid">
        <Scene {...auditDiagram(auditor, valid, known, !!active, all, visible)}>
          {checks.length > 1 && (
            <div className="past-checks" aria-label="Recorded checks">
              {checks.map((e) => (
                <div className={e.kind} key={e.at} title={utc(e.at)}>
                  <strong>
                    {e.kind === "read" ? "Read allowed" : "No access"}
                  </strong>
                  <small>{utc(e.at).slice(8)}</small>
                </div>
              ))}
            </div>
          )}
          <Scope>
            {all
              ? "Global permission detected"
              : cash
                ? "Separate cUSDC permission detected"
                : known
                  ? "cUSDC stays private · No spending rights"
                  : "Share access never grants spending rights"}
          </Scope>
        </Scene>
        <section className="panel action-panel" aria-label="Access controls">
          {props.status}
          <ActionTitle
            label={auditor ? "Independent review" : "Read-only permission"}
            title={auditor ? "Inspect shares" : "Auditor access"}
          >
            {auditor
              ? readable
                ? "Sign to read the shares. You cannot spend funds."
                : known && !all
                  ? "Only the treasury can grant access. Check without signing."
                  : "Use your own wallet. Enter the treasury address."
              : readable
                ? "Share your treasury address with the auditor."
                : props.needsRecheck && revoked
                  ? "Access revoked. Check your own shares."
                  : "Let an auditor read current and past shares for up to 24h."}
          </ActionTitle>
          <label className="peer">
            <span className="spread">
              {auditor ? "Treasury address" : "Auditor address"}
              {valid && (
                <code aria-hidden="true" title={peer}>
                  {short(peer)}
                </code>
              )}
            </span>
            <input
              value={address}
              aria-label={auditor ? "Treasury address" : "Auditor address"}
              disabled={disabled && valid}
              onChange={(e) => {
                props.clearMessage();
                setAddress(e.target.value.trim());
              }}
              placeholder="0x…"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={!!address && !valid}
            />
          </label>
          {address && !valid && (
            <small className="warn" role="alert">
              {same(address, owner)
                ? "This is the connected wallet. Switch accounts in your wallet or enter the other account’s address."
                : "Use a different, valid wallet address."}
            </small>
          )}
          {!address && (
            <div className="hint">
              {auditor
                ? "Changing roles here keeps the same wallet connected."
                : "Check the full address with your auditor before granting access."}
            </div>
          )}
          {valid &&
            !known &&
            (access.isError ? (
              <button
                className="outline full"
                onClick={() => void access.refetch()}
              >
                Retry permission check
              </button>
            ) : (
              <p role="status">Checking permissions…</p>
            ))}
          {known && (
            <>
              <div className="permission">
                <div className="spread">
                  <b>Vault shares</b>
                  <span className={readable ? "badge ok" : "badge"}>
                    {all ? "Global access" : phase}
                  </span>
                </div>
                {active && expiry !== undefined && (
                  <small>
                    {expiry > 9999999999n
                      ? "No fixed expiration"
                      : "Expires " + utc(Number(expiry) * 1000)}
                  </small>
                )}
                {visible !== undefined && (
                  <div role="status" className="read-value">
                    {units(visible)} vault shares (cbbqUSDC) · Authorized read
                  </div>
                )}
              </div>
              {all && (
                <small className="warn" role="alert">
                  This wallet has global access. Choose a different auditor to
                  isolate this vault.
                </small>
              )}
              {cash && !all && (
                <small className="warn" role="alert">
                  This auditor already has cUSDC access. Choose a fresh account.
                </small>
              )}
              {!auditor && readable && (
                <>
                  <div className="mini-line">
                    Treasury address <Account address={owner} />
                  </div>
                  {ready && (
                    <small>
                      Export before switching wallets to keep a copy of the
                      private balances.
                    </small>
                  )}
                </>
              )}
              {auditor ? (
                !all && (
                  <>
                    {check && (
                      <p role="status" className="alert">
                        {check}
                      </p>
                    )}
                    {saveRead && (
                      <button
                        className="accent full"
                        disabled={disabled}
                        onClick={props.onExport}
                      >
                        Export this session
                      </button>
                    )}
                    {readable ? (
                      <Request
                        secondary={saveRead || checkScope}
                        owner={owner}
                        peer={peer}
                        title="Reveal treasury shares"
                        scope="Vault shares (cbbqUSDC)"
                        disabled={disabled}
                        explanation="Use your own signature to read this treasury’s shares. The balance is cleared from this view when permission ends."
                        onConfirm={() =>
                          run("Reading treasury shares", () => read(true))
                        }
                      />
                    ) : (
                      <button
                        className="accent full"
                        disabled={disabled}
                        onClick={() =>
                          run("Checking share access", () => read(false))
                        }
                      >
                        Verify access
                      </button>
                    )}
                    {!cash && (
                      <button
                        className={checkScope ? "accent full" : "minor-link"}
                        disabled={disabled}
                        onClick={() => run("Checking cUSDC access", checkAsset)}
                      >
                        Check cUSDC scope
                      </button>
                    )}
                  </>
                )
              ) : (
                <>
                  {active ? (
                    <Request
                      danger
                      owner={owner}
                      peer={peer}
                      target={c.acl}
                      title="Revoke access"
                      scope="Vault shares (cbbqUSDC)"
                      explanation="End the share permission. Revocation takes effect once synced and cannot erase saved copies or cancel other permissions."
                      disabled={disabled || !hasGas}
                      onConfirm={() =>
                        run("Revoking access", () => change(false))
                      }
                    />
                  ) : (
                    !all &&
                    !cash &&
                    (props.needsRecheck && revoked ? (
                      props.recheck
                    ) : !ready && props.verifyForGrant ? (
                      <>
                        <small className="hint">
                          Verify cash and shares only if you want to grant
                          access again.
                        </small>
                        {props.verifyForGrant}
                      </>
                    ) : !ready ? (
                      <>
                        <small className="hint">
                          {props.resume
                            ? "Private amounts were cleared. Verify the shares again to enable a grant."
                            : "Verify your share credit before granting access."}
                        </small>
                        <button
                          className="accent full"
                          disabled={disabled}
                          onClick={props.back}
                        >
                          {props.resume
                            ? "Return to verification"
                            : "Return to deposit"}
                        </button>
                      </>
                    ) : (
                      <>
                        <label className="accept">
                          <input
                            type="checkbox"
                            checked={review}
                            disabled={disabled}
                            onChange={(e) => setReview(e.target.checked)}
                          />
                          I checked the auditor address. The public grant covers
                          only vault shares (cbbqUSDC).
                        </label>
                        <Request
                          owner={owner}
                          peer={peer}
                          target={c.acl}
                          title="Grant access for 24 hours"
                          scope="Vault shares (cbbqUSDC) · Up to 24 hours"
                          explanation="Allow this auditor to read authorized share values, including earlier activity. The auditor can keep a copy. No spending rights are granted."
                          disabled={disabled || !review || !hasGas}
                          onConfirm={() =>
                            run("Granting share access", () => change(true))
                          }
                        />
                      </>
                    ))
                  )}
                  {!hasGas && (active || ready) && (
                    <small className="warn">
                      Check your Sepolia ETH balance. Changing access costs gas.
                    </small>
                  )}
                </>
              )}
              {(active || revoked || phase === "Access ended") && (
                <small>
                  Revocation stops new reads after syncing. Saved copies remain.
                </small>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
