const { handleUSSD, sendSMS } = require('../services/africasTalking.service');
const Medication = require('../models/Medication.model');
const Patient = require('../models/Patient.model');
const logger = require('../config/logger');

// ── POST /api/ussd ─────────────────────────────────────────────────────────────
// Africa's Talking posts here when a user dials the USSD code
exports.ussdCallback = async (req, res) => {
  try {
    const { sessionId, serviceCode, phoneNumber, text } = req.body;

    logger.info(`USSD session ${sessionId} | ${phoneNumber} | input: "${text}"`);

    // Inject real DB services
    const services = {
      medicationService: {
        getTodayMedsByPhone: async (phone) => {
          const patient = await Patient.findOne({ phone });
          if (!patient) return [];
          const today = new Date(); today.setHours(0,0,0,0);
          const tomorrow = new Date(today); tomorrow.setDate(today.getDate()+1);
          return Medication.find({ patient: patient._id, isActive: true }).lean();
        },
        logDoseByPhone: async (phone, medIndex, status) => {
          const patient = await Patient.findOne({ phone });
          if (!patient) throw new Error('Patient not found');
          const meds = await Medication.find({ patient: patient._id, isActive: true });
          const med = meds[medIndex];
          if (!med) throw new Error('Medication not found');
          const now = new Date();
          med.doseLogs.push({
            scheduledTime: med.times[0] || '08:00',
            scheduledDate: now,
            status,
            loggedVia: 'ussd',
          });
          return med.save();
        },
      },
    };

    const response = await handleUSSD({ sessionId, phoneNumber, serviceCode, text }, services);

    // AT expects plain text response
    res.set('Content-Type', 'text/plain');
    res.send(response);
  } catch (err) {
    logger.error(`USSD callback error: ${err.message}`);
    res.set('Content-Type', 'text/plain');
    res.send('END An error occurred. Please try again later.');
  }
};

// ── POST /api/sms/incoming ─────────────────────────────────────────────────────
// Africa's Talking posts here for incoming SMS (patient replies like "TAKEN", "SKIP")
exports.smsCallback = async (req, res) => {
  try {
    const { from, text, date } = req.body;
    const keyword = text?.trim().toUpperCase();

    logger.info(`Incoming SMS from ${from}: "${keyword}"`);

    const patient = await Patient.findOne({ phone: from });
    if (!patient) {
      logger.warn(`SMS from unknown number: ${from}`);
      return res.sendStatus(200);
    }

    // Handle STOP — opt out of SMS reminders
    if (keyword === 'STOP') {
      await Patient.findByIdAndUpdate(patient._id, { 'preferences.smsReminders': false });
      await sendSMS(from, 'You have been unsubscribed from MediVault SMS reminders. Reply START to re-enable.');
      return res.sendStatus(200);
    }

    // Handle START — opt back in
    if (keyword === 'START') {
      await Patient.findByIdAndUpdate(patient._id, { 'preferences.smsReminders': true });
      await sendSMS(from, 'MediVault SMS reminders re-enabled. Reply STOP to opt out.');
      return res.sendStatus(200);
    }

    // Handle TAKEN — log today's first pending dose
    if (keyword === 'TAKEN' || keyword === 'SKIP') {
      const status = keyword === 'TAKEN' ? 'taken' : 'skipped';
      const today = new Date(); today.setHours(0,0,0,0);
      const tomorrow = new Date(today); tomorrow.setDate(today.getDate()+1);

      const meds = await Medication.find({ patient: patient._id, isActive: true });
      // Find first medication with no log for today
      for (const med of meds) {
        const hasTodayLog = med.doseLogs.some(
          l => l.scheduledDate >= today && l.scheduledDate < tomorrow
        );
        if (!hasTodayLog) {
          med.doseLogs.push({
            scheduledTime: med.times[0] || '08:00',
            scheduledDate: new Date(),
            status,
            loggedVia: 'sms',
          });
          await med.save();

          const confirmation = status === 'taken'
            ? `✓ Noted! ${med.name} ${med.dose} logged as TAKEN. Adherence: ${med.adherenceRate || '—'}% this month.`
            : `${med.name} skipped. Try to take it next time. Reply HELP for support.`;
          await sendSMS(from, `MediVault: ${confirmation}`);
          break;
        }
      }
    }

    if (keyword === 'HELP' || keyword === 'REVOKE') {
      await sendSMS(from, 'MediVault Help: Open the app to manage your records and consents. Hotline: 0800-MEDIVAULT. To revoke consent, type REVOKE [provider name].');
    }

    res.sendStatus(200);
  } catch (err) {
    logger.error(`SMS callback error: ${err.message}`);
    res.sendStatus(200); // Always 200 to AT — errors handled internally
  }
};

// ── POST /api/sms/delivery-report ─────────────────────────────────────────────
exports.deliveryReport = async (req, res) => {
  const { id, status, phoneNumber } = req.body;
  logger.info(`SMS delivery: ID=${id} | status=${status} | to=${phoneNumber}`);
  res.sendStatus(200);
};
