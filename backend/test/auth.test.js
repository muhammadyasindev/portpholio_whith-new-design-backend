const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const express = require('express');

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-only-jwt-secret-with-more-than-32-characters';

const adminId = '507f1f77bcf86cd799439011';
let storedPassword = 'Initial-Passphrase!1';
const admin = {
  _id: { toString: () => adminId },
  username: 'yasinkalati',
  name: 'Portfolio Admin',
  role: 'admin',
  authVersion: 0,
  password: storedPassword,
  matchPassword: async (password) => password === storedPassword,
  save: async function () {
    storedPassword = this.password;
  }
};

const cacheMock = (request, exports) => {
  const filename = require.resolve(request);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};

cacheMock('../config/db', { getMongoStatus: () => true });
cacheMock('../models/User', {
  findOne: async ({ username, role }) => username === admin.username && role === 'admin' ? admin : null,
  findById: () => {
    const result = () => admin;
    return {
      select: async () => result(),
      then: (resolve, reject) => Promise.resolve(result()).then(resolve, reject)
    };
  },
  exists: async ({ username, _id }) => username === admin.username && _id.$ne.toString() !== adminId
});

const authRoutes = require('../routes/authRoutes');
const projectRoutes = require('../routes/projectRoutes');
const app = express();
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

test('admin APIs reject anonymous requests and sessions are invalidated after credential changes', async () => {
  const anonymousMutation = await fetch(`${baseUrl}/api/projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'unauthorized' })
  });
  assert.equal(anonymousMutation.status, 401);

  const anonymousMe = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(anonymousMe.status, 401);

  const rejectedLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'yasinkalati', password: 'wrong-password' })
  });
  assert.equal(rejectedLogin.status, 401);

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'Yasinkalati', password: storedPassword })
  });
  assert.equal(login.status, 200);
  const loginBody = await login.json();
  assert.equal(loginBody.user.username, admin.username);
  assert.equal('token' in loginBody, false);
  assert.equal('password' in loginBody.user, false);
  const sessionCookie = login.headers.get('set-cookie').split(';')[0];
  assert.match(login.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(login.headers.get('set-cookie'), /SameSite=None/i);

  const me = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: sessionCookie } });
  assert.equal(me.status, 200);

  const changed = await fetch(`${baseUrl}/api/auth/password`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: sessionCookie },
    body: JSON.stringify({
      currentPassword: storedPassword,
      newUsername: 'portfolio.owner',
      newPassword: 'Rotated-Passphrase!2',
      confirmPassword: 'Rotated-Passphrase!2'
    })
  });
  assert.equal(changed.status, 200);
  assert.equal((await changed.json()).requireLogin, true);

  const invalidatedSession = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: sessionCookie } });
  assert.equal(invalidatedSession.status, 401);

  const oldLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'yasinkalati', password: 'Initial-Passphrase!1' })
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'portfolio.owner', password: 'Rotated-Passphrase!2' })
  });
  assert.equal(newLogin.status, 200);
});
