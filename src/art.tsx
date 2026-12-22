import type { ReactNode } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import wallet from "../demo/rendered/wallet.png";
import vault from "../demo/rendered/vault.png";
import cash from "../demo/rendered/usdc.png";
import encrypted from "../demo/rendered/private.png";
import shares from "../demo/rendered/shares.png";
import batch from "../demo/rendered/batch.png";
import limit from "../demo/rendered/limit.png";
import permit from "../demo/rendered/permit.png";
import denied from "../demo/rendered/denied.png";
import allowed from "../demo/rendered/allowed.png";

export const assets = {
  wallet,
  vault,
  cash,
  encrypted,
  shares,
  batch,
  limit,
  permit,
  denied,
  allowed,
};
export type Asset = keyof typeof assets;
export function Brand() {
  return (
    <a className="brand" href="#" aria-label="Meridian Treasury home">
      <img width="39" height="34" src="/mark.svg" alt="" />
      Meridian<span>Treasury</span>
    </a>
  );
}

type Point = [Asset, string, string];
export type Diagram = {
  from: Point;
  to: Point;
  caption: string;
  status?: string;
};

function Endpoint({ value: [asset, label, value] }: { value: Point }) {
  return (
    <div className={"endpoint " + asset}>
      <div className="orbit">
        <img src={assets[asset]} draggable={false} alt="" />
      </div>
      <span>{label}</span>
      <strong title={value} className={value.length > 17 ? "long" : ""}>
        {value}
      </strong>
    </div>
  );
}

export function Scene({
  from,
  to,
  caption,
  status,
  children,
}: Diagram & { children?: ReactNode }) {
  return (
    <section className="scene" aria-label="Current step">
      <div className="scene-heading">
        <span className="kicker">
          <ShieldCheck size={16} /> {caption}
        </span>
        {status && <span className="scene-state">{status}</span>}
      </div>
      <div className="stage-art">
        <Endpoint value={from} />
        <div className="transfer" aria-hidden="true">
          <svg viewBox="0 0 220 104" preserveAspectRatio="none">
            {Array.from({ length: 11 }, (_, i) => {
              const y = (i - 5) * 8;
              return (
                <path
                  key={i}
                  style={{ animationDelay: -i * 0.4 + "s" }}
                  d={`M0 ${52 + y} C67 ${52 + y} 78 52 110 52 S153 ${52 - y} 220 ${52 - y}`}
                />
              );
            })}
          </svg>
          <i>
            <ArrowRight size={19} />
          </i>
        </div>
        <Endpoint value={to} />
      </div>
      {children}
    </section>
  );
}
export function Landscape() {
  return (
    <div className="landscape" aria-hidden="true">
      <div className="halo"></div>
      <img className="hero-coin" src={cash} alt="" />
      <img className="hero-vault" src={vault} alt="" />
      <img className="hero-lock" src={encrypted} alt="" />
    </div>
  );
}
