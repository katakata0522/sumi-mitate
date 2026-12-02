'use strict';

const path = require('path');
const express = require('express');

const DEFAULT_PORT = 3000;
const DEFAULT_HOST = '0.0.0.0';
const ROOT_DIR = __dirname;

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');

function createApp() {
  const app = express();
  app.disable('x-powered-by');

  // Security headers compatible with iframe previews (intentionally omitting X-Frame-Options / frame-ancestors)
  app.use((req, res, next) => {
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      res.status(405).type('text/plain').send('Method Not Allowed');
      return;
    }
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

  // Safe error handler preventing stack-trace disclosure on malformed URLs or I/O faults
  app.use((err, _req, res, _next) => {
    if (err && (err instanceof URIError || err.status === 400 || err.statusCode === 400)) {
      res.status(400).type('text/plain').send('Bad Request');
      return;
    }
    res.status(500).type('text/plain').send('Internal Server Error');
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
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.requestTimeout = 30000;

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

module.exports = { createApp, CONTENT_SECURITY_POLICY };
