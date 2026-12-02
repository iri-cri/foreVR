/* ===== js/metrics/standMetrics.js ===== */
function metrics(trees, registry, elevation=950) {
  let density=0, basalArea=0, volume=0, biomass=0, carbon=0, co2=0, hardwood=0;
  const dbhs=[];
  for (const t of trees) {
    const s = registry.resolve(t.species_code);
    const factor = t.expansionFactor ?? expansionFor(t.dbh_cm).factor;
    density += factor;
    const ba = Math.PI * Math.pow(t.dbh_cm/200,2);
    basalArea += ba * factor;
    volume += stemVolume(t,s) * factor;
    const b = biomassFor(t,s); biomass += b.total*factor; carbon += b.carbon*factor; co2 += b.co2*factor;
    dbhs.push(t.dbh_cm);
    if (s?.group === 'hardwood') hardwood += factor;
  }
  const meanDbh = dbhs.length ? dbhs.reduce((a,b)=>a+b,0)/dbhs.length : 0;
  const variance = dbhs.length ? dbhs.reduce((a,b)=>a+(b-meanDbh)**2,0)/dbhs.length : 0;
  let weightedDgNumerator=0;
  for (const t of trees) {
    const f=t.expansionFactor ?? expansionFor(t.dbh_cm).factor;
    weightedDgNumerator += Math.PI*Math.pow(t.dbh_cm/200,2)*f*t.dbh_cm;
  }
  const Dg = basalArea ? weightedDgNumerator/basalArea : 0;
  return { density, basalArea, volume, biomass, carbonT:carbon/1000, co2, meanDbh, SD:Math.sqrt(variance), Dg, P_hard:density?hardwood/density:0, elevation };
}
function dbhDistribution(trees, registry, filterKey='all') {
  const src=filterKey==='all'?trees:trees.filter(t=>registry.key(t.species_code)===filterKey);
  if(!src.length)return [];
  // Exact 5 cm classes: 5–<10, 10–<15, ... through the highest observed class.
  const maxDbh=Math.max(10,Math.ceil(Math.max(...src.map(t=>t.dbh_cm))/5)*5);
  const bins=[];
  for(let lo=5;lo<maxDbh;lo+=5)bins.push({lo,label:`${lo}–<${lo+5}`,n:0});
  for(const t of src){
    const lo=Math.max(5,Math.floor(t.dbh_cm/5)*5);
    const bin=bins.find(b=>b.lo===lo);
    if(bin){const f=t.expansionFactor??expansionFor(t.dbh_cm).factor;bin.n+=f;}
  }
  return bins;
}
/* ===== js/metrics/comparison.js ===== */
function compareRows(states){const keys=['density','basalArea','volume','biomass','carbonT','co2','meanDbh','Dg'];return keys.map(k=>({key:k,values:states.map(s=>s.metrics[k])}))}
