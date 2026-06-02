var express = require('express');
var router = express.Router();
var db = require('../database/db');
var auth = require('../middleware/auth');

var DAYS_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

router.get('/:doctorId', auth.requireAuth, function(req, res) {
  var doctor = db.prepare('SELECT * FROM doctors WHERE id = ?').get(req.params.doctorId);
  if (!doctor) return res.redirect('/doctors');

  var schedules = db.prepare('SELECT * FROM doctor_schedule WHERE doctor_id = ?').all(req.params.doctorId);
  schedules.sort(function(a, b) {
    return DAYS_ORDER.indexOf(a.day_of_week) - DAYS_ORDER.indexOf(b.day_of_week);
  });

  res.render('schedules/index', {
    user: req.session.user,
    doctor: doctor,
    schedules: schedules,
    currentPath: '/doctors',
    days: DAYS_ORDER
  });
});

router.post('/add', auth.requireAuth, function(req, res) {
  var doctor_id = req.body.doctor_id;
  var day_of_week = req.body.day_of_week;
  var start_time = req.body.start_time;
  var end_time = req.body.end_time;

  db.prepare('INSERT INTO doctor_schedule (doctor_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?)').run(doctor_id, day_of_week, start_time, end_time);
  res.redirect('/schedules/' + doctor_id);
});

router.post('/delete/:id', auth.requireAuth, function(req, res) {
  var schedule = db.prepare('SELECT * FROM doctor_schedule WHERE id = ?').get(req.params.id);
  db.prepare('DELETE FROM doctor_schedule WHERE id = ?').run(req.params.id);
  res.redirect('/schedules/' + (schedule ? schedule.doctor_id : ''));
});

module.exports = router;
