const mongoose = require('mongoose');

// ── Access log sub-schema ─────────────────────────────────────────────────────
const accessLogSchema = new mongoose.Schema(
  {
    accessedAt: { type: Date, default: Date.now },
    action: { type: String, enum: ['view', 'download', 'export', 'share'], default: 'view' },
    ipAddress: { type: String },
    userAgent: { type: String },
    resourceType: { type: String },   // which FHIR resource was accessed
  },
  { _id: true }
);

// ── Consent schema ────────────────────────────────────────────────────────────
const consentSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },

    // ── Who is being given access ─────────────────────────────────────────────
    providerName: { type: String, required: true, trim: true },
    providerRole: {
      type: String,
      enum: ['doctor', 'nurse', 'pharmacist', 'insurer', 'lab', 'radiologist', 'other'],
      default: 'doctor',
    },
    providerFacility: { type: String, trim: true },
    providerPhone: { type: String },   // for notifications

    // ── What data is shared ───────────────────────────────────────────────────
    dataTypes: [
      {
        type: String,
        enum: ['Labs', 'Imaging', 'Prescriptions', 'Clinical Notes', 'Adherence Logs', 'All'],
      },
    ],
    accessLevel: {
      type: String,
      enum: ['read', 'read_download', 'claim_only'],
      default: 'read',
    },
    resourceFilters: {
      // Optionally restrict to specific record IDs
      recordIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'HealthRecord' }],
      dateFrom: Date,
      dateTo: Date,
    },

    // ── Validity ──────────────────────────────────────────────────────────────
    grantedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    isActive: { type: Boolean, default: true },

    // ── How was this consent created ──────────────────────────────────────────
    grantMethod: {
      type: String,
      enum: ['app', 'qr_scan', 'ussd', 'sms_otp'],
      default: 'app',
    },

    // ── Compliance ────────────────────────────────────────────────────────────
    // Kenya Data Protection Act 2019 + Digital Health Act 2023 require:
    legalBasis: {
      type: String,
      default: 'Explicit consent — Kenya DPA 2019 s.30 / Digital Health Act 2023',
    },
    consentText: { type: String }, // The consent statement the patient agreed to

    // ── Full audit trail ──────────────────────────────────────────────────────
    accessLogs: [accessLogSchema],

    revokedAt: { type: Date },
    revokedReason: { type: String },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
  }
);

// ── Virtual: is expired ───────────────────────────────────────────────────────
consentSchema.virtual('isExpired').get(function () {
  return new Date() > this.expiresAt;
});

// ── Auto-deactivate expired consents on query ─────────────────────────────────
consentSchema.pre(/^find/, function (next) {
  // Only filter if the query isn't explicitly asking for inactive ones
  if (!this.getQuery().includeInactive) {
    this.where({ revokedAt: { $exists: false } });
  }
  next();
});

// ── Indexes ───────────────────────────────────────────────────────────────────
consentSchema.index({ patient: 1, isActive: 1 });
consentSchema.index({ expiresAt: 1 });

module.exports = mongoose.model('Consent', consentSchema);
