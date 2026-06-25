const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/record.controller');
const { protect } = require('../middleware/auth.middleware');
const {
  healthRecordRules, mongoIdParam, validate,
} = require('../middleware/validate.middleware');

router.use(protect);

router.get('/', ctrl.getAll);
router.get('/bundle', ctrl.exportBundle);         // FHIR bundle export
router.get('/:id', mongoIdParam('id'), validate, ctrl.getOne);
router.get('/:id/fhir', mongoIdParam('id'), validate, ctrl.exportFHIR);  // FHIR single resource
router.post('/', healthRecordRules, validate, ctrl.create);
router.patch('/:id', mongoIdParam('id'), validate, ctrl.update);
router.delete('/:id', mongoIdParam('id'), validate, ctrl.remove);

module.exports = router;
