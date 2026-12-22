import { useState, useCallback } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createConfig,
  WagmiProvider,
  http,
  useConnect,
  useConnectors,
  useConnection,
  useDisconnect,
  useSwitchChain,
} from "wagmi";
import { injected } from "wagmi/connectors";
import { sepolia } from "wagmi/chains";
import { ZamaProvider } from "@zama-fhe/react-sdk";
import { createConfig as makeSDK } from "@zama-fhe/react-sdk/wagmi";
import { MemoryStorage } from "@zama-fhe/sdk";
import { sepolia as network } from "@zama-fhe/sdk/chains";
import { web } from "@zama-fhe/sdk/web";
import {
  ArrowRight,
  Unplug,
  LockKeyhole,
  Wallet,
  RefreshCw,
} from "lucide-react";
import type { Address } from "viem";
import { CHAIN, short } from "./network";
import { url } from "./chain";
import { Brand, Scene } from "./art";
import { Heading, Steps, Scope, ActionTitle } from "./Workspace";
import { type Entry, loadHistory, merge, persist } from "./ledger";
import { Desk } from "./Desk";
const wallet = createConfig({
  chains: [sepolia],
  connectors: [injected()],
  transports: { [CHAIN]: http(url) },
});
const query = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});

function Session({ owner, auditor }: { owner: Address; auditor: boolean }) {
  const [entries, update] = useState(() => loadHistory(owner));
  const record = useCallback(
    (entry: Entry) => {
      persist(owner, entry);
      update((old) => merge(old, entry));
    },
    [owner],
  );
  const [config] = useState(() =>
    makeSDK({
      chains: [{ ...network, network: url }],
      wagmiConfig: wallet,
      storage: new MemoryStorage(),
      telemetry: "off",
      relayers: { [CHAIN]: web() },
      onEvent: (e) => {
        const kind =
          e.type === "delegation:submitted"
            ? "grant"
            : e.type === "revokeDelegation:submitted"
              ? "revoke"
              : e.type === "vault:submitted" &&
                  (e.vaultOperation === "claim" ||
                    e.vaultOperation === "quit" ||
                    e.vaultOperation === "join")
                ? e.vaultOperation
                : null;
        if (kind && "txHash" in e)
          record({
            kind,
            hash: e.txHash,
            actor: owner,
            status: "pending",
            at: Date.now(),
          });
      },
    }),
  );
  return (
    <ZamaProvider config={config}>
      <Desk {...{ owner, auditor, entries, record }} />
    </ZamaProvider>
  );
}

function Connect({ auditor }: { auditor: boolean }) {
  const { address, chainId, isConnected, status } = useConnection();
  const connectors = useConnectors();
  const connect = useConnect();
  const disconnect = useDisconnect();
  const change = useSwitchChain();
  const options =
    connectors.length > 1
      ? connectors.filter((c) => c.id !== "injected")
      : connectors;
  const connected = isConnected && address;
  const wrong = connected && chainId !== CHAIN;
  const absent =
    typeof (window as Window & { ethereum?: unknown }).ethereum ===
      "undefined" && connectors.every((c) => c.id === "injected");
  const waiting = connect.isPending || status === "reconnecting";
  return (
    <>
      <header>
        <div className="shell bar">
          <Brand />
          <nav className="tabs" aria-label="Workspace">
            <a className={!auditor ? "active" : ""} href="#live">
              Treasury
            </a>
            <a className={auditor ? "active" : ""} href="#auditor">
              Auditor
            </a>
            <a href="#public">Explorer</a>
          </nav>
          <div className="row identity">
            <span
              className={wrong ? "badge warn" : "network"}
              title={
                connected
                  ? "Reported by the wallet for this site"
                  : "Required network"
              }
            >
              {wrong
                ? "Wrong network · " + chainId
                : "Ethereum Sepolia" + (connected ? " · " + chainId : "")}
            </span>
            {connected && (
              <button
                className="outline small"
                onClick={() => disconnect.mutate({})}
                aria-label={"Disconnect " + address}
                title="Disconnect"
              >
                <Unplug size={15} />
                {short(address)}
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="shell work">
        {connected && !wrong ? (
          <Session key={address} owner={address} auditor={auditor} />
        ) : (
          <>
            <Heading auditor={auditor} />
            <Steps step={0} auditor={auditor} />
            <div className="workspace-grid">
              <Scene
                caption={auditor ? "Read-only access" : "Confidential vault"}
                status="Sepolia"
                from={
                  auditor
                    ? ["permit", "Your role", "Auditor"]
                    : ["wallet", "Your wallet", "USDC"]
                }
                to={
                  auditor
                    ? ["shares", "Vault shares", "Private"]
                    : ["vault", "Steakhouse", "USDC vault"]
                }
              >
                <Scope>
                  {auditor
                    ? "Check shares without moving funds"
                    : "You choose who can read your shares"}
                </Scope>
              </Scene>
              <section className="panel connect">
                <ActionTitle
                  label={auditor ? "Auditor wallet" : "Treasury wallet"}
                  title={
                    wrong
                      ? "Switch to Ethereum Sepolia"
                      : auditor
                        ? "Connect as auditor"
                        : "Connect your wallet"
                  }
                >
                  {wrong
                    ? "Your wallet reported chain " +
                      chainId +
                      " for this site. Select Ethereum Sepolia (11155111)."
                    : auditor
                      ? "Connect a separate account to check a treasury’s shares with its permission."
                      : "Use a test account to shield USDC and deposit into the vault."}
                </ActionTitle>
                {!wrong && (
                  <div className="facts">
                    <div>
                      <Wallet size={16} />
                      {auditor ? "Your auditor wallet" : "Sepolia ETH for gas"}
                    </div>
                    <div>
                      <LockKeyhole size={16} />
                      Connecting never moves funds
                    </div>
                  </div>
                )}
                {(change.error || connect.error) && (
                  <p role="alert" className="alert warn">
                    Unlock your wallet and allow this site to connect. Check the
                    selected network before retrying.
                  </p>
                )}
                {wrong ? (
                  <button
                    className="full accent"
                    disabled={change.isPending}
                    onClick={() => change.mutate({ chainId: CHAIN })}
                  >
                    Switch network <ArrowRight size={17} />
                  </button>
                ) : absent && !waiting ? (
                  <div className="wallet-missing">
                    <p>
                      No wallet detected. Enable a browser wallet and refresh,
                      or explore without one.
                    </p>
                    <a
                      className="accent btn full"
                      href={auditor ? "/demo.html#audit" : "/demo.html#intro"}
                    >
                      Open guided replay <ArrowRight size={17} />
                    </a>
                    <button
                      className="quiet full"
                      onClick={() => location.reload()}
                    >
                      <RefreshCw size={15} /> Check again
                    </button>
                  </div>
                ) : (
                  options.map((connector, i) => (
                    <button
                      className={(i ? "outline" : "accent") + " full"}
                      key={connector.uid}
                      disabled={waiting}
                      onClick={() => connect.mutate({ connector })}
                    >
                      {waiting
                        ? "Check your wallet"
                        : connector.id === "injected"
                          ? "Connect browser wallet"
                          : "Connect " + connector.name}{" "}
                      <ArrowRight size={17} />
                    </button>
                  ))
                )}
                {!absent && (
                  <a
                    href={auditor ? "/demo.html#audit" : "/demo.html#intro"}
                    className="minor-link"
                  >
                    Explore without a wallet
                  </a>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </>
  );
}
export default function Live(props: { auditor: boolean }) {
  return (
    <WagmiProvider config={wallet}>
      <QueryClientProvider client={query}>
        <Connect {...props} />
      </QueryClientProvider>
    </WagmiProvider>
  );
}
