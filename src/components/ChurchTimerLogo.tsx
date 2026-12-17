import React, { useId } from 'react';

interface ChurchTimerLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom stopwatch-with-cross SVG logo using vibrant Gemini-inspired multi-stop gradients.
 * The top lap/plunger crown forms a sculpted cross integrated directly into the stopwatch ring.
 */
export const ChurchTimerLogo: React.FC<ChurchTimerLogoProps> = ({
  size = 40,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const ringGradId = `ctp-ring-${uid}`;
  const crossGradId = `ctp-cross-${uid}`;
  const glowGradId = `ctp-glow-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={ringGradId} x1="8" y1="10" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4285F4" />
          <stop offset="36%" stopColor="#8B5CF6" />
          <stop offset="68%" stopColor="#EC4899" />
          <stop offset="100%" stopColor="#FBBC04" />
        </linearGradient>

        <linearGradient id={crossGradId} x1="22" y1="4" x2="44" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34A853" />
          <stop offset="35%" stopColor="#4285F4" />
          <stop offset="72%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#EA4335" />
        </linearGradient>

        <radialGradient id={glowGradId} cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor="#4285F4" stopOpacity="0.14" />
          <stop offset="65%" stopColor="#8B5CF6" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#EC4899" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft ambient inner dial tint */}
      <circle cx="32" cy="36" r="19.5" fill={`url(#${glowGradId})`} />

      {/* Top stopwatch crown stem & wide rounded button */}
      <path
        d="M32 7.5V14.5"
        stroke={`url(#${crossGradId})`}
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M25.5 7H38.5"
        stroke={`url(#${crossGradId})`}
        strokeWidth="6"
        strokeLinecap="round"
      />

      {/* Side lap button at ~2 o'clock */}
      <path
        d="M47 19L51 15"
        stroke={`url(#${ringGradId})`}
        strokeWidth="5.2"
        strokeLinecap="round"
      />
      <path
        d="M49.5 13L53.5 17"
        stroke={`url(#${ringGradId})`}
        strokeWidth="4.6"
        strokeLinecap="round"
      />

      {/* Thick stopwatch outer bezel ring */}
      <circle
        cx="32"
        cy="36"
        r="20"
        stroke={`url(#${ringGradId})`}
        strokeWidth="6"
      />

      {/* Bold clock tick marks at 12, 3, 6, 9 */}
      <line x1="32" y1="20.5" x2="32" y2="24" stroke="#4285F4" strokeWidth="3.2" strokeLinecap="round" />
      <line x1="47.5" y1="36" x2="44" y2="36" stroke="#8B5CF6" strokeWidth="3.2" strokeLinecap="round" />
      <line x1="32" y1="51.5" x2="32" y2="48" stroke="#EC4899" strokeWidth="3.2" strokeLinecap="round" />
      <line x1="16.5" y1="36" x2="20" y2="36" stroke="#4285F4" strokeWidth="3.2" strokeLinecap="round" />

      {/* Bold precision stopwatch sweep hand from center toward 2 o'clock */}
      <path
        d="M32 36L41.5 26"
        stroke="currentColor"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <circle cx="32" cy="36" r="4" fill={`url(#${ringGradId})`} />
    </svg>
  );
};
