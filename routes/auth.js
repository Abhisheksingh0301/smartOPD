var express = require('express');
var router = express.Router();
var bcrypt = require('bcryptjs');
var db = require('../database/db');

router.get('/', function(req, res) {
  if (req.session.user) return res.redirect('/dashboard');
  res.redirect('/login');
});

router.get('/login', function(req, res) {
  if (req.session.user) return res.redirect('/dashboard');
  var error = req.session.loginError || null;
  delete req.session.loginError;
  res.render('login', { error: error });
});

router.post('/login', function(req, res) {
  var username = req.body.username;
  var password = req.body.password;
  var user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);

  if (!user || !bcrypt.compareSync(password, user.password)) {
    req.session.loginError = 'Invalid username or password';
    return res.redirect('/login');
  }

  req.session.user = { id: user.id, username: user.username, role: user.role, name: user.name, doctor_id: user.doctor_id || null };
  if (user.role === 'doctor') return res.redirect('/doctor/dashboard');
  res.redirect('/dashboard');
});

router.get('/change-password', function(req, res) {
  if (!req.session.user) return res.redirect('/login');
  var flash = req.session.pwFlash || null;
  delete req.session.pwFlash;
  res.render('change-password', { user: req.session.user, flash: flash, currentPath: '' });
});

router.post('/change-password', function(req, res) {
  if (!req.session.user) return res.redirect('/login');

  var current  = req.body.current_password;
  var newPw    = req.body.new_password;
  var confirm  = req.body.confirm_password;

  if (!current || !newPw || !confirm) {
    req.session.pwFlash = { type: 'error', msg: 'All fields are required.' };
    return res.redirect('/change-password');
  }
  if (newPw.length < 6) {
    req.session.pwFlash = { type: 'error', msg: 'New password must be at least 6 characters.' };
    return res.redirect('/change-password');
  }
  if (newPw !== confirm) {
    req.session.pwFlash = { type: 'error', msg: 'New passwords do not match.' };
    return res.redirect('/change-password');
  }

  var user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.user.id);
  if (!user || !bcrypt.compareSync(current, user.password)) {
    req.session.pwFlash = { type: 'error', msg: 'Current password is incorrect.' };
    return res.redirect('/change-password');
  }

  var hash = bcrypt.hashSync(newPw, 10);
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hash, user.id);

  req.session.pwFlash = { type: 'success', msg: 'Password changed successfully.' };
  res.redirect('/change-password');
});

router.get('/logout', function(req, res) {
  req.session.destroy();
  res.redirect('/login');
});

module.exports = router;
