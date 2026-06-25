require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const logger = require('./config/logger');
const { rateLimitHandler } = require('./middleware/auth.middleware');

// ── Import routes ─────────────────────────────────────────────────────────────
const authRoutes = require('./routes/auth.routes');
const medicationRoutes = require('./routes/medication.routes');
const recordRoutes = require('./routes/record.routes');
const consentRoutes = require('./routes/consent.routes');
const webhookRoutes = require('./routes/webhook.routes');
const doctorRoutes = require('./routes/doctor.routes');           //added

const app = express();

// ── Security middleware ────────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? ['https://medivault.ke', 'https://app.medivault.ke']
    : '*',
  credentials: true,
}));

// ── General rate limit ─────────────────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,  // 10 minutes
  max: 300,
  handler: rateLimitHandler,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', globalLimiter);

// ── Body parsing ───────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));  // needed for AT USSD POST

// ── HTTP logging ───────────────────────────────────────────────────────────────
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev', {
    stream: { write: (msg) => logger.http(msg.trim()) },
  }));
}

// ── Health check ───────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    service: 'MediVault Kenya API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    env: process.env.NODE_ENV,
  });
});

// ── Mount routes ───────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/medications', medicationRoutes);
app.use('/api/records', recordRoutes);
app.use('/api/consents', consentRoutes);
app.use('/api', webhookRoutes);       // /api/ussd  /api/sms/incoming
app.use('/', doctorRoutes);               //added after line 16

// ── 404 handler ────────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
});

// ── Global error handler ──────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  logger.error(`Unhandled error: ${err.stack}`);

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map(e => e.message);
    return res.status(422).json({ success: false, message: messages.join('. ') });
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    return res.status(409).json({ success: false, message: `${field} already exists.` });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ success: false, message: 'Invalid token.' });
  }

  res.status(err.status || 500).json({
    success: false,
    message: process.env.NODE_ENV === 'production' ? 'Internal server error.' : err.message,
  });
});

module.exports = app;
