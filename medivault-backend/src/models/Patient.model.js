const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const patientSchema = new mongoose.Schema(
  {
    // ── Identity ────────────────────────────────────────────────────────────
    patientId: {
      type: String,
      default: () => `P-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      unique: true,
    },
    name: { type: String, required: [true, 'Name is required'], trim: true },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      unique: true,
      match: [/^\+254[0-9]{9}$/, 'Phone must be a valid Kenyan number (+254XXXXXXXXX)'],
    },
    email: {
      type: String,
      sparse: true,
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email format'],
    },
    nationalId: { type: String, sparse: true, unique: true },
    dateOfBirth: { type: Date },
    gender: { type: String, enum: ['male', 'female', 'other', 'prefer_not_to_say'] },

    // ── Auth ────────────────────────────────────────────────────────────────
    pin: {
      type: String,
      required: [true, 'PIN is required'],
      minlength: 4,
      select: false,   // never returned in queries by default
    },
    pinChangedAt: { type: Date },
    refreshToken: { type: String, select: false },

    // ── Clinical summary (also stored in FHIR) ───────────────────────────────
    bloodType: {
      type: String,
      enum: ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-', 'unknown'],
      default: 'unknown',
    },
    conditions: [{ type: String, trim: true }],
    allergies: [{ type: String, trim: true }],
    insurance: {
      provider: { type: String, default: 'SHA/SHIF' },
      memberNumber: { type: String },
      active: { type: Boolean, default: true },
    },

    // ── Settings ────────────────────────────────────────────────────────────
    preferences: {
      smsReminders: { type: Boolean, default: true },
      pushReminders: { type: Boolean, default: true },
      ussdEnabled: { type: Boolean, default: false },
      language: { type: String, enum: ['en', 'sw'], default: 'en' },
    },

    // ── FHIR reference ──────────────────────────────────────────────────────
    fhirPatientId: { type: String },

    // ── Audit ───────────────────────────────────────────────────────────────
    lastLogin: { type: Date },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
  }
);

// ── Hash PIN before save ─────────────────────────────────────────────────────
patientSchema.pre('save', async function (next) {
  if (!this.isModified('pin')) return next();
  this.pin = await bcrypt.hash(this.pin, 12);
  if (!this.isNew) this.pinChangedAt = Date.now();
  next();
});

// ── Instance methods ─────────────────────────────────────────────────────────
patientSchema.methods.comparePin = async function (candidatePin) {
  return bcrypt.compare(candidatePin, this.pin);
};

patientSchema.methods.pinChangedAfter = function (jwtIssuedAt) {
  if (this.pinChangedAt) {
    return Math.floor(this.pinChangedAt.getTime() / 1000) > jwtIssuedAt;
  }
  return false;
};

// ── Virtual: age ─────────────────────────────────────────────────────────────
patientSchema.virtual('age').get(function () {
  if (!this.dateOfBirth) return null;
  const diff = Date.now() - this.dateOfBirth.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
});

// ── Index ─────────────────────────────────────────────────────────────────────
patientSchema.index({ phone: 1 });
patientSchema.index({ patientId: 1 });
patientSchema.index({ email: 1 }, { sparse: true });

module.exports = mongoose.model('Patient', patientSchema);
