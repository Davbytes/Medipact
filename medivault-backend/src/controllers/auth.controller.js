const Patient = require('../models/Patient.model');
const { sendTokenResponse } = require('../utils/token');
const { sendSMS } = require('../services/africasTalking.service');
const logger = require('../config/logger');

// ── POST /api/auth/register ──────────────────────────────────────────────────
exports.register = async (req, res) => {
  try {
    const { name, phone, pin, email, dateOfBirth, gender, bloodType } = req.body;

    // Check for duplicate phone
    if (await Patient.findOne({ phone })) {
      return res.status(409).json({ success: false, message: 'Phone number already registered.' });
    }

    const patient = await Patient.create({
      name, phone, pin, email, dateOfBirth, gender, bloodType,
    });

    // Welcome SMS
    if (patient.preferences.smsReminders) {
      await sendSMS(
        phone,
        `Welcome to MediVault Kenya, ${name.split(' ')[0]}! Your health vault is ready. Your Patient ID: ${patient.patientId}. Download the app to get started.`
      );
    }

    logger.info(`New patient registered: ${patient.patientId} | ${phone}`);
    sendTokenResponse(patient, 201, res, 'Registration successful');
  } catch (err) {
    logger.error(`Register error: ${err.message}`);
    res.status(500).json({ success: false, message: 'Registration failed. Please try again.' });
  }
};

// ── POST /api/auth/login ─────────────────────────────────────────────────────
exports.login = async (req, res) => {
  try {
    const { phone, pin } = req.body;

    // Fetch patient with pin (select: false by default)
    const patient = await Patient.findOne({ phone }).select('+pin');
    if (!patient || !(await patient.comparePin(pin))) {
      return res.status(401).json({ success: false, message: 'Incorrect phone number or PIN.' });
    }

    if (!patient.isActive) {
      return res.status(403).json({ success: false, message: 'Account deactivated. Contact support.' });
    }

    patient.lastLogin = new Date();
    await patient.save({ validateBeforeSave: false });

    logger.info(`Patient login: ${patient.patientId}`);
    sendTokenResponse(patient, 200, res, 'Login successful');
  } catch (err) {
    logger.error(`Login error: ${err.message}`);
    res.status(500).json({ success: false, message: 'Login failed.' });
  }
};

// ── GET /api/auth/me ─────────────────────────────────────────────────────────
exports.getMe = async (req, res) => {
  try {
    const patient = await Patient.findById(req.patient._id);
    res.status(200).json({ success: true, data: { patient } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch profile.' });
  }
};

// ── PATCH /api/auth/change-pin ────────────────────────────────────────────────
exports.changePin = async (req, res) => {
  try {
    const { currentPin, newPin } = req.body;

    const patient = await Patient.findById(req.patient._id).select('+pin');
    if (!(await patient.comparePin(currentPin))) {
      return res.status(401).json({ success: false, message: 'Current PIN is incorrect.' });
    }
    if (currentPin === newPin) {
      return res.status(400).json({ success: false, message: 'New PIN must be different.' });
    }

    patient.pin = newPin;
    await patient.save();

    // Security SMS alert
    await sendSMS(
      patient.phone,
      `MediVault Security: Your PIN was changed. If you did not make this change, call 0800-MEDIVAULT immediately.`
    );

    sendTokenResponse(patient, 200, res, 'PIN changed successfully');
  } catch (err) {
    logger.error(`Change PIN error: ${err.message}`);
    res.status(500).json({ success: false, message: 'Failed to change PIN.' });
  }
};

// ── PATCH /api/auth/preferences ───────────────────────────────────────────────
exports.updatePreferences = async (req, res) => {
  try {
    const allowed = ['smsReminders', 'pushReminders', 'ussdEnabled', 'language'];
    const updates = {};
    allowed.forEach(key => {
      if (req.body[key] !== undefined) updates[`preferences.${key}`] = req.body[key];
    });

    const patient = await Patient.findByIdAndUpdate(
      req.patient._id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    res.status(200).json({ success: true, data: { patient } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update preferences.' });
  }
};
