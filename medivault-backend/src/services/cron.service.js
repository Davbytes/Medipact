const cron = require('node-cron');
const dayjs = require('dayjs');
const Medication = require('../models/Medication.model');
const Patient = require('../models/Patient.model');
const {
  sendSMS,
  buildMedicationReminder,
  buildRefillReminder,
} = require('./africasTalking.service');
const logger = require('../config/logger');

// ─── Job 1: Medication reminders ─────────────────────────────────────────────
// Runs every minute — checks if any medication times match current time (HH:mm)
// In production, you'd batch this per scheduled time; running every minute is fine for MVP
const startMedicationReminders = () => {
  cron.schedule('* * * * *', async () => {
    const now = dayjs();
    const currentTime = now.format('HH:mm');

    try {
      // Find all active medications scheduled for the current time
      const meds = await Medication.find({
        isActive: true,
        times: currentTime,
      }).populate('patient', 'name phone preferences');

      if (!meds.length) return;

      for (const med of meds) {
        const patient = med.patient;
        if (!patient?.preferences?.smsReminders) continue;

        // Check if dose was already logged today
        const todayStart = now.startOf('day').toDate();
        const todayEnd = now.endOf('day').toDate();
        const alreadyLogged = med.doseLogs.some(
          l =>
            l.scheduledTime === currentTime &&
            l.scheduledDate >= todayStart &&
            l.scheduledDate <= todayEnd
        );
        if (alreadyLogged) continue;

        const message = buildMedicationReminder(
          patient.name.split(' ')[0],
          med.name,
          med.dose,
          currentTime
        );

        const result = await sendSMS(patient.phone, message);
        if (result.success) {
          logger.info(`Reminder sent: ${med.name} → ${patient.phone}`);
        }
      }
    } catch (err) {
      logger.error(`Medication reminder cron error: ${err.message}`);
    }
  });

  logger.info('✓ Medication reminder cron started (every minute)');
};

// ─── Job 2: Refill alerts (daily at 08:00) ────────────────────────────────────
const startRefillAlerts = () => {
  cron.schedule('0 8 * * *', async () => {
    logger.info('Running refill alert check...');
    try {
      const threeDaysFromNow = dayjs().add(3, 'day').toDate();
      const today = dayjs().toDate();

      const meds = await Medication.find({
        isActive: true,
        refillDue: { $gte: today, $lte: threeDaysFromNow },
      }).populate('patient', 'name phone preferences');

      let count = 0;
      for (const med of meds) {
        const patient = med.patient;
        if (!patient?.preferences?.smsReminders) continue;

        const daysLeft = Math.ceil((new Date(med.refillDue) - new Date()) / (1000 * 86400));
        const message = buildRefillReminder(
          patient.name.split(' ')[0],
          med.name,
          daysLeft
        );

        await sendSMS(patient.phone, message).catch(() => {});
        count++;
      }

      logger.info(`Refill alerts sent: ${count}`);
    } catch (err) {
      logger.error(`Refill alert cron error: ${err.message}`);
    }
  });

  logger.info('✓ Refill alert cron started (daily at 08:00)');
};

// ─── Job 3: Missed dose follow-up (30 min after scheduled time) ───────────────
// Checks every 30 minutes for missed doses from the last hour
const startMissedDoseFollowUp = () => {
  cron.schedule('*/30 * * * *', async () => {
    try {
      const now = dayjs();
      const thirtyMinsAgo = now.subtract(35, 'minute').format('HH:mm');
      const sixtyMinsAgo = now.subtract(65, 'minute').format('HH:mm');

      // Only check reasonable times
      if (parseInt(thirtyMinsAgo) < 6 || parseInt(thirtyMinsAgo) > 23) return;

      const meds = await Medication.find({
        isActive: true,
        times: { $in: [thirtyMinsAgo, sixtyMinsAgo] },
      }).populate('patient', 'name phone preferences');

      for (const med of meds) {
        const patient = med.patient;
        if (!patient?.preferences?.smsReminders) continue;

        const todayStart = now.startOf('day').toDate();
        const todayEnd = now.endOf('day').toDate();

        const matchingTime = [thirtyMinsAgo, sixtyMinsAgo].find(t => med.times.includes(t));
        const logged = med.doseLogs.some(
          l =>
            l.scheduledTime === matchingTime &&
            l.scheduledDate >= todayStart &&
            l.scheduledDate <= todayEnd
        );

        if (!logged) {
          await sendSMS(
            patient.phone,
            `MediVault: Did you take your ${med.name} ${med.dose} at ${matchingTime}? Reply TAKEN or SKIP to log it. Your health matters!`
          ).catch(() => {});
        }
      }
    } catch (err) {
      logger.error(`Missed dose cron error: ${err.message}`);
    }
  });

  logger.info('✓ Missed dose follow-up cron started (every 30 min)');
};

// ─── Job 4: Consent expiry warnings (daily at 09:00) ─────────────────────────
const startConsentExpiryWarnings = () => {
  cron.schedule('0 9 * * *', async () => {
    try {
      const Consent = require('../models/Consent.model');
      const threeDays = dayjs().add(3, 'day').toDate();
      const today = dayjs().toDate();

      const expiring = await Consent.find({
        isActive: true,
        revokedAt: { $exists: false },
        expiresAt: { $gte: today, $lte: threeDays },
      }).populate('patient', 'name phone preferences');

      for (const consent of expiring) {
        const patient = consent.patient;
        if (!patient?.preferences?.smsReminders) continue;

        const daysLeft = Math.ceil((new Date(consent.expiresAt) - new Date()) / (1000 * 86400));
        await sendSMS(
          patient.phone,
          `MediVault: Your data sharing consent with ${consent.providerName} expires in ${daysLeft} day(s). Open the app to renew or let it expire automatically.`
        ).catch(() => {});
      }
    } catch (err) {
      logger.error(`Consent expiry cron error: ${err.message}`);
    }
  });

  logger.info('✓ Consent expiry cron started (daily at 09:00)');
};

// ─── Start all cron jobs ─────────────────────────────────────────────────────
const startAllCrons = () => {
  startMedicationReminders();
  startRefillAlerts();
  startMissedDoseFollowUp();
  startConsentExpiryWarnings();
  logger.info('All cron jobs initialised.');
};

module.exports = { startAllCrons };
