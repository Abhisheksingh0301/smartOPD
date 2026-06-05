/**
 * One-time script to import medicines from medicines_import.csv into clinic.db
 * CSV source: github.com/junioralive/Indian-Medicine-Dataset
 *
 * Run: node import_medicines.js
 * Optional limit: node import_medicines.js 5000
 */

const fs = require('fs');
const readline = require('readline');
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'clinic.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const LIMIT = parseInt(process.argv[2]) || Infinity;
const BATCH_SIZE = 500;

function simplifyForm(str) {
  if (!str) return null;
  if (/tablet/i.test(str))      return 'Tablet';
  if (/capsule/i.test(str))     return 'Capsule';
  if (/syrup/i.test(str))       return 'Syrup';
  if (/solution/i.test(str))    return 'Solution';
  if (/suspension/i.test(str))  return 'Suspension';
  if (/injection/i.test(str))   return 'Injection';
  if (/cream/i.test(str))       return 'Cream';
  if (/ointment/i.test(str))    return 'Ointment';
  if (/drops/i.test(str))       return 'Drops';
  if (/lotion/i.test(str))      return 'Lotion';
  if (/inhaler/i.test(str))     return 'Inhaler';
  if (/powder/i.test(str))      return 'Powder';
  if (/gel/i.test(str))         return 'Gel';
  if (/spray/i.test(str))       return 'Spray';
  return null;
}

// "Amoxycillin  (500mg) " → { name: "Amoxycillin", strength: "500mg" }
function parseComposition(comp1, comp2) {
  if (!comp1 || !comp1.trim()) return null;

  const m1 = comp1.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (!m1) return { name: comp1.trim(), strength: null };

  let name = m1[1].trim();
  let strength = m1[2].trim();

  if (comp2 && comp2.trim()) {
    const m2 = comp2.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    if (m2) {
      name = name + ' + ' + m2[1].trim();
      strength = strength + ' + ' + m2[2].trim();
    }
  }

  return { name, strength };
}

// Simple CSV parser — handles double-quoted fields
function parseCSVLine(line) {
  const fields = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { inQ = !inQ; }
    else if (c === ',' && !inQ) { fields.push(cur.trim()); cur = ''; }
    else { cur += c; }
  }
  fields.push(cur.trim());
  return fields;
}

// Pre-load existing data into memory for fast dedup checks
const genericCache = new Map(); // name (lower) → id
db.prepare('SELECT id, name FROM medicines_generic').all()
  .forEach(r => genericCache.set(r.name.toLowerCase(), r.id));

const brandCache = new Set(); // brand_name (lower)
db.prepare('SELECT brand_name FROM medicines_brand').all()
  .forEach(r => brandCache.add(r.brand_name.toLowerCase()));

const stmtInsertGeneric = db.prepare('INSERT INTO medicines_generic (name, salt) VALUES (?, ?)');
const stmtInsertBrand   = db.prepare('INSERT INTO medicines_brand (generic_id, brand_name, strength, form) VALUES (?, ?, ?, ?)');

let imported = 0;
let skipped  = 0;
let total    = 0;

const runBatch = db.transaction((rows) => {
  for (const row of rows) {
    const { brandName, isDiscontinued, type, packSize, comp1, comp2 } = row;

    if (isDiscontinued === 'TRUE')  { skipped++; continue; }
    if (type !== 'allopathy')       { skipped++; continue; }
    if (!brandName)                  { skipped++; continue; }

    const brandKey = brandName.toLowerCase();
    if (brandCache.has(brandKey))   { skipped++; continue; }

    const parsed = parseComposition(comp1, comp2);
    if (!parsed)                    { skipped++; continue; }

    const form = simplifyForm(packSize);

    // Get or create generic
    const genKey = parsed.name.toLowerCase();
    let genId = genericCache.get(genKey);
    if (genId === undefined) {
      const r = stmtInsertGeneric.run(parsed.name, parsed.name);
      genId = r.lastInsertRowid;
      genericCache.set(genKey, genId);
    }

    stmtInsertBrand.run(genId, brandName, parsed.strength, form);
    brandCache.add(brandKey);
    imported++;
  }
});

console.log('Starting import from medicines_import.csv...');
console.log(`Limit: ${isFinite(LIMIT) ? LIMIT : 'all'} rows\n`);

const rl = readline.createInterface({
  input: fs.createReadStream(path.join(__dirname, 'medicines_import.csv'), { encoding: 'utf8' }),
  crlfDelay: Infinity
});

let isHeader = true;
let batch = [];
let done = false;

rl.on('line', (line) => {
  if (done) return;
  if (isHeader) { isHeader = false; return; }

  total++;
  if (total > LIMIT) { done = true; rl.close(); return; }

  const f = parseCSVLine(line);
  if (f.length < 8) return;

  batch.push({
    brandName:      f[1],
    isDiscontinued: f[3],
    type:           f[5],
    packSize:       f[6],
    comp1:          f[7],
    comp2:          f[8] || ''
  });

  if (batch.length >= BATCH_SIZE) {
    runBatch(batch);
    batch = [];
    process.stdout.write(`\r  Processed: ${total.toLocaleString()}  |  Imported: ${imported.toLocaleString()}  |  Skipped: ${skipped.toLocaleString()}   `);
  }
});

rl.on('close', () => {
  if (batch.length > 0) runBatch(batch);
  console.log(`\n\nDone!`);
  console.log(`  Total rows processed : ${total.toLocaleString()}`);
  console.log(`  Medicines imported   : ${imported.toLocaleString()}`);
  console.log(`  Rows skipped         : ${skipped.toLocaleString()}`);
  console.log(`  Generics in DB now   : ${genericCache.size.toLocaleString()}`);
  console.log(`  Brands in DB now     : ${brandCache.size.toLocaleString()}`);
  db.close();
});
