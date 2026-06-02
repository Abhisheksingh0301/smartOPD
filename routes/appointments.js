var express = require('express');
var router = express.Router();
var db = require('../database/db');
var auth = require('../middleware/auth');

function generateSlots(startTime, endTime, duration) {
  var slots = [];
  var parts = startTime.split(':');
  var sh = parseInt(parts[0]);
  var sm = parseInt(parts[1]);
  var eParts = endTime.split(':');
  var endMinutes = parseInt(eParts[0]) * 60 + parseInt(eParts[1]);
  var dur = parseInt(duration) || 10;

  while (sh * 60 + sm < endMinutes) {
    slots.push(String(sh).padStart(2, '0') + ':' + String(sm).padStart(2, '0'));
    sm += dur;
    if (sm >= 60) { sh += Math.floor(sm / 60); sm = sm % 60; }
  }
  return slots;
}

router.get('/:sessionId', auth.requireAuth, function(req, res) {
  var session = db.prepare(`
    SELECT s.*, d.name as doctor_name, d.specialization, d.default_time_slot_duration
    FROM sessions s
    JOIN doctors d ON s.doctor_id = d.id
    WHERE s.id = ?
  `).get(req.params.sessionId);

  if (!session) return res.redirect('/sessions');

  var appointments = db.prepare("SELECT * FROM appointments WHERE session_id = ? ORDER BY time_slot").all(session.id);
  var bookedSlots = appointments.filter(function(a) { return a.status !== 'CANCELLED'; }).map(function(a) { return a.time_slot; });
  var allSlots = generateSlots(session.start_time, session.end_time, session.default_time_slot_duration);
  var availableSlots = allSlots.filter(function(s) { return !bookedSlots.includes(s); });

  var bookedCount = appointments.filter(function(a) { return a.status === 'BOOKED'; }).length;
  var completedCount = appointments.filter(function(a) { return a.status === 'COMPLETED'; }).length;

  res.render('appointments/index', {
    user: req.session.user,
    session: session,
    appointments: appointments,
    availableSlots: availableSlots,
    allSlots: allSlots,
    bookedCount: bookedCount,
    completedCount: completedCount,
    currentPath: '/sessions',
    error: req.query.error || null
  });
});

router.post('/book', auth.requireAuth, function(req, res) {
  var session_id = req.body.session_id;
  var patient_name = req.body.patient_name;
  var phone = req.body.phone;
  var time_slot = req.body.time_slot;

  if (!time_slot) return res.redirect('/appointments/' + session_id + '?error=Please select a time slot');

  var session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(session_id);
  if (!session || session.status === 'CLOSED') {
    return res.redirect('/appointments/' + session_id + '?error=Session is closed');
  }

  var existing = db.prepare("SELECT id FROM appointments WHERE session_id = ? AND time_slot = ? AND status != 'CANCELLED'").get(session_id, time_slot);
  if (existing) {
    return res.redirect('/appointments/' + session_id + '?error=Slot ' + time_slot + ' already booked');
  }

  db.prepare("INSERT INTO appointments (session_id, patient_name, phone, time_slot, status) VALUES (?, ?, ?, ?, 'BOOKED')").run(session_id, patient_name, phone, time_slot);
  res.redirect('/appointments/' + session_id);
});

router.post('/status', auth.requireAuth, function(req, res) {
  var id = req.body.id;
  var status = req.body.status;
  var session_id = req.body.session_id;
  db.prepare('UPDATE appointments SET status = ? WHERE id = ?').run(status, id);
  res.redirect('/appointments/' + session_id);
});

module.exports = router;
