const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { login, logout, getMe, updateCredentials } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Please wait before trying again.' }
});

router.post('/login', loginLimiter, login);
router.post('/logout', logout);
router.get('/me', protect, getMe);
router.put('/password', protect, updateCredentials);

module.exports = router;
