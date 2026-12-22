// Each column is a historical observation. Selecting it never changes the viewer.
const fields = ["Before grant", "During access", "After revocation"];
const auditor = grant.peer;
const observed = [before, reading, after];
const displayTime = (e) => new Date(e.at).toISOString().slice(11, 19);
const expiry = { at: grant.expiry * 1000 };
const maxHours = Math.ceil((expiry.at - grant.at) / 3600000);
const dates = (e) =>
  new Date(e.at).toISOString().slice(0, 10) + " · " + time(e);
const auditorValues = observed.map((o) =>
  o.outcome === "active" ? shareCount(o) : "No access",
);
const audits = [
  {
    name: "Treasury",
    title: "You kept control",
    text: "You could still verify your shares after revoking access.",
    cells: [
      [
        "shares",
        shareCount(credit),
        "Verified by the treasury",
        credit,
        "The treasury checked its own balance privately before granting access.",
      ],
      [
        "wallet",
        "Owner access",
        "Ownership retained",
        grant,
        "The treasury kept control. The auditor could read eligible share values without gaining any spending rights.",
      ],
      [
        "shares",
        shareCount(ownerAgain),
        "Verified after revocation",
        ownerAgain,
        "The treasury signed a fresh request and read the same share balance after the auditor’s access ended.",
      ],
    ],
    scope: ["Cash stays private", "You control spending"],
  },
  {
    name: "Public",
    title: "The grant is public",
    text: "Anyone can see who got access and when it ended.",
    cells: [
      [
        "private",
        "Encrypted",
        "Share transfer",
        byKind.claim,
        "The public claim shows the beneficiary and an encrypted transfer. The balance stays encrypted.",
      ],
      [
        "private",
        "Encrypted",
        "Public grant",
        grant,
        "The receipt identifies the auditor, share token and expiry. It contains no decrypted balance.",
      ],
      [
        "private",
        "Encrypted",
        "Public revocation",
        revoke,
        "The receipt shows when the treasury ended the permission. It reveals no share balance.",
      ],
    ],
    scope: ["Cash encrypted", "Shares encrypted"],
  },
  {
    name: "Auditor",
    title: "Revoked after " + minutes + " min",
    text: 'The treasury stopped new reads. <span class="sentence">Saved copies remain.</span>',
    cells: [
      [
        "private",
        auditorValues[0],
        "No permission yet",
        before,
        "The app checked the auditor’s permission and stopped before requesting the share balance.",
      ],
      [
        "shares",
        auditorValues[1],
        "Read-only access",
        reading,
        "With a separate wallet, the auditor signed a read request for the treasury’s shares. The cash balance was outside the grant.",
      ],
      [
        "private",
        auditorValues[2],
        "Access revoked",
        after,
        "The next permission check blocked a fresh read. Ending access cannot erase copies the auditor already saved.",
      ],
    ],
    scope: ["Cash stayed hidden", "No spending rights"],
  },
];
function moment(cell, i) {
  const [asset, value, title] = cell;
  const unlocked = auditView === 2 && i === 1;
  const hidden = asset === "private";
  const seal = unlocked
    ? '<img class="seal" alt="" src="' + images.allowed + '">'
    : "";
  return (
    '<button class="moment ' +
    (unlocked ? "open" : hidden ? "closed" : "owned") +
    '" data-phase="' +
    i +
    '" aria-haspopup="dialog" title="' +
    title +
    '">' +
    '<span class="when">' +
    fields[i] +
    "</span>" +
    '<span class="coin"><img class="token" src="' +
    images[asset] +
    '" alt="" draggable="false">' +
    seal +
    "</span>" +
    "<strong>" +
    value +
    '</strong><span class="more-check">' +
    icon("info") +
    "Details</span></button>"
  );
}
function auditArt(lens) {
  const bridge =
    '<span class="audit-path" aria-hidden="true">' + icon("next") + "</span>";
  return (
    '<div class="moments" role="group" aria-label="' +
    lens.name +
    ' view of vault shares">' +
    lens.cells.map(moment).join(bridge) +
    "</div>" +
    '<div class="scope"><span>' +
    icon("hidden") +
    lens.scope[0] +
    "</span><span>" +
    icon(auditView === 2 ? "stop" : auditView === 1 ? "lock" : "wallet") +
    lens.scope[1] +
    "</span></div>"
  );
}
function windowMark(event, label) {
  return (
    '<a class="edge ' +
    event.kind +
    '" href="' +
    tx(event) +
    '" target="_blank" rel="noopener noreferrer" aria-label="' +
    label +
    " at " +
    time(event) +
    ', open transaction">' +
    "<span>" +
    icon(event === grant ? "unlock" : "lock") +
    label +
    icon("external") +
    '</span><time datetime="' +
    new Date(event.at).toISOString() +
    '">' +
    time(event) +
    "</time></a>"
  );
}
function renderAudit() {
  const lens = audits[auditView];
  $("#scene").innerHTML = auditArt(lens);
  $(".canvas").dataset.lens = lens.name;
  const auditorView = lens.name === "Auditor";
  const label = auditorView
    ? icon("wallet") + "Auditor’s wallet"
    : icon("audit") + "Auditor access";
  const badge = auditorView
    ? icon("clock") + "Up to " + maxHours + "h"
    : icon("lock") + "Revoked";
  prompt.innerHTML =
    '<div class="kind">' +
    label +
    '<span class="access-badge">' +
    badge +
    "</span></div>" +
    "<h2>" +
    lens.title +
    '</h2><p id="insight">' +
    lens.text +
    "</p>" +
    '<div class="window" aria-label="Public permission transactions">' +
    windowMark(grant, "Granted") +
    '<span class="duration" aria-hidden="true"></span>' +
    windowMark(revoke, "Revoked") +
    "</div>";
  $("#event").textContent = "Delegated decryption";
  $("#evidence").innerHTML =
    '<span>Treasury</span><button data-receipt="grant">Grant ' +
    icon("ledger") +
    '</button><button data-receipt="revoke">Revocation ' +
    icon("ledger") +
    "</button>";
  const publicOnly = auditView === 1;
  const checks = publicOnly
    ? ""
    : '<div class="onchain checks">' +
      "<div><h3>Recorded wallet checks</h3><p>These observations come from two wallets. The receipts confirm the permission changes. They contain no decrypted balance.</p></div>" +
      fmt([
        ["Auditor · no permission", time(before)],
        ["Auditor · shares read", time(reading)],
        ["Cash · permission absent", time(scope)],
        ["Auditor · blocked again", time(after)],
        ["Treasury · new read", time(ownerAgain)],
      ]) +
      "</div>";
  $("#explain").innerHTML =
    '<div class="explanation"><section><h3>What did the auditor get?</h3><p>The treasury granted permission for the share contract for up to ' +
    maxHours +
    " hours. The auditor signed with a separate wallet. Zama checked both the delegation and the treasury’s right to read the encrypted value.</p></section>" +
    "<section><h3>What stayed private?</h3><p>The permission covered eligible share values, including earlier activity. It excluded cUSDC and gave no spending rights. Revocation stops new reads once synchronized. It cannot erase saved copies.</p></section></div>" +
    '<div class="onchain">' +
    fmt([
      ["Treasury", addr(run.owner)],
      ["Auditor", addr(auditor)],
      ["Share contract", addr(run.shareToken)],
      ["Access control list", addr(grant.target)],
    ]) +
    fmt([
      ["Granted", link(tx(grant), time(grant))],
      ["Scheduled expiry", dates(expiry)],
      ["Revoked", link(tx(revoke), time(revoke))],
      ["Actual duration", minutes + " minutes"],
    ]) +
    "</div>" +
    checks;
}
function receiptDialog(event) {
  const granting = event.kind === "grant";
  dialog(
    granting ? "Access granted" : "Access revoked",
    '<div class="kind">' +
      icon("ledger") +
      "Receipt " +
      (run.events.indexOf(event) + 1) +
      " of " +
      run.events.length +
      " · Confirmed</div>" +
      fmt([
        ["Sent by treasury", addr(event.actor)],
        ["Auditor", addr(event.peer)],
        ["Share token", addr(run.shareToken)],
        ["Access control list", addr(event.target)],
        [
          "Block · Log",
          Number(event.block).toLocaleString("en-US") + " · " + event.index,
        ],
        ["Recorded", dates(event)],
        granting
          ? ["Scheduled expiry", dates(expiry)]
          : ["Access lasted", minutes + " minutes"],
      ]) +
      '<div class="choice">' +
      link(tx(event), "View transaction") +
      '<button id="review-audit">Compare all three stages ' +
      icon("next") +
      "</button></div>",
  );
  $("#review-audit").onclick = () => visit("audit");
}
function checkDialog(i) {
  const lens = audits[auditView];
  const [, value, title, event, text] = lens.cells[i];
  const facts = [
    ["View", lens.name],
    ["Vault shares", value],
    ["Recorded", dates(event)],
  ];
  if (auditView === 2) {
    facts.splice(1, 0, ["Auditor wallet", addr(auditor)]);
    if (i === 1) facts.push(["Cash permission", "None · " + time(scope)]);
  }
  dialog(
    title,
    '<div class="kind">' +
      icon(event.hash ? "ledger" : "eye") +
      fields[i] +
      (event.hash ? " · On-chain" : " · Wallet check") +
      "</div><p>" +
      text +
      "</p>" +
      fmt(facts) +
      (event.hash
        ? '<div class="choice">' +
          link(tx(event), "View transaction") +
          "</div>"
        : ""),
  );
}
$("#scene").onclick = (e) => {
  const button = e.target.closest("[data-phase]");
  if (button) checkDialog(Number(button.dataset.phase));
};
$("#evidence").onclick = (e) => {
  const b = e.target.closest("[data-receipt]");
  if (b) receiptDialog(byKind[b.dataset.receipt]);
};
