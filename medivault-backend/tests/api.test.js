const request = require('supertest');

// ── We import the app without starting the server ─────────────────────────────
// server.js exports app; in tests we connect to an in-memory or test DB
// For simplicity these tests mock the DB connection.

process.env.JWT_SECRET = 'test_secret_medivault_2026';
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = 'mongodb://localhost:27017/medivault_test';
process.env.AT_API_KEY = 'test';
process.env.AT_USERNAME = 'sandbox';

// ── Mock Africa's Talking to avoid real SMS in tests ─────────────────────────
jest.mock('../src/services/africasTalking.service', () => ({
  sendSMS: jest.fn().mockResolvedValue({ success: true }),
  handleUSSD: jest.fn().mockResolvedValue('END Test response'),
  buildMedicationReminder: jest.fn(() => 'Reminder SMS'),
  buildRefillReminder: jest.fn(() => 'Refill SMS'),
  buildConsentAlert: jest.fn(() => 'Consent SMS'),
  buildAppointmentReminder: jest.fn(() => 'Appt SMS'),
}));

let app;

beforeAll(async () => {
  // Dynamic import after env is set
  app = require('../src/app');
});

// ── Auth Tests ────────────────────────────────────────────────────────────────
describe('POST /api/auth/register', () => {
  it('rejects missing phone', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      pin: '1234',
    });
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.errors).toBeDefined();
  });

  it('rejects invalid Kenyan phone', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      phone: '0712345678',  // missing +254
      pin: '1234',
    });
    expect(res.status).toBe(422);
  });

  it('rejects PIN shorter than 4 digits', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Test User',
      phone: '+254799999999',
      pin: '12',
    });
    expect(res.status).toBe(422);
  });
});

describe('POST /api/auth/login', () => {
  it('returns 401 for non-existent phone', async () => {
    const res = await request(app).post('/api/auth/login').send({
      phone: '+254700000000',
      pin: '9999',
    });
    expect(res.status).toBe(401);
  });
});

// ── Protected route guard ─────────────────────────────────────────────────────
describe('GET /api/medications (protected)', () => {
  it('returns 401 without token', async () => {
    const res = await request(app).get('/api/medications');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('returns 401 with malformed token', async () => {
    const res = await request(app)
      .get('/api/medications')
      .set('Authorization', 'Bearer not_a_real_token');
    expect(res.status).toBe(401);
  });
});

// ── Health check ──────────────────────────────────────────────────────────────
describe('GET /api/health', () => {
  it('returns 200 with status OK', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('OK');
  });
});

// ── USSD endpoint ─────────────────────────────────────────────────────────────
describe('POST /api/ussd', () => {
  it('returns CON for level 0 (main menu)', async () => {
    const res = await request(app)
      .post('/api/ussd')
      .send({
        sessionId: 'AT-test-session',
        serviceCode: '*384*00#',
        phoneNumber: '+254712345678',
        text: '',
      });
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/^CON/);
  });

  it('returns END for invalid option', async () => {
    const res = await request(app)
      .post('/api/ussd')
      .send({
        sessionId: 'AT-test-session-2',
        serviceCode: '*384*00#',
        phoneNumber: '+254712345678',
        text: '9',
      });
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/^END/);
  });

  it('returns emergency contacts for option 5', async () => {
    const res = await request(app)
      .post('/api/ussd')
      .send({
        sessionId: 'AT-test-session-3',
        serviceCode: '*384*00#',
        phoneNumber: '+254712345678',
        text: '5',
      });
    expect(res.status).toBe(200);
    expect(res.text).toContain('KNH');
  });
});
