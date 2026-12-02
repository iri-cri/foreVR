/* ===== js/models/nfiExpansion.js ===== */
const NFI_CLASSES = [
  { min: 5, max: 12.5, factor: 127.3239546, visual: 127 },
  { min: 12.5, max: 22.5, factor: 31.83098865, visual: 32 },
  { min: 22.5, max: 42.5, factor: 14.14710607, visual: 14 },
  { min: 42.5, max: Infinity, factor: 5.092958185, visual: 5 },
];
function expansionFor(dbh) {
  return NFI_CLASSES.find(c => dbh >= c.min && dbh < c.max) || { min:-Infinity,max:5,factor:1,visual:1 };
}
function fallbackPosition(placed, randomPos) {
  return randomPos(placed);
}
function expandNFI(records, randomPos) {
  const out = [];
  for (const t of records) {
    const cls = expansionFor(t.dbh_cm);
    const count = cls.visual;
    for (let i = 0; i < count; i++) {
      let x = t.x, z = t.z;
      if (i > 0 || !Number.isFinite(x) || !Number.isFinite(z)) {
        const p = fallbackPosition(out, randomPos);
        x = p.x; z = p.z;
      }
      out.push({
        ...t,
        id: `${t.id}__v${i + 1}`,
        sourceTreeId: t.id,
        visualIndex: i,
        visualCount: count,
        expansionFactor: cls.factor,
        expansionClass: `${cls.min}–${Number.isFinite(cls.max) ? cls.max : '∞'} cm`,
        x, z,
      });
    }
  }
  return out;
}
/* ===== js/models/biomass.js ===== */
const evalExpression = (expr, d, h) => {
  try { return Math.max(0, Function('d','h',`return (${expr})`)(d,h)); }
  catch { return 0; }
};
function biomassFor(tree, species) {
  const d = tree.dbh_cm, h = tree.height_m;
  const model = species?.biomass_model;
  const components = { stem:0, roots:0, foliage:0, other:0 };
  let modelId = 'generic-fallback';
  if (model?.components) {
    for (const [k, expr] of Object.entries(model.components)) components[k] = evalExpression(expr,d,h);
    modelId = model.id || 'species-model';
  } else {
    components.stem = 0.018 * d*d*h;
    components.roots = 0.12 * components.stem;
    components.foliage = 0.06 * components.stem;
  }
  const total = Object.values(components).reduce((a,b)=>a+b,0);
  const carbon = total * (species?.carbon_fraction ?? 0.5);
  return { ...components, total, carbon, co2: carbon * 44/12, model: modelId };
}
function stemVolume(tree, species) {
  const d = tree.dbh_cm, h = tree.height_m;
  const model = species?.volume_model;
  if (model?.expression) return Math.max(0, evalExpression(model.expression,d,h));
  return Math.PI * Math.pow(d/200,2) * h * 0.45;
}
/* ===== js/models/fireRisk.js ===== */
function fireProbability({elevation,Dg,G,P_hard,SD}) {
  const Ele = elevation / 100;
  const eta = -1.925 - 2.256*Math.log(Math.max(Ele-6,1)) - 0.015*Dg + 0.012*G - 1.763*P_hard + 2.081*SD/(Dg+0.01);
  return 1/(1+Math.exp(-eta));
}
