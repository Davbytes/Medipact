const mongoose = require('mongoose');

// ── Dose log sub-schema ───────────────────────────────────────────────────────
const doseLogSchema = new mongoose.Schema(
  {
    scheduledTime: { type: String, required: true },  // "08:00"
    scheduledDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['taken', 'skipped', 'missed', 'side_effect'],
      required: true,
    },
    loggedAt: { type: Date, default: Date.now },
    loggedVia: {
      type: String,
      enum: ['app', 'sms', 'ussd'],
      default: 'app',
    },
    note: { type: String, maxlength: 500 },
  },
  { _id: true }
);

// ── Main medication schema ────────────────────────────────────────────────────
const medicationSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },

    // ── Drug info ────────────────────────────────────────────────────────────
    name: { type: String, required: true, trim: true },
    genericName: { type: String, trim: true },
    dose: { type: String, required: true },  // "500mg"
    form: { type: String, enum: ['tablet', 'capsule', 'syrup', 'injection', 'inhaler', 'drops', 'cream', 'other'], default: 'tablet' },
    strength: { type: String },

    // ── Scheduling ───────────────────────────────────────────────────────────
    frequency: { type: String, required: true },  // "Twice daily"
    times: [{ type: String }],                    // ["08:00", "20:00"]
    withFood: { type: Boolean, default: false },

    // ── Prescription metadata ─────────────────────────────────────────────────
    condition: { type: String },
    prescribedBy: { type: String },
    prescribingFacility: { type: String },
    startDate: { type: Date, required: true },
    endDate: { type: Date },                 // null = indefinite
    refillDue: { type: Date },

    // ── Adherence ────────────────────────────────────────────────────────────
    doseLogs: [doseLogSchema],

    // ── FHIR ─────────────────────────────────────────────────────────────────
    fhirMedicationRequestId: { type: String },

    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
  }
);

// ── Virtual: adherence rate (last 30 days) ────────────────────────────────────
medicationSchema.virtual('adherenceRate').get(function () {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const recentLogs = this.doseLogs.filter(
    (l) => l.scheduledDate >= thirtyDaysAgo
  );
  if (!recentLogs.length) return null;
  const taken = recentLogs.filter((l) => l.status === 'taken').length;
  return Math.round((taken / recentLogs.length) * 100);
});

// ── Indexes ───────────────────────────────────────────────────────────────────
medicationSchema.index({ patient: 1, isActive: 1 });
medicationSchema.index({ refillDue: 1 });

module.exports = mongoose.model('Medication', medicationSchema);
