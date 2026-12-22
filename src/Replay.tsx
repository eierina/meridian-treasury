import { useState, useRef, useEffect } from "react";
import {
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  ExternalLink,
  Upload,
  LockKeyhole,
  Clock,
  Check,
  Globe2,
  ShieldCheck,
} from "lucide-react";
import {
  short,
  txLink,
  utc,
  same,
  units,
  contracts as c,
  explorer,
} from "./network";
import { type Run, findEvent, type Entry } from "./ledger";
import { assemble, parseRun } from "./recording";
import { copy } from "./narrative";
import { Brand } from "./art";
import demo from "./recordings/demo.json";

const activity = parseRun(demo);
function elapsed(diff: number) {
  const seconds = Math.max(0, Math.round(diff / 1000));
  return (
    Math.floor(seconds / 60) +
    "m " +
    String(seconds % 60).padStart(2, "0") +
    "s"
  );
}
const addressName = (a: string, run: Run) =>
  same(a, run.owner)
    ? "Treasury"
    : same(c.batcher, a)
      ? "Deposit batcher"
      : same(c.share, a)
        ? "Share token"
        : same(c.asset, a)
          ? "cUSDC token"
          : same(c.usdc, a)
            ? "Test USDC"
            : same(c.acl, a)
              ? "Access control list"
              : same(a, "0xcA11bde05977b3631167028862bE2a173976CA11")
                ? "Multicall3"
                : run.events.some((e) => e.kind === "grant" && same(e.peer, a))
                  ? "Auditor"
                  : "External caller";
function AddressLink({ a, run }: { a: string; run: Run }) {
  return (
    <a
      className="link"
      href={explorer + "/address/" + a}
      title={a}
      rel="noreferrer"
      target="_blank"
    >
      {addressName(a, run)} · {short(a)}
      <ExternalLink size={12} />
    </a>
  );
}
function Detail({
  e,
  run,
  publicOnly,
}: {
  e: Entry;
  run: Run;
  publicOnly: boolean;
}) {
  const [title, story, access] = copy[e.kind];
  const related = run.events.filter((item) => item.batchId === e.batchId);
  const previous =
    e.kind === "dispatch"
      ? findEvent(related, "join")
      : e.kind === "finalize"
        ? findEvent(related, "dispatch")
        : e.kind === "claim"
          ? findEvent(related, "finalize")
          : undefined;
  const visibleAmount =
    e.amount &&
    (!publicOnly || ["mint", "approve", "wrap", "finalize"].includes(e.kind));
  const unit = ["verify", "read", "reveal", "recheck"].includes(e.kind)
    ? "cbbqUSDC"
    : e.kind === "join"
      ? "cUSDC"
      : "USDC";
  const tag =
    e.kind === "finalize"
      ? "Batch total"
      : e.kind === "reveal"
        ? "Starting shares"
        : e.kind === "join"
          ? "Deposit amount"
          : "Amount";
  return (
    <>
      <div className="spread">
        <div className="eyebrow">
          {e.hash ? "On-chain receipt" : "Recorded off-chain"}
        </div>
        <span className="mono">{utc(e.at)}</span>
      </div>
      <h2>{title}</h2>
      <p>{story}</p>
      <dl>
        <div>
          <dt>{e.hash ? "Sent by" : "Checked by"}</dt>
          <dd>
            <AddressLink a={e.actor} run={run} />
          </dd>
        </div>
        {e.target && (
          <div>
            <dt>Called</dt>
            <dd>
              <AddressLink a={e.target} run={run} />
            </dd>
          </div>
        )}
        {e.kind === "claim" && (
          <div>
            <dt>Beneficiary</dt>
            <dd>
              <AddressLink a={run.owner} run={run} />
            </dd>
          </div>
        )}
        {["grant", "revoke"].includes(e.kind) && (
          <div>
            <dt>Limited to</dt>
            <dd>
              <AddressLink a={c.share} run={run} />
            </dd>
          </div>
        )}
        {e.peer && (
          <div>
            <dt>Counterparty</dt>
            <dd>
              <AddressLink a={e.peer} run={run} />
            </dd>
          </div>
        )}
        {e.batchId && (
          <div>
            <dt>Batch</dt>
            <dd>#{e.batchId}</dd>
          </div>
        )}
        {e.kind === "join" && e.openedAt && e.earliestDispatch && (
          <>
            <div>
              <dt>Batch opened</dt>
              <dd>{utc(e.openedAt)}</dd>
            </div>
            <div>
              <dt>Earliest dispatch</dt>
              <dd>{utc(e.earliestDispatch)}</dd>
            </div>
            <div>
              <dt>Minimum wait at entry</dt>
              <dd>{elapsed(e.earliestDispatch - e.at)}</dd>
            </div>
          </>
        )}
        {previous && (
          <div>
            <dt>
              {e.kind === "dispatch"
                ? "Actual wait in queue"
                : e.kind === "finalize"
                  ? "Time since dispatch"
                  : "Time since settlement"}
            </dt>
            <dd>{elapsed(e.at - previous.at)}</dd>
          </div>
        )}
        {visibleAmount ? (
          <div>
            <dt>{tag}</dt>
            <dd>
              {units(e.amount!)} {unit}
            </dd>
          </div>
        ) : (
          e.handle && (
            <div>
              <dt>Value</dt>
              <dd>
                <LockKeyhole size={14} />{" "}
                {e.kind === "dispatch"
                  ? "Aggregate released for decryption"
                  : "Encrypted"}
              </dd>
            </div>
          )
        )}
        {e.rate && (
          <div>
            <dt>Shares per USDC</dt>
            <dd>{units(e.rate)}</dd>
          </div>
        )}
        {e.expiry && (
          <div>
            <dt>Access until</dt>
            <dd>{utc(e.expiry * 1000)}</dd>
          </div>
        )}
      </dl>
      <div className="note">
        <ShieldCheck size={19} />
        <div>
          <b>Who can decrypt?</b>
          <p>{access}</p>
        </div>
      </div>
      {e.hash && (
        <a
          href={txLink(e.hash)}
          target="_blank"
          rel="noreferrer"
          className="link"
        >
          View transaction {short(e.hash)} <ExternalLink size={14} />
        </a>
      )}
      {(e.block || e.handle) && (
        <details>
          <summary>Technical details</summary>
          {e.block && (
            <small>
              Ethereum Sepolia · {run.chainId} · Block {e.block}{" "}
              {e.index !== undefined ? " · Log " + e.index : ""}
            </small>
          )}
          {e.handle && (
            <>
              <small>Encrypted handle</small>
              <code>{e.handle}</code>
            </>
          )}
          {e.grants && e.grants.length > 0 && (
            <>
              <p>ACL grants for this event handle</p>
              {e.grants.map((a) => (
                <div key={a}>
                  <AddressLink a={a} run={run} />
                </div>
              ))}
            </>
          )}
        </details>
      )}
    </>
  );
}
export default function Replay({ publicOnly }: { publicOnly: boolean }) {
  const [loaded, setLoaded] = useState<Run>();
  const [error, setError] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(0);
  const run = loaded ?? activity;
  const events = publicOnly ? run.events.filter((e) => !!e.hash) : run.events;
  const step = Math.min(events.length - 1, cursor);
  const e = events[step];
  const join = findEvent(events, "join");
  const label = loaded ? "Local recording" : "Recorded on Sepolia";
  useEffect(() => {
    const selected = pane.current?.querySelector<HTMLElement>(
      "[aria-current=step]",
    );
    const list = selected?.parentElement;
    if (!selected || !list) return;
    const rect = selected.getBoundingClientRect(),
      bounds = list.getBoundingClientRect();
    if (rect.top < bounds.top || rect.bottom > bounds.bottom)
      list.scrollTop += rect.top - bounds.top;
    if (rect.left < bounds.left || rect.right > bounds.right)
      list.scrollLeft += rect.left - bounds.left;
  }, [step, run, publicOnly]);
  async function open(files: FileList | null) {
    if (!files?.length) return;
    try {
      if (files.length > 4 || Array.from(files).some((f) => f.size > 1500000))
        throw Error("Choose up to four small Meridian JSON exports.");
      const inputs = await Promise.all(
        Array.from(files).map(async (f) => JSON.parse(await f.text())),
      );
      setLoaded(assemble(inputs));
      setCursor(0);
      setError("");
    } catch {
      setError(
        "Select a confirmed treasury export, optionally with its corresponding auditor export. All files stay in this browser.",
      );
    }
  }
  function move(i: number) {
    setCursor(i);
    if (pane.current && pane.current.getBoundingClientRect().top < 0)
      pane.current.scrollIntoView({ block: "start" });
  }
  return (
    <>
      <header>
        <div className="shell bar">
          <Brand />
          <nav className="tabs">
            <a href="#live">Treasury</a>
            <a href="#public" className={publicOnly ? "active" : ""}>
              Explorer
            </a>
            <a href="#auditor">Auditor</a>
          </nav>
          <div className="row">
            <span className="network">Ethereum Sepolia</span>
            <a className="btn accent small" href="#live">
              Connect wallet
            </a>
          </div>
        </div>
      </header>
      <main className="shell">
        <div className="spread title">
          <div>
            <div className="eyebrow">
              {label} / {join ? "Batch " + join.batchId : "Funding"}
            </div>
            <h1>
              {publicOnly
                ? "Public explorer"
                : join
                  ? "Deposit replay"
                  : "Funding replay"}
            </h1>
          </div>
          <div className="row wrap">
            <a
              className="btn quiet"
              onClick={() => setCursor(0)}
              href={publicOnly ? "#replay" : "#public"}
            >
              <Globe2 size={16} />
              {publicOnly ? "Replay" : "Public view"}
            </a>
            <button className="quiet" onClick={() => upload.current?.click()}>
              <Upload size={15} />
              Load recording
            </button>
            <input
              aria-label="Load recording files"
              ref={upload}
              type="file"
              accept=".json"
              multiple
              hidden
              onChange={(event) => {
                void open(event.target.files);
                event.target.value = "";
              }}
            />
          </div>
        </div>
        {error && (
          <div role="alert" className="alert warn">
            {error}
          </div>
        )}
        <div className="replay-note">
          <span>
            {loaded
              ? "These values come from files on your device. Meridian has not checked them against public receipts."
              : publicOnly
                ? "Public receipts show the batch total. Individual encrypted entries stay hidden."
                : "The treasury shared its deposit amount for this replay. The join receipt contains an encrypted value."}
          </span>
          <span className="row">
            <Clock size={15} />
            {elapsed(events.at(-1)!.at - events[0].at)} elapsed
          </span>
        </div>
        <div ref={pane} className="replay">
          <aside>
            <div className="eyebrow">Transaction timeline</div>
            <div className="steps">
              {events.map((event, i) => (
                <button
                  key={i}
                  className={i === step ? "selected" : ""}
                  aria-current={i === step ? "step" : undefined}
                  onClick={() => move(i)}
                >
                  <span className="number">
                    {i < step ? <Check size={15} /> : i + 1}
                  </span>
                  <span>
                    {copy[event.kind][0]}
                    <small>+{elapsed(event.at - events[0].at)}</small>
                  </span>
                </button>
              ))}
            </div>
          </aside>
          <section className="card detail" aria-live="polite">
            <div className="spread controls">
              <button
                className="quiet small"
                disabled={step === 0}
                onClick={() => move(step - 1)}
              >
                <ArrowLeft size={14} />
                Previous
              </button>
              <span className="mono">
                {step + 1} / {events.length}
              </span>
              {step === events.length - 1 ? (
                <button className="small" onClick={() => move(0)}>
                  <RotateCcw size={14} />
                  Restart
                </button>
              ) : (
                <button className="small" onClick={() => move(step + 1)}>
                  Next <ArrowRight size={14} />
                </button>
              )}
            </div>
            <Detail key={step} {...{ e, run, publicOnly }} />
          </section>
        </div>
      </main>
    </>
  );
}
