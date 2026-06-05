var express = require('express');
var router = express.Router();
var https = require('https');
var db = require('../database/db');
var auth = require('../middleware/auth');

function simplifyForm(str) {
  if (/tablet/i.test(str))     return 'Tablet';
  if (/capsule/i.test(str))    return 'Capsule';
  if (/syrup/i.test(str))      return 'Syrup';
  if (/solution/i.test(str))   return 'Solution';
  if (/suspension/i.test(str)) return 'Suspension';
  if (/injection/i.test(str))  return 'Injection';
  if (/cream/i.test(str))      return 'Cream';
  if (/ointment/i.test(str))   return 'Ointment';
  if (/drops/i.test(str))      return 'Drops';
  if (/lotion/i.test(str))     return 'Lotion';
  return str;
}

function normalizeStrength(str) {
  return str.trim()
    .replace(/\s+/g, '')
    .replace(/MG/g, 'mg')
    .replace(/MCG/g, 'mcg')
    .replace(/ML/g, 'ml')
    .replace(/GM/g, 'g');
}

function parseSCD(name) {
  var m = name.match(/^(.+?)\s+(\d[\d.]*\s*(?:MG|MCG|ML|GM|IU|MEQ)(?:\/\d[\d.]*\s*(?:MG|MCG|ML|GM|IU|MEQ))?)\s+(.+)$/i);
  if (!m) return null;
  var generic = m[1].charAt(0).toUpperCase() + m[1].slice(1);
  var strength = normalizeStrength(m[2]);
  var form = simplifyForm(m[3]);
  return { name: generic + ' ' + strength, generic: generic, strength: strength, form: form };
}

function parseSBD(name) {
  var brandMatch = name.match(/\[(.+?)\]$/);
  if (!brandMatch) return null;
  var brand = brandMatch[1];
  var rest = name.replace(/\s*\[.+?\]$/, '');
  var m = rest.match(/^(.+?)\s+(\d[\d.]*\s*(?:MG|MCG|ML|GM|IU|MEQ)(?:\/\d[\d.]*\s*(?:MG|MCG|ML|GM|IU|MEQ))?)\s+(.+)$/i);
  if (!m) return null;
  var generic = m[1].charAt(0).toUpperCase() + m[1].slice(1);
  return { name: brand, generic: generic, strength: normalizeStrength(m[2]), form: simplifyForm(m[3]) };
}

function parseRxNavDrugs(data, query) {
  var results = [];
  var q = query.toLowerCase();
  var seen = {};
  var groups = (data.drugGroup && data.drugGroup.conceptGroup) || [];

  groups.forEach(function(group) {
    var tty = group.tty;
    if (tty !== 'SCD' && tty !== 'SBD') return;
    if (!group.conceptProperties) return;

    group.conceptProperties.forEach(function(drug) {
      if (drug.name.indexOf('/') !== -1) return; // skip combinations
      var parsed = tty === 'SBD' ? parseSBD(drug.name) : parseSCD(drug.name);
      if (!parsed) return;
      if (parsed.name.toLowerCase().indexOf(q) === -1 && parsed.generic.toLowerCase().indexOf(q) === -1) return;
      var key = parsed.name + '|' + parsed.strength;
      if (seen[key]) return;
      seen[key] = true;
      results.push({ id: 'rx_' + drug.rxcui, name: parsed.name, generic: parsed.generic, strength: parsed.strength, form: parsed.form });
    });
  });

  return results.slice(0, 15);
}

router.get('/', auth.requireAuth, function(req, res) {
  var q      = (req.query.q    || '').trim();
  var form   = (req.query.form || '').trim();
  var page   = Math.max(1, parseInt(req.query.page) || 1);
  var limit  = 50;
  var offset = (page - 1) * limit;

  var conditions = [];
  var params = [];

  if (q) {
    conditions.push('(mb.brand_name LIKE ? OR mg.name LIKE ?)');
    params.push('%' + q + '%', '%' + q + '%');
  }
  if (form) {
    conditions.push('mb.form = ?');
    params.push(form);
  }

  var where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  var total = db.prepare(`
    SELECT COUNT(*) as c FROM medicines_brand mb
    JOIN medicines_generic mg ON mb.generic_id = mg.id
    ${where}
  `).get(...params).c;

  var brands = db.prepare(`
    SELECT mb.id, mb.brand_name, mb.strength, mb.form, mg.name as generic_name, mg.salt
    FROM medicines_brand mb
    JOIN medicines_generic mg ON mb.generic_id = mg.id
    ${where}
    ORDER BY mb.brand_name
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  var forms = db.prepare(
    "SELECT DISTINCT form FROM medicines_brand WHERE form IS NOT NULL AND form != '' ORDER BY form"
  ).all().map(function(r) { return r.form; });

  var generics = db.prepare('SELECT id, name FROM medicines_generic ORDER BY name').all();

  res.render('medicines/index', {
    user:       req.session.user,
    generics:   generics,
    brands:     brands,
    forms:      forms,
    total:      total,
    page:       page,
    totalPages: Math.ceil(total / limit),
    q:          q,
    form:       form,
    currentPath: '/medicines'
  });
});

router.get('/search', auth.requireAuth, function(req, res) {
  var q = (req.query.q || '').trim();
  if (!q || q.length < 2) return res.json([]);

  var local = db.prepare(`
    SELECT mb.id, mb.brand_name as name, mg.name as generic, mb.strength, mb.form
    FROM medicines_brand mb
    JOIN medicines_generic mg ON mb.generic_id = mg.id
    WHERE mb.brand_name LIKE ? OR mg.name LIKE ? OR mg.salt LIKE ?
    LIMIT 10
  `).all('%' + q + '%', '%' + q + '%', '%' + q + '%');

  var apiUrl = 'https://rxnav.nlm.nih.gov/REST/drugs.json?name=' + encodeURIComponent(q);
  var apiReq = https.get(apiUrl, function(apiRes) {
    var raw = '';
    apiRes.on('data', function(chunk) { raw += chunk; });
    apiRes.on('end', function() {
      var apiResults = [];
      try { apiResults = parseRxNavDrugs(JSON.parse(raw), q); } catch(e) {}
      res.json(local.concat(apiResults).slice(0, 20));
    });
  });
  apiReq.on('error', function() { res.json(local); });
  apiReq.setTimeout(4000, function() { apiReq.destroy(); });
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
