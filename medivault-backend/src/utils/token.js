const jwt = require('jsonwebtoken');

/**
 * Sign a JWT access token for a patient.
 */
const signToken = (patientId) =>
  jwt.sign({ id: patientId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });

/**
 * Create and send the token response with secure cookie option.
 */
const sendTokenResponse = (patient, statusCode, res, message = 'Success') => {
  const token = signToken(patient._id);

  // Strip sensitive fields
  patient.pin = undefined;
  patient.refreshToken = undefined;

  res.status(statusCode).json({
    success: true,
    message,
    token,
    data: { patient },
  });
};

module.exports = { signToken, sendTokenResponse };
