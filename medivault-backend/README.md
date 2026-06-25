# MediVault Kenya — Backend

Node.js + Express REST API with MongoDB, JWT auth, and Africa's Talking SMS/USSD.

---

## Quick Start (3 steps)

### Step 1 — Install dependencies
```bash
cd medivault-backend
npm install
```

### Step 2 — Configure environment
```bash
cp .env.example .env
```
Open `.env` and set:
- `MONGO_URI` — your MongoDB connection string
- `JWT_SECRET` — run `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` to generate one
- `AT_API_KEY` + `AT_USERNAME` — from [Africa's Talking](https://africastalking.com) (sandbox is free)

### Step 3 — Start the server
```bash
# Development (auto-reload)
npm run dev

# Production
npm start
```

Server starts on `http://localhost:5000`  
Health check: `http://localhost:5000/api/health`

---

## MongoDB Setup Options

**Option A — Local MongoDB:**
```bash
# Ubuntu/Debian
sudo apt-get install -y mongodb
sudo systemctl start mongodb
```
MONGO_URI = `mongodb://localhost:27017/medivault`

**Option B — MongoDB Atlas (free tier, recommended):**
1. Go to https://cloud.mongodb.com and create a free cluster
2. Click Connect → Drivers → copy your URI
3. Replace `<password>` with your actual password in the URI

---

## Seed Demo Data
After MongoDB is running, populate with David Karanja's test data:
```bash
npm run seed
```
Login credentials after seeding:
- Phone: `+254712345678`
- PIN: `1234`

---

## Run Tests
```bash
npm test
```

---

## Africa's Talking — Sandbox Testing

1. Sign up free at https://africastalking.com
2. Your API key is in the sandbox dashboard
3. Use username `sandbox` in `.env`
4. Download the [AT Simulator](https://developers.africastalking.com/tools/simulator) to test USSD
5. In production, register `*384*00#` as your USSD code and set callback to:
   `https://your-server.com/api/ussd`

---

## Project Structure

```
src/
├── app.js                         # Express app setup
├── server.js                      # Entry point + boot sequence
├── config/
│   ├── database.js                # MongoDB connection with retry
│   └── logger.js                  # Winston logger
├── models/
│   ├── Patient.model.js           # User/patient with hashed PIN
│   ├── Medication.model.js        # Medications + dose logs sub-docs
│   ├── HealthRecord.model.js      # FHIR-aligned health records
│   └── Consent.model.js           # Consent + full audit trail
├── controllers/
│   ├── auth.controller.js         # Register, login, profile
│   ├── medication.controller.js   # CRUD + dose logging + adherence
│   ├── record.controller.js       # CRUD + FHIR export
│   ├── consent.controller.js      # Grant, revoke, audit
│   └── ussd.controller.js         # AT USSD + SMS webhooks
├── routes/
│   ├── auth.routes.js
│   ├── medication.routes.js
│   ├── record.routes.js
│   ├── consent.routes.js
│   └── webhook.routes.js
├── middleware/
│   ├── auth.middleware.js         # JWT protect + owner guard
│   └── validate.middleware.js     # express-validator rules
├── services/
│   ├── africasTalking.service.js  # SMS + USSD handler
│   └── cron.service.js            # 4 background jobs
└── utils/
    ├── token.js                   # JWT sign + send
    └── seed.js                    # Demo data seeder
```

---

## Connecting to the React Native App

In your mobile app, set the API base URL:
```javascript
// src/config/api.js
export const API_BASE = 'http://<your-local-ip>:5000/api';
// e.g. http://192.168.1.100:5000/api
// Find your IP: ipconfig (Windows) / ifconfig (Mac/Linux)
```

Then use `fetch` or `axios` with `Authorization: Bearer <token>` header.

---

*Karanja David Ngari — CIT-227-006/2022 — Multimedia University of Kenya*
