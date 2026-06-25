const Consent = require('../models/Consent.model');
const { sendSMS, buildConsentAlert } = require('../services/africasTalking.service');
const logger = require('../config/logger');

// ── GET /api/consents ─────────────────────────────────────────────────────────
exports.getAll = async (req, res) => {
  try {
    const filter = { patient: req.patient._id };
    if (req.query.active === 'true') filter.isActive = true;
    if (req.query.active === 'false') filter.isActive = false;

    const consents = await Consent.find(filter).sort({ createdAt: -1 });

    // Mark any expired ones
    const now = new Date();
    const withExpiry = consents.map(c => ({
      ...c.toJSON(),
      isExpired: c.expiresAt < now,
      daysRemaining: Math.max(0, Math.ceil((c.expiresAt - now) / (1000 * 86400))),
    }));

    res.status(200).json({ success: true, count: consents.length, data: withExpiry });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch consents.' });
  }
};

// ── GET /api/consents/:id ─────────────────────────────────────────────────────
exports.getOne = async (req, res) => {
  try {
    const consent = await Consent.findOne({ _id: req.params.id, patient: req.patient._id });
    if (!consent) return res.status(404).json({ success: false, message: 'Consent not found.' });
    res.status(200).json({ success: true, data: consent });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch consent.' });
  }
};

// ── POST /api/consents ────────────────────────────────────────────────────────
exports.create = async (req, res) => {
  try {
    const consentData = {
      ...req.body,
      patient: req.patient._id,
      consentText: `I, ${req.patient.name}, grant ${req.body.providerName} (${req.body.providerRole} at ${req.body.providerFacility || 'N/A'}) ${req.body.accessLevel} access to my ${req.body.dataTypes.join(', ')} records until ${req.body.expiresAt}. Granted on ${new Date().toISOString()}. Ref: Kenya DPA 2019.`,
    };

    const consent = await Consent.create(consentData);

    // Notify patient via SMS
    await sendSMS(
      req.patient.phone,
      `MediVault: You granted ${req.body.providerName} access to your ${req.body.dataTypes.join('/')} records. Expires ${req.body.expiresAt}. To revoke, open the MediVault app.`
    ).catch(() => {});

    logger.info(`Consent created for patient ${req.patient.patientId} → ${req.body.providerName}`);
    res.status(201).json({ success: true, data: consent });
  } catch (err) {
    logger.error(`Create consent error: ${err.message}`);
    res.status(500).json({ success: false, message: 'Failed to create consent.' });
  }
};

// ── PATCH /api/consents/:id/toggle ────────────────────────────────────────────
exports.toggle = async (req, res) => {
  try {
    const consent = await Consent.findOne({ _id: req.params.id, patient: req.patient._id });
    if (!consent) return res.status(404).json({ success: false, message: 'Consent not found.' });

    consent.isActive = !consent.isActive;
    await consent.save();

    const action = consent.isActive ? 'resumed' : 'paused';
    await sendSMS(
      req.patient.phone,
      buildConsentAlert(req.patient.name.split(' ')[0], consent.providerName, action)
    ).catch(() => {});

    res.status(200).json({ success: true, message: `Consent ${action}.`, data: consent });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to toggle consent.' });
  }
};

// ── DELETE /api/consents/:id ──────────────────────────────────────────────────
exports.revoke = async (req, res) => {
  try {
    const consent = await Consent.findOne({ _id: req.params.id, patient: req.patient._id });
    if (!consent) return res.status(404).json({ success: false, message: 'Consent not found.' });

    consent.isActive = false;
    consent.revokedAt = new Date();
    consent.revokedReason = req.body.reason || 'Patient revoked';
    await consent.save();

    await sendSMS(
      req.patient.phone,
      buildConsentAlert(req.patient.name.split(' ')[0], consent.providerName, 'had their access revoked')
    ).catch(() => {});

    logger.info(`Consent revoked: ${consent._id} | patient ${req.patient.patientId}`);
    res.status(200).json({ success: true, message: 'Consent revoked and access removed.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to revoke consent.' });
  }
};

// ── POST /api/consents/:id/log-access ─────────────────────────────────────────
// Called when a provider actually accesses records — creates audit trail
exports.logAccess = async (req, res) => {
  try {
    const consent = await Consent.findOne({ _id: req.params.id, patient: req.patient._id });
    if (!consent) return res.status(404).json({ success: false, message: 'Consent not found.' });
    if (!consent.isActive || consent.revokedAt) {
      return res.status(403).json({ success: false, message: 'Consent is not active.' });
    }

    consent.accessLogs.push({
      action: req.body.action || 'view',
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      resourceType: req.body.resourceType,
    });
    await consent.save();

    // Notify patient about the access
    await sendSMS(
      req.patient.phone,
      buildConsentAlert(
        req.patient.name.split(' ')[0],
        consent.providerName,
        `accessed your ${req.body.resourceType || 'health'} records`
      )
    ).catch(() => {});

    res.status(200).json({ success: true, message: 'Access logged.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to log access.' });
  }
};

// ── GET /api/consents/:id/audit ───────────────────────────────────────────────
exports.getAuditLog = async (req, res) => {
  try {
    const consent = await Consent.findOne({ _id: req.params.id, patient: req.patient._id })
      .select('providerName providerFacility accessLogs grantedAt expiresAt revokedAt');
    if (!consent) return res.status(404).json({ success: false, message: 'Consent not found.' });

    res.status(200).json({
      success: true,
      data: {
        provider: consent.providerName,
        facility: consent.providerFacility,
        grantedAt: consent.grantedAt,
        expiresAt: consent.expiresAt,
        revokedAt: consent.revokedAt,
        totalAccesses: consent.accessLogs.length,
        log: consent.accessLogs.sort((a, b) => b.accessedAt - a.accessedAt),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch audit log.' });
  }
};
