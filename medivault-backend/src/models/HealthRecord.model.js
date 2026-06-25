const mongoose = require('mongoose');

// ── Sub-schemas ──────────────────────────────────────────────────────────────

const observationResultSchema = new mongoose.Schema({
  name: String,
  value: String,
  unit: String,
  referenceRange: String,
  status: { type: String, enum: ['normal', 'high', 'low', 'critical'] },
}, { _id: false });

// ── Main schema ──────────────────────────────────────────────────────────────

const healthRecordSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },

    // ── FHIR Resource type mapping ───────────────────────────────────────────
    resourceType: {
      type: String,
      required: true,
      enum: ['Observation', 'DiagnosticReport', 'MedicationRequest', 'Encounter', 'ImagingStudy', 'AllergyIntolerance', 'Condition'],
    },

    // ── Local type for UI convenience ───────────────────────────────────────
    recordType: {
      type: String,
      required: true,
      enum: ['lab', 'imaging', 'prescription', 'clinical', 'allergy', 'condition'],
    },

    title: { type: String, required: true, trim: true },
    date: { type: Date, required: true },

    // ── Source facility (Kenyan context) ─────────────────────────────────────
    facility: {
      name: { type: String },
      code: { type: String },  // e.g. 'KNH', 'AKUH', 'MP-SHAH'
    },

    status: {
      type: String,
      enum: ['active', 'normal', 'warning', 'critical', 'preliminary', 'final', 'amended', 'cancelled'],
      default: 'final',
    },

    summary: { type: String, trim: true },

    // ── Lab / Observation results ────────────────────────────────────────────
    results: [observationResultSchema],

    // ── Prescription-specific ────────────────────────────────────────────────
    prescription: {
      medicationName: String,
      dose: String,
      frequency: String,
      duration: String,
      prescribedBy: String,
      instructions: String,
    },

    // ── Raw FHIR JSON (store the canonical representation) ───────────────────
    fhirResource: { type: mongoose.Schema.Types.Mixed },
    fhirId: { type: String, sparse: true }, // external FHIR server ID

    // ── Consent & access tracking ────────────────────────────────────────────
    sharedWith: [
      {
        providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Consent' },
        providerName: String,
        sharedAt: Date,
      },
    ],

    // ── Attachments (file paths or URLs — store in object storage in prod) ───
    attachments: [
      {
        name: String,
        url: String,
        mimeType: String,
        sizeBytes: Number,
        uploadedAt: { type: Date, default: Date.now },
      },
    ],

    isDeleted: { type: Boolean, default: false },  // soft delete
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
  }
);

// ── Indexes ───────────────────────────────────────────────────────────────────
healthRecordSchema.index({ patient: 1, date: -1 });
healthRecordSchema.index({ patient: 1, recordType: 1 });
healthRecordSchema.index({ fhirId: 1 }, { sparse: true });
healthRecordSchema.index({ isDeleted: 1 });

// ── Soft delete filter ────────────────────────────────────────────────────────
healthRecordSchema.pre(/^find/, function (next) {
  if (!this.getQuery().includeDeleted) {
    this.where({ isDeleted: { $ne: true } });
  }
  next();
});

module.exports = mongoose.model('HealthRecord', healthRecordSchema);
