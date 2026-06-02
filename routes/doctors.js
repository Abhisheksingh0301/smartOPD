var express = require('express');
var router = express.Router();
var bcrypt = require('bcryptjs');
var db = require('../database/db');
var auth = require('../middleware/auth');

router.get('/', auth.requireAuth, function(req, res) {
  var doctors = db.prepare(`
    SELECT d.*, u.username, u.id as user_id
    FROM doctors d
    LEFT JOIN users u ON u.doctor_id = d.id AND u.role = 'doctor'
    ORDER BY d.name
  `).all();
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

router.post('/create-login', auth.requireAuth, auth.requireAdmin, function(req, res) {
  var doctor_id = req.body.doctor_id;
  var username  = req.body.username;
  var password  = req.body.password;

  var existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    req.session.error = 'Username "' + username + '" already taken. Choose another.';
    return res.redirect('/doctors');
  }

  var doctor = db.prepare('SELECT name FROM doctors WHERE id = ?').get(doctor_id);
  var hash   = bcrypt.hashSync(password, 10);
  db.prepare('INSERT INTO users (username, password, role, name, doctor_id) VALUES (?, ?, ?, ?, ?)')
    .run(username, hash, 'doctor', doctor.name, doctor_id);

  req.session.success = 'Login created for ' + doctor.name + ' (username: ' + username + ')';
  res.redirect('/doctors');
});

router.post('/reset-login', auth.requireAuth, auth.requireAdmin, function(req, res) {
  var user_id  = req.body.user_id;
  var password = req.body.password;
  var hash     = bcrypt.hashSync(password, 10);
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hash, user_id);
  req.session.success = 'Password reset successfully';
  res.redirect('/doctors');
});

router.post('/remove-login', auth.requireAuth, auth.requireAdmin, function(req, res) {
  var user_id = req.body.user_id;
  db.prepare('DELETE FROM users WHERE id = ? AND role = ?').run(user_id, 'doctor');
  req.session.success = 'Doctor login removed';
  res.redirect('/doctors');
});

module.exports = router;
