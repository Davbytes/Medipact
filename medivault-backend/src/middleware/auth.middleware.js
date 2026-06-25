const jwt = require('jsonwebtoken');
const Patient = require('../models/Patient.model');
const logger = require('../config/logger');

// ─── Protect: verify JWT and attach patient to req ──────────────────────────
const protect = async (req, res, next) => {
  try {
    // 1. Extract token
    let token;
    if (req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }
    if (!token) {
      return res.status(401).json({ success: false, message: 'Not authenticated. Please log in.' });
    }

    // 2. Verify token
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        return res.status(401).json({ success: false, message: 'Session expired. Please log in again.' });
      }
      return res.status(401).json({ success: false, message: 'Invalid token.' });
    }

    // 3. Check patient still exists and is active
    const patient = await Patient.findById(decoded.id).select('+pinChangedAt');
    if (!patient || !patient.isActive) {
      return res.status(401).json({ success: false, message: 'Account not found or deactivated.' });
    }

    // 4. Check if PIN was changed after token was issued
    if (patient.pinChangedAfter(decoded.iat)) {
      return res.status(401).json({ success: false, message: 'PIN recently changed. Please log in again.' });
    }

    req.patient = patient;
    next();
  } catch (err) {
    logger.error(`Auth middleware error: ${err.message}`);
    res.status(500).json({ success: false, message: 'Authentication error.' });
  }
};

// ─── Owner guard: patient can only access their own resources ────────────────
const ownerOnly = (paramIdField = 'id') => (req, res, next) => {
  // Allow if the route param matches the authenticated patient id
  if (
    req.params[paramIdField] &&
    req.params[paramIdField] !== req.patient._id.toString() &&
    req.params[paramIdField] !== req.patient.patientId
  ) {
    return res.status(403).json({ success: false, message: 'Access denied.' });
  }
  next();
};

// ─── Rate limit logger ───────────────────────────────────────────────────────
const rateLimitHandler = (req, res) => {
  logger.warn(`Rate limit hit — IP: ${req.ip} | Route: ${req.originalUrl}`);
  res.status(429).json({
    success: false,
    message: 'Too many requests. Please try again later.',
  });
};

module.exports = { protect, ownerOnly, rateLimitHandler };
