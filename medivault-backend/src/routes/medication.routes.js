const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/medication.controller');
const { protect } = require('../middleware/auth.middleware');
const {
  medicationRules, doseLogRules, mongoIdParam, validate,
} = require('../middleware/validate.middleware');

router.use(protect); // All medication routes require auth

router.get('/', ctrl.getAll);
router.get('/today', ctrl.getToday);
router.get('/:id', mongoIdParam('id'), validate, ctrl.getOne);
router.post('/', medicationRules, validate, ctrl.create);
router.patch('/:id', mongoIdParam('id'), validate, ctrl.update);
router.delete('/:id', mongoIdParam('id'), validate, ctrl.remove);

// Dose logging
router.post('/:id/log', mongoIdParam('id'), doseLogRules, validate, ctrl.logDose);
router.get('/:id/adherence', mongoIdParam('id'), validate, ctrl.getAdherence);

module.exports = router;
