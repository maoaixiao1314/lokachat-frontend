import {defineConfig} from 'vite';

// `/api/twin` goes to the twin backend with the prefix stripped: twin.ts refuses a
// cross-origin base, so the twin has to look same-origin even while it runs on its own port.
// Everything else under `/api` still belongs to the account/points backend.
const TWIN = process.env.TWIN_ORIGIN || 'http://127.0.0.1:8781';
const PLATFORM = process.env.PLATFORM_ORIGIN || 'http://127.0.0.1:8000';
const API = process.env.API_ORIGIN || 'http://127.0.0.1:8780';

// The gateway secret is injected by the proxy. The user's token is forwarded separately.
const TWIN_TOKEN = process.env.TWIN_TOKEN || '';

export default defineConfig({
  server: {
    proxy: {
      '^/api/infra/v1/scout/oauth-apps/(?:reports|grants(?:/[a-zA-Z0-9_-]+)?)$': {
        target: process.env.LOKA_INFRA_URL || 'http://127.0.0.1:8787',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/api\/infra/, '/bridge'),
        configure: proxy => proxy.on('proxyReq', req => {
          req.removeHeader('cookie');
          req.removeHeader('x-loka-user-authorization');
          req.setHeader('x-loka-bridge-key', process.env.TWIN_CHAT_KEY || '');
        }),
      },
      '/api/platform': {
        target: PLATFORM,
        changeOrigin: true,
        rewrite: p => p.replace(/^\/api\/platform/, ''),
      },
      '/api/twin': {
        target: TWIN,
        changeOrigin: true,
        ws: true,
        rewrite: p => p.replace(/^\/api\/twin/, ''),
        configure: proxy => {
          proxy.on('proxyReq', (req, incoming) => {
            req.removeHeader('x-loka-user-authorization');
            if (TWIN_TOKEN && incoming.headers.authorization)
              req.setHeader('x-loka-user-authorization', incoming.headers.authorization);
            if (TWIN_TOKEN) req.setHeader('authorization', `Bearer ${TWIN_TOKEN}`);
          });
        },
      },
      '/api': API,
    },
  },
});
