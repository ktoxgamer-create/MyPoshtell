import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';

const root = import.meta.dirname;
const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string };

/**
 * `npm run dev` without a Supabase address: answer POST /rest/v1/rpc/api from a local copy of the
 * backend (supabase/schema.sql in PGlite, kept in data/pglite) with demo accounts.
 */
function localBackend(): Plugin {
  return {
    name: 'myposhtell-local-backend',
    apply: 'serve',
    async configureServer(server) {
      const env = loadEnv(server.config.mode, root, 'VITE_');
      if (env.VITE_SUPABASE_URL) return;
      const load = (file: string) => import(pathToFileURL(path.join(root, 'supabase', file)).href);
      const { openLocalBackend } = await load('local.ts');
      const { seedLocal, DEMO_ACCOUNTS } = await load('seed-local.ts');
      const backend = await openLocalBackend(process.env.LOCAL_DB_DIR ?? path.join(root, 'data', 'pglite'));
      await seedLocal(backend);
      server.config.logger.info(`\n  Local backend (data/pglite). Demo accounts:\n${DEMO_ACCOUNTS}\n`);

      server.middlewares.use('/rest/v1/rpc/api', (req, res) => {
        let raw = '';
        req.on('data', (chunk) => (raw += chunk));
        req.on('end', async () => {
          try {
            const b = JSON.parse(raw || '{}');
            const reply = await backend.api({ path: b.p_path, method: b.p_method, body: b.p_body, query: b.p_query, token: b.p_token });
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(reply));
          } catch (err) {
            server.config.logger.error(String(err));
            res.statusCode = 500;
            res.end(JSON.stringify({ message: 'Local backend error' }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  root: 'web',
  envDir: root,
  // Relative asset paths: the same build works on GitHub Pages (/MyPoshtell/) and inside the Android app.
  base: './',
  plugins: [react(), localBackend()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: { port: 3000, host: true },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
