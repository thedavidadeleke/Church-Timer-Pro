import React from 'react';

interface ChurchTimerLogoProps {
  size?: number;
  className?: string;
}

export const APP_LOGO_URL = '/assets/aistudio/Church_Timer_Pro_22bec7f4.png';

export const ChurchTimerLogo: React.FC<ChurchTimerLogoProps> = ({
  size = 40,
  className = '',
}) => {
  return (
    <img
      src={APP_LOGO_URL}
      width={size}
      height={size}
      alt="Church Timer Pro"
      className={`object-contain shrink-0 select-none ${className}`}
      draggable={false}
    />
  );
};
