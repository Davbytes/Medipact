const express = require('express');
const path = require('path');
const router = express.Router();

// In-memory store for demo (replace with MongoDB in production)
// Records added by doctors are stored here, keyed by patientId
const doctorAddedRecords = {};

// ── GET /doctor — serve the doctor view HTML ──────────────────────────────────
router.get('/doctor', (req, res) => {
  res.removeHeader('Content-Security-Policy');
  res.setHeader('Content-Security-Policy', "script-src 'self' 'unsafe-inline'");
  res.sendFile(path.join(__dirname, '../views/doctor-view.html'));
});

// ── POST /doctor/records — doctor submits a new record ────────────────────────
router.post('/doctor/records', express.json(), (req, res) => {
  try {
    const { token, record } = req.body;

    if (!token || !record) {
      return res.status(400).json({ success: false, message: 'Token and record required.' });
    }

    // Decode and validate the consent token
    let payload;
    try {
      payload = JSON.parse(Buffer.from(token, 'base64').toString('utf8'));
    } catch (e) {
      return res.status(401).json({ success: false, message: 'Invalid token.' });
    }

    if (!payload.patientId) {
      return res.status(401).json({ success: false, message: 'Invalid token — no patient ID.' });
    }

    if (new Date(payload.expiresAt) < new Date()) {
      return res.status(403).json({ success: false, message: 'Consent token has expired.' });
    }

    // Check doctor has permission to add this record type
    const typeMap = { lab: 'Labs', imaging: 'Imaging', prescription: 'Prescriptions', clinical: 'Clinical Notes' };
    const requiredPermission = typeMap[record.type];
    if (requiredPermission && !payload.dataTypes.includes(requiredPermission) && !payload.dataTypes.includes('All')) {
      return res.status(403).json({ success: false, message: `No permission to add ${record.type} records.` });
    }

    // Store the record
    const patientId = payload.patientId;
    if (!doctorAddedRecords[patientId]) {
      doctorAddedRecords[patientId] = [];
    }

    const newRecord = {
      id: 'dr_' + Date.now(),
      ...record,
      addedBy: payload.providerName,
      addedByRole: payload.providerRole,
      addedAt: new Date().toISOString(),
      source: 'doctor_input',
    };

    doctorAddedRecords[patientId].push(newRecord);

    console.log(`[DOCTOR RECORD] ${payload.providerName} added ${record.type} for patient ${patientId}`);

    res.status(201).json({
      success: true,
      message: 'Record saved successfully.',
      record: newRecord,
    });

  } catch (err) {
    console.error('Doctor record save error:', err.message);
    res.status(500).json({ success: false, message: 'Failed to save record.' });
  }
});

// ── GET /doctor/records/:patientId — fetch doctor-added records ───────────────
router.get('/doctor/records/:patientId', (req, res) => {
  const records = doctorAddedRecords[req.params.patientId] || [];
  res.json({ success: true, count: records.length, data: records });
});

module.exports = router;
