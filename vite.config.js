import path from 'path';
import { defineConfig } from 'vite';
import polyhavenAssetsHandler from './api/polyhaven/assets.js';
import polyhavenInfoHandler from './api/polyhaven/info/[id].js';
import polyhavenFilesHandler from './api/polyhaven/files/[id].js';
import sketchfabSearchHandler from './api/sketchfab/search.js';
import sketchfabModelHandler from './api/sketchfab/models/[uid].js';
import sketchfabDownloadHandler from './api/sketchfab/download/[uid].js';
import sketchfabAuthStatusHandler from './api/sketchfab/auth-status.js';
import sketchfabOAuthAuthorizeHandler from './api/sketchfab/oauth/authorize.js';
import sketchfabOAuthCallbackHandler from './api/sketchfab/oauth/callback.js';
import sketchfabOAuthRefreshHandler from './api/sketchfab/oauth/refresh.js';

/**
 * Local Vite dev bridge for Vercel Serverless Functions under:
 *  - /api/polyhaven/*
 *  - /api/sketchfab/*
 * Production runs the exact same handlers natively on Vercel Functions.
 */
function localServerlessApiPlugin() {
  return {
    name: 'naija-local-serverless-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || (!req.url.startsWith('/api/polyhaven/') && !req.url.startsWith('/api/sketchfab/'))) {
          return next();
        }

        const parsed = new URL(req.url, 'http://localhost');
        const pathname = parsed.pathname;
        const query = Object.fromEntries(parsed.searchParams.entries());

        // Express/Vercel-compatible response shim supporting both res.status().json() and res.end()
        const vercelRes = {
          get statusCode() { return res.statusCode; },
          set statusCode(v) { res.statusCode = v; },
          setHeader: (k, v) => res.setHeader(k, v),
          getHeader: (k) => res.getHeader(k),
          end: (body) => res.end(body),
          status(code) {
            res.statusCode = code;
            return this;
          },
          json(payload) {
            if (!res.getHeader('Content-Type')) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
            }
            res.end(JSON.stringify(payload));
          },
        };

        try {
          // ── Poly Haven routes ──
          if (pathname === '/api/polyhaven/assets') {
            await polyhavenAssetsHandler({ method: req.method, query }, vercelRes);
            return;
          }
          const phInfoMatch = pathname.match(/^\/api\/polyhaven\/info\/([^/]+)$/);
          if (phInfoMatch) {
            await polyhavenInfoHandler({ method: req.method, query: { ...query, id: decodeURIComponent(phInfoMatch[1]) } }, vercelRes);
            return;
          }
          const phFilesMatch = pathname.match(/^\/api\/polyhaven\/files\/([^/]+)$/);
          if (phFilesMatch) {
            await polyhavenFilesHandler({ method: req.method, query: { ...query, id: decodeURIComponent(phFilesMatch[1]) } }, vercelRes);
            return;
          }

          // ── Sketchfab Data API v3 routes ──
          if (pathname === '/api/sketchfab/search') {
            await sketchfabSearchHandler({ method: req.method, query }, vercelRes);
            return;
          }
          if (pathname === '/api/sketchfab/auth-status') {
            await sketchfabAuthStatusHandler({ method: req.method, query }, vercelRes);
            return;
          }
          if (pathname === '/api/sketchfab/oauth/authorize') {
            await sketchfabOAuthAuthorizeHandler({ method: req.method, query, headers: req.headers }, vercelRes);
            return;
          }
          if (pathname === '/api/sketchfab/oauth/callback') {
            await sketchfabOAuthCallbackHandler({ method: req.method, query, headers: req.headers }, vercelRes);
            return;
          }
          if (pathname === '/api/sketchfab/oauth/refresh') {
            await sketchfabOAuthRefreshHandler({ method: req.method, query, headers: req.headers }, vercelRes);
            return;
          }
          const sfModelMatch = pathname.match(/^\/api\/sketchfab\/models\/([^/]+)$/);
          if (sfModelMatch) {
            await sketchfabModelHandler({ method: req.method, query: { ...query, uid: decodeURIComponent(sfModelMatch[1]) } }, vercelRes);
            return;
          }
          const sfDownloadMatch = pathname.match(/^\/api\/sketchfab\/download\/([^/]+)$/);
          if (sfDownloadMatch) {
            await sketchfabDownloadHandler({ method: req.method, query: { ...query, uid: decodeURIComponent(sfDownloadMatch[1]) } }, vercelRes);
            return;
          }
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: err?.message || 'Internal local API bridge error' }));
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [localServerlessApiPlugin()],
  server: {
    host: true,
    port: 5173,
    strictPort: false,
    allowedHosts: true,
    cors: true,
  },
  preview: {
    host: true,
    port: 4173,
    strictPort: false,
    allowedHosts: true,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    sourcemap: true,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, 'index.html'),
        phase1Test: path.resolve(import.meta.dirname, 'phase1-test.html'),
        phase2Test: path.resolve(import.meta.dirname, 'phase2-test.html'),
        phase25Test: path.resolve(import.meta.dirname, 'phase25-test.html'),
        phase26Test: path.resolve(import.meta.dirname, 'phase26-test.html'),
        phase261Test: path.resolve(import.meta.dirname, 'phase261-test.html'),
        graphicsTest: path.resolve(import.meta.dirname, 'graphics-test.html'),
      },
    },
  },
});
