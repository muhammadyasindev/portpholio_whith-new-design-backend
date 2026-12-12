const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const fs = require('fs');

const { connectDB, getMongoStatus } = require('./config/db');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const profileRoutes = require('./routes/profileRoutes');
const skillRoutes = require('./routes/skillRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const projectRoutes = require('./routes/projectRoutes');
const experienceRoutes = require('./routes/experienceRoutes');
const testimonialRoutes = require('./routes/testimonialRoutes');
const contactRoutes = require('./routes/contactRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const portfolioRoutes = require('./routes/portfolioRoutes');

const app = express();
const PORT = process.env.PORT || 5050;
const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (process.env.NODE_ENV === 'production' && allowedOrigins.length === 0) {
  throw new Error('CLIENT_URL must contain the deployed frontend origin in production.');
}
if (process.env.NODE_ENV !== 'production') {
  allowedOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173');
}
if (process.env.NODE_ENV === 'production' && allowedOrigins.some((origin) => !origin.startsWith('https://'))) {
  throw new Error('Production CLIENT_URL entries must use HTTPS.');
}
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters.');
}

if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);

app.use(
  cors({
    origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);
app.use((req, res, next) => {
  const origin = req.get('Origin');
  if (
    origin &&
    !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
    !allowedOrigins.includes(origin)
  ) {
    return res.status(403).json({ success: false, message: 'Request origin is not allowed.' });
  }
  return next();
});

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests from this IP, please try again later.' }
});
app.use('/api', limiter);

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'Too many message submissions. Please wait a few minutes before trying again.' }
});
app.use('/api/contact', contactLimiter);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    service: 'Premium Developer Portfolio API',
    uptime: process.uptime()
  });
});

app.use('/api', (req, res, next) => {
  if (process.env.NODE_ENV === 'production' && !getMongoStatus()) {
    return res.status(503).json({ success: false, message: 'Persistent portfolio storage is temporarily unavailable.' });
  }
  return next();
});

app.use('/api/portfolio', portfolioRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/skills', skillRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/experience', experienceRoutes);
app.use('/api/testimonials', testimonialRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/upload', uploadRoutes);

const clientDistPath = path.join(__dirname, '../frontend/dist');
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.send(`
      <div style="font-family: system-ui, sans-serif; text-align: center; padding: 60px 20px; line-height: 1.6;">
        <h1 style="color: #0A0909; margin-bottom: 10px;">Backend API is Active (Port 5000)</h1>
        <p style="color: #555; font-size: 16px;">
          Website dekhne ke liye please <strong>Port 5173</strong> kholen:
        </p>
        <p style="margin: 25px 0;">
          <a href="http://localhost:5173" style="background: #0A0909; color: #CEB3A6; padding: 12px 25px; border-radius: 25px; text-decoration: none; font-weight: bold;">
            Open Frontend Website (http://localhost:5173) &rarr;
          </a>
        </p>
      </div>
    `);
  });
}

app.use(errorHandler);

const startServer = async () => {
  await connectDB();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`=======================================================`);
    console.log(`[API Server] Running on http://localhost:${PORT}`);
    console.log(`[API Health] http://localhost:${PORT}/api/health`);
    console.log(`[API Portfolio] http://localhost:${PORT}/api/portfolio`);
    console.log(`=======================================================`);
  });
};

startServer().catch((error) => {
  console.error('[API Server] Startup failed:', error.message);
  process.exit(1);
});
