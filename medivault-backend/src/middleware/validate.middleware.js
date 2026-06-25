const { body, param, validationResult } = require('express-validator');

// ─── Generic result handler ──────────────────────────────────────────────────
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(e => ({ field: e.path, message: e.msg })),
    });
  }
  next();
};

// ─── Auth validators ─────────────────────────────────────────────────────────
const registerRules = [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ min: 2, max: 100 }),
  body('phone')
    .trim()
    .matches(/^\+254[0-9]{9}$/)
    .withMessage('Phone must be a valid Kenyan number (+254XXXXXXXXX)'),
  body('pin')
    .isLength({ min: 4, max: 6 })
    .withMessage('PIN must be 4–6 digits')
    .isNumeric()
    .withMessage('PIN must contain only numbers'),
  body('email').optional().isEmail().withMessage('Invalid email address').normalizeEmail(),
  body('dateOfBirth').optional().isISO8601().withMessage('Invalid date format'),
];

const loginRules = [
  body('phone').trim().matches(/^\+254[0-9]{9}$/).withMessage('Invalid phone number'),
  body('pin').isLength({ min: 4, max: 6 }).isNumeric().withMessage('Invalid PIN'),
];

// ─── Medication validators ────────────────────────────────────────────────────
const medicationRules = [
  body('name').trim().notEmpty().withMessage('Medication name is required'),
  body('dose').trim().notEmpty().withMessage('Dose is required'),
  body('frequency').trim().notEmpty().withMessage('Frequency is required'),
  body('times').isArray({ min: 1 }).withMessage('At least one time slot is required'),
  body('times.*').matches(/^([01]\d|2[0-3]):[0-5]\d$/).withMessage('Time must be in HH:mm format'),
  body('startDate').isISO8601().withMessage('Invalid start date'),
];

const doseLogRules = [
  body('status')
    .isIn(['taken', 'skipped', 'missed', 'side_effect'])
    .withMessage('Status must be: taken, skipped, missed, or side_effect'),
  body('scheduledTime')
    .matches(/^([01]\d|2[0-3]):[0-5]\d$/)
    .withMessage('scheduledTime must be HH:mm'),
  body('scheduledDate').isISO8601().withMessage('scheduledDate must be a valid date'),
];

// ─── Health record validators ─────────────────────────────────────────────────
const healthRecordRules = [
  body('resourceType')
    .isIn(['Observation', 'DiagnosticReport', 'MedicationRequest', 'Encounter', 'ImagingStudy', 'AllergyIntolerance', 'Condition'])
    .withMessage('Invalid FHIR resource type'),
  body('recordType')
    .isIn(['lab', 'imaging', 'prescription', 'clinical', 'allergy', 'condition'])
    .withMessage('Invalid record type'),
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('date').isISO8601().withMessage('Invalid date'),
];

// ─── Consent validators ───────────────────────────────────────────────────────
const consentRules = [
  body('providerName').trim().notEmpty().withMessage('Provider name is required'),
  body('providerRole')
    .isIn(['doctor', 'nurse', 'pharmacist', 'insurer', 'lab', 'radiologist', 'other'])
    .withMessage('Invalid provider role'),
  body('dataTypes').isArray({ min: 1 }).withMessage('At least one data type is required'),
  body('dataTypes.*')
    .isIn(['Labs', 'Imaging', 'Prescriptions', 'Clinical Notes', 'Adherence Logs', 'All'])
    .withMessage('Invalid data type'),
  body('expiresAt').isISO8601().withMessage('Invalid expiry date')
    .custom(val => new Date(val) > new Date()).withMessage('Expiry date must be in the future'),
];

// ─── Mongo ID param validator ─────────────────────────────────────────────────
const mongoIdParam = (paramName = 'id') => [
  param(paramName).isMongoId().withMessage(`Invalid ${paramName}`),
];

module.exports = {
  validate,
  registerRules,
  loginRules,
  medicationRules,
  doseLogRules,
  healthRecordRules,
  consentRules,
  mongoIdParam,
};
