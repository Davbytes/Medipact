const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const ctrl = require('../controllers/ussd.controller');

// Africa's Talking IPs — in production whitelist AT's IP range
const atLimiter = rateLimit({ windowMs: 60 * 1000, max: 200 });

router.post('/ussd', atLimiter, ctrl.ussdCallback);
router.post('/sms/incoming', atLimiter, ctrl.smsCallback);
router.post('/sms/delivery-report', atLimiter, ctrl.deliveryReport);

module.exports = router;
