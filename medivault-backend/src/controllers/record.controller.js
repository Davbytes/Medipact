const HealthRecord = require('../models/HealthRecord.model');
const Consent = require('../models/Consent.model');
const logger = require('../config/logger');

// ── GET /api/records ──────────────────────────────────────────────────────────
exports.getAll = async (req, res) => {
  try {
    const filter = { patient: req.patient._id };

    // Filter by type
    if (req.query.type) filter.recordType = req.query.type;

    // Date range
    if (req.query.from || req.query.to) {
      filter.date = {};
      if (req.query.from) filter.date.$gte = new Date(req.query.from);
      if (req.query.to) filter.date.$lte = new Date(req.query.to);
    }

    // Search by title
    if (req.query.q) {
      filter.title = { $regex: req.query.q, $options: 'i' };
    }

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 20);
    const skip = (page - 1) * limit;

    const [records, total] = await Promise.all([
      HealthRecord.find(filter).sort({ date: -1 }).skip(skip).limit(limit),
      HealthRecord.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: records.length,
      total,
      page,
      pages: Math.ceil(total / limit),
      data: records,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch records.' });
  }
};

// ── GET /api/records/:id ──────────────────────────────────────────────────────
exports.getOne = async (req, res) => {
  try {
    const record = await HealthRecord.findOne({
      _id: req.params.id,
      patient: req.patient._id,
    });
    if (!record) return res.status(404).json({ success: false, message: 'Record not found.' });
    res.status(200).json({ success: true, data: record });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch record.' });
  }
};

// ── POST /api/records ─────────────────────────────────────────────────────────
exports.create = async (req, res) => {
  try {
    const record = await HealthRecord.create({ ...req.body, patient: req.patient._id });
    logger.info(`Record created: ${record.title} | ${req.patient.patientId}`);
    res.status(201).json({ success: true, data: record });
  } catch (err) {
    logger.error(`Create record error: ${err.message}`);
    res.status(500).json({ success: false, message: 'Failed to create record.' });
  }
};

// ── PATCH /api/records/:id ────────────────────────────────────────────────────
exports.update = async (req, res) => {
  try {
    // Prevent overwriting FHIR resource type
    delete req.body.patient;
    const record = await HealthRecord.findOneAndUpdate(
      { _id: req.params.id, patient: req.patient._id },
      req.body,
      { new: true, runValidators: true }
    );
    if (!record) return res.status(404).json({ success: false, message: 'Record not found.' });
    res.status(200).json({ success: true, data: record });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update record.' });
  }
};

// ── DELETE /api/records/:id ───────────────────────────────────────────────────
exports.remove = async (req, res) => {
  try {
    const record = await HealthRecord.findOneAndUpdate(
      { _id: req.params.id, patient: req.patient._id },
      { isDeleted: true },
      { new: true }
    );
    if (!record) return res.status(404).json({ success: false, message: 'Record not found.' });
    res.status(200).json({ success: true, message: 'Record deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to delete record.' });
  }
};

// ── GET /api/records/:id/fhir ─────────────────────────────────────────────────
// Returns a FHIR R4-compliant JSON resource
exports.exportFHIR = async (req, res) => {
  try {
    const record = await HealthRecord.findOne({
      _id: req.params.id,
      patient: req.patient._id,
    }).populate('patient', 'patientId name dateOfBirth');

    if (!record) return res.status(404).json({ success: false, message: 'Record not found.' });

    // If we already have a stored FHIR resource, return it
    if (record.fhirResource) {
      res.setHeader('Content-Type', 'application/fhir+json');
      return res.status(200).json(record.fhirResource);
    }

    // Otherwise build a minimal FHIR R4 representation
    const fhirResource = buildFHIRResource(record);
    res.setHeader('Content-Type', 'application/fhir+json');
    res.status(200).json(fhirResource);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to export FHIR resource.' });
  }
};

// ── GET /api/records/bundle ───────────────────────────────────────────────────
// Returns a FHIR Bundle of all patient records
exports.exportBundle = async (req, res) => {
  try {
    const records = await HealthRecord.find({ patient: req.patient._id })
      .sort({ date: -1 });

    const bundle = {
      resourceType: 'Bundle',
      id: `medivault-bundle-${req.patient.patientId}-${Date.now()}`,
      meta: {
        lastUpdated: new Date().toISOString(),
        profile: ['http://hl7.org/fhir/R4/bundle.html'],
      },
      type: 'collection',
      timestamp: new Date().toISOString(),
      total: records.length,
      entry: records.map(r => ({
        fullUrl: `${process.env.FHIR_SERVER_NAME || 'MediVault'}/fhir/${r.resourceType}/${r._id}`,
        resource: r.fhirResource || buildFHIRResource(r),
      })),
    };

    res.setHeader('Content-Type', 'application/fhir+json');
    res.status(200).json(bundle);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to build FHIR bundle.' });
  }
};

// ── Helper: minimal FHIR R4 resource builder ──────────────────────────────────
function buildFHIRResource(record) {
  const base = {
    resourceType: record.resourceType,
    id: record._id.toString(),
    meta: {
      lastUpdated: record.updatedAt?.toISOString(),
      source: 'MediVault-Kenya',
    },
    status: record.status === 'normal' ? 'final' : record.status,
    subject: { reference: `Patient/${record.patient?._id || record.patient}` },
    effectiveDateTime: record.date?.toISOString(),
    issued: record.createdAt?.toISOString(),
    performer: record.facility?.name
      ? [{ display: record.facility.name }]
      : undefined,
    note: record.summary ? [{ text: record.summary }] : undefined,
  };

  // Add Observation components (lab results)
  if (record.resourceType === 'Observation' && record.results?.length) {
    base.code = { text: record.title };
    base.component = record.results.map(r => ({
      code: { text: r.name },
      valueQuantity: { value: parseFloat(r.value), unit: r.unit },
      referenceRange: r.referenceRange ? [{ text: r.referenceRange }] : undefined,
      interpretation: r.status !== 'normal'
        ? [{ coding: [{ code: r.status === 'high' ? 'H' : 'L', display: r.status }] }]
        : undefined,
    }));
  }

  return base;
}
