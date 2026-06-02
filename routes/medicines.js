var express = require('express');
var router = express.Router();
var db = require('../database/db');
var auth = require('../middleware/auth');

router.get('/', auth.requireAuth, function(req, res) {
  var generics = db.prepare('SELECT * FROM medicines_generic ORDER BY name').all();
  var brands = db.prepare(`
    SELECT mb.*, mg.name as generic_name, mg.salt
    FROM medicines_brand mb
    JOIN medicines_generic mg ON mb.generic_id = mg.id
    ORDER BY mb.brand_name
  `).all();

  res.render('medicines/index', {
    user: req.session.user,
    generics: generics,
    brands: brands,
    currentPath: '/medicines'
  });
});

router.get('/search', auth.requireAuth, function(req, res) {
  var q = req.query.q || '';
  var results = db.prepare(`
    SELECT mb.id, mb.brand_name as name, mg.name as generic, mb.strength, mb.form
    FROM medicines_brand mb
    JOIN medicines_generic mg ON mb.generic_id = mg.id
    WHERE mb.brand_name LIKE ? OR mg.name LIKE ? OR mg.salt LIKE ?
    LIMIT 20
  `).all('%' + q + '%', '%' + q + '%', '%' + q + '%');
  res.json(results);
});

router.post('/generic/add', auth.requireAuth, function(req, res) {
  var name = req.body.name;
  var salt = req.body.salt || null;
  db.prepare('INSERT INTO medicines_generic (name, salt) VALUES (?, ?)').run(name, salt);
  res.redirect('/medicines');
});

router.post('/generic/delete/:id', auth.requireAuth, auth.requireAdmin, function(req, res) {
  db.prepare('DELETE FROM medicines_brand WHERE generic_id = ?').run(req.params.id);
  db.prepare('DELETE FROM medicines_generic WHERE id = ?').run(req.params.id);
  res.redirect('/medicines');
});

router.post('/brand/add', auth.requireAuth, function(req, res) {
  var generic_id = req.body.generic_id;
  var brand_name = req.body.brand_name;
  var strength = req.body.strength || null;
  var form = req.body.form || null;
  db.prepare('INSERT INTO medicines_brand (generic_id, brand_name, strength, form) VALUES (?, ?, ?, ?)').run(generic_id, brand_name, strength, form);
  res.redirect('/medicines');
});

router.post('/brand/delete/:id', auth.requireAuth, auth.requireAdmin, function(req, res) {
  db.prepare('DELETE FROM medicines_brand WHERE id = ?').run(req.params.id);
  res.redirect('/medicines');
});

module.exports = router;
