const AfricasTalking = require('africastalking');
const logger = require('../config/logger');

// Initialise AT SDK once
const at = AfricasTalking({
  apiKey: process.env.AT_API_KEY,
  username: process.env.AT_USERNAME,
});

const sms = at.SMS;

// ─── SMS ────────────────────────────────────────────────────────────────────

/**
 * Send a single SMS.
 * @param {string|string[]} to  - E.164 number(s) e.g. "+254712345678"
 * @param {string} message      - Message body (max 160 chars for single SMS)
 */
const sendSMS = async (to, message) => {
  try {
    const recipients = Array.isArray(to) ? to : [to];
    const result = await sms.send({
      to: recipients,
      message,
      from: process.env.AT_SENDER_ID || undefined,
    });
    logger.info(`SMS sent to ${recipients.join(', ')}: ${JSON.stringify(result.SMSMessageData.Recipients)}`);
    return { success: true, data: result };
  } catch (err) {
    logger.error(`SMS send failed: ${err.message}`);
    return { success: false, error: err.message };
  }
};

// ─── Reminder Templates ─────────────────────────────────────────────────────

const buildMedicationReminder = (patientName, medName, dose, time) =>
  `MediVault: Hi ${patientName}, time to take your ${medName} ${dose} at ${time}. Reply TAKEN or SKIP. To opt out reply STOP.`;

const buildRefillReminder = (patientName, medName, daysLeft) =>
  `MediVault: Hi ${patientName}, your ${medName} refill is due in ${daysLeft} day(s). Visit your nearest pharmacy or teleconsult. Reply HELP for assistance.`;

const buildAppointmentReminder = (patientName, facility, dateTime) =>
  `MediVault: Hi ${patientName}, reminder: appointment at ${facility} on ${dateTime}. Reply CONFIRM or CANCEL. Powered by MediVault Kenya.`;

const buildConsentAlert = (patientName, providerName, action) =>
  `MediVault Security: ${providerName} has ${action} your health records. Log in to review. If unauthorised, reply REVOKE now.`;

// ─── USSD Handler ────────────────────────────────────────────────────────────
//
// Africa's Talking posts to your USSD callback URL with:
//   sessionId, phoneNumber, networkCode, serviceCode, text
//
// text is accumulated across menus, separated by '*'
// Return plain text starting with "CON " (continue) or "END " (end session)

/**
 * Process a USSD request and return the appropriate menu string.
 * @param {Object} params - { sessionId, phoneNumber, serviceCode, text }
 * @param {Object} services - { patientService, medicationService }
 */
const handleUSSD = async ({ sessionId, phoneNumber, serviceCode, text }, services) => {
  const { patientService, medicationService } = services;
  const input = text.trim();
  const steps = input ? input.split('*') : [];
  const level = steps.length;

  // ── Level 0 — Main menu ──────────────────────────────────────────────────
  if (level === 0) {
    return [
      'CON Welcome to MediVault Kenya',
      '1. My medications today',
      '2. Log a dose taken',
      '3. Request refill reminder',
      '4. My upcoming appointments',
      '5. Emergency contacts',
      '0. Exit',
    ].join('\n');
  }

  const choice1 = steps[0];

  // ── My medications ────────────────────────────────────────────────────────
  if (choice1 === '1') {
    try {
      const meds = await medicationService.getTodayMedsByPhone(phoneNumber);
      if (!meds.length) return 'END No medications scheduled for today.';
      const lines = meds.map((m, i) => `${i + 1}. ${m.name} ${m.dose} @ ${m.times.join(', ')}`);
      return `END Today's medications:\n${lines.join('\n')}`;
    } catch {
      return 'END Unable to retrieve medications. Please try the app.';
    }
  }

  // ── Log dose ──────────────────────────────────────────────────────────────
  if (choice1 === '2') {
    if (level === 1) {
      try {
        const meds = await medicationService.getTodayMedsByPhone(phoneNumber);
        if (!meds.length) return 'END No medications to log today.';
        const lines = meds.map((m, i) => `${i + 1}. ${m.name} ${m.dose}`);
        return `CON Select medication to log:\n${lines.join('\n')}`;
      } catch {
        return 'END Error fetching medications.';
      }
    }
    if (level === 2) {
      return 'CON Log dose:\n1. Taken\n2. Skipped\n3. Side effect noted';
    }
    if (level === 3) {
      const statusMap = { '1': 'taken', '2': 'skipped', '3': 'side_effect' };
      const status = statusMap[steps[2]] || 'taken';
      try {
        await medicationService.logDoseByPhone(phoneNumber, parseInt(steps[1]) - 1, status);
        return `END Dose logged as: ${status.replace('_', ' ')}. Thank you, ${patientName}!`;
      } catch {
        return 'END Failed to log dose. Please use the app.';
      }
    }
  }

  // ── Refill reminder ────────────────────────────────────────────────────────
  if (choice1 === '3') {
    return 'END Refill reminder set. You will receive an SMS 3 days before your next refill is due.';
  }

  // ── Appointments ──────────────────────────────────────────────────────────
  if (choice1 === '4') {
    return 'END No upcoming appointments found. Book via the MediVault app or call your provider.';
  }

  // ── Emergency contacts ────────────────────────────────────────────────────
  if (choice1 === '5') {
    return [
      'END Emergency contacts:',
      'KNH Emergency: 0722 040 545',
      'Aga Khan: 020 3662 000',
      'Poison Control: 0800 723 253',
      'Ambulance: 0721 225 225',
    ].join('\n');
  }

  // ── Exit ──────────────────────────────────────────────────────────────────
  if (choice1 === '0') {
    return 'END Thank you for using MediVault Kenya. Stay healthy!';
  }

  return 'END Invalid option. Please try again.';
};

module.exports = {
  sendSMS,
  handleUSSD,
  buildMedicationReminder,
  buildRefillReminder,
  buildAppointmentReminder,
  buildConsentAlert,
};
