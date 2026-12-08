import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'stateflow-offline-shell',
      apply: 'build',
      generateBundle(_options, bundle) {
        const worker = readFileSync(
          new URL('./sw.js', import.meta.url),
          'utf8',
        );
        const revision = createHash('sha256')
          .update(worker)
          .update(Object.keys(bundle).sort().join('\n'))
          .digest('hex')
          .slice(0, 16);
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: worker.replace(
            'stateflow-shell-v1',
            'stateflow-shell-' + revision,
          ),
        });
      },
    },
  ],
  server: {
    host: '127.0.0.1',
    port: Number(process.env.STATEFLOW_PORT ?? 5173),
    strictPort: true,
    proxy: {
      '/api': {
        target: process.env.STATEFLOW_API ?? 'http://127.0.0.1:3001',
        ws: true,
      },
    },
  },
});
