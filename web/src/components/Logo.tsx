/** The MyPoshtell house logo with its name, as on the app icon (web/public/icon.svg). */
export function Logo({ className = 'logo' }: { className?: string }) {
  return (
    <svg className={className} viewBox="118 136 276 216" role="img" aria-label="MyPoshtell">
      <g fill="none" stroke="currentColor" strokeWidth="9" strokeLinejoin="miter">
        <path d="M166 232 L256 146 L346 232" />
        <path d="M188 211 V316 M324 211 V316" />
        <path d="M210 250 L256 205 L302 250" />
        <path d="M223 237 V316 M289 237 V316" />
        <path d="M247 226 V316 M265 226 V316" />
        <path d="M176 316 H336" />
      </g>
      <text
        x="259.25"
        y="349"
        textAnchor="middle"
        fill="currentColor"
        fontFamily="Poppins, 'Segoe UI', sans-serif"
        fontWeight="500"
        fontSize="25"
        letterSpacing="6.5"
      >
        MY POSHTELL
      </text>
    </svg>
  );
}
