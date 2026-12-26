import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TimerAction, TimerState } from '../types/timer';
import {
  applyTimerAction,
  computeTimerReadout,
  createInitialTimerState,
  findDueScheduledEvent,
  normalizeTimerState,
} from '../utils/timerLogic';

export type ClientRole = 'console' | 'stage' | 'remote';

export interface PresenceInfo {
  total: number;
  consoles: number;
  stages: number;
  remotes: number;
}

export const STORAGE_KEY_PREFIX = 'church-timer-pro:v1:';

function loadPersistedState(sessionId: string): TimerState | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${sessionId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TimerState;
    if (!parsed || !Array.isArray(parsed.events) || !parsed.settings) return null;

    return normalizeTimerState(parsed);
  } catch {
    return null;
  }
}

function savePersistedState(state: TimerState) {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${state.sessionId}`, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors (e.g. oversized image)
  }
}

export function useTimerSync(sessionId: string, role: ClientRole) {
  const [state, setState] = useState<TimerState>(() => {
    const saved = loadPersistedState(sessionId);
    if (saved) return saved;
    return createInitialTimerState(sessionId);
  });

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [wsConnected, setWsConnected] = useState(false);
  const [presence, setPresence] = useState<PresenceInfo>({
    total: 1,
    consoles: role === 'console' ? 1 : 0,
    stages: role === 'stage' ? 1 : 0,
    remotes: role === 'remote' ? 1 : 0,
  });

  const stateRef = useRef<TimerState>(state);
  stateRef.current = state;

  const wsRef = useRef<WebSocket | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const autoAdvancedIndexRef = useRef<number | null>(null);

  // Persist to localStorage whenever state updates
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  // Smooth 200ms clock & countdown ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 200);
    return () => window.clearInterval(id);
  }, []);

  // BroadcastChannel for zero-latency multi-tab / extended-screen window sync on same machine
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(`church-timer-pro:${sessionId}`);
    bcRef.current = channel;

    channel.onmessage = (event: MessageEvent) => {
      const msg = event.data as { type?: string; state?: TimerState };
      if (msg?.type === 'LOCAL_STATE_SYNC' && msg.state) {
        const normalizedState = normalizeTimerState(msg.state);
        setState((prev) =>
          normalizedState.updatedAtMs >= prev.updatedAtMs ? normalizedState : prev,
        );
      }
    };

    return () => {
      channel.close();
      bcRef.current = null;
    };
  }, [sessionId]);

  // WebSocket real-time sync for cross-device phone remote & external screens
  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?session=${encodeURIComponent(sessionId)}&role=${role}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        setWsConnected(true);
        if (role === 'console') {
          ws.send(JSON.stringify({ type: 'HYDRATE_STATE', state: stateRef.current }));
        }
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            state?: TimerState;
            presence?: PresenceInfo;
          };
          if (msg.type === 'STATE_SYNC' && msg.state) {
            setState(normalizeTimerState(msg.state));
            if (msg.presence) setPresence(msg.presence);
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setWsConnected(false);
        wsRef.current = null;
        reconnectTimer = window.setTimeout(connect, 1800);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [sessionId, role]);

  const dispatch = useCallback((action: TimerAction) => {
    const now = Date.now();
    const nextState = applyTimerAction(stateRef.current, action, now);
    stateRef.current = nextState;
    setState(nextState);
    setNowMs(now);

    // Immediate local tab/window broadcast
    bcRef.current?.postMessage({ type: 'LOCAL_STATE_SYNC', state: nextState });

    // Server authoritative broadcast
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'ACTION', action }));
    }
  }, []);

  const readout = useMemo(() => computeTimerReadout(state, nowMs), [state, nowMs]);

  // Reset auto-advance guard when index changes or timer resets
  useEffect(() => {
    if (!readout.isOvertime) {
      autoAdvancedIndexRef.current = null;
    }
  }, [state.currentIndex, readout.isOvertime]);

  // Optional auto-advance when enabled in Settings (console drives it once per event)
  useEffect(() => {
    if (
      role === 'console' &&
      state.settings.autoAdvance &&
      state.startedAtMs !== null &&
      readout.isOvertime &&
      !state.isFinished &&
      autoAdvancedIndexRef.current !== state.currentIndex
    ) {
      autoAdvancedIndexRef.current = state.currentIndex;
      dispatch({ type: 'NEXT_EVENT', forceStart: true });
    }
  }, [
    role,
    state.settings.autoAdvance,
    state.startedAtMs,
    state.isFinished,
    state.currentIndex,
    readout.isOvertime,
    dispatch,
  ]);

  // Optional wall-clock auto-start when "Start on Time" is checked (console drives it)
  useEffect(() => {
    if (role !== 'console' || !state.settings.startOnTime || state.isFinished) {
      return;
    }
    const due = findDueScheduledEvent(state, nowMs);
    if (due) {
      dispatch({
        type: 'SELECT_EVENT',
        index: due.index,
        forceStart: true,
        autoTriggerKey: due.triggerKey,
      });
    }
  }, [role, state, nowMs, dispatch]);

  return {
    state,
    readout,
    nowMs,
    wsConnected,
    presence,
    dispatch,
  };
}
