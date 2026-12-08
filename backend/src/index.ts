import { createServer } from 'node:http';
import { join } from 'node:path';
import express from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { installHandoffs } from './handoff.js';
import { installCloud } from './cloud.js';

if (existsSync('.env')) process.loadEnvFile('.env');
const port = Number(process.env.PORT ?? 3001);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('Invalid PORT');

const app = express();
app.disable('x-powered-by');
app.get('/health', (_req, res) =>
  res.json({ service: 'stateflow', status: 'ok' }),
);
app.use(
  '/api',
  (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  },
  express.json({ limit: '256kb' }),
);
const directory =
  process.env.STATEFLOW_DATA ??
  fileURLToPath(new URL('../.data/', import.meta.url));
installHandoffs(app, directory);
const server = createServer(app);
installCloud(app, server, join(directory, 'workspaces'));
app.use(
  express.static(
    fileURLToPath(new URL('../../frontend/dist/', import.meta.url)),
  ),
);

server.listen(port, process.env.HOST ?? '127.0.0.1', () =>
  console.log('StateFlow API listening on ' + port),
);
