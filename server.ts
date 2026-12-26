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
  generatePrivateRoomCode,
  normalizeLegacyChurchSettings,
  sanitizeSessionCode,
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

function generateUniqueServerRoomCode(): string {
  for (let i = 0; i < 10; i += 1) {
    const candidate = generatePrivateRoomCode();
    if (!rooms.has(candidate)) return candidate;
  }
  return `${generatePrivateRoomCode()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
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

interface FeedbackRecord {
  id: string;
  category: 'issue' | 'feature' | 'general';
  message: string;
  reporterName?: string;
  screenshotDataUrl?: string | null;
  appContext?: string;
  createdAtIso: string;
  deliveryStatus?: 'emailed' | 'github' | 'activation_pending' | 'local';
  deliveryDetail?: string;
  githubIssueUrl?: string;
}

function getFeedbackLogPath(): string {
  const baseDir = process.env.CHURCH_TIMER_DATA_DIR || path.resolve(process.cwd(), 'data');
  return path.join(baseDir, 'feedback-log.json');
}

function readFeedbackEntries(): FeedbackRecord[] {
  try {
    const filePath = getFeedbackLogPath();
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? (parsed as FeedbackRecord[]) : [];
  } catch {
    return [];
  }
}

function writeFeedbackEntries(entries: FeedbackRecord[]) {
  const filePath = getFeedbackLogPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(entries.slice(0, 100), null, 2), 'utf8');
}

async function tryForwardFeedbackToServerIntegrations(entry: FeedbackRecord): Promise<{
  deliveryStatus?: FeedbackRecord['deliveryStatus'];
  deliveryDetail?: string;
  githubIssueUrl?: string;
}> {
  const githubToken = process.env.GITHUB_TOKEN?.trim();
  const githubRepo = (process.env.GITHUB_REPO || 'thedavidadeleke/Church-Timer-Pro').trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const toEmail = (process.env.FEEDBACK_TO_EMAIL || 'thedavidadeleke@gmail.com').trim();

  if (githubToken && githubRepo.includes('/')) {
    try {
      const categoryLabel =
        entry.category === 'issue'
          ? 'Bug / Issue'
          : entry.category === 'feature'
            ? 'Feature Request'
            : 'Feedback';
      const title = `[${categoryLabel}] ${entry.message.split('\n')[0].slice(0, 72)}`;
      const bodyParts = [
        `**Category:** ${categoryLabel}`,
        entry.reporterName ? `**Reporter:** ${entry.reporterName}` : null,
        entry.appContext ? `**Context:** ${entry.appContext}` : null,
        `**Logged At:** ${entry.createdAtIso}`,
        '',
        '### Details',
        entry.message,
      ].filter((part): part is string => part !== null);

      const ghRes = await fetch(`https://api.github.com/repos/${githubRepo}/issues`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${githubToken}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'Church-Timer-Pro',
        },
        body: JSON.stringify({
          title,
          body: bodyParts.join('\n'),
          labels: [entry.category === 'issue' ? 'bug' : 'feedback'],
        }),
      });

      if (ghRes.ok) {
        const ghJson = (await ghRes.json()) as { html_url?: string };
        return {
          deliveryStatus: 'github',
          deliveryDetail: `Created GitHub Issue in ${githubRepo}`,
          githubIssueUrl: ghJson.html_url,
        };
      }
    } catch {
      // Fall through to Resend / FormSubmit
    }
  }

  if (resendKey && toEmail) {
    try {
      const attachments: { filename: string; content: string }[] = [];
      if (entry.screenshotDataUrl) {
        const match = /^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/.exec(entry.screenshotDataUrl);
        if (match) {
          const ext = match[1].replace('jpeg', 'jpg');
          attachments.push({
            filename: `${entry.id}.${ext}`,
            content: match[2],
          });
        }
      }

      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'Church Timer Pro <onboarding@resend.dev>',
          to: [toEmail],
          subject: `[Church Timer Pro ${entry.category}] ${entry.message.slice(0, 60)}`,
          text: [
            `Category: ${entry.category}`,
            entry.reporterName ? `From: ${entry.reporterName}` : null,
            entry.appContext ? `Context: ${entry.appContext}` : null,
            `Time: ${entry.createdAtIso}`,
            '',
            entry.message,
          ]
            .filter(Boolean)
            .join('\n'),
          ...(attachments.length > 0 ? { attachments } : {}),
        }),
      });

      if (emailRes.ok) {
        return {
          deliveryStatus: 'emailed',
          deliveryDetail: `Emailed directly to ${toEmail}`,
        };
      }
    } catch {
      // Fall through
    }
  }

  return {};
}

export interface StartServerOptions {
  port?: number;
  distDir?: string;
  forceProduction?: boolean;
}

export async function startServer(options: StartServerOptions = {}) {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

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
    const sessionId = sanitizeSessionCode(req.params.id);
    if (!sessionId) {
      res.status(400).json({ error: 'Valid session ID is required.' });
      return;
    }
    const room = getOrCreateRoom(sessionId);
    res.json({
      state: room.state,
      presence: getPresenceSummary(room),
    });
  });

  app.get('/api/feedback', (_req, res) => {
    res.json({ entries: readFeedbackEntries() });
  });

  app.post('/api/feedback', async (req, res) => {
    const body = (req.body || {}) as {
      category?: unknown;
      message?: unknown;
      reporterName?: unknown;
      screenshotDataUrl?: unknown;
      appContext?: unknown;
    };

    const rawCategory = body.category;
    const category: FeedbackRecord['category'] =
      rawCategory === 'issue' || rawCategory === 'feature' || rawCategory === 'general'
        ? rawCategory
        : 'issue';

    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 4000) : '';
    if (!message) {
      res.status(400).json({ error: 'Feedback message is required.' });
      return;
    }

    const reporterName =
      typeof body.reporterName === 'string' && body.reporterName.trim()
        ? body.reporterName.trim().slice(0, 120)
        : undefined;

    const appContext =
      typeof body.appContext === 'string' && body.appContext.trim()
        ? body.appContext.trim().slice(0, 300)
        : undefined;

    const rawShot = body.screenshotDataUrl;
    const screenshotDataUrl =
      typeof rawShot === 'string' &&
      rawShot.startsWith('data:image/') &&
      rawShot.length <= 8_000_000
        ? rawShot
        : null;

    const baseEntry: FeedbackRecord = {
      id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      category,
      message,
      ...(reporterName ? { reporterName } : {}),
      ...(screenshotDataUrl ? { screenshotDataUrl } : {}),
      ...(appContext ? { appContext } : {}),
      createdAtIso: new Date().toISOString(),
      deliveryStatus: 'local',
    };

    const forwarded = await tryForwardFeedbackToServerIntegrations(baseEntry);
    const entry: FeedbackRecord = {
      ...baseEntry,
      ...forwarded,
    };

    const existing = readFeedbackEntries();
    const updated = [entry, ...existing];
    writeFeedbackEntries(updated);

    res.status(201).json({ entry });
  });

  app.patch('/api/feedback/:id', (req, res) => {
    const targetId = req.params.id;
    const body = (req.body || {}) as {
      deliveryStatus?: unknown;
      deliveryDetail?: unknown;
    };
    const existing = readFeedbackEntries();
    const updated = existing.map((item) => {
      if (item.id !== targetId) return item;
      const nextStatus =
        body.deliveryStatus === 'emailed' ||
        body.deliveryStatus === 'github' ||
        body.deliveryStatus === 'activation_pending' ||
        body.deliveryStatus === 'local'
          ? body.deliveryStatus
          : item.deliveryStatus;
      const nextDetail =
        typeof body.deliveryDetail === 'string' ? body.deliveryDetail.slice(0, 240) : item.deliveryDetail;
      return {
        ...item,
        deliveryStatus: nextStatus,
        deliveryDetail: nextDetail,
      };
    });
    writeFeedbackEntries(updated);
    res.json({ ok: true });
  });

  app.delete('/api/feedback/:id', (req, res) => {
    const targetId = req.params.id;
    const existing = readFeedbackEntries();
    const updated = existing.filter((item) => item.id !== targetId);
    writeFeedbackEntries(updated);
    res.json({ ok: true });
  });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws', 'http://localhost:3000');
    const sessionId =
      sanitizeSessionCode(url.searchParams.get('session')) || generateUniqueServerRoomCode();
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
