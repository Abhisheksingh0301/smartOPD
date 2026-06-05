var express = require('express');
var router = express.Router();
var db = require('../database/db');
var auth = require('../middleware/auth');

router.get('/', auth.requireAuth, function(req, res) {
  var q    = (req.query.q    || '').trim();
  var date = (req.query.date || '').trim();
  var page = Math.max(1, parseInt(req.query.page) || 1);
  var limit  = 20;
  var offset = (page - 1) * limit;

  var conditions = [];
  var params = [];

  if (q) {
    conditions.push('(p.patient_name LIKE ? OR p.diagnosis LIKE ? OR d.name LIKE ?)');
    params.push('%' + q + '%', '%' + q + '%', '%' + q + '%');
  }
  if (date) {
    conditions.push("date(p.created_at) = ?");
    params.push(date);
  }

  var where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  var total = db.prepare(
    'SELECT COUNT(*) as c FROM prescriptions p JOIN doctors d ON p.doctor_id = d.id ' + where
  ).get(...params).c;

  var prescriptions = db.prepare(`
    SELECT p.id, p.patient_name, p.phone, p.age, p.gender, p.diagnosis, p.created_at,
           d.name as doctor_name, d.specialization,
           (SELECT COUNT(*) FROM prescription_medicines WHERE prescription_id = p.id) as med_count
    FROM prescriptions p
    JOIN doctors d ON p.doctor_id = d.id
    ${where}
    ORDER BY p.created_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  res.render('prescriptions/index', {
    user:         req.session.user,
    prescriptions: prescriptions,
    total:        total,
    page:         page,
    totalPages:   Math.ceil(total / limit),
    q:            q,
    date:         date,
    currentPath:  '/prescriptions'
  });
});

router.get('/new', auth.requireAuth, function(req, res) {
  var session_id = req.query.session_id;
  var patient_name = req.query.patient_name || '';
  var phone = req.query.phone || '';

  var session = db.prepare(`
    SELECT s.*, d.name as doctor_name, d.specialization, d.id as doc_id
    FROM sessions s
    JOIN doctors d ON s.doctor_id = d.id
    WHERE s.id = ?
  `).get(session_id);

  if (!session) return res.redirect('/sessions');

  var patient = db.prepare('SELECT * FROM patients WHERE name LIKE ? LIMIT 1').get(patient_name);

  res.render('prescriptions/new', {
    user: req.session.user,
    session: session,
    patient_name: patient_name,
    phone: phone,
    age: patient ? (patient.age || '') : '',
    gender: patient ? (patient.gender || '') : '',
    currentPath: '/sessions'
  });
});

router.post('/create', auth.requireAuth, function(req, res) {
  var session_id = req.body.session_id;
  var doctor_id  = req.body.doctor_id;
  var patient_name = req.body.patient_name;
  var phone      = req.body.phone;
  var age        = req.body.age;
  var gender     = req.body.gender;
  var diagnosis  = req.body.diagnosis;
  var notes      = req.body.notes;
  var medicines  = req.body.medicines;

  var result = db.prepare(`
    INSERT INTO prescriptions (session_id, doctor_id, patient_name, phone, age, gender, diagnosis, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(session_id, doctor_id, patient_name, phone, age || null, gender || null, diagnosis || null, notes || null);

  var prescriptionId = result.lastInsertRowid;

  if (medicines && typeof medicines === 'object') {
    var entries = Object.values(medicines);
    entries.forEach(function(med, idx) {
      if (!med.name || !med.name.trim()) return;
      db.prepare(`
        INSERT INTO prescription_medicines
          (prescription_id, medicine_name, dosage, morning, afternoon, night, sos, duration, instructions, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        prescriptionId,
        med.name.trim(),
        med.dosage || '',
        med.morning  ? 1 : 0,
        med.afternoon ? 1 : 0,
        med.night    ? 1 : 0,
        med.sos      ? 1 : 0,
        med.duration || '',
        med.instructions || 'After Food',
        idx
      );
    });
  }

  res.redirect('/prescriptions/' + prescriptionId + '/print');
});

router.get('/:id/print', auth.requireAuth, function(req, res) {
  var prescription = db.prepare(`
    SELECT p.*, d.name as doctor_name, d.specialization
    FROM prescriptions p
    JOIN doctors d ON p.doctor_id = d.id
    WHERE p.id = ?
  `).get(req.params.id);

  if (!prescription) return res.redirect('/sessions');

  var medicines = db.prepare(
    'SELECT * FROM prescription_medicines WHERE prescription_id = ? ORDER BY sort_order'
  ).all(prescription.id);

  res.render('prescriptions/print', {
    user: req.session.user,
    prescription: prescription,
    medicines: medicines
  });
});

module.exports = router;
