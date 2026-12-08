import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/* the build's version, commit and time — read here so the app never states a stale one */
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const commit = (() => { try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'dev'; } })();

/* Command Console has no server of its own: in development /api is proxied to the shared backend
   (the sandbox, :8099, unless CONSOLE_API says otherwise). A production build calls VITE_API_URL. */
const api = process.env.CONSOLE_API || 'http://localhost:8099';

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __APP_COMMIT__: JSON.stringify(commit), __APP_BUILT__: JSON.stringify(new Date().toISOString()) },
  server: { port: 5199, strictPort: true, proxy: { '/api': { target: api, changeOrigin: true } } },
  preview: { port: 5199, strictPort: true, proxy: { '/api': { target: api, changeOrigin: true } } },
  build: { outDir: 'dist', emptyOutDir: true },
});
