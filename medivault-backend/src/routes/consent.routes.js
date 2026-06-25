const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/consent.controller');
const { protect } = require('../middleware/auth.middleware');
const {
  consentRules, mongoIdParam, validate,
} = require('../middleware/validate.middleware');

router.use(protect);

router.get('/', ctrl.getAll);
router.get('/:id', mongoIdParam('id'), validate, ctrl.getOne);
router.post('/', consentRules, validate, ctrl.create);
router.patch('/:id/toggle', mongoIdParam('id'), validate, ctrl.toggle);
router.delete('/:id', mongoIdParam('id'), validate, ctrl.revoke);
router.post('/:id/log-access', mongoIdParam('id'), validate, ctrl.logAccess);
router.get('/:id/audit', mongoIdParam('id'), validate, ctrl.getAuditLog);

module.exports = router;
