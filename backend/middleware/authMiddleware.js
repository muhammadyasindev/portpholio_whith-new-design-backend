const jwt = require('jsonwebtoken');
const { getMongoStatus } = require('../config/db');
const User = require('../models/User');
const { authCookieName } = require('../controllers/authController');

const protect = async (req, res, next) => {
  const cookies = (req.headers.cookie || '').split(';');
  const authCookie = cookies.find((cookie) => cookie.trim().startsWith(`${authCookieName}=`));
  const token = authCookie ? authCookie.trim().slice(authCookieName.length + 1) : null;

  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  if (!getMongoStatus()) {
    return res.status(503).json({ success: false, message: 'Administrator authentication is temporarily unavailable.' });
  }
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ success: false, message: 'Administrator authentication is not configured.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.sub).select('-password');
    if (!user || user.role !== 'admin' || (user.authVersion || 0) !== (decoded.authVersion || 0)) {
      return res.status(401).json({ success: false, message: 'Session is invalid or has expired.' });
    }

    req.user = user;
    return next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Session is invalid or has expired.' });
  }
};

module.exports = { protect };
