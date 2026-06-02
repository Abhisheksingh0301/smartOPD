var express = require('express');
var router = express.Router();
var db = require('../database/db');
var auth = require('../middleware/auth');

router.get('/', auth.requireAuth, function(req, res) {
  var sessions = db.prepare(`
    SELECT s.*, d.name as doctor_name, d.specialization,
      COALESCE(s.quota_limit, d.default_quota) as effective_quota,
      (SELECT COUNT(*) FROM tokens t WHERE t.session_id = s.id) as token_count,
      (SELECT COUNT(*) FROM appointments a WHERE a.session_id = s.id AND a.status != 'CANCELLED') as appt_count
    FROM sessions s
    JOIN doctors d ON s.doctor_id = d.id
    ORDER BY s.date DESC, s.start_time DESC
    LIMIT 50
  `).all();

  var doctors = db.prepare('SELECT * FROM doctors ORDER BY name').all();
  var today = new Date().toISOString().split('T')[0];

  res.render('sessions/index', {
    user: req.session.user,
    sessions: sessions,
    doctors: doctors,
    today: today,
    currentPath: '/sessions',
    success: req.session.success || null
  });
  delete req.session.success;
});

router.post('/create', auth.requireAuth, function(req, res) {
  var doctor_id = req.body.doctor_id;
  var date = req.body.date;
  var start_time = req.body.start_time;
  var end_time = req.body.end_time;
  var mode = req.body.mode;
  var quota_limit = req.body.quota_limit ? parseInt(req.body.quota_limit) : null;

  db.prepare(
    "INSERT INTO sessions (doctor_id, date, start_time, end_time, mode, quota_limit, status) VALUES (?, ?, ?, ?, ?, ?, 'OPEN')"
  ).run(doctor_id, date, start_time, end_time, mode, quota_limit);

  req.session.success = 'Session created successfully';
  res.redirect('/sessions');
});

router.post('/update-status', auth.requireAuth, function(req, res) {
  var id = req.body.id;
  var status = req.body.status;
  db.prepare('UPDATE sessions SET status = ? WHERE id = ?').run(status, id);
  res.redirect('/sessions');
});

router.post('/update-quota', auth.requireAuth, function(req, res) {
  var id = req.body.id;
  var quota_limit = req.body.quota_limit ? parseInt(req.body.quota_limit) : null;
  db.prepare('UPDATE sessions SET quota_limit = ? WHERE id = ?').run(quota_limit, id);
  res.redirect('/sessions');
});

router.get('/:id', auth.requireAuth, function(req, res) {
  var session = db.prepare(`
    SELECT s.*, d.name as doctor_name, d.specialization, d.default_quota, d.default_time_slot_duration
    FROM sessions s
    JOIN doctors d ON s.doctor_id = d.id
    WHERE s.id = ?
  `).get(req.params.id);

  if (!session) return res.redirect('/sessions');

  if (session.mode === 'QUOTA') return res.redirect('/tokens/' + session.id);
  return res.redirect('/appointments/' + session.id);
});

module.exports = router;
