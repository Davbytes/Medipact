# MediVault Kenya — Backend API Reference

Base URL: `http://localhost:5000/api`  
Auth: `Authorization: Bearer <token>` on all protected routes.

---

## Auth

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/auth/register` | ❌ | Register new patient |
| POST | `/auth/login` | ❌ | Login with phone + PIN |
| GET | `/auth/me` | ✅ | Get current patient profile |
| PATCH | `/auth/change-pin` | ✅ | Change PIN |
| PATCH | `/auth/preferences` | ✅ | Update notification preferences |

### Register
```json
POST /api/auth/register
{
  "name": "David Karanja",
  "phone": "+254712345678",
  "pin": "1234",
  "email": "david@example.com",
  "dateOfBirth": "1990-04-12",
  "gender": "male",
  "bloodType": "O+"
}
```
**Response 201:**
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "data": { "patient": { "patientId": "P-2026-3412", "name": "David Karanja", ... } }
}
```

### Login
```json
POST /api/auth/login
{ "phone": "+254712345678", "pin": "1234" }
```

---

## Medications

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/medications` | List all medications (`?active=true`) |
| GET | `/medications/today` | Today's schedule with dose status |
| GET | `/medications/:id` | Single medication |
| POST | `/medications` | Add new medication |
| PATCH | `/medications/:id` | Update medication |
| DELETE | `/medications/:id` | Deactivate medication |
| POST | `/medications/:id/log` | Log a dose |
| GET | `/medications/:id/adherence` | 30-day adherence data + calendar |

### Add Medication
```json
POST /api/medications
{
  "name": "Metformin",
  "dose": "500mg",
  "form": "tablet",
  "frequency": "Twice daily",
  "times": ["08:00", "20:00"],
  "withFood": true,
  "condition": "Type 2 Diabetes",
  "prescribedBy": "Dr. Otieno",
  "startDate": "2025-10-01",
  "refillDue": "2026-05-10"
}
```

### Log a Dose
```json
POST /api/medications/:id/log
{
  "status": "taken",
  "scheduledTime": "08:00",
  "scheduledDate": "2026-04-29",
  "loggedVia": "app",
  "note": "Took with breakfast"
}
```
`status` options: `taken | skipped | missed | side_effect`

### Adherence Response
```json
GET /api/medications/:id/adherence?days=30
{
  "data": {
    "summary": { "taken": 52, "skipped": 4, "missed": 4, "total": 60, "adherenceRate": 87 },
    "calendar": { "2026-04-29": "taken", "2026-04-28": "taken", "2026-04-24": "missed", ... },
    "logs": [...]
  }
}
```

---

## Health Records (FHIR R4)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/records` | List records (`?type=lab&from=2026-01-01&q=HbA1c`) |
| GET | `/records/bundle` | Full FHIR R4 Bundle export |
| GET | `/records/:id` | Single record |
| GET | `/records/:id/fhir` | FHIR R4 JSON representation |
| POST | `/records` | Create record |
| PATCH | `/records/:id` | Update record |
| DELETE | `/records/:id` | Soft-delete record |

### Create Record
```json
POST /api/records
{
  "resourceType": "Observation",
  "recordType": "lab",
  "title": "HbA1c Blood Panel",
  "date": "2026-04-10",
  "facility": { "name": "Kenyatta National Hospital", "code": "KNH" },
  "status": "warning",
  "summary": "HbA1c: 7.1%",
  "results": [
    { "name": "HbA1c", "value": "7.1", "unit": "%", "referenceRange": "< 6.5", "status": "high" }
  ]
}
```

`recordType` values: `lab | imaging | prescription | clinical | allergy | condition`

---

## Consent Manager

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/consents` | List consents (`?active=true`) |
| GET | `/consents/:id` | Single consent |
| POST | `/consents` | Grant new consent |
| PATCH | `/consents/:id/toggle` | Pause/resume consent |
| DELETE | `/consents/:id` | Revoke consent |
| POST | `/consents/:id/log-access` | Log a provider access (audit trail) |
| GET | `/consents/:id/audit` | Full audit log |

### Grant Consent
```json
POST /api/consents
{
  "providerName": "Dr. Grace Wanjiku",
  "providerRole": "doctor",
  "providerFacility": "Aga Khan University Hospital",
  "dataTypes": ["Labs", "Prescriptions"],
  "accessLevel": "read",
  "expiresAt": "2026-07-01"
}
```

`dataTypes` options: `Labs | Imaging | Prescriptions | Clinical Notes | Adherence Logs | All`  
`accessLevel` options: `read | read_download | claim_only`

---

## USSD & SMS Webhooks (Africa's Talking)

These are called by Africa's Talking — register these URLs in your AT dashboard.

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/ussd` | USSD session handler |
| POST | `/sms/incoming` | Patient SMS replies (TAKEN / SKIP / STOP) |
| POST | `/sms/delivery-report` | Delivery status tracking |

### USSD Menu Flow
```
Dial *384*00#

Main menu:
  1. My medications today
  2. Log a dose taken
  3. Request refill reminder
  4. My upcoming appointments
  5. Emergency contacts
  0. Exit

SMS keyword replies:
  TAKEN  → logs first pending dose as taken
  SKIP   → logs first pending dose as skipped
  STOP   → unsubscribes from SMS reminders
  START  → re-subscribes
  HELP   → support info
```

---

## Background Cron Jobs

| Job | Schedule | Action |
|-----|----------|--------|
| Medication reminders | Every minute | SMS when dose time matches current time |
| Missed dose follow-up | Every 30 min | SMS if dose not logged 30–60 min after scheduled time |
| Refill alerts | Daily 08:00 | SMS patients with refills due within 3 days |
| Consent expiry | Daily 09:00 | SMS patients with consents expiring within 3 days |

---

## Error Codes

| Code | Meaning |
|------|---------|
| 200 | OK |
| 201 | Created |
| 401 | Not authenticated / Token expired |
| 403 | Forbidden (not owner) |
| 404 | Resource not found |
| 409 | Duplicate (phone/email already exists) |
| 422 | Validation failed |
| 429 | Rate limit exceeded |
| 500 | Server error |

---

*MediVault Kenya — Karanja David Ngari · CIT-227-006/2022 · Multimedia University of Kenya*
