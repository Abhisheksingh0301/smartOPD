const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');

const db = new Database(path.join(__dirname, '../clinic.db'));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'receptionist',
    name TEXT
  );

  CREATE TABLE IF NOT EXISTS doctors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    specialization TEXT,
    phone TEXT,
    default_mode TEXT DEFAULT 'QUOTA',
    default_quota INTEGER DEFAULT 20,
    default_time_slot_duration INTEGER DEFAULT 10
  );

  CREATE TABLE IF NOT EXISTS doctor_schedule (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doctor_id INTEGER,
    day_of_week TEXT,
    start_time TEXT,
    end_time TEXT,
    FOREIGN KEY(doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    doctor_id INTEGER,
    date TEXT NOT NULL,
    start_time TEXT,
    end_time TEXT,
    mode TEXT DEFAULT 'QUOTA',
    quota_limit INTEGER,
    status TEXT DEFAULT 'OPEN',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(doctor_id) REFERENCES doctors(id)
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER,
    patient_name TEXT NOT NULL,
    phone TEXT,
    time_slot TEXT,
    status TEXT DEFAULT 'BOOKED',
    FOREIGN KEY(session_id) REFERENCES sessions(id)
  );

  CREATE TABLE IF NOT EXISTS tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER,
    patient_name TEXT NOT NULL,
    phone TEXT,
    token_no INTEGER,
    status TEXT DEFAULT 'WAITING',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(session_id) REFERENCES sessions(id)
  );

  CREATE TABLE IF NOT EXISTS patients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT,
    age INTEGER,
    gender TEXT,
    history TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS medicines_generic (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    salt TEXT
  );

  CREATE TABLE IF NOT EXISTS medicines_brand (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    generic_id INTEGER,
    brand_name TEXT NOT NULL,
    strength TEXT,
    form TEXT,
    FOREIGN KEY(generic_id) REFERENCES medicines_generic(id)
  );

  CREATE TABLE IF NOT EXISTS prescriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER,
    doctor_id INTEGER,
    patient_name TEXT NOT NULL,
    phone TEXT,
    age TEXT,
    gender TEXT,
    diagnosis TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(session_id) REFERENCES sessions(id),
    FOREIGN KEY(doctor_id) REFERENCES doctors(id)
  );

  CREATE TABLE IF NOT EXISTS prescription_medicines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    prescription_id INTEGER,
    medicine_name TEXT NOT NULL,
    dosage TEXT,
    morning INTEGER DEFAULT 0,
    afternoon INTEGER DEFAULT 0,
    night INTEGER DEFAULT 0,
    sos INTEGER DEFAULT 0,
    duration TEXT,
    instructions TEXT,
    sort_order INTEGER DEFAULT 0,
    FOREIGN KEY(prescription_id) REFERENCES prescriptions(id)
  );
`);

// Add doctor_id to users if missing (safe migration)
const userCols = db.prepare('PRAGMA table_info(users)').all().map(function(c) { return c.name; });
if (!userCols.includes('doctor_id')) {
  db.exec('ALTER TABLE users ADD COLUMN doctor_id INTEGER REFERENCES doctors(id)');
}

const adminExists = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
if (!adminExists) {
  const adminHash = bcrypt.hashSync('admin123', 10);
  const receptionHash = bcrypt.hashSync('recept123', 10);
  db.prepare('INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)').run('admin', adminHash, 'admin', 'Dr. Admin');
  db.prepare('INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)').run('receptionist', receptionHash, 'receptionist', 'Reception Staff');

  // Seed sample doctors
  db.prepare('INSERT INTO doctors (name, specialization, phone, default_mode, default_quota) VALUES (?, ?, ?, ?, ?)').run('Dr. Priya Sharma', 'General Physician', '9876543210', 'QUOTA', 25);
  db.prepare('INSERT INTO doctors (name, specialization, phone, default_mode, default_quota, default_time_slot_duration) VALUES (?, ?, ?, ?, ?, ?)').run('Dr. Rajan Mehta', 'Orthopedics', '9876543211', 'TIME_SLOT', 15, 15);
  db.prepare('INSERT INTO doctors (name, specialization, phone, default_mode, default_quota) VALUES (?, ?, ?, ?, ?)').run('Dr. Anita Patel', 'Gynecology', '9876543212', 'QUOTA', 20);

  // Seed sample medicines
  const gen1 = db.prepare('INSERT INTO medicines_generic (name, salt) VALUES (?, ?)').run('Paracetamol', 'Acetaminophen');
  const gen2 = db.prepare('INSERT INTO medicines_generic (name, salt) VALUES (?, ?)').run('Amoxicillin', 'Amoxicillin trihydrate');
  const gen3 = db.prepare('INSERT INTO medicines_generic (name, salt) VALUES (?, ?)').run('Metformin', 'Metformin hydrochloride');
  const gen4 = db.prepare('INSERT INTO medicines_generic (name, salt) VALUES (?, ?)').run('Ibuprofen', 'Ibuprofen');

  db.prepare('INSERT INTO medicines_brand (generic_id, brand_name, strength, form) VALUES (?, ?, ?, ?)').run(gen1.lastInsertRowid, 'Dolo 650', '650mg', 'Tablet');
  db.prepare('INSERT INTO medicines_brand (generic_id, brand_name, strength, form) VALUES (?, ?, ?, ?)').run(gen1.lastInsertRowid, 'Crocin 500', '500mg', 'Tablet');
  db.prepare('INSERT INTO medicines_brand (generic_id, brand_name, strength, form) VALUES (?, ?, ?, ?)').run(gen1.lastInsertRowid, 'Calpol Syrup', '120mg/5ml', 'Syrup');
  db.prepare('INSERT INTO medicines_brand (generic_id, brand_name, strength, form) VALUES (?, ?, ?, ?)').run(gen2.lastInsertRowid, 'Amoxil 500', '500mg', 'Capsule');
  db.prepare('INSERT INTO medicines_brand (generic_id, brand_name, strength, form) VALUES (?, ?, ?, ?)').run(gen2.lastInsertRowid, 'Mox 250', '250mg', 'Capsule');
  db.prepare('INSERT INTO medicines_brand (generic_id, brand_name, strength, form) VALUES (?, ?, ?, ?)').run(gen3.lastInsertRowid, 'Glucophage 500', '500mg', 'Tablet');
  db.prepare('INSERT INTO medicines_brand (generic_id, brand_name, strength, form) VALUES (?, ?, ?, ?)').run(gen4.lastInsertRowid, 'Brufen 400', '400mg', 'Tablet');
  db.prepare('INSERT INTO medicines_brand (generic_id, brand_name, strength, form) VALUES (?, ?, ?, ?)').run(gen4.lastInsertRowid, 'Combiflam', '400mg', 'Tablet');
}

module.exports = db;
