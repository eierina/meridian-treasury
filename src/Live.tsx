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
import { ArrowRight, Wallet, Unplug, LockKeyhole } from "lucide-react";
import type { Address } from "viem";
import { CHAIN, short } from "./network";
import { url } from "./chain";
import { Brand } from "./art";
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
  return (
    <>
      <header>
        <div className="shell bar">
          <Brand />
          <nav className="tabs">
            <a className={!auditor ? "active" : ""} href="#live">
              Treasury
            </a>
            <a href="#public">Explorer</a>
            <a className={auditor ? "active" : ""} href="#auditor">
              Auditor
            </a>
          </nav>
          <div className="row">
            <span
              className={
                isConnected && chainId !== CHAIN ? "badge warn" : "network"
              }
              title={
                isConnected
                  ? "Network reported to this site by the wallet"
                  : "Required network"
              }
            >
              {isConnected
                ? chainId === CHAIN
                  ? "Ethereum Sepolia · " + chainId
                  : "Wrong network · " + chainId
                : "Ethereum Sepolia"}
            </span>
            {address && (
              <button
                className="outline small"
                onClick={() => disconnect.mutate({})}
                title="Disconnect"
              >
                <Unplug size={15} />
                {short(address)}
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="shell">
        {isConnected && address && chainId === CHAIN ? (
          <Session key={address} owner={address} auditor={auditor} />
        ) : (
          <section className="card connect">
            <Wallet size={29} />
            <div className="eyebrow">
              {auditor ? "Auditor" : "Treasury"} · Sepolia
            </div>
            <h2>
              {address ? "Switch to Ethereum Sepolia" : "Connect a test wallet"}
            </h2>
            {address && (
              <p>
                The wallet reported chain {chainId} to Meridian. This vault runs
                on Ethereum Sepolia ({CHAIN}). Check the network assigned to
                this site.
              </p>
            )}
            <p>
              {auditor
                ? "Use a separate auditor account to read an authorized share balance. You will sign a message with this wallet."
                : "Use a dedicated browser wallet with Sepolia ETH for gas. Every transaction needs your approval."}
            </p>
            {address ? (
              <button
                disabled={change.isPending}
                onClick={() => change.mutate({ chainId: CHAIN })}
              >
                Switch network <ArrowRight size={16} />
              </button>
            ) : (
              options.map((connector) => (
                <button
                  key={connector.uid}
                  disabled={connect.isPending || status === "reconnecting"}
                  onClick={() => connect.mutate({ connector })}
                >
                  {connect.isPending
                    ? "Check your wallet"
                    : connector.id === "injected"
                      ? "Connect browser wallet"
                      : connector.name}
                  <ArrowRight size={16} />
                </button>
              ))
            )}
            {(change.error || connect.error) && (
              <p role="alert">
                Could not connect. Unlock your wallet, allow this site and
                select Ethereum Sepolia.
              </p>
            )}
            <small>
              <LockKeyhole size={15} /> Keep your recovery phrase in your
              wallet.
            </small>
            <a href="/demo.html#intro" className="link">
              Open wallet-free replay
            </a>
          </section>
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
