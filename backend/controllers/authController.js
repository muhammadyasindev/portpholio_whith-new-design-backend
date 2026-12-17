const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { getMongoStatus } = require('../config/db');

const authCookieName = 'portfolio_admin_session';
const jwtExpiry = process.env.JWT_EXPIRE || '8h';

const parseDurationMs = (duration) => {
  if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) {
    return duration * 1000;
  }
  if (typeof duration !== 'string') return null;

  const match = /^([1-9]\d*)(s|m|h|d)$/.exec(duration.trim());
  if (!match) return null;

  const units = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };
  return Number(match[1]) * units[match[2]];
};

const sessionDurationMs = parseDurationMs(jwtExpiry);
if (!sessionDurationMs) {
  throw new Error('JWT_EXPIRE must be a positive duration such as 8h or 30m.');
}

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/',
  maxAge: sessionDurationMs
});

const clearAuthCookie = (res) => {
  const { maxAge, ...options } = cookieOptions();
  res.clearCookie(authCookieName, options);
};

const publicUser = (user) => ({
  id: user._id.toString(),
  username: user.username,
  name: user.name,
  role: user.role
});

const login = async (req, res) => {
  const { username, email, password } = req.body || {};
  const identity = typeof username === 'string' ? username : email;
  if (typeof identity !== 'string' || typeof password !== 'string' || !identity.trim() || !password) {
    return res.status(400).json({ success: false, message: 'Username or email and password are required.' });
  }
  if (!getMongoStatus()) {
    return res.status(503).json({ success: false, message: 'Administrator authentication is temporarily unavailable.' });
  }
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ success: false, message: 'Administrator authentication is not configured.' });
  }

  try {
    const cleanIdentity = identity.trim().toLowerCase();
    const user = await User.findOne({
      $or: [{ username: cleanIdentity }, { email: cleanIdentity }],
      role: 'admin'
    });
    const validPassword = user ? await user.matchPassword(password) : false;
    if (!user || !validPassword) {
      return res.status(401).json({ success: false, message: 'Invalid username or password.' });
    }

    const token = jwt.sign(
      { sub: user._id.toString(), authVersion: user.authVersion || 0 },
      process.env.JWT_SECRET,
      { expiresIn: jwtExpiry }
    );
    res.cookie(authCookieName, token, cookieOptions());
    return res.json({ success: true, user: publicUser(user) });
  } catch (error) {
    console.error('[Auth] Login failed:', error.message);
    return res.status(500).json({ success: false, message: 'Unable to authenticate at this time.' });
  }
};

const logout = (req, res) => {
  clearAuthCookie(res);
  return res.json({ success: true, message: 'Signed out successfully.' });
};

const getMe = (req, res) => res.json({ success: true, user: publicUser(req.user) });

const updateCredentials = async (req, res) => {
  const { currentPassword, newUsername, newPassword, confirmPassword } = req.body || {};
  if (
    typeof currentPassword !== 'string' ||
    typeof newUsername !== 'string' ||
    typeof newPassword !== 'string' ||
    typeof confirmPassword !== 'string'
  ) {
    return res.status(400).json({ success: false, message: 'Complete all credential fields.' });
  }

  const username = newUsername.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return res.status(400).json({
      success: false,
      message: 'Username must be 3–32 characters and contain only letters, numbers, dots, underscores, or hyphens.'
    });
  }
  if (newPassword.length < 12 || !/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
    return res.status(400).json({
      success: false,
      message: 'Password must be at least 12 characters and include uppercase, lowercase, and a symbol.'
    });
  }
  if (newPassword !== confirmPassword) {
    return res.status(400).json({ success: false, message: 'New password and confirmation do not match.' });
  }
  if (!getMongoStatus()) {
    return res.status(503).json({ success: false, message: 'Administrator credentials cannot be changed while the database is unavailable.' });
  }

  try {
    const user = await User.findById(req.user._id);
    if (!user || !(await user.matchPassword(currentPassword))) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    }

    const usernameTaken = await User.exists({ username, _id: { $ne: user._id } });
    if (usernameTaken) {
      return res.status(409).json({ success: false, message: 'That username is already in use.' });
    }

    user.username = username;
    user.password = newPassword;
    user.authVersion = (user.authVersion || 0) + 1;
    await user.save();

    clearAuthCookie(res);
    return res.json({
      success: true,
      requireLogin: true,
      message: 'Credentials updated. Sign in again with your new username and password.'
    });
  } catch (error) {
    console.error('[Auth] Credential update failed:', error.message);
    return res.status(500).json({ success: false, message: 'Unable to update credentials at this time.' });
  }
};

module.exports = { login, logout, getMe, updateCredentials, authCookieName };
