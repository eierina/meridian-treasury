const $ = (s) => document.querySelector(s);
const each = (s, f) => document.querySelectorAll(s).forEach(f);
const icons = {
  person:
    '<circle cx="12" cy="8" r="4"/><path d="M4.5 21v-1a6 6 0 0 1 6-5.8h3a6 6 0 0 1 6 5.8v1"/>',
  eth: '<path d="M12 1L4.6 12 12 9z" fill="#adbfff"/><path d="M12 1l7.4 11L12 9z" fill="#879aff"/><path d="M12 9l7.4 3L12 16.3 4.6 12z" fill="#6c80e6"/><path d="M12 17.9L4.6 13.5 12 23z" fill="#b9c9ff"/><path d="M12 17.9l7.4-4.4L12 23z" fill="#8799ee"/>',
  usdc: '<circle cx="12" cy="12" r="12" fill="#2775ca"/><path d="M14.75 9C14.3 6.5 9.3 6.7 9.3 9.7c0 3.2 5.6 1.35 5.6 4.7 0 2.73-5.3 3.1-5.8.4M12 6v1.2m0 9.5V18M9.3 4.5a8 8 0 0 0 0 15M14.7 4.5a8 8 0 0 1 0 15" stroke="#fff" stroke-width="1.55"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  pause: '<path d="M9 6v12M15 6v12" stroke-width="3"/>',
  ledger:
    '<path d="M5 3l2 1.5L9 3l3 1.5L15 3l2 1.5L19 3v18l-2-1.5L15 21l-3-1.5L9 21l-2-1.5L5 21Z M9 9h6m-6 4h6"/>',
  play: '<circle cx="12" cy="12" r="9"/><path d="M10 8l6 4-6 4Z" fill="currentColor" stroke="none"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  wallet:
    '<path d="M20 9V7H5a2 2 0 0 1 0-4h12v4M3 5v13a2 2 0 0 0 2 2h15v-4"/><rect x="14" y="10" width="7" height="6" rx="2"/><path d="M17 13h.1"/>',
  audit:
    '<path d="M12 2Q7 6 4 6v6q0 6 8 10 8-4 8-10V6Q17 6 12 2ZM8.5 12l2.5 2.5 4.5-5"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  eye: '<path d="M2 12Q12 -4 22 12Q12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  next: '<path d="M4 12h16M13 5l7 7-7 7"/>',
  back: '<path d="M20 12H4M11 5l-7 7 7 7"/>',
  layers: '<path d="M2 7l10-5 10 5-10 5-10-5ZM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  external: '<path d="M6 18L18 6M6 6h12v12"/>',
  tick: '<path stroke-width="2.6" d="M5 12l5 5L19 7"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  unlock:
    '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0M12 14v3"/>',
  hidden:
    '<path d="M3 3l18 18M6 6Q3 8 1.5 12q5.5 8.5 14.5 6M10 5q7-1 12.5 7-1.6 2.4-3.5 4M9 10a3.5 3.5 0 0 0 5 5"/>',
  stop: '<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/>',
  close: '<path d="M6 6l12 12M6 18L18 6"/>',
  signature:
    '<path d="M3 16c7-5 13-16 7-13S2 24 11 14c0 1-1 6 4 0 1 2 3 2 6 1M3 20h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  restart: '<path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/>',
};
function icon(k) {
  return (
    '<svg class="icon ' +
    k +
    '" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="' +
    (["eth", "usdc"].includes(k) ? "none" : "currentColor") +
    '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    icons[k] +
    "</svg>"
  );
}
each("[data-icon]", (n) => (n.innerHTML = icon(n.dataset.icon)));
const stages = [
  "Intro",
  "Balance",
  "Shield",
  "Read balance",
  "Deposit",
  "Settle",
  "Audit",
];
const byKind = Object.fromEntries(run.events.map((e) => [e.kind, e]));
const local = (kind) => run.observations.filter((e) => e.kind === kind);
const [initialCheck, credit] = local("verify"),
  [before, after] = local("denied");
const [opening] = local("reveal"),
  [reading] = local("read"),
  [scope] = local("excluded"),
  [ownerAgain] = local("recheck");
const { grant, revoke } = byKind;
const minutes = (revoke.at - grant.at) / 60000;
const shareCount = (entry) => units(entry.amount) + " shares";
const isOwner = (e) => e.actor.toLowerCase() === run.owner.toLowerCase();
$("#ledger b").textContent = run.events.length;
const units = (val) =>
  (Number(val) / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 });
const cash = units(byKind.mint.amount) + " USDC";
const total = units(byKind.finalize.amount) + " USDC";
const deposit = units(byKind.join.amount);
// The recording builder verifies a single deposit and a matching settlement.
// Derive the observer's inference from public receipts alone.
const inferredDeposit = units(byKind.finalize.amount) + " cUSDC";
const estimatedReserve =
  units(BigInt(byKind.wrap.amount) - BigInt(byKind.finalize.amount)) + " cUSDC";
// The payroll allocation is a business plan, not a recorded cash read.
const plannedReserve =
  units(BigInt(byKind.mint.amount) - BigInt(byKind.join.amount)) + " USDC";
const batch = "#" + byKind.join.batchId;
const deposits = run.joinCount + " deposit" + (run.joinCount === 1 ? "" : "s");
const wait = (a, b) =>
  Math.round((byKind[b].at - byKind[a].at) / 60000) + " min";
const steps = [
  { key: "intro", group: 0, action: "The treasury plan" },
  {
    key: "mint",
    publicTitle: "A public balance",
    publicNext: "See the approval",
    group: 1,
    action: "Your balance is public",
    label: "Opening balance",
    scene: ["wallet", "Your wallet", cash, "usdc", "What others see", cash],
    views: [
      "A supplier you paid can look up your entire USDC balance.",
      "Anyone can follow this wallet’s USDC transfers.",
      "You can read this balance without asking for access.",
    ],
    next: "Protect your balance",
    tech: "The treasury wallet called mint on Ethereum Sepolia to set up the opening balance for this recording. A company with USDC in its wallet starts here.",
    access:
      "The transfer shows the amount and recipient publicly. The funds in this recording have no monetary value and the vault pays no real yield.",
  },
  {
    key: "approve",
    publicTitle: "A public spending limit",
    publicNext: "See the conversion",
    group: 2,
    action: "Set a conversion limit",
    label: "Approve conversion",
    scene: [
      "wallet",
      "Treasury wallet",
      cash,
      "limit",
      "Conversion limit",
      cash,
    ],
    views: [
      "You set a limit now. Funds move at conversion.",
      "Anyone can see how much the contract may convert.",
      "This approval gives you no access to private balances.",
    ],
    next: "See the conversion",
    tech: "An ERC-20 approval sets an allowance for the cUSDC wrapper on the USDC contract. The owner is the treasury wallet. The wrapper can use the allowance when converting the tokens.",
    access:
      "The spending limit is public. No right to decrypt is created by this approval.",
  },
  {
    key: "wrap",
    publicTitle: "The conversion is public",
    publicNext: "Follow the wallet",
    group: 2,
    action: "Shield your USDC",
    label: "Convert to cUSDC",
    scene: [
      "usdc",
      "Public conversion",
      cash,
      "private",
      "New cUSDC balance",
      "Encrypted",
    ],
    views: [
      "Zama encrypts your balance. The conversion is public.",
      "You see the conversion while the balance stays encrypted.",
      "You can see the conversion but can’t read the new balance.",
    ],
    next: "Check your balance",
    tech: "The wrapper uses the allowance to convert USDC into confidential USDC (cUSDC). The token contract updates the holder’s encrypted cUSDC balance. The wrap event and the resulting account balance reference distinct values.",
    access:
      "The token contract can compute on the encrypted balance and authorizes the holder to read it. The event permissions below describe the wrap value. Timing can suggest the size of a later deposit.",
  },
  {
    key: "read",
    publicTitle: "A private balance check",
    publicNext: "See the deposit",
    group: 3,
    action: "Read your balance",
    label: "Opening check",
    scene: [
      "private",
      "cUSDC balance",
      "Encrypted",
      "permit",
      "Wallet signature",
      "Read only",
    ],
    views: [
      "A signature lets you see the balance without moving funds.",
      "You see no signature or balance on-chain.",
      "The treasurer’s signature gives you no access.",
    ],
    next: "Preview signature request",
    tech: "Meridian requests the cUSDC and share balances. A signed permit identifies the holder and relevant contracts. The permit includes a start time, a duration and the client’s public key. The key management service checks permissions and sends a result only the corresponding client key can open.",
    access:
      "The recorded check identifies the starting share position. No wallet signature or cash balance is stored in this replay. A deposit requires its own transaction.",
  },
  {
    key: "join",
    publicTitle: "An encrypted deposit",
    group: 4,
    action: "Queue the deposit",
    label: "Join batch " + batch,
    scene: [
      "wallet",
      "Your deposit",
      deposit + " cUSDC",
      "private",
      "Amount on receipt",
      "Encrypted",
    ],
    views: [
      "The receipt hides the amount. The batch total may reveal it.",
      "You see the sender. The amount is encrypted.",
      "Permission to read shares won’t reveal this entry.",
    ],
    next: "Follow the batch",
    tech: "The wallet encrypts the amount before sending a transaction to cUSDC. The deposit batcher adds the contribution to an encrypted total. Its Joined event records the account, batch ID and encrypted reference. The batcher identifies the destination vault.",
    access:
      "The batcher can compute on this entry and authorizes the owner to decrypt it. An observer cannot read the number from the event. One deposit in a batch can still be identified from the final total.",
  },
  {
    key: "dispatch",
    publicTitle: "The batch closes",
    group: 5,
    action: "No signature needed",
    label: "Close batch " + batch,
    scene: [
      "batch",
      "Batch closed by",
      "External account",
      "vault",
      "Public USDC vault",
      "Awaiting total",
    ],
    views: [
      "Keepers close the batch so the vault can receive a public total.",
      "The vault needs a single public total for the batch.",
      "Closing the group gives you no access to individual amounts.",
    ],
    next: "See the total",
    tech:
      "After " +
      wait("join", "dispatch") +
      ", an external account closed the batch through Multicall3. Other accounts handled closure, settlement and the claim without another treasury transaction. The vault accepts ordinary USDC, so the wrapper requested public decryption of the combined amount.",
    access:
      "The cUSDC contract authorized itself and the batcher on the unwrap reference. The entries below show those permissions during this step. They do not specify an expiry. Individual deposit references remain encrypted. The next receipt records the public total.",
  },
  {
    key: "finalize",
    group: 5,
    action: "Only " + deposits,
    label: "Settle the batch",
    scene: [
      "vault",
      "Public total · " + batch,
      total,
      "private",
      "Inferred deposit",
      inferredDeposit,
    ],
    views: [
      "Your deposit stays encrypted. The total reveals its size.",
      "You can infer the amount without decrypting it.",
      "You can infer the deposit without reading the shares.",
    ],
    next: "Follow the shares",
    tech:
      "An external account submitted the aggregate through Multicall3. The wrapper validated the decryption proof. The batcher sent " +
      total +
      " to the public vault and set the batch rate. We counted " +
      deposits +
      " across all Joined events for " +
      batch +
      ", from before the batch opened through the claim.",
    access:
      "The receipt keeps the individual amount encrypted. Here the public total equals the only deposit. The public conversion also lets an observer estimate the remaining cash. More deposits can make inference harder, but do not guarantee privacy.",
  },
  {
    key: "claim",
    publicTitle: "Shares delivered",
    publicNext: "Check what’s visible",
    group: 5,
    action: "Check your shares",
    label: "Claim vault shares",
    scene: [
      "vault",
      "Beneficiary",
      "Treasury",
      "shares",
      "Share balance",
      "Encrypted",
    ],
    views: [
      "The receipt shows delivery. Your wallet checks the amount.",
      "You see the recipient. The share amount stays encrypted.",
      "You need permission to read the share balance.",
    ],
    next: "See the private check",
    tech: "Anyone can trigger this claim for the recorded beneficiary. The batcher applies the public rate to the encrypted position. The share token transfers confidential shares. The caller does not acquire a right to read the treasury balance.",
    access:
      "The event grants below are for the share transfer. The balance is separate. To reconcile, the treasury checks the amount was positive, the position cleared and the change in shares matches the settled deposit.",
  },
  {
    key: "verify",
    publicTitle: "The balance is encrypted",
    publicNext: "See the public grant",
    group: 5,
    action: "Shares received",
    label: "Private share check",
    scene: [
      "wallet",
      "Your deposit",
      deposit + " cUSDC",
      "shares",
      "Your vault balance",
      shareCount(credit),
    ],
    views: [
      "Your wallet verified one share for every USDC deposited.",
      "You can see delivery, but the balance is encrypted.",
      "You still need permission to read the shares.",
    ],
    next: "See the auditor’s view",
    tech: "Meridian checked the treasury’s deposit, the claim for this batch and the cleared position. The increase from the opening share balance matched the settlement rate. The token for these vault shares is cbbqUSDC.",
    access:
      "The treasury used its own wallet to decrypt the share balance. The first check retained only an encrypted reference. The second recorded an amount for that same position. Neither read generated a transaction.",
  },
  {
    key: "audit",
    group: 6,
    action: "Auditor access",
    next: "Restart replay",
  },
];
const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
const tx = (e) => "https://eth-sepolia.blockscout.com/tx/" + e.hash;
const time = (e) => new Date(e.at).toISOString().slice(11, 19) + " UTC";
const link = (href, label) =>
  '<a target="_blank" rel="noopener noreferrer" href="' +
  href +
  '">' +
  label +
  icon("external") +
  "</a>";
const addr = (a) =>
  link("https://eth-sepolia.blockscout.com/address/" + a, short(a));
const fmt = (items) =>
  "<dl>" +
  items
    .map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>")
    .join("") +
  "</dl>";
const modal = $("#modal");
let index = 0,
  view = 0,
  auditView = 2,
  failed = false;
const prompt = $("#prompt");
const step = () => steps[index];
function setIndex(key) {
  // Keep the original receipt identifier and existing #mint bookmarks working.
  const eventKey = key === "balance" ? "mint" : key;
  const pos = steps.findIndex((s) => s.key === eventKey);
  index = pos < 0 ? 0 : pos;
  failed = false;
  $("#more").open = false;
  render();
  if (window.scrollY > 0) window.scrollTo(0, 0);
}
function visit(key) {
  if (modal.open) modal.close();
  const route = key === "mint" ? "balance" : key;
  if (location.hash === "#" + route) setIndex(route);
  else location.hash = route;
}
function buttonState(i, s) {
  const done = i < s.group;
  return (
    '<button data-stage="' +
    i +
    '" ' +
    (i === s.group ? 'aria-current="step"' : "") +
    ' class="' +
    (done ? "done" : "") +
    '"><b>' +
    (done ? icon("tick") : i) +
    "</b><span>" +
    stages[i] +
    "</span></button>"
  );
}
// The opening plan, public settlement, and the recorded auditor read.
const plans = {
  owner: {
    role: ["person", "You're the treasurer"],
    heading: ["Earn on USDC.", "Protect balances."],
    why: "Zama encrypts balances so you control who can read them.",
    funds: ["wallet", "Business wallet", cash],
    reserve: ["payday", "Payroll reserve", plannedReserve],
    invest: ["vault", "Vault deposit", deposit + " USDC"],
  },
  public: {
    role: ["globe", "Public view"],
    heading: ["One deposit.", "A public total."],
    why: "The entry is encrypted. The total reveals its size.",
    funds: ["wallet", "Public conversion", cash],
    reserve: ["private", "Cash balance", "Encrypted"],
    invest: ["vault", "Public total", total],
  },
  audit: {
    role: ["audit", "Auditor view"],
    heading: ["Verify shares.", "No cash access."],
    why: "The auditor checked the investment without moving money.",
    funds: ["permit", "Read access", minutes + " minutes"],
    reserve: ["denied", "Cash balance", "No access"],
    invest: ["allowed", "Verified", shareCount(reading)],
  },
};
function showPlan(key) {
  const plan = plans[key];
  view = key === "public" ? 1 : 0;
  auditView = key === "public" ? 1 : 2;
  $("#begin").href = key === "audit" ? "#audit" : "#balance";
  $("#begin").innerHTML =
    {
      owner: "Follow the deposit",
      public: "Follow the public view",
      audit: "See the auditor’s view",
    }[key] + icon("next");
  $("#overview").dataset.lens = key;
  each("[data-plan]", (b) =>
    b.setAttribute("aria-pressed", String(b.dataset.plan === key)),
  );
  $("#persona").innerHTML = icon(plan.role[0]) + plan.role[1];
  $("#planTitle").innerHTML =
    plan.heading[0] + "<br><span>" + plan.heading[1] + "</span>";
  $("#why").textContent = plan.why;
  for (const name of ["funds", "reserve", "invest"]) {
    const [asset, label, value] = plan[name];
    const node = $(".fork ." + name);
    node.querySelector("img").src = images[asset];
    node.querySelector("span").textContent = label;
    node.querySelector("strong").textContent = value;
  }
}
each("[data-plan]", (b) => (b.onclick = () => showPlan(b.dataset.plan)));
function setView(i) {
  each("[data-view]", (b) =>
    b.setAttribute("aria-pressed", String(Number(b.dataset.view) === i)),
  );
  if (step().key === "audit") {
    auditView = i;
    renderAudit();
    return;
  }
  view = i;
  const s = step(),
    points = [...s.scene];
  let flow = "send";
  if (s.key === "read") {
    flow = view === 0 ? "send" : "block";
    if (view !== 0)
      points.splice(
        3,
        3,
        "denied",
        view === 1 ? "Public ledger" : "Auditor",
        "No read access",
      );
  }
  if (s.key === "mint" || s.key === "approve") flow = "equal";
  if (s.key === "mint" && view !== 0) points[1] = "Treasury wallet";
  if (s.key === "approve")
    points[4] = ["Conversion limit", "Public limit", "Approved limit"][view];
  if (s.key === "wrap")
    points[4] = ["Your cUSDC balance", "Wallet balance", "Treasury balance"][
      view
    ];
  if (s.key === "dispatch")
    points[1] = ["Batch closed by", "Public sender", "Closed by"][view];
  if (s.key === "finalize") flow = "equal";
  if (s.key === "join" && view !== 0)
    points.splice(0, 3, "wallet", "Sender", "Treasury");
  if (s.key === "verify" && view !== 0) {
    points.splice(
      0,
      6,
      "shares",
      "Vault shares",
      "Encrypted",
      "denied",
      view === 1 ? "Public" : "Auditor",
      "No access",
    );
    flow = "block";
  }
  const cap = (i) =>
    "<div><span>" +
    points[i + 1] +
    "</span><strong>" +
    (points[i + 2] === "Encrypted" ? icon("lock") : "") +
    points[i + 2] +
    "</strong></div>";
  $("#scene").classList.toggle("inference", s.key === "finalize");
  $("#scene").innerHTML =
    illustration(points[0], points[3], flow) +
    '<div class="legend">' +
    cap(0) +
    cap(3) +
    "</div>";
  showObjects(points[0], points[3]);
  if (!failed) $("#insight").textContent = s.views[view];
}
const narrative = (s, e) => {
  const facts = e
    ? [
        ["Sender", addr(e.actor)],
        ["Called", addr(e.target)],
        [
          "Block · Log",
          Number(e.block).toLocaleString("en-US") + " · " + e.index,
        ],
        [
          "Recorded",
          new Date(e.at).toISOString().slice(0, 10) + " · " + time(e),
        ],
      ]
    : [];
  if (e && !isOwner(e)) facts[1][1] = "Multicall3 " + addr(e.target);
  if (s.key === "join")
    facts.push(["Deposit batcher", addr(run.batcher)], ["Batch", batch]);
  if (s.key === "dispatch") {
    const joined = byKind.join,
      before = Math.round((joined.at - joined.openedAt) / 60000);
    facts.push(
      ["Batch opened", time({ at: joined.openedAt })],
      ["Before deposit", before + " min"],
      ["Until close", wait("join", "dispatch")],
      ["Deposit to claim", wait("join", "claim")],
    );
  }
  if (s.key === "finalize")
    facts.push(
      ["USDC vault", addr(run.vault)],
      ["Shares per USDC", units(e.rate)],
      ["Joined events for " + batch, String(run.joinCount)],
      [
        "Blocks checked",
        run.blockRange.map((n) => n.toLocaleString("en-US")).join(" – "),
      ],
    );
  if (s.key === "claim") facts.push(["Share token", addr(run.shareToken)]);
  if (s.key === "claim") facts.unshift(["Beneficiary", addr(run.owner)]);
  return (
    '<div class="explanation"><section><h3>What happens</h3><p>' +
    s.tech +
    "</p></section><section><h3>Who has access?</h3><p>" +
    s.access +
    "</p></section></div>" +
    (e
      ? '<div class="onchain">' +
        fmt(facts) +
        '<div class="identifiers"><span>Transaction hash</span><code>' +
        e.hash +
        "</code>" +
        (e.handle
          ? "<span>Encrypted reference</span><code>" + e.handle + "</code>"
          : "") +
        (e.grants?.length
          ? "<span>" +
            (s.key === "dispatch"
              ? "Accounts authorized during this step"
              : "Accounts authorized on this reference") +
            '</span><div class="links">' +
            e.grants.map(addr).join("") +
            "</div>"
          : "") +
        "</div></div>"
      : "")
  );
};
function timing(s) {
  const phases = [
    ["join", "Queued"],
    ["dispatch", "Closed"],
    ["finalize", "Settled"],
    ["claim", "Claimed"],
  ];
  const current = phases.findIndex(([key]) => s.key === key);
  if (current < 0) return "";
  const parts = phases.map(([key, label], i) => {
    const gap =
      i === 0
        ? ""
        : '<span class="' +
          (i <= current ? "past" : "") +
          '">' +
          wait(phases[i - 1][0], key).replace(" min", "m") +
          "</span>";
    return (
      gap +
      '<a href="#' +
      key +
      '" ' +
      (current === i ? 'aria-current="step"' : "") +
      ' class="' +
      (i <= current ? "past" : "") +
      '" title="' +
      time(byKind[key]) +
      '"><b></b>' +
      label +
      "</a>"
    );
  });
  return (
    '<div class="timing" role="group" aria-label="Recorded batch timeline">' +
    parts.join("") +
    "</div>"
  );
}
function render() {
  const s = step(),
    e = byKind[s.key],
    read = s.key === "read",
    audit = s.key === "audit",
    verify = s.key === "verify";
  const progress = $("#progress");
  progress.innerHTML = stages.map((_, i) => buttonState(i, s)).join("<hr>");
  const intro = s.key === "intro";
  $("#overview").hidden = !intro;
  $(".canvas").hidden = intro;
  $(".canvas").classList.toggle("audit-step", audit);
  $(".inspector").classList.toggle("audit-detail", audit);
  $(".inspector").hidden = intro;
  const publicView = !intro && !audit && view === 1;
  const title = publicView && s.publicTitle ? s.publicTitle : s.action;
  document.title = title + " · Meridian Treasury";
  if (intro) {
    showPlan(view === 1 ? "public" : "owner");
    return;
  }
  $("#back").disabled = index === 0;
  $("#next").innerHTML =
    (failed
      ? "Retry signature preview"
      : publicView && s.publicNext
        ? s.publicNext
        : s.next) + icon(audit ? "restart" : "next");
  if (audit) {
    $("#scene").classList.remove("inference");
    setView(auditView);
    return;
  }
  const kind = read
    ? "Read permit"
    : verify
      ? "Private check"
      : {
          mint: "Opening balance",
          approve: "Approval",
          wrap: "Conversion",
          join: "Deposit",
          dispatch: "Batch close",
          finalize: "Settlement",
          claim: "Claim",
        }[s.key];
  const substeps = steps.filter((x) => x.group === s.group);
  const position =
    substeps.length > 1
      ? " · " + (substeps.indexOf(s) + 1) + "/" + substeps.length
      : "";
  const subtitle = e
    ? "Receipt " +
      (run.events.indexOf(e) + 1) +
      " of " +
      run.events.length +
      " · " +
      (isOwner(e) ? "Treasury" : "External account")
    : "Treasury · Private check";
  const tag = read
    ? "signature"
    : verify
      ? "audit"
      : s.key === "dispatch"
        ? "clock"
        : "ledger";
  const support = failed
    ? '<div class="error" role="alert">No deposit was sent. Check your wallet.</div>'
    : '<p id="insight"></p>';
  const status =
    s.key === "claim"
      ? "Claim confirmed"
      : verify
        ? "Verified"
        : read
          ? "Check recorded"
          : "Confirmed";
  const state = failed
    ? '<span class="simulated">Error preview</span>'
    : publicView && (read || verify)
      ? '<span class="simulated">' + icon("lock") + "Off-chain</span>"
      : '<span class="verified">' + icon("tick") + status + "</span>";
  prompt.innerHTML =
    '<div class="kind">' +
    icon(tag) +
    kind +
    position +
    state +
    "</div><h2>" +
    (failed ? "Signature incomplete" : title) +
    "</h2>" +
    support +
    timing(s);
  $("#event").textContent = subtitle;
  $("#explain").innerHTML =
    narrative(s, e) +
    (verify
      ? '<div class="onchain">' +
        fmt([
          ["Treasury", addr(run.owner)],
          ["Share token", addr(run.shareToken)],
          ["First check", time(initialCheck)],
          ["Repeated check", time(credit)],
        ]) +
        "<div><h3>Recorded wallet checks</h3><p>These are local observations. Only the claim and settlement can be checked against public receipts.</p></div></div>"
      : "");
  $("#evidence").innerHTML = e
    ? "<span>" +
      time(e) +
      "</span>" +
      link(
        tx(e),
        '<span class="txword">View transaction</span><code>' +
          short(e.hash) +
          "</code>",
      )
    : "<span>" + time(read ? opening : credit) + "</span><b>Off-chain</b>";
  setView(view);
}
function dialog(title, body) {
  modal.innerHTML =
    '<div class="dialogtop"><h2 id="modalHeading">' +
    title +
    '</h2><button id="close" aria-label="Close dialog">' +
    icon("close") +
    "</button></div>" +
    body;
  $("#close").onclick = () => modal.close();
  modal.showModal();
}
function signature() {
  if (failed) {
    failed = false;
    render();
  }
  dialog(
    "A read-only signature",
    '<div class="kind">' +
      icon("signature") +
      'Signature preview · No wallet request</div><p>The wallet checked both balances. <span class="sentence">This preview omits the amounts.</span></p>' +
      fmt([
        ["Account", short(run.owner)],
        ["Action", "Read balances"],
        ["Scope", "cUSDC and vault shares"],
        ["Validity", "Time-limited permit"],
        ["Gas or transfer", "None"],
      ]) +
      '<div class="choice"><button id="accept">Continue to deposit ' +
      icon("next") +
      '</button><button id="reject">Show a signing error</button></div>',
  );
  $("#accept").onclick = () => visit("join");
  $("#reject").onclick = () => {
    modal.close();
    failed = true;
    render();
    $("#next").focus({ preventScroll: true });
  };
}
function vaultSummary() {
  const side = (asset, label, name) =>
    '<div><img src="' +
    images[asset] +
    '" alt=""><span>' +
    label +
    "</span><strong>" +
    name +
    "</strong></div>";
  return (
    '<div class="vault-flow">' +
    side("usdc", "Vault receives", "USDC") +
    icon("next") +
    side("shares", "You receive", "Shares") +
    '</div><p>Shares represent your investment. <span class="sentence">Redeem them to withdraw.</span></p>' +
    fmt([
      ["Deposit to delivery", wait("join", "claim") + " in this run"],
      ["Estimated cash left", estimatedReserve],
      ["Withdrawals", "Not in this demo"],
    ]) +
    '<div class="vault-network">' +
    icon("eth") +
    "Sepolia · No real funds or yield</div>"
  );
}
$("#vault").onclick = () => {
  dialog(
    "Steakhouse USDC",
    vaultSummary() +
      '<details class="vault-contracts"><summary>Contract addresses' +
      icon("down") +
      "</summary>" +
      fmt([
        ["Treasury", addr(run.owner)],
        ["USDC", addr(byKind.mint.target)],
        ["cUSDC", addr(byKind.wrap.target)],
        ["Deposit batcher", addr(run.batcher)],
        ["Vault", addr(run.vault)],
        ["Share token", addr(run.shareToken)],
      ]) +
      '<div class="choice">' +
      link(
        "https://docs.zama.org/protocol/addresses/testnet/apps",
        "Zama contract addresses",
      ) +
      "</div></details>",
  );
  const contracts = $(".vault-contracts");
  contracts.ontoggle = () => {
    if (contracts.open) contracts.scrollIntoView({ block: "nearest" });
  };
};
const receiptLabel = (e) =>
  ({ grant: "Grant auditor access", revoke: "Revoke auditor access" })[
    e.kind
  ] || steps.find((s) => s.key === e.kind).label;
$("#ledger").onclick = () =>
  dialog(
    "Transaction receipts",
    "<p>" +
      run.events.length +
      ' transactions on Ethereum Sepolia. Private reads happen off-chain.</p><div class="transactions">' +
      run.events
        .map(
          (e, i) =>
            '<div><button data-visit="' +
            e.kind +
            '"><b>' +
            String(i + 1).padStart(2, "0") +
            "</b><div>" +
            receiptLabel(e) +
            "<small>" +
            time(e) +
            " · " +
            (isOwner(e) ? "Treasury" : short(e.actor)) +
            "</small></div></button>" +
            link(tx(e), short(e.hash)) +
            "</div>",
        )
        .join("") +
      "</div>",
  );
modal.onclick = (e) => {
  const child = e.target.closest("[data-visit]");
  if (child) {
    const key = child.dataset.visit;
    if (key === "grant" || key === "revoke") {
      modal.close();
      receiptDialog(byKind[key]);
    } else visit(key);
  }
  if (e.target === modal) {
    const b = modal.getBoundingClientRect();
    if (
      e.clientX < b.left ||
      e.clientX > b.right ||
      e.clientY < b.top ||
      e.clientY > b.bottom
    )
      modal.close();
  }
};
$("#back").onclick = () => {
  if (index) visit(steps[index - 1].key);
};
$("#next").onclick = () => {
  if (step().key === "audit") view = 0;
  if (step().key === "read" && view !== 1) return signature();
  if (step().key === "verify") auditView = view === 1 ? 1 : 2;
  visit(steps[(index + 1) % steps.length].key);
};
$("#progress").onclick = (e) => {
  const b = e.target.closest("[data-stage]");
  if (b) visit(steps.find((s) => s.group === Number(b.dataset.stage)).key);
};
each("[data-view]", (b) => {
  b.onclick = () => {
    const nextView = Number(b.dataset.view);
    if (step().key === "audit") {
      setView(nextView);
      return;
    }
    if (view === nextView) return;
    view = nextView;
    auditView = view === 1 ? 1 : 2;
    failed = false;
    render();
  };
});
/*audit*/
$("#more").ontoggle = () => {
  if ($("#more").open)
    $("#more").scrollIntoView({
      block: "nearest",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
};
window.onhashchange = () => {
  if (modal.open) modal.close();
  setIndex(location.hash.slice(1));
};
initMotion();
setIndex(location.hash.slice(1));
