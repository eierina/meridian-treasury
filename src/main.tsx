import { createRoot } from "react-dom/client";
import { Suspense, lazy, useState, useEffect } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Landmark,
  Play,
  ShieldCheck,
  Globe2,
  Wallet,
  LoaderCircle,
} from "lucide-react";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/source-serif-4/index.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./theme.css";
import { Landscape, Brand } from "./art";
const Live = lazy(() => import("./Live"));
const Replay = lazy(() => import("./Replay"));

function Home() {
  return (
    <>
      <header>
        <div className="shell bar">
          <Brand />
          <div className="row">
            <span className="network">Ethereum Sepolia</span>
            <a className="btn accent" href="#live">
              <Wallet size={17} />
              Connect wallet
            </a>
          </div>
        </div>
      </header>
      <main className="shell landing">
        <section className="hero">
          <Landscape />
          <div className="pitch">
            <div className="eyebrow">
              <span className="rule" /> Treasury workspace
            </div>
            <h1>Private Earn</h1>
            <p>
              Put USDC reserves to work in a confidential vault. Give an auditor
              temporary access to your shares while you keep custody.
            </p>
            <div className="row actions">
              <a className="btn accent" href="/demo.html#intro">
                <Play size={16} fill="currentColor" />
                Start guided replay
              </a>
              <a href="#live" className="btn outline">
                Open treasury <ArrowUpRight size={17} />
              </a>
            </div>
          </div>
        </section>
        <div className="section-title">
          <h2>Explore the vault</h2>
          <span className="mono">Sepolia testnet</span>
        </div>
        <nav className="roles">
          {(
            [
              [
                Landmark,
                "Treasury",
                "Shield test USDC and follow your deposit through settlement.",
                "live",
              ],
              [
                Globe2,
                "Public explorer",
                "Inspect transaction receipts and see what stays public.",
                "public",
              ],
              [
                ShieldCheck,
                "Auditor",
                "Read authorized share balances with your own wallet.",
                "auditor",
              ],
            ] as const
          ).map(([Icon, name, detail, path]) => (
            <a href={"#" + path} key={path} className="role">
              <div className="spread">
                <Icon size={24} />
                <ChevronRight size={17} />
              </div>
              <h3>{name}</h3>
              <p>{detail}</p>
            </a>
          ))}
        </nav>
      </main>
    </>
  );
}
function App() {
  const [route, set] = useState(location.hash);
  const [outdated, setOutdated] = useState(false);
  useEffect(() => {
    const failed = () => setOutdated(true);
    window.addEventListener("vite:preloadError", failed);
    return () => window.removeEventListener("vite:preloadError", failed);
  }, []);
  useEffect(() => {
    const on = () => {
      set(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return (
    <>
      {outdated && (
        <div className="alert warn shell" role="alert">
          A module failed to load. Finish any pending wallet request, then
          reload this tab. Your transaction history is saved in this browser.
          <button onClick={() => location.reload()}>Reload</button>
        </div>
      )}
      <Suspense
        fallback={
          <div className="center">
            <LoaderCircle className="spin" />
            Opening workspace… <a href="#">Back</a>
          </div>
        }
      >
        {route === "#replay" || route === "#public" ? (
          <Replay publicOnly={route === "#public"} />
        ) : route === "#live" || route === "#auditor" ? (
          <Live auditor={route === "#auditor"} />
        ) : (
          <Home />
        )}
      </Suspense>
      <footer className="shell spread">
        <span>
          Meridian Treasury <span className="sep">/</span> Sepolia · No real
          funds or yield
        </span>
        <a
          target="_blank"
          rel="noreferrer"
          href="https://docs.zama.org/protocol/confidential-vault"
        >
          Powered by Zama <ArrowUpRight size={13} />
        </a>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
