var express = require('express');
var router = express.Router();
var db = require('../database/db');
var auth = require('../middleware/auth');

router.get('/search', auth.requireAuth, function(req, res) {
  var q = (req.query.q || '').trim();
  if (!q || q.length < 1) return res.json([]);
  var patients = db.prepare(
    'SELECT id, name, phone, age, gender FROM patients WHERE name LIKE ? OR phone LIKE ? ORDER BY name LIMIT 10'
  ).all('%' + q + '%', '%' + q + '%');
  res.json(patients);
});

router.get('/', auth.requireAuth, function(req, res) {
  var search = req.query.search || '';
  var patients;

  if (search) {
    patients = db.prepare('SELECT * FROM patients WHERE name LIKE ? OR phone LIKE ? ORDER BY name LIMIT 100').all('%' + search + '%', '%' + search + '%');
  } else {
    patients = db.prepare('SELECT * FROM patients ORDER BY name LIMIT 100').all();
  }

  var total = db.prepare('SELECT COUNT(*) as c FROM patients').get().c;

  res.render('patients/index', {
    user: req.session.user,
    patients: patients,
    search: search,
    total: total,
    currentPath: '/patients'
  });
});

router.post('/add', auth.requireAuth, function(req, res) {
  var name = req.body.name;
  var phone = req.body.phone;
  var age = req.body.age ? parseInt(req.body.age) : null;
  var gender = req.body.gender;
  var history = req.body.history || null;

  db.prepare('INSERT INTO patients (name, phone, age, gender, history) VALUES (?, ?, ?, ?, ?)').run(name, phone, age, gender, history);
  res.redirect('/patients');
});

router.post('/update', auth.requireAuth, function(req, res) {
  var id = req.body.id;
  var name = req.body.name;
  var phone = req.body.phone;
  var age = req.body.age ? parseInt(req.body.age) : null;
  var gender = req.body.gender;
  var history = req.body.history || null;

  db.prepare('UPDATE patients SET name=?, phone=?, age=?, gender=?, history=? WHERE id=?').run(name, phone, age, gender, history, id);
  res.redirect('/patients');
});

router.post('/delete/:id', auth.requireAuth, auth.requireAdmin, function(req, res) {
  db.prepare('DELETE FROM patients WHERE id = ?').run(req.params.id);
  res.redirect('/patients');
});

module.exports = router;
