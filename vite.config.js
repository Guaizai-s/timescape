import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { GET as health } from './api/health.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// The same Web Request/Response handlers run locally and as Vercel Functions.
function apiMiddleware(server) {
  server.middlewares.use(async (request, response, next) => {
    const url = new URL(request.url, 'http://localhost');
    const handlers = { '/api/health': ['GET', health] };
    const route = handlers[url.pathname];
    if (!route) return next();
    if (request.method !== route[0]) {
      response.writeHead(405, { Allow: route[0] }).end();
      return;
    }
    try {
      const result = await route[1](new Request(url, {
        method: request.method,
        headers: request.headers,
      }));
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(Buffer.from(await result.arrayBuffer()));
    } catch (error) {
      console.error('local_api_failed', { name: error.name });
      response.writeHead(500).end();
    }
  });
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      manifest: false,
      injectRegister: 'inline',
      workbox: {
        globPatterns: ['**/*.{html,js,css,png,webmanifest,woff2}'],
        navigateFallbackAllowlist: [/^\/(?:index\.html)?(?:\?|$)/],
        clientsClaim: true,
      },
    }),
    { name: 'timescape-local-api', configureServer: apiMiddleware, configurePreviewServer: apiMiddleware },
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: { target: 'es2022', sourcemap: false },
});
