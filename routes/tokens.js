var express = require('express');
var router = express.Router();
var db = require('../database/db');
var auth = require('../middleware/auth');

router.get('/:sessionId', auth.requireAuth, function(req, res) {
  var session = db.prepare(`
    SELECT s.*, d.name as doctor_name, d.specialization, d.default_quota
    FROM sessions s
    JOIN doctors d ON s.doctor_id = d.id
    WHERE s.id = ?
  `).get(req.params.sessionId);

  if (!session) return res.redirect('/sessions');

  var effectiveQuota = session.quota_limit || session.default_quota;
  var tokens = db.prepare('SELECT * FROM tokens WHERE session_id = ? ORDER BY token_no').all(session.id);
  var waitingCount = tokens.filter(function(t) { return t.status === 'WAITING'; }).length;
  var completedCount = tokens.filter(function(t) { return t.status === 'COMPLETED'; }).length;
  var currentToken = tokens.find(function(t) { return t.status === 'WAITING'; }) || null;

  // Map patient_name -> prescription id for this session
  var rxRows = db.prepare(
    'SELECT id, patient_name FROM prescriptions WHERE session_id = ? ORDER BY id DESC'
  ).all(session.id);
  var rxMap = {};
  rxRows.forEach(function(r) {
    if (!rxMap[r.patient_name]) rxMap[r.patient_name] = r.id;
  });

  res.render('tokens/index', {
    user: req.session.user,
    session: session,
    tokens: tokens,
    effectiveQuota: effectiveQuota,
    waitingCount: waitingCount,
    completedCount: completedCount,
    currentToken: currentToken,
    rxMap: rxMap,
    currentPath: '/sessions',
    error: req.query.error || null
  });
});

router.post('/add', auth.requireAuth, function(req, res) {
  var session_id = req.body.session_id;
  var patient_name = req.body.patient_name;
  var phone = req.body.phone;

  var session = db.prepare(
    'SELECT s.*, d.default_quota FROM sessions s JOIN doctors d ON s.doctor_id = d.id WHERE s.id = ?'
  ).get(session_id);

  if (!session || session.status === 'CLOSED') {
    return res.redirect('/tokens/' + session_id + '?error=Session is closed');
  }

  var effectiveQuota = session.quota_limit || session.default_quota;
  var tokenCount = db.prepare('SELECT COUNT(*) as c FROM tokens WHERE session_id = ?').get(session_id).c;

  if (tokenCount >= effectiveQuota) {
    return res.redirect('/tokens/' + session_id + '?error=Session full. Quota of ' + effectiveQuota + ' reached.');
  }

  var nextToken = tokenCount + 1;
  db.prepare("INSERT INTO tokens (session_id, patient_name, phone, token_no, status) VALUES (?, ?, ?, ?, 'WAITING')").run(session_id, patient_name, phone, nextToken);
  res.redirect('/tokens/' + session_id);
});

router.post('/complete-next', auth.requireAuth, function(req, res) {
  var session_id = req.body.session_id;
  var waiting = db.prepare("SELECT id FROM tokens WHERE session_id = ? AND status = 'WAITING' ORDER BY token_no LIMIT 1").get(session_id);
  if (waiting) {
    db.prepare("UPDATE tokens SET status = 'COMPLETED' WHERE id = ?").run(waiting.id);
  }
  res.redirect('/tokens/' + session_id);
});

router.post('/skip', auth.requireAuth, function(req, res) {
  var id = req.body.id;
  var session_id = req.body.session_id;
  db.prepare("UPDATE tokens SET status = 'SKIPPED' WHERE id = ?").run(id);
  res.redirect('/tokens/' + session_id);
});

router.post('/status', auth.requireAuth, function(req, res) {
  var id = req.body.id;
  var status = req.body.status;
  var session_id = req.body.session_id;
  db.prepare('UPDATE tokens SET status = ? WHERE id = ?').run(status, id);
  res.redirect('/tokens/' + session_id);
});

module.exports = router;
