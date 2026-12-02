/* ===== js/visualization/terrain.js ===== */
const TERRAIN_SIZE=220;
const TERRAIN_SEGMENTS=140;
let terrainType='gentle';
function setTerrainType(type){terrainType=type==='abrupt'?'abrupt':'gentle';}
function terrainHeight(x,z){
  const rolling=2.6*Math.sin(x*.035)*Math.cos(z*.031)+1.4*Math.sin(x*.081+1.7)*Math.cos(z*.068-.6)+.6*Math.sin((x+z)*.15+2.3);
  if(terrainType==='gentle') return rolling;
  const ridge=6.5*Math.tanh(1.8*Math.sin(x*.045)+.9*Math.cos(z*.028));
  const secondary=1.8*Math.sin(x*.09+z*.035)+.8*Math.cos(z*.075-x*.02);
  return rolling+ridge+secondary+1.3*Math.sin(x*.16)*Math.cos(z*.11);
}
function buildTerrain(container){
  if(!container) return;
  while(container.firstChild) container.removeChild(container.firstChild);
  const el=document.createElement('a-entity');
  container.appendChild(el);
  requestAnimationFrame(()=>{
    const geo=new THREE.PlaneGeometry(TERRAIN_SIZE,TERRAIN_SIZE,TERRAIN_SEGMENTS,TERRAIN_SEGMENTS);
    geo.rotateX(-Math.PI/2);
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++) pos.setY(i,terrainHeight(pos.getX(i),pos.getZ(i)));
    pos.needsUpdate=true; geo.computeVertexNormals();
    const mat=new THREE.MeshStandardMaterial({color:'#5f824f',roughness:1,metalness:0,flatShading:false});
    const mesh=new THREE.Mesh(geo,mat); mesh.receiveShadow=true;
    el.object3D.add(mesh);
  });
}
function placeOnTerrain(el,x,z,offset=0){if(el)el.object3D.position.set(x,terrainHeight(x,z)+offset,z);}
/* ===== js/visualization/treeRenderer.js ===== */
const matCache=new Map();
const geoCache=new Map();
const imageCache=new Map();
const proceduralCache=new Map();
const unitPlane=new THREE.PlaneGeometry(1,1).translate(0,.5,0);
const $mat=(key,color)=>{const id=`${key}|${color}`;if(!matCache.has(id))matCache.set(id,new THREE.MeshStandardMaterial({color,roughness:.9,metalness:0}));return matCache.get(id);};
const geo=(id,make)=>{if(!geoCache.has(id))geoCache.set(id,make());return geoCache.get(id);};
const G={trunk:()=>geo('trunk',()=>new THREE.CylinderGeometry(.5,.62,1,8).translate(0,.5,0)),cone:()=>geo('cone',()=>new THREE.ConeGeometry(.5,1,10).translate(0,.5,0)),sphere:()=>geo('sphere',()=>new THREE.SphereGeometry(.5,12,10))};
const wind={enabled:true,speed:.35};
function proceduralTexture(species,lod='high'){
  const key=`${species.key}|${lod}`; if(proceduralCache.has(key)) return proceduralCache.get(key);
  const S=lod==='low'?128:512, cv=document.createElement('canvas');cv.width=cv.height=S;const g=cv.getContext('2d');
  g.clearRect(0,0,S,S);g.fillStyle=species.visual?.trunk||'#684b34';g.fillRect(S*.46,S*.55,S*.08,S*.45);
  g.fillStyle=species.visual?.crown||'#4f9e5c'; const shape=species.visual?.shape||'round';
  if(shape==='conic'){for(let i=0;i<6;i++){const y=S*(.16+i*.11),w=S*(.12+i*.055);g.beginPath();g.moveTo(S/2,y-S*.13);g.lineTo(S/2-w,y+S*.16);g.lineTo(S/2+w,y+S*.16);g.closePath();g.fill();}}
  else {g.beginPath();g.ellipse(S/2,S*.40,S*.37,S*.27,0,0,Math.PI*2);g.fill();g.beginPath();g.ellipse(S/2,S*.58,S*.30,S*.20,0,0,Math.PI*2);g.fill();}
  const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipMapLinearFilter;tex.generateMipmaps=true;proceduralCache.set(key,tex);return tex;
}
function nearestAsset(species,dbh){
  const imgs=species.sprite_assets?.images||[]; if(!imgs.length)return null;
  return imgs.reduce((best,x)=>Math.abs(x.diameter_cm-dbh)<Math.abs(best.diameter_cm-dbh)?x:best,imgs[0]);
}
function loadImageTexture(url,species,dbh,lod){
  const key=`${url}|${lod}`; if(imageCache.has(key))return imageCache.get(key);
  const tex=proceduralTexture(species,lod);
  imageCache.set(key,tex);
  const img=new Image(); img.crossOrigin='anonymous';
  img.onload=()=>{const t=new THREE.Texture(img);t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipMapLinearFilter;t.generateMipmaps=true;imageCache.set(key,t);window.dispatchEvent(new CustomEvent('forevr:assetloaded'));};
  img.onerror=()=>{imageCache.set(key,tex);};
  img.src=url; return tex;
}
function spriteMaterial(species,dbh,lod){
  const asset=nearestAsset(species,dbh);const texture=asset?loadImageTexture(asset.url,species,dbh,lod):proceduralTexture(species,lod);
  return new THREE.MeshStandardMaterial({map:texture,transparent:true,alphaTest:.32,side:THREE.DoubleSide,roughness:.95,metalness:0});
}
if(!AFRAME.components['tree-model'])AFRAME.registerComponent('tree-model',{schema:{species:{type:'string'},height:{type:'number'},dbh:{type:'number'}},init(){const s=window.foreVRSpecies?.resolve(this.data.species);const cfg=s?.visual||{};const h=Math.max(1,this.data.height),d=Math.max(.06,this.data.dbh/100),group=new THREE.Group();const trunkH=h*((cfg.shape==='round'||cfg.shape==='umbrella')?.42:.32);const tr=new THREE.Mesh(G.trunk(),$mat('trunk',cfg.trunk||'#684b34').clone());tr.scale.set(d,trunkH,d);tr.castShadow=true;group.add(tr);const w=Math.min(Math.max(.1*this.data.dbh+h*.13,h*.2),h*(cfg.ratio||.7));if(cfg.shape==='conic'){const crown=new THREE.Mesh(G.cone(),$mat('crown',cfg.crown||'#3f8f57').clone());crown.position.y=trunkH*.75;crown.scale.set(w,h-trunkH*.75,w);crown.castShadow=true;group.add(crown);}else{const crown=new THREE.Mesh(G.sphere(),$mat('crown',cfg.crown||'#4d7c43').clone());crown.position.y=trunkH+(h-trunkH)*.52;crown.scale.set(w,(h-trunkH)*.56,w);crown.castShadow=true;group.add(crown);}this.el.setObject3D('mesh',group);this.group=group;this.phase=Math.random()*Math.PI*2;this.el.classList.add('clickable');},tick(t){if(!this.group)return;this.group.rotation.z=wind.enabled?Math.sin(t*.001*(.8+wind.speed*2)+this.phase)*.01:0;},remove(){this.el.removeObject3D('mesh');}});
if(!AFRAME.components['tree-sprite'])AFRAME.registerComponent('tree-sprite',{schema:{species:{type:'string'},height:{type:'number'},dbh:{type:'number'}},init(){const s=window.foreVRSpecies?.resolve(this.data.species);const cfg=s?.visual||{};const h=Math.max(1,this.data.height),w=Math.min(Math.max(.09*this.data.dbh+h*.12,h*.18),h*(cfg.ratio||.7));const mesh=new THREE.Mesh(unitPlane,spriteMaterial(s,this.data.dbh,'high'));mesh.scale.set(w,h,1);mesh.castShadow=true;this.el.setObject3D('mesh',mesh);this.mesh=mesh;this.species=s;this.lod='high';this.phase=Math.random()*Math.PI*2;this.el.classList.add('clickable');},tick(t){const cam=this.el.sceneEl.camera;if(!cam||!this.mesh)return;const p=this.el.object3D,c=cam.getWorldPosition(new THREE.Vector3());p.rotation.y=Math.atan2(c.x-p.position.x,c.z-p.position.z);const dx=c.x-p.position.x,dz=c.z-p.position.z;const next=dx*dx+dz*dz>4900?'low':'high';if(next!==this.lod){this.lod=next;this.mesh.material=spriteMaterial(this.species,this.data.dbh,next);}p.rotation.z=wind.enabled?Math.sin(t*.001*(.8+wind.speed*2)+this.phase)*.008:0;}});
function createTree(t,species,mode,onSelect){
  const el=document.createElement('a-entity');
  el.id=t.id;
  el.classList.add('clickable');
  el.dataset.sourceTreeId=t.sourceTreeId||t.id;
  el.dataset.speciesKey=species.key;
  el.dataset.speciesCode=t.species_code;
  el.setAttribute('position',`${t.x} 0 ${t.z}`);
  el.setAttribute(mode==='sprites'?'tree-sprite':'tree-model',{species:species.key,height:t.height_m,dbh:t.dbh_cm});
  const select=ev=>{if(ev)ev.stopPropagation();onSelect(t,el);};
  el.addEventListener('click',select);
  el.addEventListener('mousedown',select);
  el.addEventListener('triggerdown',select);
  el.addEventListener('gripdown',select);
  el.addEventListener('mouseenter',()=>el.dataset.hover='1');
  el.addEventListener('mouseleave',()=>delete el.dataset.hover);
  return el;
}
function highlight(el,on){
  if(!el)return;
  const root=el.getObject3D('mesh');
  if(!root)return;
  root.traverse(o=>{
    if(!o.isMesh||!o.material)return;
    if(o.material.color&&!o.userData.originalColor)o.userData.originalColor=o.material.color.getHex();
    if(o.material.emissive&&!o.userData.originalEmissive)o.userData.originalEmissive=o.material.emissive.getHex();
    if(on){
      if(o.material.emissive){o.material.emissive.set('#d9ff54');o.material.emissiveIntensity=2.2;}
      if(o.material.color)o.material.color.lerp(new THREE.Color('#d9ff54'),0.22);
    }else{
      if(o.material.emissive){o.material.emissive.setHex(o.userData.originalEmissive??0);o.material.emissiveIntensity=0;}
      if(o.userData.originalColor!==undefined&&o.material.color)o.material.color.setHex(o.userData.originalColor);
    }
  });
  el.object3D.scale.setScalar(on?1.08:1);
  el.classList.toggle('selected-tree',on);
}
function spriteForMap(species,dbh){const a=nearestAsset(species,dbh);return a?.url||null;}
/* ===== js/visualization/forestRenderer.js ===== */
function renderForest(container,trees,registry,mode,onSelect){
  while(container.firstChild)container.removeChild(container.firstChild);
  const frag=document.createDocumentFragment();
  for(const t of trees){const s=registry.resolve(t.species_code);if(!s)continue;t.speciesKey=s.key;const el=createTree(t,s,mode,onSelect);el.setAttribute('position',`${t.x} ${terrainHeight(t.x,t.z)} ${t.z}`);frag.appendChild(el);}
  container.appendChild(frag);
}
/* ===== js/visualization/map2d.js ===== */
const imgCache=new Map();
function image(url){if(!url)return null;if(imgCache.has(url))return imgCache.get(url);const i=new Image();i.crossOrigin='anonymous';i.onload=()=>window.dispatchEvent(new CustomEvent('forevr:mapasset'));i.src=url;imgCache.set(url,i);return i;}
function fit(cv){const dpr=Math.min(2,devicePixelRatio||1),w=cv.clientWidth||300,h=cv.clientHeight||180;cv.width=w*dpr;cv.height=h*dpr;const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);return{c,w,h};}
function drawMap(cv,trees,registry,viewer,selected,mode='primitives'){
  const {c,w,h}=fit(cv);c.clearRect(0,0,w,h);const pad=10,size=Math.min(w,h)-pad*2,ox=(w-size)/2,oy=(h-size)/2;const px=v=>(v+50)/100*size;
  c.fillStyle='rgba(15,35,24,.78)';c.fillRect(ox,oy,size,size);c.strokeStyle='rgba(255,255,255,.16)';c.strokeRect(ox,oy,size,size);
  for(const t of trees){const s=registry.resolve(t.species_code),x=ox+px(t.x),y=oy+px(t.z);const url=mode==='sprites'?spriteForMap(s,t.dbh_cm):null;const im=url?image(url):null;if(im?.complete&&im.naturalWidth){const r=Math.max(4,Math.min(11,t.dbh_cm/8));c.drawImage(im,x-r,y-r,r*2,r*2);}else{c.fillStyle=s?.visual?.color||'#777';c.beginPath();c.arc(x,y,Math.max(1.4,t.dbh_cm/24),0,Math.PI*2);c.fill();}}
  if(selected){c.strokeStyle='#e6ff58';c.lineWidth=2;c.beginPath();c.arc(ox+px(selected.x),oy+px(selected.z),8,0,Math.PI*2);c.stroke();}
  if(viewer){const x=ox+px(viewer.x),y=oy+px(viewer.z);c.fillStyle='#fff';c.beginPath();c.arc(x,y,3.8,0,Math.PI*2);c.fill();const dx=Math.sin(viewer.heading*Math.PI/180),dz=Math.cos(viewer.heading*Math.PI/180);c.strokeStyle='#fff';c.lineWidth=1.5;c.beginPath();c.moveTo(x,y);c.lineTo(ox+px(viewer.x+dx*5),oy+px(viewer.z+dz*5));c.stroke();}
  c.fillStyle='#eaf3ec';c.font='9px system-ui';c.fillText('N',ox+size/2-3,oy+11);c.fillText('25 m',ox+7,oy+size-8);
}
/* ===== js/visualization/legend.js ===== */
function renderLegend(el,trees,registry){
	const keys=[...new Set(trees.map(t=>t.speciesKey||registry.key(t.species_code)))];
	el.innerHTML=keys.map(k=>{const s=registry.records.find(x=>x.key===k);return `<div class="legend-item"><i class="legend-dot" style="background:${s?.visual?.color||'#888'}"></i><span>${s?.common_name||k}</span></div>`}).join('');}
