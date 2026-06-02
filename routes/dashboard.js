var express = require('express');
var router = express.Router();
var db = require('../database/db');
var auth = require('../middleware/auth');

router.get('/', auth.requireAuth, function(req, res) {
  var today = new Date().toISOString().split('T')[0];

  var sessions = db.prepare(`
    SELECT s.*, d.name as doctor_name, d.specialization,
      COALESCE(s.quota_limit, d.default_quota) as effective_quota,
      (SELECT COUNT(*) FROM tokens t WHERE t.session_id = s.id) as token_count,
      (SELECT COUNT(*) FROM tokens t WHERE t.session_id = s.id AND t.status = 'WAITING') as waiting_count,
      (SELECT COUNT(*) FROM appointments a WHERE a.session_id = s.id AND a.status != 'CANCELLED') as appt_count
    FROM sessions s
    JOIN doctors d ON s.doctor_id = d.id
    WHERE s.date = ?
    ORDER BY s.start_time
  `).all(today);

  var totalDoctors = db.prepare('SELECT COUNT(*) as c FROM doctors').get().c;
  var totalPatients = db.prepare('SELECT COUNT(*) as c FROM patients').get().c;
  var todayTokens = db.prepare(
    'SELECT COUNT(*) as c FROM tokens WHERE session_id IN (SELECT id FROM sessions WHERE date = ?)'
  ).get(today).c;
  var todaySessions = db.prepare('SELECT COUNT(*) as c FROM sessions WHERE date = ?').get(today).c;

  res.render('dashboard', {
    user: req.session.user,
    sessions: sessions,
    today: today,
    currentPath: '/dashboard',
    stats: { totalDoctors, totalPatients, todayTokens, todaySessions }
  });
});

module.exports = router;
