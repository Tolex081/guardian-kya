/**
 * Guardian KYA mark: a shield drawn as one hairline, crossed by a trace that settles flat,
 * the moment a scope triggers and the signal locks. Single colour, no fill.
 */
export function GuardianLogo({
  size = 36,
  className,
  color = "#7FE0A0",
}: {
  size?: number;
  className?: string;
  color?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden className={className}>
      <path
        d="M20 3.5 L33.5 8.6 V19 C33.5 27.2 28 33.4 20 36.5 C12 33.4 6.5 27.2 6.5 19 V8.6 Z"
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 21 H14.2 L16.4 15.2 L19.2 26.4 L22 17.6 L23.8 21 H29.5"
        stroke={color}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
