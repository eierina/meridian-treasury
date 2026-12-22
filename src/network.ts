import type { Address, Hex } from "viem";
export const CHAIN = 11155111;
export const contracts = {
  usdc: "0x9b5Cd13b8eFbB58Dc25A05CF411D8056058aDFfF",
  asset: "0x7c5BF43B851c1dff1a4feE8dB225b87f2C223639",
  batcher: "0x5964855395836727Cf62E32d534B54Ccd855eB03",
  redeem: "0xd06F2a95A810F25745f9dCC1EBb8755877A81726",
  vault: "0x8c309e5F28CA7fAdE124ac2436F8d476bd6C6f74",
  share: "0x9A4Ae4951A756B4742ba3a330911af6c1502eA70",
  acl: "0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D",
} as const satisfies Record<string, Address>;
export const explorer = "https://eth-sepolia.blockscout.com";
export const txLink = (hash: Hex) => explorer + "/tx/" + hash;
export const same = (a?: string | null, b?: string | null) =>
  Boolean(a && b && a.toLowerCase() === b.toLowerCase());
export const short = (a: string) => a.slice(0, 6) + "…" + a.slice(-4);
export function units(value: bigint | string) {
  const raw = String(value).padStart(7, "0");
  const fraction = raw.slice(-6).replace(/0+$/, "");
  return (
    BigInt(raw.slice(0, -6)).toLocaleString("en-US") +
    (fraction ? "." + fraction : "")
  );
}
export function amountIn(raw: string) {
  if (!/^\d{1,14}(?:\.\d{0,6})?$/.test(raw)) return 0n;
  const [whole, part = ""] = raw.split(".");
  const value = BigInt(whole + part.padEnd(6, "0"));
  return value <= 2n ** 64n - 1n ? value : 0n;
}
export const utc = (date: number) =>
  new Date(date).toISOString().slice(5, 19).replace("T", " · ") + " UTC";
export const VAULT_ID = "steakhouse-usdc-high-yield";
export const vault = {
  id: VAULT_ID,
  chainId: CHAIN,
  batchers: { deposit: contracts.batcher, redeem: contracts.redeem },
} as const;
