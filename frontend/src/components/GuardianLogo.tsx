import { useId } from "react";

/** Guardian KYA mark: a gold-edged shield with a pre-flight check stroke. */
export function GuardianLogo({ size = 36, className }: { size?: number; className?: string }) {
  const gid = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden className={className}>
      <defs>
        <linearGradient id={gid} x1="8" y1="3" x2="32" y2="37" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FCD34D" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path
        d="M20 3 L34 8.5 V19 C34 27.5 28.2 33.8 20 37 C11.8 33.8 6 27.5 6 19 V8.5 Z"
        fill="#0F1522"
        stroke={`url(#${gid})`}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M20 8.6 L28.6 12 V19.2 C28.6 24.7 25 28.7 20 30.9 C15 28.7 11.4 24.7 11.4 19.2 V12 Z"
        fill={`url(#${gid})`}
        opacity="0.13"
      />
      <path d="M14.6 19.6 L18.4 23.3 L25.6 15.7" stroke={`url(#${gid})`} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
