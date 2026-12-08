# Command Console

Tasks, reviews and hours for freelancers — a standalone React app (Vite) at **console.neoqlabs.com**.
It has no server of its own: it signs in and stores everything through the shared backend
(`/api/auth`, `/api/console`).

## Develop

```bash
npm install
npm run dev          # http://localhost:5199 — /api is proxied to CONSOLE_API (default http://localhost:8099)
```

## Build

```bash
VITE_API_URL=https://<backend host> npm run build   # static files in dist/
```

## Layout

- `src/kit/` — the shared UI kit, vendored. Refresh it from its source; never edit it here.
- `src/cc.css` — Command Console's host layer. **The accent (cobalt) is one token block at the top.**
- `src/pages/` — screens. `src/api.js` — the API client.

Phase 0 (8 Dec 2026): sign-in, password reset, the closed / no-access pages, and the shell.
