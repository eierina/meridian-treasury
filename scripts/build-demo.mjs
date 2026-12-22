// Bundle the guided replay as a single page that also works over file://.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { contracts, same } from "../src/network.ts";
import { parseRun } from "../src/recording.ts";

const text = (path) => readFileSync(path, "utf8");
const dataUrl = (type, path) =>
  "data:" + type + ";base64," + readFileSync(path, "base64");
const inline = (data) => JSON.stringify(data).replaceAll("<", "\\u003c");

// Keep wallet checks distinct from receipts. Only the demonstration fields
// go into the page, even if a recording contains additional local metadata.
const input = JSON.parse(text("src/recordings/demo.json"));
const run = parseRun(input);
const { joinCount, blockRange, shareToken, vault } = input;
const observations = input.observations.map(
  ({ kind, at, outcome, amount }) => ({ kind, at, outcome, amount }),
);
assert(same(shareToken, contracts.share) && same(vault, contracts.vault));
assert.equal(joinCount, 1);
assert.deepEqual(
  run.events.map((e) => e.kind),
  [
    "mint",
    "approve",
    "wrap",
    "join",
    "dispatch",
    "finalize",
    "claim",
    "grant",
    "revoke",
  ],
);
assert.deepEqual(
  observations.map((e) => e.kind),
  [
    "reveal",
    "verify",
    "denied",
    "verify",
    "read",
    "excluded",
    "denied",
    "recheck",
  ],
);
const [, , , join, , settlement, claim, grant, revoke] = run.events;
const [, , before, verified, read, excluded, after, owner] = observations;
assert.equal(join.amount, settlement.amount);
assert.equal(
  (BigInt(join.amount) * BigInt(settlement.rate)) / 1000000n,
  BigInt(verified.amount),
);
assert.equal(verified.amount, read.amount);
assert.equal(owner.amount, read.amount);
assert.deepEqual(
  [before.outcome, read.outcome, excluded.outcome, after.outcome],
  ["inactive", "active", "inactive", "inactive"],
);
assert(same(grant.peer, revoke.peer) && !same(grant.peer, run.owner));
assert(
  claim.at < before.at && before.at < verified.at && verified.at < grant.at,
);
assert(grant.at < read.at && read.at < excluded.at && excluded.at < revoke.at);
assert(
  revoke.at < grant.expiry * 1000 &&
    revoke.at < after.at &&
    after.at < owner.at,
);

const fonts = [
  [
    "Inter",
    "100 900",
    "@fontsource-variable/inter",
    "inter-latin-wght-normal.woff2",
  ],
  [
    "Plex",
    "500",
    "@fontsource/ibm-plex-mono",
    "ibm-plex-mono-latin-500-normal.woff2",
  ],
];
const licenses = [];
const styles = fonts.map(([name, weight, pkg, file]) => {
  const root = "node_modules/" + pkg;
  const src = dataUrl("font/woff2", root + "/files/" + file);
  licenses.push(text(root + "/LICENSE"));
  return `@font-face{font-family:${name};font-weight:${weight};font-display:swap;src:url(${src}) format('woff2')}`;
});
const objects = [
  "usdc",
  "private",
  "wallet",
  "permit",
  "batch",
  "vault",
  "shares",
  "allowed",
  "denied",
  "limit",
  "payday",
];
const images = Object.fromEntries(
  objects.map((key) => [
    key,
    dataUrl("image/png", "demo/rendered/" + key + ".png"),
  ]),
);
const parts = {
  fonts: styles.join("\n"),
  styles: text("demo/style.css") + "\n" + text("demo/audit.css"),
  run: inline({
    ...run,
    joinCount,
    blockRange,
    shareToken,
    vault,
    observations,
  }),
  objects: inline(images),
  art: text("demo/scene.js"),
  app: text("demo/journey.js").replace("/*audit*/", () =>
    text("demo/audit.js"),
  ),
};
let html = text("demo/layout.html");
for (const [key, content] of Object.entries(parts)) {
  const marker = "/*" + key + "*/";
  assert(html.includes(marker), "Missing template marker " + marker);
  html = html.replace(marker, () => content);
}
html +=
  "\n<!-- Font licenses\n" +
  licenses.join("\n").replaceAll("--", "- -") +
  "\n-->\n";
writeFileSync("public/demo.html", html);
