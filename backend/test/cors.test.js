const assert = require('node:assert/strict');
const { test } = require('node:test');
const express = require('express');
const cors = require('cors');

const { getAllowedOrigins, isOriginAllowed } = require('../config/cors');

test('production CORS allows only the exact Vercel origin and configured HTTPS origins', () => {
  const allowedOrigins = getAllowedOrigins({
    NODE_ENV: 'production',
    CLIENT_URL: 'https://preview.example.vercel.app'
  });

  assert.equal(isOriginAllowed(
    'https://portpholio-whith-new-design-front-e.vercel.app',
    allowedOrigins
  ), true);
  assert.equal(isOriginAllowed(
    'https://portpholio-whith-new-design-front-e-seven.vercel.app',
    allowedOrigins
  ), true);
  assert.equal(isOriginAllowed('https://preview.example.vercel.app', allowedOrigins), true);
  assert.equal(isOriginAllowed('https://malicious.example', allowedOrigins), false);
  assert.equal(isOriginAllowed(undefined, allowedOrigins), true);
});

test('development CORS retains local frontend origins', () => {
  const allowedOrigins = getAllowedOrigins({ NODE_ENV: 'development' });
  assert.equal(isOriginAllowed('http://localhost:5173', allowedOrigins), true);
  assert.equal(isOriginAllowed('http://127.0.0.1:5173', allowedOrigins), true);
  assert.equal(isOriginAllowed('https://malicious.example', allowedOrigins), false);
});

test('production CORS rejects non-HTTPS configured origins', () => {
  assert.throws(
    () => getAllowedOrigins({
      NODE_ENV: 'production',
      CLIENT_URL: 'http://insecure.example'
    }),
    /Production CLIENT_URL entries must use HTTPS/
  );
});

test('credentialed CORS returns the exact Vercel origin for preflight', async () => {
  const allowedOrigins = getAllowedOrigins({
    NODE_ENV: 'production',
    CLIENT_URL: ''
  });
  const app = express();
  app.use(cors({
    origin: (origin, callback) => callback(null, isOriginAllowed(origin, allowedOrigins)),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  }));
  app.options('/api/auth/me', (_req, res) => res.sendStatus(204));

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));

  try {
    const response = await fetch(
      `http://127.0.0.1:${server.address().port}/api/auth/me`,
      {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://portpholio-whith-new-design-front-e.vercel.app',
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'authorization,content-type'
        }
      }
    );
    assert.equal(response.status, 204);
    assert.equal(
      response.headers.get('access-control-allow-origin'),
      'https://portpholio-whith-new-design-front-e.vercel.app'
    );
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
