const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const express = require('express');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'test-only-jwt-secret-with-more-than-32-characters';
process.env.JWT_EXPIRE = '8h';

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
const legacyAdmin = {
  _id: { toString: () => '507f1f77bcf86cd799439012' },
  email: 'legacy@portfolio.test',
  name: 'Legacy Portfolio Admin',
  role: 'admin',
  authVersion: 0,
  password: 'Legacy-Passphrase!1',
  matchPassword: async (password) => password === 'Legacy-Passphrase!1'
};

const cacheMock = (request, exports) => {
  const filename = require.resolve(request);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
};

cacheMock('../config/db', { getMongoStatus: () => true });
cacheMock('../models/User', {
  findOne: async ({ $or, role }) => {
    if (role !== 'admin') return null;
    const identities = $or?.flatMap((condition) => [
      condition.username,
      condition.email
    ].filter(Boolean)) || [];
    if (identities.includes(admin.username)) return admin;
    if (identities.includes(legacyAdmin.email)) return legacyAdmin;
    return null;
  },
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
  assert.match(login.headers.get('set-cookie'), /Max-Age=28800/i);

  const sessionToken = sessionCookie.slice('portfolio_admin_session='.length);
  const decodedSession = jwt.verify(sessionToken, process.env.JWT_SECRET);
  assert.equal(decodedSession.exp - decodedSession.iat, 8 * 60 * 60);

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

test('legacy administrator email login remains available', async () => {
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: legacyAdmin.email, password: 'Legacy-Passphrase!1' })
  });
  assert.equal(login.status, 200);
  const body = await login.json();
  assert.equal(body.user.username, undefined);
  assert.equal(body.user.name, legacyAdmin.name);
});

test('expired JWT cookies are rejected', async () => {
  const expiredToken = jwt.sign(
    { sub: adminId, authVersion: 0 },
    process.env.JWT_SECRET,
    { expiresIn: -1 }
  );
  const response = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: `portfolio_admin_session=${expiredToken}` }
  });
  assert.equal(response.status, 401);
});

test('valid 8-hour JWT cookies remain accepted', async () => {
  const validToken = jwt.sign(
    { sub: adminId, authVersion: admin.authVersion },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
  const response = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: `portfolio_admin_session=${validToken}` }
  });
  assert.equal(response.status, 200);
});
