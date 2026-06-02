var express = require('express');
var router = express.Router();
var db = require('../database/db');
var auth = require('../middleware/auth');

router.get('/', auth.requireAuth, function(req, res) {
  var doctors = db.prepare('SELECT * FROM doctors ORDER BY name').all();
  res.render('doctors/index', {
    user: req.session.user,
    doctors: doctors,
    currentPath: '/doctors',
    success: req.session.success || null,
    error: req.session.error || null
  });
  delete req.session.success;
  delete req.session.error;
});

router.post('/add', auth.requireAuth, function(req, res) {
  var name = req.body.name;
  var specialization = req.body.specialization;
  var phone = req.body.phone;
  var default_mode = req.body.default_mode || 'QUOTA';
  var default_quota = parseInt(req.body.default_quota) || 20;
  var default_time_slot_duration = parseInt(req.body.default_time_slot_duration) || 10;

  db.prepare(
    'INSERT INTO doctors (name, specialization, phone, default_mode, default_quota, default_time_slot_duration) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(name, specialization, phone, default_mode, default_quota, default_time_slot_duration);

  req.session.success = 'Doctor added successfully';
  res.redirect('/doctors');
});

router.post('/update', auth.requireAuth, function(req, res) {
  var id = req.body.id;
  var name = req.body.name;
  var specialization = req.body.specialization;
  var phone = req.body.phone;
  var default_mode = req.body.default_mode;
  var default_quota = parseInt(req.body.default_quota) || 20;
  var default_time_slot_duration = parseInt(req.body.default_time_slot_duration) || 10;

  db.prepare(
    'UPDATE doctors SET name=?, specialization=?, phone=?, default_mode=?, default_quota=?, default_time_slot_duration=? WHERE id=?'
  ).run(name, specialization, phone, default_mode, default_quota, default_time_slot_duration, id);

  req.session.success = 'Doctor updated successfully';
  res.redirect('/doctors');
});

router.post('/delete/:id', auth.requireAuth, auth.requireAdmin, function(req, res) {
  db.prepare('DELETE FROM doctors WHERE id = ?').run(req.params.id);
  req.session.success = 'Doctor deleted';
  res.redirect('/doctors');
});

module.exports = router;
