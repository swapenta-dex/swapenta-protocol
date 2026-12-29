/** The pentagon and logo that open the site. The same five sides track a transaction in TxPanel. */
export function Emblem() {
  const sides = "M200 18 383 151 313 366 87 366 17 151Z";
  return (
    <div className="emblem">
      <svg viewBox="0 0 400 400" aria-hidden>
        <defs>
          <linearGradient id="neon" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#22d3ff" /><stop offset=".45" stopColor="#5a8cff" /><stop offset="1" stopColor="#b44dff" /></linearGradient>
          <radialGradient id="floor"><stop offset="0" stopColor="#3b6bff" stopOpacity=".6" /><stop offset="1" stopColor="#3b6bff" stopOpacity="0" /></radialGradient>
          <filter id="blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="11" /></filter>
        </defs>
        <ellipse cx="200" cy="370" rx="200" ry="26" fill="url(#floor)" />
        <path d={sides} fill="none" stroke="url(#neon)" strokeWidth="13" strokeLinejoin="round" filter="url(#blur)" opacity=".9" />
        <path d={sides} fill="none" stroke="url(#neon)" strokeWidth="5" strokeLinejoin="round" />
        <path d={sides} fill="none" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" opacity=".6" />
      </svg>
      <img src="/logo.webp" alt="" width={560} height={560} />
    </div>
  );
}
