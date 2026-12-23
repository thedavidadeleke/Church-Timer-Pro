import React, { useEffect, useRef, useState } from 'react';
import { ChurchTimerLogo } from './ChurchTimerLogo';

interface SplashScreenProps {
  churchName: string;
  churchLogoDataUrl: string | null;
  onEnter: () => void;
}

type SplashPhase = 'brand' | 'brand-fading' | 'church' | 'church-fading';

export const SplashScreen: React.FC<SplashScreenProps> = ({
  churchName,
  churchLogoDataUrl,
  onEnter,
}) => {
  const [phase, setPhase] = useState<SplashPhase>('brand');
  const onEnterRef = useRef(onEnter);
  onEnterRef.current = onEnter;

  useEffect(() => {
    const fadeBrandTimer = window.setTimeout(() => {
      setPhase('brand-fading');
    }, 1800);

    const showChurchTimer = window.setTimeout(() => {
      setPhase('church');
    }, 2300);

    const fadeChurchTimer = window.setTimeout(() => {
      setPhase('church-fading');
    }, 4400);

    const finishTimer = window.setTimeout(() => {
      onEnterRef.current();
    }, 4850);

    return () => {
      window.clearTimeout(fadeBrandTimer);
      window.clearTimeout(showChurchTimer);
      window.clearTimeout(fadeChurchTimer);
      window.clearTimeout(finishTimer);
    };
  }, []);

  const isBrandStage = phase === 'brand' || phase === 'brand-fading';

  return (
    <div
      className="min-h-screen w-full bg-white text-black flex flex-col items-center justify-center px-6 py-12 relative overflow-hidden"
      data-testid="splash-screen"
      data-splash-phase={phase}
    >
      <div className="relative z-10 max-w-2xl w-full flex flex-col items-center text-center">
        {/* Two-Stage Clean Reveal on Pure White Background */}
        <div className="min-h-[260px] w-full flex flex-col items-center justify-center">
          {isBrandStage ? (
            <div
              key="splash-brand"
              className={`flex flex-col items-center transition-all duration-500 ${
                phase === 'brand-fading'
                  ? 'opacity-0 scale-95 blur-[4px]'
                  : 'opacity-100 scale-100 animate-cinema-reveal'
              }`}
              data-testid="splash-phase-brand"
            >
              <div className="mb-6">
                <ChurchTimerLogo size={120} />
              </div>
              <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-black">
                Church Timer Pro
              </h1>
            </div>
          ) : (
            <div
              key="splash-church"
              className={`flex flex-col items-center transition-all duration-500 w-full ${
                phase === 'church-fading'
                  ? 'opacity-0 scale-105 blur-[4px]'
                  : 'opacity-100 scale-100 animate-cinema-reveal'
              }`}
              data-testid="splash-phase-church"
            >
              {churchLogoDataUrl && (
                <img
                  src={churchLogoDataUrl}
                  alt={`${churchName} logo`}
                  referrerPolicy="no-referrer"
                  className="max-h-28 max-w-[280px] object-contain mb-6"
                />
              )}

              <h2 className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-black text-balance">
                {churchName || 'Living Impact Christian Centre'}
              </h2>
            </div>
          )}
        </div>

        {/* Scripture Verse */}
        <div className="mt-6 flex flex-col items-center gap-1.5 max-w-lg">
          <p className="text-lg sm:text-xl font-medium text-neutral-900 text-balance">
            Let all things be done decently and in order
          </p>
          <span className="text-xs sm:text-sm font-semibold tracking-wider text-neutral-600">
            1 Corinthians 14:40
          </span>
        </div>

        {/* Sleek timeline bar */}
        <div className="mt-9 w-full max-w-xs h-1 rounded-full bg-neutral-200 overflow-hidden">
          <div
            className="h-full w-full rounded-full animate-progress-sweep-long"
            style={{
              background: 'linear-gradient(90deg, #F59E0B 0%, #F97316 50%, #EF4444 100%)',
            }}
          />
        </div>
      </div>
    </div>
  );
};
