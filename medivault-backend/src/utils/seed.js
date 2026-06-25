require('dotenv').config();
const mongoose = require('mongoose');
const Patient = require('../models/Patient.model');
const Medication = require('../models/Medication.model');
const HealthRecord = require('../models/HealthRecord.model');
const Consent = require('../models/Consent.model');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/medivault';

async function seed() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  // ── Wipe existing seed data ────────────────────────────────────────────────
  await Patient.deleteMany({ phone: '+254712345678' });
  console.log('Cleared existing seed data');

  // ── Patient ────────────────────────────────────────────────────────────────
  const patient = await Patient.create({
    name: 'David Karanja',
    phone: '+254712345678',
    pin: '1234',
    email: 'david.karanja@example.com',
    dateOfBirth: new Date('1990-04-12'),
    gender: 'male',
    bloodType: 'O+',
    conditions: ['Hypertension', 'Type 2 Diabetes'],
    allergies: ['Penicillin'],
    insurance: { provider: 'SHA/SHIF', memberNumber: 'SHA-2024-00067', active: true },
    nationalId: '28000067',
  });
  console.log(`Patient created: ${patient.patientId}`);

  // ── Medications ────────────────────────────────────────────────────────────
  const today = new Date();
  const buildLogs = (times, daysBack = 30) => {
    const logs = [];
    for (let i = daysBack; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);
      times.forEach(t => {
        // ~85% adherence
        if (Math.random() > 0.15) {
          logs.push({
            scheduledTime: t,
            scheduledDate: date,
            status: 'taken',
            loggedVia: Math.random() > 0.7 ? 'sms' : 'app',
          });
        } else {
          logs.push({
            scheduledTime: t,
            scheduledDate: date,
            status: Math.random() > 0.5 ? 'skipped' : 'missed',
            loggedVia: 'app',
          });
        }
      });
    }
    return logs;
  };

  const refill1 = new Date(today); refill1.setDate(today.getDate() + 11);
  const refill2 = new Date(today); refill2.setDate(today.getDate() + 21);
  const refill3 = new Date(today); refill3.setDate(today.getDate() + 32);

  await Medication.create([
    {
      patient: patient._id,
      name: 'Metformin',
      genericName: 'Metformin Hydrochloride',
      dose: '500mg',
      form: 'tablet',
      frequency: 'Twice daily',
      times: ['08:00', '20:00'],
      withFood: true,
      condition: 'Type 2 Diabetes',
      prescribedBy: 'Dr. James Otieno',
      prescribingFacility: 'Kenyatta National Hospital',
      startDate: new Date('2025-10-01'),
      refillDue: refill1,
      doseLogs: buildLogs(['08:00', '20:00']),
    },
    {
      patient: patient._id,
      name: 'Amlodipine',
      genericName: 'Amlodipine Besylate',
      dose: '5mg',
      form: 'tablet',
      frequency: 'Once daily',
      times: ['08:00'],
      withFood: false,
      condition: 'Hypertension',
      prescribedBy: 'Dr. Grace Wanjiku',
      prescribingFacility: 'Aga Khan University Hospital',
      startDate: new Date('2025-08-15'),
      refillDue: refill2,
      doseLogs: buildLogs(['08:00']),
    },
    {
      patient: patient._id,
      name: 'Aspirin',
      dose: '81mg',
      form: 'tablet',
      frequency: 'Once daily',
      times: ['08:00'],
      withFood: true,
      condition: 'Hypertension',
      prescribedBy: 'Dr. Grace Wanjiku',
      prescribingFacility: 'Aga Khan University Hospital',
      startDate: new Date('2025-08-15'),
      refillDue: refill3,
      doseLogs: buildLogs(['08:00']),
    },
  ]);
  console.log('3 medications created with 30-day dose logs');

  // ── Health Records ─────────────────────────────────────────────────────────
  await HealthRecord.create([
    {
      patient: patient._id,
      resourceType: 'Observation',
      recordType: 'lab',
      title: 'HbA1c Blood Panel',
      date: new Date('2026-04-10'),
      facility: { name: 'Kenyatta National Hospital', code: 'KNH' },
      status: 'warning',
      summary: 'HbA1c: 7.1% — slightly elevated. Fasting glucose: 6.8 mmol/L.',
      results: [
        { name: 'HbA1c', value: '7.1', unit: '%', referenceRange: '< 6.5', status: 'high' },
        { name: 'Fasting Glucose', value: '6.8', unit: 'mmol/L', referenceRange: '3.9–5.5', status: 'high' },
        { name: 'Creatinine', value: '88', unit: 'µmol/L', referenceRange: '62–115', status: 'normal' },
        { name: 'eGFR', value: '82', unit: 'mL/min', referenceRange: '> 60', status: 'normal' },
      ],
    },
    {
      patient: patient._id,
      resourceType: 'Observation',
      recordType: 'lab',
      title: 'Blood Pressure Reading',
      date: new Date('2026-04-15'),
      facility: { name: 'Aga Khan University Hospital', code: 'AKUH' },
      status: 'warning',
      summary: 'BP: 142/91 mmHg — above target. Recommend medication review.',
      results: [
        { name: 'Systolic BP', value: '142', unit: 'mmHg', referenceRange: '< 130', status: 'high' },
        { name: 'Diastolic BP', value: '91', unit: 'mmHg', referenceRange: '< 80', status: 'high' },
      ],
    },
    {
      patient: patient._id,
      resourceType: 'ImagingStudy',
      recordType: 'imaging',
      title: 'Chest X-Ray',
      date: new Date('2026-02-20'),
      facility: { name: 'Kenyatta National Hospital', code: 'KNH' },
      status: 'normal',
      summary: 'No acute cardiopulmonary disease. Heart size normal. Lungs clear.',
    },
    {
      patient: patient._id,
      resourceType: 'Encounter',
      recordType: 'clinical',
      title: 'Outpatient Consultation — DM/HTN Review',
      date: new Date('2026-04-10'),
      facility: { name: 'Kenyatta National Hospital', code: 'KNH' },
      status: 'final',
      summary: 'Follow-up for T2DM & HTN. BP above target. HbA1c slightly elevated. Dietary counselling provided. Continue current medications. RV in 3 months.',
    },
  ]);
  console.log('4 health records created');

  // ── Consents ───────────────────────────────────────────────────────────────
  const exp1 = new Date(today); exp1.setDate(today.getDate() + 30);
  const exp2 = new Date(today); exp2.setDate(today.getDate() + 45);
  const exp3 = new Date(today); exp3.setDate(today.getDate() + 1);

  await Consent.create([
    {
      patient: patient._id,
      providerName: 'Dr. Grace Wanjiku',
      providerRole: 'doctor',
      providerFacility: 'Aga Khan University Hospital',
      dataTypes: ['Labs', 'Prescriptions', 'Clinical Notes'],
      accessLevel: 'read',
      expiresAt: exp1,
      isActive: true,
      grantMethod: 'app',
      accessLogs: [
        { action: 'view', resourceType: 'Observation', accessedAt: new Date('2026-04-15') },
        { action: 'view', resourceType: 'MedicationRequest', accessedAt: new Date('2026-04-15') },
      ],
    },
    {
      patient: patient._id,
      providerName: 'Dr. James Otieno',
      providerRole: 'doctor',
      providerFacility: 'Kenyatta National Hospital',
      dataTypes: ['Labs', 'Prescriptions'],
      accessLevel: 'read',
      expiresAt: exp2,
      isActive: true,
      grantMethod: 'qr_scan',
    },
    {
      patient: patient._id,
      providerName: 'Goodlife Pharmacy',
      providerRole: 'pharmacist',
      providerFacility: 'Westlands, Nairobi',
      dataTypes: ['Prescriptions'],
      accessLevel: 'read_download',
      expiresAt: exp3,
      isActive: true,
      grantMethod: 'app',
    },
  ]);
  console.log('3 consents created');

  console.log('\n✅ Seed complete!');
  console.log('─────────────────────────────────────────');
  console.log('Phone:  +254712345678');
  console.log('PIN:    1234');
  console.log(`Patient ID: ${patient.patientId}`);
  console.log('─────────────────────────────────────────');
  await mongoose.disconnect();
  process.exit(0);
}

seed().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
