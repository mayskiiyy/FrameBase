import { useId } from "react";

interface FramebaseLogoProps {
  size?: number;
  className?: string;
}

export function FramebaseLogo({ size = 36, className = "" }: FramebaseLogoProps) {
  const gradId = useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 transition-transform duration-200 ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF9747" />
          <stop offset="55%" stopColor="#E06214" />
          <stop offset="100%" stopColor="#A94400" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="11" fill={`url(#${gradId})`} />
      <rect
        x="2.5"
        y="2.5"
        width="35"
        height="35"
        rx="10.5"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1"
      />
      <path
        d="M11.5 23.5V14C11.5 12.6193 12.6193 11.5 14 11.5H23.5"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M28.5 16.5V26C28.5 27.3807 27.3807 28.5 26 28.5H16.5"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.92"
      />
      <rect
        x="16.25"
        y="16.25"
        width="7.5"
        height="7.5"
        rx="2.25"
        fill="#FFFFFF"
      />
      <circle cx="27.25" cy="12.75" r="2" fill="#FFFFFF" fillOpacity="0.9" />
    </svg>
  );
}
