# Smart OPD Management System

A clinic OPD management system for managing doctors, appointments, tokens, patients, prescriptions, and medicines.

---

## Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- npm (comes with Node.js)

---

## Installation

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd "Smart OPD management"
```

### 2. Install dependencies

```bash
npm install
```

### 3. Import medicines database

The repo includes `medicines_import.csv` (~2.4 lakh Indian medicines from 1mg).
Run the import script once to populate the medicines database:

```bash
npm run import:medicines
```

To download a fresh/updated CSV from the source before importing:

```bash
npm run download:medicines
npm run import:medicines
```

This will:
- Create `clinic.db` automatically if it doesn't exist
- Import ~2,41,000 brand medicines with strength, form, and generic name
- Skip discontinued and non-allopathy entries
- Safe to re-run — duplicates are skipped automatically

You can optionally limit the import (e.g. first 5000 rows for testing):

```bash
node import_medicines.js 5000
```

### 4. Start the server

```bash
npm start
```

The app runs at **http://localhost:3000** (or the port configured in your environment).

---

## Default Login Credentials

| Role | Username | Password |
|------|----------|----------|
| Admin | `admin` | `admin123` |
| Receptionist | `receptionist` | `recept123` |

> After logging in, click **Change Password** at the bottom of the sidebar to update your password.

---

## Environment Configuration (`.env`)

Create a `.env` file in the project root with the following:

```env
PORT=4001

# Clinic Information
CLINIC_NAME=City Medical Clinic
CLINIC_TAGLINE=Quality Healthcare for All
CLINIC_ADDRESS=123 Health Colony, Near Civil Hospital, City - 400001
CLINIC_PHONE=+91 98765 43210
CLINIC_EMAIL=info@citymedicalclinic.in
CLINIC_WEBSITE=citymedicalclinic.in
CLINIC_TIMING=Mon - Sat, 9 AM - 8 PM
CLINIC_VALID_DAYS=30
```

---

## Features

- **Token / Queue management** — QUOTA mode (fixed slots) and TIME_SLOT mode
- **Appointment booking** — walk-in and scheduled
- **Prescription writing** — medicine autocomplete with dosage, timing (M/A/N/SOS), duration
- **Medicine database** — 2.4 lakh Indian brand medicines with generic mapping
- **Patient records** — history, age, gender
- **Doctor management** — schedules, specializations

---

## Medicine Database

Medicines are sourced from [Indian-Medicine-Dataset](https://github.com/junioralive/Indian-Medicine-Dataset) (1mg data).

The database has two tiers:

| Table | Purpose | Example |
|-------|---------|---------|
| `medicines_generic` | Generic / salt name | `Thyroxine` |
| `medicines_brand` | Brand + strength + form | `Thyronorm 50mcg Tablet` |

To add medicines manually, go to **http://localhost:3000/medicines**.

---

## Project Structure

```
├── app.js                  # Express app entry
├── bin/www                 # Server startup
├── database/
│   └── db.js               # SQLite schema + seed data (auto-runs on first start)
├── routes/                 # Express routes (medicines, prescriptions, etc.)
├── views/                  # EJS templates
├── public/                 # Static assets (CSS, JS)
├── import_medicines.js     # One-time medicines import script
└── medicines_import.csv    # Source CSV (~2.4 lakh medicines)
```

---

## Notes

- `clinic.db` is gitignored — it contains patient data and is created fresh on each install.
- All tables (doctors, patients, appointments, tokens, prescriptions) are auto-created by `db.js` on first run.
- Sample doctors are seeded automatically on first run.
- The medicines CSV is committed to the repo so no external download is needed.
