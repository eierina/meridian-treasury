export function Brand() {
  return (
    <a className="brand" href="#">
      <img width="39" height="39" src="/mark.svg" alt="" />
      Meridian<span>Treasury</span>
    </a>
  );
}
export function Landscape() {
  return (
    <svg
      viewBox="0 0 760 460"
      className="art"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="sun">
          <stop stopColor="#f4d296" />
          <stop offset="1" stopColor="#dfa660" />
        </radialGradient>
        <linearGradient id="wash">
          <stop stopColor="#103431" />
          <stop offset=".43" stopColor="#103431" stopOpacity="0" />
        </linearGradient>
        <pattern id="grain" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 0h6" stroke="#103431" strokeWidth="1.7" />
        </pattern>
      </defs>
      <g fill="none" stroke="#d7bb83" strokeWidth=".8" opacity=".38">
        {[125, 170, 215, 260, 305].map((r) => (
          <circle key={r} r={r} cx="474" cy="214" />
        ))}
        <path
          d="M474 0V440M115 214H760M250 438L698 -10M250 -10L698 438"
          strokeDasharray="3 7"
        />
      </g>
      <circle cx="474" cy="214" r="95" fill="url(#sun)" />
      <circle cx="474" cy="214" r="95" fill="url(#grain)" />
      {[0, 1, 2].map((j) => (
        <g
          key={j}
          stroke={["#9aba97", "#87bda0", "#c0d6a5"][j]}
          strokeWidth="1"
        >
          {Array.from({ length: 50 }, (_, i) => {
            const y = j * 66 + i * 5;
            const d =
              j === 0
                ? "M-50 150 Q140 190 265 242 T550 224 Q710 90 810 144"
                : j === 1
                  ? "M-30 320 Q190 54 394 204 T830 174"
                  : "M-40 140 Q150 286 389 219 T808 140";
            return (
              <path
                key={i}
                d={d + "V620H-50Z"}
                transform={
                  "translate(" + -i * 1.6 + " " + (y + i * i * 0.023) + ")"
                }
                fill="#103431"
                strokeOpacity={0.56 - i * 0.006}
              />
            );
          })}
        </g>
      ))}
      <path
        d="M627 66l2 9 10 2-10 2-2 10-2-10-10-2 10-2zM310 106l1 5 5 1-5 1-1 5-1-5-5-1 5-1z"
        fill="#ffe1a0"
      />
      <rect width="760" height="460" fill="url(#wash)" />
    </svg>
  );
}
