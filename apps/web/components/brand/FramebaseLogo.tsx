interface FramebaseLogoProps {
  size?: number;
  className?: string;
}

export function FramebaseLogo({ size = 36, className = "" }: FramebaseLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect
        width="36"
        height="36"
        rx="10"
        fill="var(--fb-primary)"
      />
      <path
        d="M9 13.5V10.5C9 9.67157 9.67157 9 10.5 9H13.5"
        stroke="var(--fb-on-primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M22.5 9H25.5C26.3284 9 27 9.67157 27 10.5V13.5"
        stroke="var(--fb-on-primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M27 22.5V25.5C27 26.3284 26.3284 27 25.5 27H22.5"
        stroke="var(--fb-on-primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M13.5 27H10.5C9.67157 27 9 26.3284 9 25.5V22.5"
        stroke="var(--fb-on-primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect
        x="13"
        y="13"
        width="10"
        height="10"
        rx="2.5"
        stroke="var(--fb-on-primary)"
        strokeWidth="2"
      />
      <circle
        cx="18"
        cy="18"
        r="2.2"
        fill="var(--fb-on-primary)"
      />
    </svg>
  );
}
