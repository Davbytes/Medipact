const Medication = require('../models/Medication.model');
const { sendSMS, buildMedicationReminder } = require('../services/africasTalking.service');
const logger = require('../config/logger');

// ── GET /api/medications ──────────────────────────────────────────────────────
exports.getAll = async (req, res) => {
  try {
    const filter = { patient: req.patient._id };
    if (req.query.active !== undefined) filter.isActive = req.query.active === 'true';

    const meds = await Medication.find(filter).sort({ createdAt: -1 });
    res.status(200).json({ success: true, count: meds.length, data: meds });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch medications.' });
  }
};

// ── GET /api/medications/today ────────────────────────────────────────────────
exports.getToday = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const meds = await Medication.find({ patient: req.patient._id, isActive: true });

    const todaySchedule = meds.map(med => {
      const todayLogs = med.doseLogs.filter(
        l => l.scheduledDate >= today && l.scheduledDate < tomorrow
      );
      return {
        _id: med._id,
        name: med.name,
        dose: med.dose,
        times: med.times,
        condition: med.condition,
        prescribedBy: med.prescribedBy,
        refillDue: med.refillDue,
        color: med.form,
        adherenceRate: med.adherenceRate,
        todayLogs: todayLogs.map(l => ({
          scheduledTime: l.scheduledTime,
          status: l.status,
          loggedAt: l.loggedAt,
          loggedVia: l.loggedVia,
        })),
      };
    });

    res.status(200).json({ success: true, count: todaySchedule.length, data: todaySchedule });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch today\'s schedule.' });
  }
};

// ── GET /api/medications/:id ──────────────────────────────────────────────────
exports.getOne = async (req, res) => {
  try {
    const med = await Medication.findOne({ _id: req.params.id, patient: req.patient._id });
    if (!med) return res.status(404).json({ success: false, message: 'Medication not found.' });
    res.status(200).json({ success: true, data: med });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch medication.' });
  }
};

// ── POST /api/medications ─────────────────────────────────────────────────────
exports.create = async (req, res) => {
  try {
    const med = await Medication.create({ ...req.body, patient: req.patient._id });
    logger.info(`Medication created: ${med.name} for patient ${req.patient.patientId}`);
    res.status(201).json({ success: true, data: med });
  } catch (err) {
    logger.error(`Create medication error: ${err.message}`);
    res.status(500).json({ success: false, message: 'Failed to add medication.' });
  }
};

// ── PATCH /api/medications/:id ────────────────────────────────────────────────
exports.update = async (req, res) => {
  try {
    const med = await Medication.findOneAndUpdate(
      { _id: req.params.id, patient: req.patient._id },
      req.body,
      { new: true, runValidators: true }
    );
    if (!med) return res.status(404).json({ success: false, message: 'Medication not found.' });
    res.status(200).json({ success: true, data: med });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update medication.' });
  }
};

// ── DELETE /api/medications/:id ───────────────────────────────────────────────
exports.remove = async (req, res) => {
  try {
    const med = await Medication.findOneAndUpdate(
      { _id: req.params.id, patient: req.patient._id },
      { isActive: false },
      { new: true }
    );
    if (!med) return res.status(404).json({ success: false, message: 'Medication not found.' });
    res.status(200).json({ success: true, message: 'Medication deactivated.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to deactivate medication.' });
  }
};

// ── POST /api/medications/:id/log ─────────────────────────────────────────────
exports.logDose = async (req, res) => {
  try {
    const { status, scheduledTime, scheduledDate, note, loggedVia } = req.body;

    const med = await Medication.findOne({ _id: req.params.id, patient: req.patient._id });
    if (!med) return res.status(404).json({ success: false, message: 'Medication not found.' });

    // Check for duplicate log on same date+time
    const existing = med.doseLogs.find(
      l =>
        l.scheduledTime === scheduledTime &&
        new Date(l.scheduledDate).toDateString() === new Date(scheduledDate).toDateString()
    );
    if (existing) {
      existing.status = status;
      existing.note = note;
      existing.loggedAt = new Date();
      existing.loggedVia = loggedVia || 'app';
    } else {
      med.doseLogs.push({ status, scheduledTime, scheduledDate, note, loggedVia: loggedVia || 'app' });
    }

    await med.save();
    logger.info(`Dose logged: ${med.name} | ${status} | patient ${req.patient.patientId}`);

    // Positive reinforcement SMS if adherence milestone hit
    const rate = med.adherenceRate;
    if (rate && rate >= 80 && status === 'taken') {
      const msg = `MediVault: Great job! You have taken ${med.name} ${rate}% of the time this month. Keep it up! 💊`;
      await sendSMS(req.patient.phone, msg).catch(() => {});
    }

    res.status(200).json({
      success: true,
      message: `Dose logged as ${status}`,
      data: {
        medicationId: med._id,
        adherenceRate: med.adherenceRate,
        totalLogs: med.doseLogs.length,
      },
    });
  } catch (err) {
    logger.error(`Log dose error: ${err.message}`);
    res.status(500).json({ success: false, message: 'Failed to log dose.' });
  }
};

// ── GET /api/medications/:id/adherence ────────────────────────────────────────
exports.getAdherence = async (req, res) => {
  try {
    const med = await Medication.findOne({ _id: req.params.id, patient: req.patient._id });
    if (!med) return res.status(404).json({ success: false, message: 'Medication not found.' });

    const daysAgo = parseInt(req.query.days) || 30;
    const from = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);

    const logs = med.doseLogs
      .filter(l => l.scheduledDate >= from)
      .sort((a, b) => b.scheduledDate - a.scheduledDate);

    const summary = {
      taken: logs.filter(l => l.status === 'taken').length,
      skipped: logs.filter(l => l.status === 'skipped').length,
      missed: logs.filter(l => l.status === 'missed').length,
      sideEffects: logs.filter(l => l.status === 'side_effect').length,
      total: logs.length,
      adherenceRate: med.adherenceRate,
    };

    // Build calendar map: { "2026-04-29": "taken", ... }
    const calendar = {};
    logs.forEach(l => {
      const key = new Date(l.scheduledDate).toISOString().slice(0, 10);
      calendar[key] = l.status;
    });

    res.status(200).json({ success: true, data: { summary, calendar, logs } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch adherence data.' });
  }
};
