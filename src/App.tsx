import { useEffect, useMemo, useRef, useState } from 'react';
import { FeedbackWidget } from './components/FeedbackWidget';
import { ImportProgramModal } from './components/ImportProgramModal';
import { OperatorConsole } from './components/OperatorConsole';
import { PhoneRemote } from './components/PhoneRemote';
import { ServiceReportModal } from './components/ServiceReportModal';
import { SettingsModal } from './components/SettingsModal';
import { SplashScreen } from './components/SplashScreen';
import { StageDisplay } from './components/StageDisplay';
import { useTimerSync, type ClientRole } from './hooks/useTimerSync';

const ACTIVE_SESSION_KEY = 'church-timer-pro:active-session';

function getInitialRouteParams() {
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view');
  const autostart = params.get('autostart') === '1';

  const role: ClientRole =
    viewParam === 'stage' ? 'stage' : viewParam === 'remote' ? 'remote' : 'console';

  let sessionId = (params.get('session') || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
  if (!sessionId) {
    try {
      sessionId = localStorage.getItem(ACTIVE_SESSION_KEY) || 'SUNDAY-MAIN';
    } catch {
      sessionId = 'SUNDAY-MAIN';
    }
  } else {
    try {
      localStorage.setItem(ACTIVE_SESSION_KEY, sessionId);
    } catch {
      // Ignore storage error
    }
  }

  return { role, sessionId, autostart };
}

export default function App() {
  const initial = useMemo(() => getInitialRouteParams(), []);
  const [sessionId, setSessionId] = useState(initial.sessionId);
  const [inAppStageView, setInAppStageView] = useState(false);

  const { state, readout, nowMs, wsConnected, presence, dispatch } = useTimerSync(
    sessionId,
    initial.role,
  );

  const [showSplash, setShowSplash] = useState<boolean>(
    () =>
      initial.role === 'console' &&
      !initial.autostart &&
      state.settings.showSplashOnLaunch,
  );
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const prevFinishedRef = useRef<boolean>(state.isFinished);

  useEffect(() => {
    if (initial.role === 'console' && !prevFinishedRef.current && state.isFinished) {
      setIsReportOpen(true);
    }
    prevFinishedRef.current = state.isFinished;
  }, [initial.role, state.isFinished]);

  const consoleTheme = state.settings.consoleTheme || 'light';
  const timerFont = state.settings.timerFont || 'jetbrains';

  useEffect(() => {
    document.documentElement.setAttribute('data-console-theme', consoleTheme);
    document.documentElement.setAttribute('data-timer-font', timerFont);
    const isDarkConsole =
      consoleTheme === 'dark' ||
      consoleTheme === 'indigo' ||
      consoleTheme === 'emerald' ||
      consoleTheme === 'monochrome';
    document.documentElement.classList.toggle('dark', isDarkConsole);
  }, [consoleTheme, timerFont]);

  const handleChangeSessionId = (nextRaw: string) => {
    const cleaned = nextRaw.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);
    if (!cleaned) return;
    try {
      localStorage.setItem(ACTIVE_SESSION_KEY, cleaned);
    } catch {
      // Ignore
    }
    setSessionId(cleaned);
  };

  // Dedicated External Stage Display route (?view=stage)
  if (initial.role === 'stage') {
    return (
      <StageDisplay
        state={state}
        readout={readout}
        nowMs={nowMs}
        onToggleTheme={() =>
          dispatch({
            type: 'UPDATE_SETTINGS',
            patch: { stageTheme: state.settings.stageTheme === 'light' ? 'dark' : 'light' },
          })
        }
      />
    );
  }

  // Dedicated Phone Remote route (?view=remote)
  if (initial.role === 'remote') {
    return (
      <PhoneRemote
        state={state}
        readout={readout}
        wsConnected={wsConnected}
        dispatch={dispatch}
      />
    );
  }

  // Full-bleed in-app Pulpit View toggle
  if (inAppStageView) {
    return (
      <StageDisplay
        state={state}
        readout={readout}
        nowMs={nowMs}
        onExitStage={() => setInAppStageView(false)}
        onToggleTheme={() =>
          dispatch({
            type: 'UPDATE_SETTINGS',
            patch: { stageTheme: state.settings.stageTheme === 'light' ? 'dark' : 'light' },
          })
        }
      />
    );
  }

  return (
    <>
      {showSplash ? (
        <SplashScreen
          churchName={state.settings.churchName}
          churchLogoDataUrl={state.settings.churchLogoDataUrl}
          onEnter={() => setShowSplash(false)}
        />
      ) : (
        <>
          <OperatorConsole
            state={state}
            readout={readout}
            nowMs={nowMs}
            wsConnected={wsConnected}
            presence={presence}
            dispatch={dispatch}
            onEnterStageView={() => setInAppStageView(true)}
            onOpenImport={() => setIsImportOpen(true)}
            onOpenReport={() => setIsReportOpen(true)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onChangeSessionId={handleChangeSessionId}
          />
          <FeedbackWidget
            sessionId={sessionId}
            consoleTheme={consoleTheme}
            stageTheme={state.settings.stageTheme}
          />
        </>
      )}

      <ImportProgramModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImportEvents={(events, mode, churchName) => {
          if (mode === 'replace') {
            dispatch({ type: 'SET_EVENTS', events });
          } else {
            events.forEach((ev) => dispatch({ type: 'ADD_EVENT', event: ev }));
          }
          if (churchName) {
            dispatch({ type: 'UPDATE_SETTINGS', patch: { churchName } });
          }
        }}
      />

      <ServiceReportModal
        isOpen={isReportOpen}
        state={state}
        nowMs={nowMs}
        onClose={() => setIsReportOpen(false)}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={state.settings}
        nowMs={nowMs}
        onClose={() => setIsSettingsOpen(false)}
        onUpdateSettings={(patch) => dispatch({ type: 'UPDATE_SETTINGS', patch })}
        onReplaySplash={() => setShowSplash(true)}
      />
    </>
  );
}
