'use strict';

const path = require('path');
const express = require('express');

const DEFAULT_PORT = 3000;
const DEFAULT_HOST = '0.0.0.0';
const ROOT_DIR = __dirname;

function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // Security headers compatible with iframe previews (intentionally omitting X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  const codeStaticOptions = {
    dotfiles: 'ignore',
    etag: true,
    maxAge: 0,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-cache');
    }
  };

  const assetStaticOptions = {
    dotfiles: 'ignore',
    etag: true,
    maxAge: '1h'
  };

  app.use('/css', express.static(path.join(ROOT_DIR, 'css'), codeStaticOptions));
  app.use('/js', express.static(path.join(ROOT_DIR, 'js'), codeStaticOptions));
  app.use('/src/assets/images', express.static(path.join(ROOT_DIR, 'src', 'assets', 'images'), assetStaticOptions));

  app.get(['/', '/index.html'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(ROOT_DIR, 'index.html'));
  });

  app.get('/favicon.ico', (_req, res) => {
    res.status(204).end();
  });

  app.get('/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'ok' });
  });

  app.use((_req, res) => {
    res.status(404).type('text/plain').send('Not Found');
  });

  return app;
}

if (require.main === module) {
  const app = createApp();
  const port = Number(process.env.PORT) || DEFAULT_PORT;
  const host = process.env.HOST || DEFAULT_HOST;
  const server = app.listen(port, host, () => {
    console.log(`SUMI-MITATE server listening on http://${host}:${port}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

module.exports = { createApp };
