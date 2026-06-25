// ─── routes/auth.routes.js ────────────────────────────────────────────────────
const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/auth.controller');
const { protect } = require('../middleware/auth.middleware');
const {
  registerRules, loginRules, validate,
} = require('../middleware/validate.middleware');
const rateLimit = require('express-rate-limit');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many auth attempts. Try again in 15 minutes.' },
});

router.post('/register', authLimiter, registerRules, validate, ctrl.register);
router.post('/login', authLimiter, loginRules, validate, ctrl.login);
router.get('/me', protect, ctrl.getMe);
router.patch('/change-pin', protect, ctrl.changePin);
router.patch('/preferences', protect, ctrl.updatePreferences);

module.exports = router;
