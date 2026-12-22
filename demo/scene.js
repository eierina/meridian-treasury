// The diagram is derived from the selected event and observer.
// A moving asset, an authorization and a blocked read have distinct connectors.
const palette = {
  usdc: "#388aff",
  private: "#a377ff",
  wallet: "#aaff53",
  limit: "#51afff",
  permit: "#ae88ff",
  batch: "#9a63ff",
  vault: "#428eff",
  shares: "#9580fa",
  allowed: "#4af4c9",
  denied: "#ff7892",
};
const sprite = {};
for (const [key, src] of Object.entries(images)) {
  sprite[key] = new Image();
  sprite[key].src = src;
  sprite[key].alt = "";
  sprite[key].draggable = false;
}
const draw = (count, fn) =>
  Array.from({ length: count }, (_, i) => fn(i)).join("");
function orbit(cx, color) {
  return `<g transform="translate(${cx} 220)" fill="none" stroke="${color}">
    <ellipse rx="101" ry="17" stroke-opacity=".53"/>
    <ellipse rx="124" ry="24" stroke-opacity=".26"/>
    <ellipse rx="136" ry="29" stroke-dasharray="1 5" stroke-opacity=".5"/>
    <ellipse rx="95" ry="16" stroke-width="2.2" stroke-opacity=".38" filter="url(#soft)"/>
    <ellipse rx="106" ry="22" stroke="none" fill="url(#shade)"/>
    <path d="M-94 15 Q-10 34 66 20" stroke-opacity=".72"/>
    <circle cx="66" cy="20" r="2" fill="#ecf1ff" stroke-width="1.5"/>
  </g>`;
}
function field(key, beam) {
  return `<div class="orb ${beam}" style="--rgb:${palette[key]}"><div class="halo"></div></div>`;
}
function illustration(left, right, flow) {
  const block = flow === "block",
    hold = flow === "equal";
  const a = palette[left],
    b = palette[right];
  const glyph = block
    ? "M-6 -6L6 6M-6 6L6 -6"
    : hold
      ? "M-7 -3H7M-7 3H7"
      : "M-7 0H7M1 -6L7 0 1 6";
  const rays = draw(12, (i) => {
    const f = i - 5.5;
    return `<path id="ray${i}" d="M204 ${128 + f * 10} C285 ${128 + f * 10} 274 ${128 - f * 1.6} 320 128 S382 ${128 + f * 9} 438 ${128 + f * 9}"/>`;
  });
  const sparks = draw(37, (i) => {
    const x = ((i * 67) % 620) + 10,
      y = ((i * 43) % 204) + 16;
    return `<circle class="spark" cx="${x}" cy="${y}" r="${i % 5 === 0 ? 1.8 : 0.95}" fill="${i % 4 === 0 ? "#dde6ff" : x < 320 ? a : b}" style="animation-delay:-${i * 0.22}s"/>`;
  });
  return `<div class="art" aria-hidden="true">
    ${field(left, "source")}${field(right, "sink")}
    <svg viewBox="0 0 640 256" class="bridge">
      <defs>
        <linearGradient id="tint"><stop stop-color="${a}"/><stop offset=".5" stop-color="#f8f6ff"/><stop offset="1" stop-color="${b}"/></linearGradient>
        <radialGradient id="shade"><stop stop-color="#000212" stop-opacity=".93"/><stop offset="1" stop-color="#060812" stop-opacity="0"/></radialGradient>
        <filter id="soft" x="-60%" y="-100%" width="220%" height="300%"><feGaussianBlur stdDeviation="3"/></filter>
        <g id="bundle">${rays}</g>
      </defs>
      ${orbit(157, a)}${orbit(483, b)}
      <g fill="none" stroke="url(#tint)" stroke-width="1.05">
        <use href="#bundle" opacity="${block ? 0.085 : 0.26}"/>
        ${block || hold ? "" : draw(10, (i) => `<use href="#ray${i + 1}" class="stream" stroke-width="${i % 3 === 0 ? 2.45 : 1.75}" stroke-dasharray="${(i % 3) + 3} ${87 + i * 7}" style="animation-delay:-${i * 0.135}s"/>`)}
        <path d="M241 128H399" stroke-width="2" stroke-dasharray="2 7"/>
        <path d="M233 128H407" stroke-width="5" filter="url(#soft)" opacity=".34"/>
      </g>
      <g transform="translate(320 128)" fill="none">
        <circle r="23" stroke="${block ? b : "#535c78"}" fill="#111523" stroke-width="1.4"/>
        <path d="${glyph}" stroke="${block ? b : "#f4f6ff"}" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.25"/>
      </g>
      ${sparks}
    </svg>
  </div>`;
}
function showObjects(left, right) {
  for (const [side, key] of [
    ["source", left],
    ["sink", right],
  ]) {
    const target = document.querySelector(".orb." + side);
    target.appendChild(sprite[key]);
  }
}
function initMotion() {
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const toggles = document.querySelectorAll("#motion,#introMotion");
  const area = document.body;
  function mode(still) {
    area.classList.toggle("still", still);
    for (const toggle of toggles) {
      toggle.innerHTML = icon(still ? "play" : "pause");
      toggle.title = still ? "Play animation" : "Pause animation";
      toggle.setAttribute("aria-label", toggle.title);
    }
  }
  mode(media.matches);
  for (const toggle of toggles)
    toggle.onclick = () => mode(!area.classList.contains("still"));
  media.addEventListener("change", () => mode(media.matches));
}
