import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { open, readFile, rename, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import { join } from 'node:path';
import type { Express } from 'express';
import { WebSocket, WebSocketServer } from 'ws';

const jwtHeader = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString(
  'base64url',
);
const workspaceIdPattern = /^[\w-]{24}$/;
const maximumStateBytes = 256 * 1024;

interface CloudRecord {
  revision: number;
  shared: object;
  resume: object;
  acknowledgedAt: number;
}

interface Client {
  socket: WebSocket;
  alive: boolean;
  workspace?: string;
  expires: number;
}

function select(value: unknown, strings: string[], objects: string[] = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const source = value as Record<string, unknown>;
  if (strings.some((key) => typeof source[key] !== 'string')) return;
  const entries = strings.map((key) => [key, source[key]]);
  for (const key of objects) {
    if (!source[key] || typeof source[key] !== 'object') return;
    entries.push([key, source[key]]);
  }
  return Object.fromEntries(entries) as Record<string, unknown>;
}

function sharedData(raw: unknown) {
  const fields = select(
    raw,
    ['draft', 'title', 'owner', 'notes', 'step'],
    ['calculator'],
  );
  if (
    !fields ||
    !['details', 'draft', 'analysis', 'review', 'complete'].includes(
      String(fields.step),
    )
  )
    return;
  const calculator = select(fields.calculator, ['left', 'operator', 'right']);
  if (
    !calculator ||
    !['+', '-', '×', '÷'].includes(String(calculator.operator))
  )
    return;
  return { ...fields, calculator };
}

function resumeData(raw: unknown) {
  const fields = select(
    raw,
    ['view', 'chart', 'range', 'group'],
    ['editor', 'pagePosition'],
  );
  if (!fields) return;
  const { view, chart, range, group } = fields;
  if (
    !['Overview', 'Document', 'Report', 'Analytics'].includes(String(view)) ||
    !['Activity', 'Completion'].includes(String(chart)) ||
    !['Last 7 days', 'Last 14 days'].includes(String(range)) ||
    !['All teams', 'Research', 'Operations'].includes(String(group))
  )
    return;
  const source = raw as Record<string, unknown>;
  const editor = fields.editor as Record<string, unknown>;
  const page = fields.pagePosition as Record<string, unknown>;
  const regions = [
    'workspace-intro',
    'overview-banner',
    'workspace-summary',
    'working-draft',
    'report-workflow',
    'analytics-chart',
    'state-inspector',
    'scratch-calculator',
  ];
  const controls = [
    'draft-content',
    'report-title',
    'report-owner',
    'report-notes',
    'chart-team',
    'chart-range',
    'calculator-left',
    'calculator-operator',
    'calculator-right',
  ];
  const amount = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const fraction = (value: unknown) => amount(value) && Number(value) <= 1;
  if (
    !Number.isSafeInteger(editor.start) ||
    !Number.isSafeInteger(editor.end) ||
    !amount(editor.start) ||
    !amount(editor.end) ||
    !amount(editor.scroll) ||
    !['none', 'forward', 'backward'].includes(String(editor.direction)) ||
    (editor.scrollProgress !== null && !fraction(editor.scrollProgress)) ||
    typeof source.inspector !== 'boolean' ||
    (source.focusedControl !== null &&
      !controls.includes(String(source.focusedControl))) ||
    (page.region !== null && !regions.includes(String(page.region))) ||
    !fraction(page.progress)
  )
    return;
  return {
    view,
    chart,
    range,
    group,
    inspector: source.inspector,
    focusedControl: source.focusedControl,
    editor: {
      start: editor.start,
      end: editor.end,
      scroll: editor.scroll,
      direction: editor.direction,
      scrollProgress: editor.scrollProgress,
      focused: source.focusedControl === 'draft-content',
    },
    pagePosition: { region: page.region, progress: page.progress },
  };
}

export function installCloud(app: Express, server: Server, directory: string) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const keyFile = join(directory, 'access-key');
  try {
    writeFileSync(keyFile, randomBytes(32), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  const key = readFileSync(keyFile);
  const sign = (input: string) =>
    createHmac('sha256', key).update(input).digest('base64url');

  function authorize(code: unknown) {
    if (typeof code !== 'string' || code.length > 512) return;
    const [head, body, signature, extra] = code.split('.');
    if (head !== jwtHeader || !body || !signature || extra !== undefined)
      return;
    const actual = Buffer.from(signature);
    const expected = Buffer.from(sign(head + '.' + body));
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      return;
    try {
      const { sub, aud, exp } = JSON.parse(
        Buffer.from(body, 'base64url').toString(),
      );
      if (
        aud === 'stateflow-live' &&
        typeof sub === 'string' &&
        workspaceIdPattern.test(sub) &&
        Number.isSafeInteger(exp) &&
        exp > Math.floor(Date.now() / 1000)
      )
        return { id: sub as string, expires: exp * 1000 };
    } catch {
      return;
    }
  }

  function path(id: string) {
    return join(directory, id + '.json');
  }

  async function load(id: string): Promise<CloudRecord> {
    return JSON.parse(await readFile(path(id), 'utf8'));
  }

  async function persist(id: string, record: CloudRecord) {
    const temporary = join(
      directory,
      id + '.' + randomBytes(8).toString('hex') + '.tmp',
    );
    try {
      const file = await open(temporary, 'wx', 0o600);
      try {
        await file.writeFile(JSON.stringify(record));
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temporary, path(id));
      if (process.platform !== 'win32') {
        const parent = await open(directory, 'r');
        try {
          await parent.sync();
        } finally {
          await parent.close();
        }
      }
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  app.post('/api/workspaces', async (req, res) => {
    const shared = sharedData(req.body?.shared);
    const resume = resumeData(req.body?.resume);
    if (!shared || !resume) {
      res.status(400).json({ error: 'Invalid workspace data.' });
      return;
    }
    const id = randomBytes(18).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 24 * 60 * 60;
    const payload = Buffer.from(
      JSON.stringify({ sub: id, aud: 'stateflow-live', exp }),
    ).toString('base64url');
    const input = jwtHeader + '.' + payload;
    await persist(id, {
      revision: 1,
      shared,
      resume,
      acknowledgedAt: Date.now(),
    });
    res.status(201).json({ code: input + '.' + sign(input) });
  });

  const clients = new Set<Client>();
  const queues = new Map<string, Promise<void>>();
  function serialize(id: string, task: () => Promise<void>) {
    const next = (queues.get(id) ?? Promise.resolve())
      .then(task)
      .catch((error: unknown) => {
        console.error('StateFlow cloud operation failed', error);
      });
    queues.set(id, next);
    void next.then(() => {
      if (queues.get(id) === next) queues.delete(id);
    });
  }
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: maximumStateBytes,
  });
  function send(client: Client, message: object) {
    if (client.socket.readyState === WebSocket.OPEN)
      client.socket.send(JSON.stringify(message));
  }

  server.on('upgrade', (request, socket, head) => {
    if (request.url !== '/api/live') {
      socket.destroy();
      return;
    }
    const origin = request.headers.origin;
    if (origin && URL.parse(origin)?.host !== request.headers.host) {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(request, socket, head, (ws) => {
      const client: Client = { socket: ws, alive: true, expires: 0 };
      clients.add(client);
      let authenticating = false;
      const authTimeout = setTimeout(
        () => ws.close(4401, 'Authorization required'),
        5000,
      );
      ws.on('error', () => ws.terminate());
      ws.on('close', () => {
        clearTimeout(authTimeout);
        clients.delete(client);
      });
      ws.on('pong', () => {
        client.alive = true;
      });
      ws.on('message', (payload, binary) => {
        if (binary) return ws.close(4400, 'JSON required');
        let message: Record<string, unknown>;
        try {
          const parsed: unknown = JSON.parse(payload.toString());
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
            throw new Error('Invalid message');
          message = parsed as Record<string, unknown>;
        } catch {
          return ws.close(4400, 'Invalid message');
        }

        if (!client.workspace) {
          const grant =
            message.type === 'open' && !authenticating
              ? authorize(message.code)
              : undefined;
          if (!grant)
            return ws.close(4401, 'Invalid or expired workspace code');
          authenticating = true;
          serialize(grant.id, async () => {
            try {
              const record = await load(grant.id);
              if (ws.readyState !== WebSocket.OPEN) return;
              client.workspace = grant.id;
              client.expires = grant.expires;
              clearTimeout(authTimeout);
              send(client, { type: 'welcome', workspace: grant.id, record });
            } catch {
              ws.close(4403, 'Workspace unavailable');
            }
          });
          return;
        }

        const id = client.workspace;
        if (
          message.type !== 'update' ||
          !Number.isSafeInteger(message.base) ||
          typeof message.request !== 'number' ||
          !Number.isSafeInteger(message.request)
        ) {
          return ws.close(4400, 'Invalid update');
        }
        const shared =
          message.shared === undefined ? undefined : sharedData(message.shared);
        const resume =
          message.resume === undefined ? undefined : resumeData(message.resume);
        if (
          (!shared && !resume) ||
          (message.shared !== undefined && !shared) ||
          (message.resume !== undefined && !resume)
        )
          return ws.close(4400, 'Invalid workspace data');
        serialize(id, async () => {
          if (Date.now() >= client.expires) {
            ws.close(4401, 'Workspace code expired');
            return;
          }
          try {
            const current = await load(id);
            const changed =
              shared &&
              JSON.stringify(shared) !== JSON.stringify(current.shared);
            if (changed && message.base !== current.revision) {
              send(client, {
                type: 'conflict',
                request: message.request,
                record: current,
              });
              return;
            }
            const resumeChanged =
              resume &&
              JSON.stringify(resume) !== JSON.stringify(current.resume);
            if (!changed && !resumeChanged) {
              send(client, {
                type: 'ack',
                request: message.request,
                record: current,
              });
              return;
            }
            const next = {
              revision: current.revision + (changed ? 1 : 0),
              shared: shared ?? current.shared,
              resume: resume ?? current.resume,
              acknowledgedAt: Date.now(),
            };
            await persist(id, next);
            send(client, {
              type: 'ack',
              request: message.request,
              record: next,
            });
            for (const peer of clients) {
              if (
                peer !== client &&
                peer.workspace === id &&
                peer.expires > Date.now()
              ) {
                send(peer, { type: 'state', record: next });
              }
            }
          } catch (error) {
            send(client, { type: 'failed', request: message.request });
            throw error;
          }
        });
      });
    });
  });

  const heartbeat = setInterval(() => {
    for (const client of clients) {
      if (!client.alive) client.socket.terminate();
      else if (client.workspace && client.expires <= Date.now())
        client.socket.close(4401, 'Workspace code expired');
      else if (client.socket.readyState === WebSocket.OPEN) {
        client.alive = false;
        client.socket.ping();
      }
    }
  }, 15000);
  heartbeat.unref();
  server.on('close', () => clearInterval(heartbeat));
}
