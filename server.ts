import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import type { TimerAction, TimerState } from './src/types/timer.ts';
import {
  applyTimerAction,
  createInitialTimerState,
  normalizeLegacyChurchSettings,
} from './src/utils/timerLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type ClientRole = 'console' | 'stage' | 'remote';

interface RoomClient {
  ws: WebSocket;
  role: ClientRole;
}

interface SessionRoom {
  state: TimerState;
  createdAtMs: number;
  hasClientMutations: boolean;
  clients: Set<RoomClient>;
}

const rooms = new Map<string, SessionRoom>();

function sanitizeSessionId(raw: string | undefined): string {
  const cleaned = (raw || 'SUNDAY-MAIN')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
  return cleaned || 'SUNDAY-MAIN';
}

function getOrCreateRoom(sessionId: string): SessionRoom {
  let room = rooms.get(sessionId);
  if (!room) {
    const now = Date.now();
    room = {
      state: createInitialTimerState(sessionId, now),
      createdAtMs: now,
      hasClientMutations: false,
      clients: new Set(),
    };
    rooms.set(sessionId, room);
  }
  return room;
}

function getPresenceSummary(room: SessionRoom) {
  let consoles = 0;
  let stages = 0;
  let remotes = 0;
  for (const client of room.clients) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (client.role === 'stage') stages++;
    else if (client.role === 'remote') remotes++;
    else consoles++;
  }
  return {
    total: consoles + stages + remotes,
    consoles,
    stages,
    remotes,
  };
}

function broadcastRoom(room: SessionRoom) {
  const payload = JSON.stringify({
    type: 'STATE_SYNC',
    state: room.state,
    presence: getPresenceSummary(room),
  });
  for (const client of room.clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function getLocalLanIpv4(): string | null {
  const interfaces = os.networkInterfaces();
  const candidates: string[] = [];
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal && !info.address.startsWith('169.254.')) {
        candidates.push(info.address);
      }
    }
  }
  return (
    candidates.find((ip) => ip.startsWith('192.168.') || ip.startsWith('10.')) ||
    candidates[0] ||
    null
  );
}

export interface StartServerOptions {
  port?: number;
  distDir?: string;
  forceProduction?: boolean;
}

export async function startServer(options: StartServerOptions = {}) {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeSessions: rooms.size });
  });

  app.get('/api/network-info', (_req, res) => {
    const addr = server.address();
    const activePort =
      typeof addr === 'object' && addr ? addr.port : options.port ?? Number(process.env.PORT || 3000);
    const lanIp = getLocalLanIpv4();
    res.json({
      lanIp,
      port: activePort,
      lanOrigin: lanIp ? `http://${lanIp}:${activePort}` : null,
    });
  });

  app.get('/api/session/:id', (req, res) => {
    const sessionId = sanitizeSessionId(req.params.id);
    const room = getOrCreateRoom(sessionId);
    res.json({
      state: room.state,
      presence: getPresenceSummary(room),
    });
  });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws', 'http://localhost:3000');
    const sessionId = sanitizeSessionId(url.searchParams.get('session') || undefined);
    const rawRole = url.searchParams.get('role');
    const role: ClientRole =
      rawRole === 'stage' || rawRole === 'remote' ? rawRole : 'console';

    const room = getOrCreateRoom(sessionId);
    const client: RoomClient = { ws, role };
    room.clients.add(client);

    // Send initial state + notify others of presence
    broadcastRoom(room);

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString()) as
          | { type: 'ACTION'; action: TimerAction }
          | { type: 'HYDRATE_STATE'; state: TimerState }
          | { type: 'PING' };

        if (msg.type === 'PING') {
          ws.send(JSON.stringify({ type: 'PONG' }));
          return;
        }

        if (msg.type === 'HYDRATE_STATE' && msg.state) {
          // Only hydrate an untouched server room so active remote sessions aren't overwritten
          if (!room.hasClientMutations && Array.isArray(msg.state.events)) {
            room.state = {
              ...msg.state,
              settings: normalizeLegacyChurchSettings(msg.state.settings),
              sessionId,
              updatedAtMs: Date.now(),
            };
            room.hasClientMutations = true;
            broadcastRoom(room);
          }
          return;
        }

        if (msg.type === 'ACTION' && msg.action) {
          room.state = applyTimerAction(room.state, msg.action, Date.now());
          room.hasClientMutations = true;
          broadcastRoom(room);
        }
      } catch {
        // Ignore malformed payloads
      }
    });

    ws.on('close', () => {
      room.clients.delete(client);
      if (room.clients.size > 0) {
        broadcastRoom(room);
      }
    });
  });

  const isProd = options.forceProduction || process.env.NODE_ENV === 'production';

  if (isProd) {
    const localDist = path.resolve(__dirname, 'dist');
    const parentDist = path.resolve(__dirname, '..', 'dist');
    const distPath = options.distDir || (fs.existsSync(localDist) ? localDist : parentDist);
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const desiredPort = options.port ?? Number(process.env.PORT || 3000);
  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => {
      server.off('error', onError);
      reject(err);
    };
    server.once('error', onError);
    server.listen(desiredPort, '0.0.0.0', () => {
      server.off('error', onError);
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : desiredPort;
      console.log(`Church Timer Pro server listening on http://0.0.0.0:${boundPort}`);
      resolve();
    });
  });

  const addr = server.address();
  const activePort = typeof addr === 'object' && addr ? addr.port : desiredPort;

  return { app, server, port: activePort };
}

if (process.env.CHURCH_TIMER_EMBEDDED !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start Church Timer Pro server:', err);
    process.exit(1);
  });
}
