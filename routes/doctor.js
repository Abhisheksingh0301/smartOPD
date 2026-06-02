var express = require('express');
var router  = express.Router();
var db      = require('../database/db');
var auth    = require('../middleware/auth');

function requireDoctor(req, res, next) {
  if (req.session && req.session.user && req.session.user.role === 'doctor') return next();
  res.redirect('/dashboard');
}

router.get('/dashboard', auth.requireAuth, requireDoctor, function(req, res) {
  var doctorId = req.session.user.doctor_id;
  var today    = new Date().toISOString().split('T')[0];

  var doctor = db.prepare('SELECT * FROM doctors WHERE id = ?').get(doctorId);
  if (!doctor) return res.redirect('/logout');

  var sessions = db.prepare(`
    SELECT s.*, COALESCE(s.quota_limit, d.default_quota) as effective_quota
    FROM sessions s
    JOIN doctors d ON s.doctor_id = d.id
    WHERE s.doctor_id = ? AND s.date = ?
    ORDER BY s.start_time
  `).all(doctorId, today);

  sessions.forEach(function(s) {
    if (s.mode === 'QUOTA') {
      s.patients = db.prepare(
        'SELECT * FROM tokens WHERE session_id = ? ORDER BY token_no'
      ).all(s.id);
    } else {
      s.patients = db.prepare(
        "SELECT * FROM appointments WHERE session_id = ? ORDER BY time_slot"
      ).all(s.id);
    }
    s.waiting   = s.patients.filter(function(p) { return p.status === 'WAITING' || p.status === 'BOOKED'; }).length;
    s.done      = s.patients.filter(function(p) { return p.status === 'COMPLETED'; }).length;
    s.current   = s.patients.find(function(p)  { return p.status === 'WAITING' || p.status === 'BOOKED'; }) || null;
  });

  res.render('doctor/dashboard', {
    user:     req.session.user,
    doctor:   doctor,
    sessions: sessions,
    today:    today,
    currentPath: '/doctor/dashboard'
  });
});

/* Call next patient (token) */
router.post('/token/complete-next', auth.requireAuth, requireDoctor, function(req, res) {
  var session_id = req.body.session_id;
  var doctorId   = req.session.user.doctor_id;

  var session = db.prepare('SELECT * FROM sessions WHERE id = ? AND doctor_id = ?').get(session_id, doctorId);
  if (!session) return res.redirect('/doctor/dashboard');

  var next = db.prepare("SELECT id FROM tokens WHERE session_id = ? AND status = 'WAITING' ORDER BY token_no LIMIT 1").get(session_id);
  if (next) db.prepare("UPDATE tokens SET status = 'COMPLETED' WHERE id = ?").run(next.id);

  res.redirect('/doctor/dashboard');
});

/* Skip a token */
router.post('/token/skip', auth.requireAuth, requireDoctor, function(req, res) {
  var id         = req.body.id;
  var session_id = req.body.session_id;
  var doctorId   = req.session.user.doctor_id;

  var session = db.prepare('SELECT * FROM sessions WHERE id = ? AND doctor_id = ?').get(session_id, doctorId);
  if (session) db.prepare("UPDATE tokens SET status = 'SKIPPED' WHERE id = ?").run(id);

  res.redirect('/doctor/dashboard');
});

/* Complete an appointment */
router.post('/appointment/complete', auth.requireAuth, requireDoctor, function(req, res) {
  var id         = req.body.id;
  var session_id = req.body.session_id;
  var doctorId   = req.session.user.doctor_id;

  var session = db.prepare('SELECT * FROM sessions WHERE id = ? AND doctor_id = ?').get(session_id, doctorId);
  if (session) db.prepare("UPDATE appointments SET status = 'COMPLETED' WHERE id = ?").run(id);

  res.redirect('/doctor/dashboard');
});

module.exports = router;
