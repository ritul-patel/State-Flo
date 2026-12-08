import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { open, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { Express } from 'express';

const lifetime = 24 * 60 * 60;
const header = Buffer.from(
  JSON.stringify({ alg: 'HS256', typ: 'JWT' }),
).toString('base64url');

function fileMissing(error: unknown) {
  return (error as NodeJS.ErrnoException).code === 'ENOENT';
}

export function installHandoffs(app: Express, directory: string) {
  mkdirSync(directory, { recursive: true });
  const keyFile = join(directory, 'signing-key');
  try {
    writeFileSync(keyFile, randomBytes(32), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  const secret = readFileSync(keyFile);
  const sign = (input: string) =>
    createHmac('sha256', secret).update(input).digest('base64url');

  app.post('/api/handoff', async (req, res) => {
    const snapshot: unknown = req.body;
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
      res.status(400).json({ error: 'A workspace snapshot is required.' });
      return;
    }

    const sub = randomBytes(18).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + lifetime;
    const payload = Buffer.from(JSON.stringify({ sub, exp })).toString(
      'base64url',
    );
    const input = header + '.' + payload;
    const staging = join(directory, sub + '.tmp');
    try {
      const file = await open(staging, 'wx', 0o600);
      try {
        await file.writeFile(JSON.stringify(snapshot));
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(staging, join(directory, sub + '.json'));
    } catch (error) {
      await rm(staging, { force: true }).catch(() => undefined);
      throw error;
    }
    res.status(201).json({ code: input + '.' + sign(input) });
  });

  app.get('/api/handoff', async (req, res) => {
    const token = req
      .get('authorization')
      ?.match(/^Bearer ([\w.-]{1,512})$/)?.[1];
    const parts = token?.split('.');
    if (!parts || parts.length !== 3 || parts[0] !== header) {
      res.status(401).json({ error: 'Enter a valid handoff code.' });
      return;
    }
    const [head, payload, signature] = parts;
    const expected = Buffer.from(sign(head + '.' + payload));
    const provided = Buffer.from(signature);
    if (
      expected.length !== provided.length ||
      !timingSafeEqual(expected, provided)
    ) {
      res.status(401).json({ error: 'This handoff code is invalid.' });
      return;
    }

    const { sub, exp } = JSON.parse(
      Buffer.from(payload, 'base64url').toString(),
    ) as {
      sub: string;
      exp: number;
    };
    if (
      !/^[\w-]{24}$/.test(sub) ||
      !Number.isInteger(exp) ||
      exp <= Date.now() / 1000
    ) {
      res.status(401).json({ error: 'This handoff code has expired.' });
      return;
    }
    try {
      res
        .type('json')
        .send(await readFile(join(directory, sub + '.json'), 'utf8'));
    } catch (error) {
      if (!fileMissing(error)) throw error;
      res.status(404).json({ error: 'This checkpoint is unavailable.' });
    }
  });
}
