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

router.get('/logout', function(req, res) {
  req.session.destroy();
  res.redirect('/login');
});

module.exports = router;
