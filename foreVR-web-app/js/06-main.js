/* ===== js/main.js ===== */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const dom={scene:$('#scene'),forest:$('#forest'),rocks:$('#rocks'),rig:$('#cameraRig'),map:$('#mapCanvas'),legend:$('#legend'),tabs:$('#dbhTabs'),chart:$('#dbhCanvas'),metrics:$('#metrics'),risk:$('#fireRisk'),stand:$('#standSelect'),year:$('#yearSelect'),yearRow:$('#yearRow'),status:$('#uploadStatus'),sceneStatus:$('#sceneStatus'),standTitle:$('#standTitle'),mapCount:$('#mapCount'),popup:$('#treePopup'),popupCommon:$('#popupCommon'),popupSci:$('#popupSci'),popupBody:$('#popupBody'),elev:$('#elevation'),elevOut:$('#elevationOut'),terrainType:$('#terrainType'),thin:$('#thin'),thinOut:$('#thinOut'),thinLine:$('#thinLine'),viewerCoords:$('#viewerCoords'),navLabel:$('#navModeLabel')};
function randomPos(placed=[]){for(let i=0;i<500;i++){const p={x:Math.random()*96-48,z:Math.random()*96-48};if(placed.every(q=>(q.x-p.x)**2+(q.z-p.z)**2>1.5**2))return p;}return{x:Math.random()*96-48,z:Math.random()*96-48};}
async function boot(){const [species,meta]=await Promise.all([fetch('data/forevr-species-json.json').then(r=>{if(!r.ok)throw new Error('Could not load data/forevr-species-json.json');return r.json();}),fetch('data/model-metadata.json').then(r=>{if(!r.ok)throw new Error('Could not load data/model-metadata.json');return r.json();})]);state.speciesRegistry=new SpeciesRegistry(species);state.modelMetadata=meta;window.foreVRSpecies=state.speciesRegistry;window.foreVRState=state;dom.rig.setAttribute('terrain-follower','eyeHeight:1.7;bounds:95');buildTerrain(dom.scene.querySelector('#terrain'));buildRocks();initLocomotion(dom.rig);initVR(dom.scene,$('#enterVR'));initTooltips();bindUI();generateSample();setTerrain(950);setStatus('Ready');}
function setStatus(x){dom.status.textContent=x;dom.sceneStatus.textContent=x;}
function bindUI(){
  $('#fileInput').addEventListener('change',e=>loadFiles(e.target.files));
  $('#standDataFileInput').addEventListener('change',e=>loadStandDataFile(e.target.files[0]));
const standDataDrop=$('#standDataDrop');['dragenter','dragover'].forEach(ev=>standDataDrop.addEventListener(ev,e=>{e.preventDefault();standDataDrop.classList.add('drag')}));['dragleave','drop'].forEach(ev=>standDataDrop.addEventListener(ev,e=>{e.preventDefault();standDataDrop.classList.remove('drag')}));standDataDrop.addEventListener('drop',e=>loadStandDataFile(e.dataTransfer.files[0]));const drop=$('#drop');['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('drag')}));['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('drag')}));drop.addEventListener('drop',e=>loadFiles(e.dataTransfer.files));$('#sampleBtn').addEventListener('click',generateSample);dom.stand.addEventListener('change',()=>selectStand(dom.stand.value));dom.year.addEventListener('change',()=>selectYear(Number(dom.year.value)));$('#resetView').addEventListener('click',resetViewer);dom.elev.addEventListener('input',e=>setTerrain(Number(e.target.value)));dom.thin.addEventListener('input',applyThinning);$$('input[name="thinDir"]').forEach(x=>x.addEventListener('change',applyThinning));
  $$('[data-tree-mode]').forEach(b=>b.addEventListener('click',()=>{state.treeMode=b.dataset.treeMode;$$('[data-tree-mode]').forEach(x=>x.classList.toggle('active',x===b));renderAll();}));
  $$('[data-nav-mode]').forEach(b=>b.addEventListener('click',()=>{state.navMode=b.dataset.navMode;$$('[data-nav-mode]').forEach(x=>x.classList.toggle('active',x===b));dom.navLabel.textContent=state.navMode==='terrain'?'Terrain walk':'Fly over';window.dispatchEvent(new CustomEvent('forevr:nav',{detail:state.navMode}));}));
  $('#popupClose').addEventListener('click',closeTree);$('#helpBtn').addEventListener('click',()=>$('#helpModal').classList.add('open'));$('#helpClose').addEventListener('click',()=>$('#helpModal').classList.remove('open'));$('#compareBtn').addEventListener('click',showCompare);$('#compareClose').addEventListener('click',()=>$('#compareModal').classList.remove('open'));window.addEventListener('forevr:viewer',()=>{dom.viewerCoords.textContent=`x ${state.viewer.x.toFixed(1)} · z ${state.viewer.z.toFixed(1)}`;drawMap(dom.map,state.visualTrees,state.speciesRegistry,state.viewer,state.selected,state.treeMode);});window.addEventListener('forevr:assetloaded',()=>drawMap(dom.map,state.visualTrees,state.speciesRegistry,state.viewer,state.selected,state.treeMode));window.addEventListener('forevr:mapasset',()=>drawMap(dom.map,state.visualTrees,state.speciesRegistry,state.viewer,state.selected,state.treeMode));window.addEventListener('resize',renderAll);}
async function loadFiles(files){const arr=[...files];try{state.dataMode='nfi';for(const f of arr){for(const t of await parseFile(f)){if(!Number.isFinite(t.dbh_cm)||!Number.isFinite(t.height_m)||t.dbh_cm<5||t.height_m<=0)continue;const stand=state.stands.get(t.stand_id)||{id:t.stand_id,records:[]};stand.records.push(t);state.stands.set(t.stand_id,stand);}}refreshStandSelect();if(state.stands.size)selectStand(state.selectedStandId||[...state.stands.keys()][0]);setStatus(`${arr.length} file${arr.length>1?'s':''} loaded`);}catch(e){setStatus(`Upload error: ${e.message}`);}}
async function loadStandDataFile(file) {
  if (!file) return;
  try {
    const records = await parseFile(file);
    if (!records.length) throw new Error('No valid trees found');
    
    // ========== FIX: Ensure positions exist ==========
    const placed = [];
    for (const t of records) {
      // Check if position is valid
      if (!Number.isFinite(t.x) || !Number.isFinite(t.z)) {
        // Generate random position
        const p = randomPos(placed);
        t.x = p.x;
        t.z = p.z;
      } else {
        // Track placed positions for spacing
        placed.push({ x: t.x, z: t.z });
      }
    }
    // ================================================
    
    state.dataMode = 'stand';
    const groups = new Map();
    
    for (const t of records) {
      const id = String(t.stand_id || file.name.replace(/\.[^.]+$/, '') || 'stand_01');
      if (!groups.has(id)) {
        groups.set(id, { id, records: [] });
      }
      groups.get(id).records.push({
        ...t,
        stand_id: id,
        expansionFactor: 1,
        visualCount: 1,
        visualIndex: 0,
        sourceTreeId: t.id
      });
    }
    
    state.stands.clear();
    for (const [id, stand] of groups) {
      state.stands.set(id, stand);
    }
    
    refreshStandSelect();
    selectStand([...state.stands.keys()][0]);
    setStatus(`Stand data loaded · ${state.stands.size} stand${state.stands.size > 1 ? 's' : ''} · ${records.length} trees visualized directly`);
    
  } catch (e) {
    setStatus(`Stand data error: ${e.message}`);
  }
}
function refreshStandSelect(){dom.stand.innerHTML=[...state.stands.values()].map(s=>`<option value="${s.id}">${s.id}</option>`).join('');}
function selectStand(id){state.selectedStandId=id;const s=currentStand();const years=[...new Set((s?.records||[]).map(t=>t.year).filter(Number.isFinite))].sort((a,b)=>a-b);if(years.length>1){dom.yearRow.classList.remove('hidden');dom.year.innerHTML=years.map(y=>`<option value="${y}">${y}</option>`).join('');state.selectedYear=years.at(-1);}else{dom.yearRow.classList.toggle('hidden',years.length===0);dom.year.innerHTML=years.map(y=>`<option value="${y}">${y}</option>`).join('');state.selectedYear=years.length?years[0]:null;}applyThinning();}
function selectYear(y){state.selectedYear=y;applyThinning();}
function activeRecords(){const s=currentStand();return s?(state.selectedYear===null?s.records:s.records.filter(t=>t.year===state.selectedYear)):[];}
function applyThinning(){state.thinPct=Number(dom.thin.value);state.thinDir=$('input[name="thinDir"]:checked').value;const base=activeRecords().map(t=>({...t}));const remove=Math.round(base.length*state.thinPct/100);const sorted=[...base].sort((a,b)=>a.dbh_cm-b.dbh_cm);const cut=new Set((state.thinDir==='below'?sorted.slice(0,remove):sorted.slice(-remove)).map(t=>t.id));state.allTrees=base.filter(t=>!cut.has(t.id));dom.thinOut.textContent=`${state.thinPct}%`;dom.thinLine.textContent=`${remove} source trees removed · ${state.allTrees.length} standing source trees`;if(state.dataMode==='stand'){state.visualTrees=state.allTrees.map(t=>({...t,expansionFactor:1,visualCount:1,visualIndex:0,sourceTreeId:t.sourceTreeId||t.id}));}else{state.visualTrees=expandNFI(state.allTrees,randomPos);}if(state.selected&&!state.visualTrees.some(t=>t.id===state.selected.id))closeTree();renderAll();}
function renderAll(){if(!state.speciesRegistry)return;renderForest(dom.forest,state.visualTrees,state.speciesRegistry,state.treeMode,onSelect);renderLegend(dom.legend,state.visualTrees,state.speciesRegistry);refreshMetrics();drawMap(dom.map,state.visualTrees,state.speciesRegistry,state.viewer,state.selected,state.treeMode);dom.mapCount.textContent=`${state.visualTrees.length.toLocaleString()} visual trees`;dom.standTitle.textContent=currentStand()?.id||'Sample stand';}
function refreshMetrics(){const m=metrics(state.allTrees,state.speciesRegistry,state.terrain.elevation);const items=[['Trees / ha',m.density.toFixed(2)],['Basal area',`${m.basalArea.toFixed(2)} m²/ha`],['Stem volume',`${m.volume.toFixed(2)} m³/ha`],['Biomass',`${(m.biomass/1000).toFixed(2)} t/ha`],['Carbon',`${m.carbonT.toFixed(2)} t C/ha`],['CO₂',`${(m.co2/1000).toFixed(2)} t/ha`],['Mean DBH',`${m.meanDbh.toFixed(1)} cm`],['Dg',`${m.Dg.toFixed(1)} cm`],['Hardwoods',`${(m.P_hard*100).toFixed(1)} %`]];dom.metrics.innerHTML=items.map(([a,b])=>`<div class="metric"><b>${b}</b><span>${a}</span></div>`).join('');dom.risk.innerHTML=`Fire probability model: <strong>${(fireProbability(m)*100).toFixed(1)}%</strong> 12-year probability · González et al. formulation`;renderTabs();}
function renderTabs(){const keys=['all',...[...new Set(state.allTrees.map(t=>state.speciesRegistry.key(t.species_code)))]];if(!keys.includes(state.dbhTab))state.dbhTab='all';dom.tabs.innerHTML=keys.map(k=>{const s=k==='all'?null:state.speciesRegistry.resolve(k);return `<button class="${state.dbhTab===k?'active':''}" data-dbh-tab="${k}">${k==='all'?'All trees':s?.common_name||k}</button>`}).join('');$$('[data-dbh-tab]').forEach(b=>b.addEventListener('click',()=>{state.dbhTab=b.dataset.dbhTab;renderTabs();}));drawChart(dom.chart,dbhDistribution(state.allTrees,state.speciesRegistry,state.dbhTab));}
function drawChart(cv,dist){const dpr=Math.min(2,devicePixelRatio||1),w=cv.clientWidth||300,h=cv.clientHeight||120;cv.width=w*dpr;cv.height=h*dpr;const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);if(!dist.length)return;const L=34,R=8,T=8,B=30,cw=w-L-R,ch=h-T-B,max=Math.max(...dist.map(d=>d.n),1),bw=cw/dist.length;c.strokeStyle='rgba(255,255,255,.16)';c.beginPath();c.moveTo(L,T);c.lineTo(L,T+ch);c.lineTo(L+cw,T+ch);c.stroke();c.font='8px system-ui';c.fillStyle='#91a99c';c.fillText(max.toFixed(1),2,T+8);dist.forEach((d,i)=>{const bh=d.n/max*(ch-4),x=L+i*bw+bw*.14;c.fillStyle='#62c98d';if(d.n>0)c.fillRect(x,T+ch-bh,Math.max(1,bw*.72),bh);if(bw>=16)c.fillText(String(d.lo),x,T+ch+13);});c.save();c.translate(9,T+ch/2);c.rotate(-Math.PI/2);c.fillStyle='#91a99c';c.font='8px system-ui';c.fillText('Trees/ha',0,0);c.restore();}
function onSelect(t,el){
  if(state.selected?.element)highlight(state.selected.element,false);
  state.selected={...t,element:el};
  highlight(el,true);
  const s=state.speciesRegistry.resolve(t.species_code);
  const b=biomassFor(t,s),v=stemVolume(t,s);
  const factor=t.expansionFactor ?? expansionFor(t.dbh_cm).factor;
  dom.popupCommon.textContent=s?.common_name||'Unknown species';
  dom.popupSci.textContent=s?.scientific_name||'';
  dom.popupBody.innerHTML=`<dl>
    <dt>Species code</dt><dd>${t.species_code??'—'}</dd>
    <dt>Scientific name</dt><dd>${s?.scientific_name||'—'}</dd>
    <dt>DBH</dt><dd>${Number(t.dbh_cm).toFixed(1)} cm</dd>
    <dt>Height</dt><dd>${Number(t.height_m).toFixed(1)} m</dd>
    <dt>Stem volume</dt><dd>${v.toFixed(3)} m³</dd>
    <dt>Expansion factor</dt><dd>${Number(factor).toFixed(6)} trees/ha</dd>
    <dt>Stem biomass</dt><dd>${b.stem.toFixed(1)} kg</dd>
    <dt>Roots biomass</dt><dd>${b.roots.toFixed(1)} kg</dd>
    <dt>Foliage biomass</dt><dd>${b.foliage.toFixed(1)} kg</dd>
    <dt>Total biomass</dt><dd>${b.total.toFixed(1)} kg</dd>
    <dt>Carbon</dt><dd>${b.carbon.toFixed(1)} kg C</dd>
    <dt>CO₂ equivalent</dt><dd>${b.co2.toFixed(1)} kg CO₂</dd>
    <dt>Model</dt><dd>${b.model||'—'}</dd>
    <dt>Inventory year</dt><dd>${t.year??'—'}</dd>
    <dt>Position</dt><dd>${Number(t.x).toFixed(1)}, ${Number(t.z).toFixed(1)} m</dd>
  </dl>`;
  dom.popup.classList.add('open');
  drawMap(dom.map,state.visualTrees,state.speciesRegistry,state.viewer,state.selected,state.treeMode);
}
function closeTree(){if(state.selected?.element)highlight(state.selected.element,false);state.selected=null;dom.popup.classList.remove('open');drawMap(dom.map,state.visualTrees,state.speciesRegistry,state.viewer,null,state.treeMode);}
function setTerrain(v){state.terrain.elevation=v;const type=v>1100?'abrupt':'gentle';state.terrain.type=type;setTerrainType(type);dom.elevOut.textContent=`${v} m`;dom.terrainType.textContent=type==='gentle'?'Gentle terrain':'Abrupt terrain';buildTerrain($('#terrain'));buildRocks();for(const t of state.visualTrees){const el=$(`#${CSS.escape(t.id)}`);if(el)el.setAttribute('position',`${t.x} ${terrainHeight(t.x,t.z)} ${t.z}`);}window.dispatchEvent(new CustomEvent('forevr:terrain'));if(state.navMode==='terrain')window.dispatchEvent(new CustomEvent('forevr:viewer',{detail:state.viewer}));renderAll();}
function buildRocks(){while(dom.rocks.firstChild)dom.rocks.removeChild(dom.rocks.firstChild);for(let i=0;i<70;i++){const x=Math.random()*150-75,z=Math.random()*150-75,s=.25+Math.random()*.9,r=document.createElement('a-entity');r.setAttribute('geometry',`primitive:dodecahedron;radius:${s}`);r.setAttribute('material','shader:standard;color:#777b73;roughness:1');r.setAttribute('position',`${x} ${terrainHeight(x,z)+s} ${z}`);r.setAttribute('rotation',`${Math.random()*80} ${Math.random()*360} ${Math.random()*80}`);r.setAttribute('shadow','cast:true;receive:true');dom.rocks.appendChild(r);}}
function resetViewer(){const o=dom.rig.object3D;o.position.x=0;o.position.z=0;o.position.y=state.navMode==='terrain'?terrainHeight(0,0):4;const camera=$('#camera');if(camera)camera.object3D.position.set(0,1.7,0);state.viewer.x=0;state.viewer.z=0;state.viewer.heading=0;window.dispatchEvent(new CustomEvent('forevr:viewer',{detail:state.viewer}));}
function generateSample(){state.dataMode='nfi';
  const id='sample_stand';
  const trees=[],placed=[];
  // A coherent Catalan montane mixed stand: Scots pine + black pine with
  // holm/faginea oak understorey. The source inventory is deliberately small;
  // NFI expansion below turns it into a realistic 100–2000 trees/ha virtual stand.
  const pools=[
    {code:'021',weight:0.34}, // Pinus sylvestris
    {code:'025',weight:0.22}, // Pinus nigra
    {code:'045',weight:0.25}, // Quercus ilex
    {code:'044',weight:0.19}  // Quercus faginea
  ];
  const pickSpecies=()=>{let r=Math.random(),a=0;for(const p of pools){a+=p.weight;if(r<=a)return p.code;}return pools.at(-1).code;};
  // 25 source trees -> normally about 700–1200 trees/ha after NFI expansion.
  const classCounts=[3,10,10,2];
  let n=0;
  for(let ci=0;ci<classCounts.length;ci++){
    for(let j=0;j<classCounts[ci];j++){
      const p=randomPos(placed);placed.push(p);
      const sp=pickSpecies();
      let dbh;
      if(ci===0) dbh=5+Math.random()*7.4;
      else if(ci===1) dbh=12.5+Math.random()*9.8;
      else if(ci===2) dbh=22.5+Math.random()*19.5;
      else dbh=42.5+Math.random()*17;
      // Height follows a broad allometric relationship with modest stand variation.
      const h=Math.min(31,Math.max(4,2.0+1.18*Math.sqrt(dbh)*2.35+(Math.random()-.5)*2.2));
      trees.push({id:`tree-${++n}`,stand_id:id,year:2020,species_code:sp,dbh_cm:dbh,height_m:h,x:p.x,z:p.z});
    }
  }
  state.stands.clear();
  state.stands.set(id,{id,records:trees});
  refreshStandSelect();
  selectStand(id);
  setStatus(`Sample NFI stand ready · ${Math.round(metrics(state.allTrees,state.speciesRegistry,state.terrain.elevation).density)} trees/ha`);
}
function showCompare(){const rows=[...state.stands.values()].map(s=>{const years=[...new Set(s.records.map(t=>t.year).filter(Number.isFinite))];const rec=years.length?s.records.filter(t=>t.year===years.at(-1)):s.records;return{s,m:metrics(rec,state.speciesRegistry,state.terrain.elevation)};});$('#compareContent').innerHTML=rows.length<2?'<p>Upload at least two stands to compare them site-by-site.</p>':`<table class="compare-table"><thead><tr><th>Metric</th>${rows.map(x=>`<th>${x.s.id}</th>`).join('')}</tr></thead><tbody>${[['density','Trees/ha'],['basalArea','Basal area'],['volume','Stem volume'],['biomass','Biomass kg/ha'],['carbonT','Carbon t/ha'],['co2','CO₂ kg/ha'],['meanDbh','Mean DBH']].map(([k,l])=>`<tr><td>${l}</td>${rows.map(x=>`<td>${Number(x.m[k]).toFixed(2)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;$('#compareModal').classList.add('open');}
boot().catch(e=>setStatus(`Startup error: ${e.message}`));
