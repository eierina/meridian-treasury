import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Info,
  LockKeyhole,
  PenLine,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import type { Address } from "viem";
import {
  CHAIN,
  contracts,
  explorer,
  short,
  txLink,
  utc,
  units,
} from "./network";
import { findEvent, type Entry } from "./ledger";
import { assets } from "./art";

export function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) {
          const bounds = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < bounds.left ||
            e.clientX > bounds.right ||
            e.clientY < bounds.top ||
            e.clientY > bounds.bottom
          )
            close();
        }
      }}
    >
      <div className="spread dialog-title">
        <h2>{title}</h2>
        <button className="square" onClick={close} aria-label="Close dialog">
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Account({ address }: { address: Address }) {
  const [copied, show] = useState(false);
  const [expand, setExpand] = useState(false);
  useEffect(() => {
    if (copied) {
      const id = setTimeout(() => show(false), 1800);
      return () => clearTimeout(id);
    }
  }, [copied]);
  if (expand)
    return (
      <Dialog title="Copy wallet address" close={() => setExpand(false)}>
        <p className="full-address">{address}</p>
        <small>Select this address to copy it manually.</small>
      </Dialog>
    );
  return (
    <button
      className="copy"
      title={address}
      aria-label={"Copy address " + address}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(address);
          show(true);
        } catch {
          setExpand(true);
        }
      }}
    >
      {copied ? "Copied" : short(address)}{" "}
      {copied ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}

export function Heading({
  auditor,
  delivery,
  cash,
  children,
}: {
  auditor: boolean;
  delivery?: string;
  cash?: bigint;
  children?: ReactNode;
}) {
  const [visible, toggle] = useState(false);
  return (
    <div className="workspace-title">
      <div className="title-cluster">
        <h1>{auditor ? "Auditor access" : "Private Earn"}</h1>
        <button className="vault-info" onClick={() => toggle(true)}>
          <img alt="" src={assets.cash} /> Steakhouse USDC <Info size={14} />
        </button>
      </div>
      {children}
      {visible && (
        <Dialog title="Steakhouse USDC" close={() => toggle(false)}>
          <div className="vault-flow">
            <div>
              <img src={assets.cash} alt="" />
              Vault receives<strong>USDC</strong>
            </div>
            <ArrowRight size={22} />
            <div>
              <img src={assets.shares} alt="" />
              Treasury receives<strong>Vault shares</strong>
            </div>
          </div>
          <p className="vault-intro">
            Shares represent your investment. Redeem them to withdraw.
          </p>
          <dl className="vault-facts">
            <div>
              <dt>Deposit to delivery</dt>
              <dd>
                {delivery ? delivery + " in this run" : "Varies by batch"}
              </dd>
            </div>
            {cash !== undefined && (
              <div>
                <dt>Last cash reading</dt>
                <dd>{units(cash)} cUSDC</dd>
              </div>
            )}
            <div>
              <dt>Vault shares</dt>
              <dd>cbbqUSDC</dd>
            </div>
            <div>
              <dt>Withdraw or unwrap</dt>
              <dd>Unavailable here</dd>
            </div>
          </dl>
          <p className="vault-risk">
            A batch with one deposit reveals its size through the public total.
          </p>
          <div className="vault-network">Sepolia · No real funds or yield</div>
          <details className="vault-contracts">
            <summary>Contract addresses</summary>
            <dl>
              {(
                [
                  ["Public USDC", contracts.usdc],
                  ["Confidential USDC", contracts.asset],
                  ["Deposit batcher", contracts.batcher],
                  ["USDC vault", contracts.vault],
                  ["Vault shares", contracts.share],
                  ["Access control", contracts.acl],
                ] as const
              ).map(([label, address]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    <a
                      target="_blank"
                      rel="noreferrer"
                      className="link"
                      href={explorer + "/address/" + address}
                    >
                      {short(address)}
                      <ExternalLink size={14} />
                    </a>
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        </Dialog>
      )}
    </div>
  );
}

const stages = [
  "Wallet",
  "Shield",
  "Read balance",
  "Deposit",
  "Settle",
  "Verify",
  "Audit",
];
const checkStages = ["Wallet", "Treasury", "Permission", "Shares"];
export function Steps({
  step,
  auditor = false,
  skipped = false,
  complete = false,
}: {
  step: number;
  auditor?: boolean;
  skipped?: boolean;
  complete?: boolean;
}) {
  return (
    <ol
      className="progress"
      aria-label={auditor ? "Audit progress" : "Deposit progress"}
    >
      {(auditor ? checkStages : stages).map((label, i) => {
        const done = (i < step || complete) && !(skipped && i === 1);
        return (
          <li
            key={label}
            aria-current={i === step && !complete ? "step" : undefined}
            aria-label={done ? label + " completed" : undefined}
            className={done ? "done" : ""}
          >
            <b>{done ? <Check size={15} /> : i + 1}</b>
            <span>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function ActionTitle({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="intent">
      <div className="kicker">{label}</div>
      <h2>{title}</h2>
      <p>{children}</p>
    </div>
  );
}

type RequestProps = {
  owner: Address;
  title: string;
  explanation: string;
  onConfirm: () => void;
  disabled?: boolean;
  target?: Address;
  peer?: Address;
  scope?: string;
  label?: string;
  secondary?: boolean;
  danger?: boolean;
  multi?: boolean;
};
// Only explicit approval inside this dialog may hand off to a wallet.
// If the current action changes while the dialog is open, close it.
export function Request(props: RequestProps) {
  const {
    owner,
    title,
    label,
    explanation,
    disabled,
    onConfirm,
    target,
    peer,
    scope,
    danger,
    multi,
    secondary,
  } = props;
  const [snapshot, preview] = useState("");
  const id = JSON.stringify([title, owner, target, peer, scope]);
  const close = () => preview("");
  useEffect(() => {
    if (disabled || snapshot !== id) close();
  }, [disabled, id, snapshot]);
  return (
    <>
      <button
        className={
          danger ? "danger full" : secondary ? "outline full" : "accent full"
        }
        disabled={disabled}
        onClick={() => preview(id)}
      >
        {label ?? title}
        <ArrowRight size={17} />
      </button>
      {snapshot === id && !disabled && (
        <Dialog title={title} close={close}>
          <div className="kicker">
            {target ? (
              <>
                <Zap size={15} /> On-chain transaction · Gas required
              </>
            ) : (
              <>
                <PenLine size={15} /> Private read · No gas
              </>
            )}
          </div>
          <p>{explanation}</p>
          <dl>
            <div>
              <dt>Network</dt>
              <dd>Ethereum Sepolia · {CHAIN}</dd>
            </div>
            <div>
              <dt>Signing account</dt>
              <dd className="address">{owner}</dd>
            </div>
            {peer && (
              <div>
                <dt>{target ? "Auditor" : "Treasury"}</dt>
                <dd className="address">{peer}</dd>
              </div>
            )}
            {scope && (
              <div>
                <dt>Scope</dt>
                <dd>{scope}</dd>
              </div>
            )}
            {target && (
              <div>
                <dt>Contract</dt>
                <dd className="address">{target}</dd>
              </div>
            )}
            <div>
              <dt>Cost</dt>
              <dd>{target ? "Sepolia ETH for gas" : "No transfer or fee"}</dd>
            </div>
          </dl>
          <div className="hint">
            <LockKeyhole size={15} />
            {target
              ? "Check the account and contract in your wallet before confirming."
              : multi
                ? "Your wallet may ask for several Decryption signatures. Each reads a different value."
                : "Your wallet may ask for a Decryption signature."}
          </div>
          <button
            className={(danger ? "danger" : "accent") + " full"}
            onClick={() => {
              close();
              onConfirm();
            }}
          >
            Continue to wallet <ArrowUpRight size={17} />
          </button>
          <button className="quiet full" onClick={close}>
            Back
          </button>
        </Dialog>
      )}
    </>
  );
}

export function Timeline({
  entries,
  earliest,
}: {
  entries: Entry[];
  earliest?: number;
}) {
  const phases = [
    ["join", "Queued"],
    ["dispatch", "Closed"],
    ["finalize", "Settled"],
    ["claim", "Delivered"],
  ] as const;
  return (
    <div className="batch-line">
      <div className="milestones">
        {phases.map(([key, label]) => {
          const e = findEvent(entries, key);
          const content = (
            <>
              <i>{e && <Check size={13} />}</i>
              {label}
              <small>{e ? utc(e.at).slice(8, 13) : "—"}</small>
            </>
          );
          return e?.hash ? (
            <a
              key={key}
              href={txLink(e.hash)}
              target="_blank"
              rel="noreferrer"
              title={utc(e.at) + " · View receipt"}
            >
              {content}
            </a>
          ) : (
            <span key={key}>{content}</span>
          );
        })}
      </div>
      <div className="scene-foot">
        <Clock size={15} />
        {!findEvent(entries, "dispatch") && earliest
          ? "Earliest close · " + utc(earliest)
          : findEvent(entries, "claim")
            ? "Receipt times in UTC · Open a step to inspect"
            : "Receipt times in UTC · Auto-refresh on"}
      </div>
    </div>
  );
}

export function Scope({ children }: { children: ReactNode }) {
  return (
    <div className="scene-foot">
      <ShieldCheck size={15} />
      {children}
    </div>
  );
}
