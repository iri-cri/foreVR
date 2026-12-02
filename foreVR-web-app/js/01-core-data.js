/* ===== js/state/appState.js ===== */
const state = {
  dataMode:'nfi',
  stands: new Map(),
  selectedStandId: null,
  selectedYear: null,
  allTrees: [],
  visualTrees: [],
  selected: null,
  treeMode: 'primitives',
  navMode: 'terrain',
  terrain: { elevation: 950, type: 'gentle' },
  viewer: { x: 0, y: 1.7, z: 0, heading: 0 },
  dbhTab: 'all',
  thinPct: 0,
  thinDir: 'below',
  speciesRegistry: null,
  modelMetadata: null,
};
function currentStand() { return state.stands.get(state.selectedStandId) || null; }
/* ===== js/data/speciesRegistry.js ===== */
class SpeciesRegistry {
  constructor(records = []) {
    this.records = records;
    this.byCode = new Map();
    this.byAlias = new Map();
    for (const s of records) {
      for (const code of s.nfi_codes || []) {
        const raw = String(code).trim();
        this.byCode.set(raw.padStart(3, '0'), s);
        this.byCode.set(raw.replace(/^0+/, '') || '0', s);
      }
      const aliases = [s.scientific_name, s.common_name, s.key, ...(s.aliases || [])];
      for (const a of aliases) if (a) this.byAlias.set(String(a).trim().toLowerCase(), s);
    }
  }
  resolve(raw) {
    const value = String(raw ?? '').trim();
    if (!value) return null;
    const compact = value.replace(/\s+/g, ' ');
    const normalizedCode = compact.replace(/^0+/, '') || '0';
    return this.byCode.get(compact.padStart(3, '0')) ||
      this.byCode.get(normalizedCode) ||
      this.byAlias.get(compact.toLowerCase()) ||
      this.records.find(s => (s.aliases || []).some(a => String(a).toLowerCase() === compact.toLowerCase())) ||
      this.records.find(s => s.scientific_name.toLowerCase() === compact.toLowerCase()) ||
      this.records.find(s => s.common_name.toLowerCase() === compact.toLowerCase()) ||
      null;
  }
  key(raw) { return this.resolve(raw)?.key || 'unknown'; }
}
/* ===== js/data/fileParser.js ===== */
const num = v => {
  if (v === null || v === undefined || String(v).trim() === '') return NaN;
  return Number(String(v).trim().replace(',', '.'));
};
const split = (line, sep) => {
  const out = []; let cur = ''; let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === sep && !quoted) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out.map(x => x.trim());
};
const sepOf = h => [';', ',', '\t'].sort((a,b) => h.split(b).length - h.split(a).length)[0];
const pick = (h, names) => names.map(n => h.indexOf(n)).find(i => i >= 0) ?? -1;
function normalizeBearingDegrees(v) {
  if (!Number.isFinite(v)) return NaN;
  return Math.abs(v) <= 360 ? v : v * 0.9;
}
function normalizeDbhCm(row, header) {
  const direct = pick(header, ['dbh_cm','dbh','diameter','diam']);
  const dn = pick(header, ['dn']);
  const dn1 = pick(header, ['dn1']);
  const dn2 = pick(header, ['dn2']);
  if (direct >= 0 && Number.isFinite(num(row[direct]))) return num(row[direct]);
  const a = dn1 >= 0 ? num(row[dn1]) : NaN;
  const b = dn2 >= 0 ? num(row[dn2]) : NaN;
  if (Number.isFinite(a) && Number.isFinite(b)) return (a + b) / 20;
  if (dn >= 0 && Number.isFinite(num(row[dn]))) return num(row[dn]) / 10;
  return NaN;
}
function parseCSV(text, { fileName = '' } = {}) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n').filter(x => x.trim() && !x.trim().startsWith('#'));
  if (lines.length < 2) throw new Error('No data rows');
  const sep = sepOf(lines[0]);
  const header = split(lines[0], sep).map(x => x.toLowerCase().trim().replace(/[.]/g, '').replace(/\s+/g, '_'));
  const iStand = pick(header, ['stand_id','stand','site','plot','estadillo','codi']);
  const iYear = pick(header, ['year','año','any']);
  const iTree = pick(header, ['tree_id','tree','id','narbol']);
  const iSpCode = pick(header, ['species_code','sp_code','speciescode','ifn_code','codigo_especie','codigo']);
  const iSpName = pick(header, ['species_name','sp_name','sp','species','common_name','nombre_comun','especie']);
  const iSp = iSpCode >= 0 ? iSpCode : iSpName;
  const iH = pick(header, ['height_m','height','ht']);
  const iX = pick(header, ['x','east','easting']);
  const iZ = pick(header, ['z','y','north','northing']);
  const iBear = pick(header, ['bearing','rumbo']);
  const iDist = pick(header, ['distance','distanci']);
  if (iSp < 0 || (pick(header,['dbh_cm','dbh','diameter','diam','dn','dn1']) < 0)) {
    throw new Error('Required species and DBH/Dn fields not found');
  }
  const trees = [];
  for (let r = 1; r < lines.length; r++) {
    const c = split(lines[r], sep);
    const dbh = normalizeDbhCm(c, header);
    let height = iH >= 0 ? num(c[iH]) : NaN;
    if (!Number.isFinite(dbh) || dbh <= 0 || dbh > 300) continue;
    if (!Number.isFinite(height) || height <= 0 || height > 120) height = Math.min(35, Math.max(3.5, 1.3*Math.sqrt(dbh)*2.55+0.8));
    let x = iX >= 0 ? num(c[iX]) : NaN;
    let z = iZ >= 0 ? num(c[iZ]) : NaN;
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      const bearing = iBear >= 0 ? normalizeBearingDegrees(num(c[iBear])) : NaN;
      const distance = iDist >= 0 ? num(c[iDist]) : NaN;
      if (Number.isFinite(bearing) && Number.isFinite(distance)) {
        const a = bearing * Math.PI / 180;
        x = distance * Math.sin(a);
        z = -distance * Math.cos(a);
      }
    }
    const stand = iStand >= 0 && c[iStand] ? c[iStand] : fileName.replace(/\.[^.]+$/, '') || 'stand_01';
    const yearValue = iYear >= 0 && c[iYear] ? Number(c[iYear]) : null;
    trees.push({
      id: iTree >= 0 && c[iTree] ? String(c[iTree]) : `tree-${r}`,
      stand_id: String(stand),
      year: Number.isFinite(yearValue) ? yearValue : null,
      species_code: String(c[iSpCode >= 0 ? iSpCode : iSpName] || ''),
      species_name: iSpName >= 0 ? String(c[iSpName] || '') : '',
      dbh_cm: dbh,
      height_m: height,
      x, z,
      source_position: Number.isFinite(x) && Number.isFinite(z) ? 'measured' : 'generated',
    });
  }
  return trees;
}
async function parseFile(file) {
  const text = await file.text();
  if (file.name.toLowerCase().endsWith('.json')) {
    const data = JSON.parse(text);
    const rows = Array.isArray(data) ? data : (data.trees || data.records || []);
    return rows.map((r,i) => {
      let dbh = Number(r.dbh_cm ?? r.dbh);
      if (!Number.isFinite(dbh)) {
        const dn1 = Number(r.Dn1 ?? r.dn1), dn2 = Number(r.Dn2 ?? r.dn2), dn = Number(r.Dn ?? r.dn);
        if (Number.isFinite(dn1) && Number.isFinite(dn2)) dbh = (dn1 + dn2) / 20;
        else if (Number.isFinite(dn)) dbh = dn / 10;
      }
      return {
        id: String(r.tree_id ?? r.id ?? r.nArbol ?? `tree-${i}`),
        stand_id: String(r.stand_id ?? r.stand ?? r.Estadillo ?? r.Codi ?? file.name.replace(/\.[^.]+$/,'')),
        year: Number.isFinite(Number(r.year ?? r.Year)) ? Number(r.year ?? r.Year) : null,
        species_code: String(r.species_code ?? r.sp_code ?? r.species_code_ifn ?? r.species ?? r.Especie ?? r.especie ?? r.sp_name ?? r.species_name ?? ''),
        species_name: String(r.species_name ?? r.sp_name ?? r.common_name ?? r.species ?? r.Especie ?? r.especie ?? ''),
        dbh_cm: dbh,
        height_m: (() => { const h=Number(r.height_m ?? r.height ?? r.Ht); return Number.isFinite(h)&&h>0 ? h : Math.min(35, Math.max(3.5, 1.3*Math.sqrt(dbh)*2.55+0.8)); })(),
        x: Number(r.x ?? r.X), z: Number(r.z ?? r.y ?? r.Y),
        bearing: Number(r.bearing ?? r.Rumbo), distance: Number(r.distance ?? r.Distanci),
      };
    });
  }
  return parseCSV(text, { fileName: file.name });
}
