import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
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
      className="min-h-screen w-full bg-[#060A13] text-white flex flex-col items-center justify-center px-6 py-12 relative overflow-hidden"
      data-testid="splash-screen"
      data-splash-phase={phase}
    >
      {/* Cinematic breathing Gemini-gradient radial backdrop */}
      <div
        className="pointer-events-none absolute top-1/4 left-1/2 w-[920px] h-[520px] rounded-full blur-3xl animate-cinema-aurora"
        style={{
          background:
            'radial-gradient(circle, rgba(66,133,244,0.28) 0%, rgba(139,92,246,0.22) 38%, rgba(236,72,153,0.14) 68%, transparent 100%)',
        }}
      />

      <div className="relative z-10 max-w-2xl w-full flex flex-col items-center text-center">
        {/* Two-Stage Cinematic Reveal */}
        <div className="min-h-[270px] w-full flex flex-col items-center justify-center">
          {isBrandStage ? (
            <div
              key="splash-brand"
              className={`flex flex-col items-center transition-all duration-500 ${
                phase === 'brand-fading'
                  ? 'opacity-0 scale-95 blur-[6px]'
                  : 'opacity-100 scale-100 animate-cinema-reveal'
              }`}
              data-testid="splash-phase-brand"
            >
              <div className="p-6 rounded-[2rem] bg-white/[0.06] border border-white/15 backdrop-blur-md shadow-2xl mb-7 text-white">
                <ChurchTimerLogo size={108} />
              </div>
              <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-tight text-white">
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
                <div className="p-5 rounded-3xl bg-white/95 border border-white/20 shadow-2xl mb-6">
                  <img
                    src={churchLogoDataUrl}
                    alt={`${churchName} logo`}
                    referrerPolicy="no-referrer"
                    className="max-h-24 max-w-[260px] object-contain"
                  />
                </div>
              )}

              <h2 className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-white text-balance">
                {churchName || 'Living Impact Christian Centre'}
              </h2>
            </div>
          )}
        </div>

        {/* Scripture Verse */}
        <div className="mt-6 flex flex-col items-center gap-1.5 max-w-lg">
          <p className="text-lg sm:text-xl font-medium text-slate-200 text-balance">
            Let all things be done decently and in order
          </p>
          <span className="text-xs sm:text-sm font-semibold tracking-wider text-slate-400">
            1 Corinthians 14:40
          </span>
        </div>

        {/* Sleek Gemini-gradient timeline bar */}
        <div className="mt-9 w-full max-w-xs h-1 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full w-full rounded-full animate-progress-sweep-long"
            style={{
              background:
                'linear-gradient(90deg, #4285F4 0%, #8B5CF6 38%, #EC4899 72%, #FBBC04 100%)',
            }}
          />
        </div>

        <button
          type="button"
          onClick={onEnter}
          className="mt-7 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <span>Enter Console</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
