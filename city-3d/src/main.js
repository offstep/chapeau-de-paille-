import './style.css';
import './diagnostic.js';
import { neonAuth, API_BASE } from './auth.js';
import { canManageAccounts, canManageAiGovernance } from './access-policy.js';
import { renderAiAdminDashboard } from './ai-admin.js';

import * as THREE from 'three';

const sceneHost = document.querySelector('#scene');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#09131b');
scene.fog = new THREE.FogExp2('#09131b', 0.012);
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 250);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  // Keep the application controls and authentication usable when WebGL is unavailable.
  console.error('WebGL unavailable; starting the interface without 3D rendering.', error);
  renderer = { domElement: document.createElement('canvas'), shadowMap: {}, setPixelRatio() {}, setSize() {}, render() {} };
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
sceneHost.appendChild(renderer.domElement);

const hemi = new THREE.HemisphereLight('#d8e8ed', '#26313a', 2.0);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d4', 3.2);
sun.position.set(-24, 38, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -42; sun.shadow.camera.right = 42;
sun.shadow.camera.top = 42; sun.shadow.camera.bottom = -42;
scene.add(sun);
const fill = new THREE.PointLight('#d18b45', 38, 65, 2);
fill.position.set(8, 15, -12); scene.add(fill);

const mats = {
  ground: new THREE.MeshStandardMaterial({ color: '#182a30', roughness: 0.96 }),
  road: new THREE.MeshStandardMaterial({ color: '#26363b', roughness: 0.9 }),
  pavement: new THREE.MeshStandardMaterial({ color: '#65716e', roughness: 0.9 }),
  gold: new THREE.MeshStandardMaterial({ color: '#d5a65d', metalness: 0.48, roughness: 0.34 }),
  glass: new THREE.MeshStandardMaterial({ color: '#8bb4bb', metalness: 0.25, roughness: 0.2, emissive: '#24414a', emissiveIntensity: 0.35 }),
  dark: new THREE.MeshStandardMaterial({ color: '#14252d', roughness: 0.72 }),
  green: new THREE.MeshStandardMaterial({ color: '#365c4d', roughness: 1 }),
  trunk: new THREE.MeshStandardMaterial({ color: '#72513a' }),
  white: new THREE.MeshStandardMaterial({ color: '#e7e2d6', roughness: 0.8 })
};

const floor = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), mats.ground);
floor.rotation.x = -Math.PI / 2; floor.position.y = -0.13; floor.receiveShadow = true; scene.add(floor);

function box(parent, w, h, d, material, x, y, z, opts={}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), material);
  mesh.position.set(x,y,z); mesh.castShadow = opts.castShadow !== false; mesh.receiveShadow = true;
  parent.add(mesh); return mesh;
}
function cylinder(parent, r1, r2, h, material, x,y,z, segments=12) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,segments), material);
  mesh.position.set(x,y,z); mesh.castShadow=true; mesh.receiveShadow=true; parent.add(mesh); return mesh;
}
function labelSprite(text, color='#e8c98d') {
  const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='rgba(8,18,24,.88)'; ctx.beginPath(); if (typeof ctx.roundRect === 'function') ctx.roundRect(5,5,502,118,18); else ctx.rect(5,5,502,118); ctx.fill();
  ctx.strokeStyle='rgba(213,166,93,.75)'; ctx.lineWidth=3; ctx.stroke();
  ctx.font='600 34px Arial'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle=color;
  ctx.fillText(text.toUpperCase(),256,66,470);
  const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
  sprite.scale.set(6.2,1.55,1); return sprite;
}

const institutions = [
 {id:'president',name:'Palais présidentiel',short:'PRÉSIDENCE',type:'GOUVERNANCE',icon:'♜',desc:'Le sommet de l’autorité. Le Président fixe la vision, arbitre les décisions réservées et supervise l’ensemble de l’organisation.',position:[0,0,-13],size:[9,9,8],color:'#b58a50',floors:'3 NIVEAUX',offices:[['Salle du Conseil','Décisions stratégiques et arbitrages'],['Bureau du Président','Vision, validations et directives'],['Secrétariat général','Dossiers réservés et correspondance']]},
 {id:'staff',name:'Quartier de l’État-major',short:'ÉTAT-MAJOR',type:'COMMANDement',icon:'✣',desc:'Le centre de constitution des forces. Il prépare les agents, forme les équipes et les déploie après validation.',position:[-14,0,0],size:[8,7,7],color:'#668b83',floors:'2 NIVEAUX',offices:[['Commandement','Coordination des responsables'],['Recrutement des forces','Demandes, profils et affectations'],['Préparation des équipes','Capacités, disponibilité et équipement']]},
 {id:'prime',name:'Premier ministère',short:'PRIMATURE',type:'COORDINATION',icon:'▥',desc:'Le Premier ministre coordonne l’exécution quotidienne et transforme les orientations validées en plans d’action.',position:[14,0,0],size:[8,7,7],color:'#66849a',floors:'2 NIVEAUX',offices:[['Cabinet du Premier ministre','Priorités et coordination'],['Planification','Feuilles de route et arbitrages opérationnels'],['Suivi des responsables','Avancement et comptes rendus']]},
 {id:'recruit',name:'Centre de recrutement',short:'RECRUTEMENT',type:'RESSOURCES HUMAINES',icon:'✥',desc:'Le point d’entrée des nouveaux renforts : besoins, sélection, préparation et affectation des agents.',position:[-22,0,14],size:[7,6,7],color:'#7d9275',floors:'2 NIVEAUX',offices:[['Bureau des besoins','Demandes de renfort'],['Sélection','Évaluation des profils'],['Affectations','Constitution des équipes']]},
 {id:'finance',name:'Centre financier',short:'FINANCES',type:'GESTION FINANCIÈRE',icon:'◈',desc:'Le centre de contrôle des ressources, des budgets et du portefeuille central. Les dépenses restent soumises aux autorisations.',position:[22,0,14],size:[7,7,7],color:'#b18a55',floors:'2 NIVEAUX',offices:[['Trésorerie centrale','Soldes et mouvements'],['Demandes de fonds','Soumissions et validations'],['Contrôle financier','Budgets, justificatifs et audit']]},
 {id:'tech',name:'Cité technologique',short:'TECHNOLOGIE',type:'INNOVATION & SYSTÈMES',icon:'⌘',desc:'Le pôle numérique : développement, infrastructure, intelligence artificielle, automatisation et sécurité.',position:[-22,0,-17],size:[8,10,8],color:'#5b8d9a',floors:'4 NIVEAUX',offices:[['Laboratoire IA','Agents et capacités intelligentes'],['Développement','Applications et plateformes'],['Infrastructure & sécurité','Systèmes, accès et supervision']]},
 {id:'ops',name:'Centre des opérations',short:'OPÉRATIONS',type:'EXÉCUTION',icon:'⌁',desc:'Le poste de pilotage des missions, des équipes en activité, des incidents et des résultats.',position:[22,0,-17],size:[8,8,8],color:'#a16e5e',floors:'3 NIVEAUX',offices:[['Salle de contrôle','Vue d’ensemble des missions'],['Coordination des missions','Attribution et suivi des tâches'],['Incidents & qualité','Alertes, contrôles et rapports']]},
 {id:'archive',name:'Archives centrales',short:'ARCHIVES',type:'MÉMOIRE INSTITUTIONNELLE',icon:'▤',desc:'La mémoire de l’organisation : documents, rapports, décisions, procédures et historique des événements.',position:[0,0,22],size:[9,6,7],color:'#8b7e9a',floors:'2 NIVEAUX',offices:[['Registre des décisions','Décisions et validations'],['Bibliothèque','Documents et procédures'],['Rapports','Historique et comptes rendus']]}
];

const city = new THREE.Group(); scene.add(city);
const selectable=[];
function createBuilding(data) {
 const g=new THREE.Group(); g.position.set(...data.position); g.userData.institution=data;
 const [w,h,d]=data.size;
 const baseMat=new THREE.MeshStandardMaterial({color:data.color,roughness:.62,metalness:.16});
 box(g,w+.8,.45,d+.8,mats.pavement,0,.22,0);
 box(g,w,h,d,baseMat,0,h/2+.42,0);
 // architectural side fins and central glass facade
 for(let x=-w/2+.55;x<w/2-.2;x+=1.05) {
   box(g,.075,h-.8,.08,mats.gold,x,h/2+.42,d/2+.045,{castShadow:false});
 }
 box(g,w*.62,h*.42,.07,mats.glass,0,h*.64+.42,d/2+.06,{castShadow:false});
 box(g,w+.45,.3,d+.45,mats.dark,0,h+.58,0);
 box(g,w*.7,.22,d*.7,mats.gold,0,h+.83,0);
 // entrance canopy and stairs
 box(g,w*.42,.18,1.6,mats.gold,0,1.55,d/2+.85);
 for(let i=0;i<3;i++) box(g,w*.46,.18,.42,mats.pavement,0,.32+i*.2,d/2+1.1+i*.38);
 // windows on the two long facades
 for(const side of [-1,1]) for(let y=1.5;y<h-.1;y+=1.35) {
   box(g,w*.72,.55,.045,mats.glass,0,y+.42,side*(d/2+.04),{castShadow:false});
 }
 // tower / roof marker
 if(data.id==='president') {
   box(g,2.4,2.3,2.4,mats.white,0,h+1.8,0);
   cylinder(g,.12,.12,2,mats.gold,0,h+4,0,10);
   const flag=new THREE.Mesh(new THREE.PlaneGeometry(1.4,.75),new THREE.MeshStandardMaterial({color:'#d5a65d',side:THREE.DoubleSide}));
   flag.position.set(.7,h+4.25,0); g.add(flag);
 } else if(data.id==='tech') {
   box(g,2.5,1.4,2.5,mats.dark,0,h+1.2,0);
   const glow=new THREE.PointLight('#69b6c2',8,12); glow.position.set(0,h+2.4,0); g.add(glow);
 } else {
   const antenna=cylinder(g,.045,.07,1.3,mats.gold,0,h+1.35,0,8);
   antenna.material=mats.gold;
 }
 const sign=labelSprite(data.short); sign.position.set(0,h+2.4,0); g.add(sign);
 g.traverse(o=>{if(o.isMesh){o.userData.institution=data; if(o.material===mats.glass)o.material=o.material.clone();}});
 city.add(g); selectable.push(g);
 return g;
}

institutions.forEach(createBuilding);

// A real 3D interior prototype: entering an institution switches from the city
// to a furnished headquarters floor with one physical office room per department.
const interiorGroup = new THREE.Group();
interiorGroup.visible = false;
scene.add(interiorGroup);
function buildInterior(data) {
  interiorGroup.clear();
  const floorMat = new THREE.MeshStandardMaterial({color:'#263b40',roughness:.88});
  const wallMat = new THREE.MeshStandardMaterial({color:'#d5d0c2',roughness:.92});
  const trimMat = new THREE.MeshStandardMaterial({color:'#b58b55',metalness:.25,roughness:.45});
  const woodMat = new THREE.MeshStandardMaterial({color:'#654a35',roughness:.68});
  const screenMat = new THREE.MeshStandardMaterial({color:'#19333b',emissive:'#173d46',emissiveIntensity:.65,roughness:.25});
  box(interiorGroup,32,.35,24,floorMat,0,-.2,0);
  // Perimeter walls, kept low enough to make the interior readable from above.
  box(interiorGroup,32,5,.35,wallMat,0,2.3,-12);
  box(interiorGroup,32,5,.35,wallMat,0,2.3,12);
  box(interiorGroup,.35,5,24,wallMat,-16,2.3,0);
  box(interiorGroup,.35,5,24,wallMat,16,2.3,0);
  box(interiorGroup,32,.22,.28,trimMat,0,4.85,-11.78);
  // Reception and a central corridor.
  box(interiorGroup,5,1.05,1.4,woodMat,0,.55,8.5);
  box(interiorGroup,4.2,.08,1.1,trimMat,0,1.12,8.5);
  const receptionLabel=labelSprite('ACCUEIL'); receptionLabel.scale.set(3.4,.85,1); receptionLabel.position.set(0,3.2,8.3); interiorGroup.add(receptionLabel);
  const count=Math.min(data.offices.length,4);
  const roomWidth=28/count;
  data.offices.forEach(([name,description],i)=>{
    const x=-14+roomWidth*(i+.5);
    const z=-5.2;
    const w=roomWidth-0.55;
    // Three-sided office enclosure, with a visible opening toward the corridor.
    box(interiorGroup,.16,3.25,8.1,wallMat,x-w/2,1.55,z);
    box(interiorGroup,.16,3.25,8.1,wallMat,x+w/2,1.55,z);
    box(interiorGroup,w,3.25,.16,wallMat,x,1.55,z-4);
    box(interiorGroup,w,.12,.12,trimMat,x,3.2,z-4);
    // Desk, work surface, monitor and visitor seating.
    box(interiorGroup,2.8,.18,1.35,woodMat,x,1.05,z-1.15);
    box(interiorGroup,.12,.9,.12,trimMat,x-1.18,.55,z-1.15);
    box(interiorGroup,.12,.9,.12,trimMat,x+1.18,.55,z-1.15);
    box(interiorGroup,1.05,.72,.09,screenMat,x,1.52,z-1.58);
    box(interiorGroup,1.5,.14,1.35,woodMat,x,1.0,z+1.5);
    for(const dx of [-.85,.85]){
      cylinder(interiorGroup,.24,.24,.12,mats.dark,x+dx,.5,z+1.5,12);
      box(interiorGroup,.08,.9,.08,trimMat,x+dx,.48,z+1.5);
    }
    const roomSign=labelSprite(name,'#f0d29a');
    roomSign.scale.set(Math.min(5.6,w-.3),1.05,1);
    roomSign.position.set(x,3.45,z-3.72);
    interiorGroup.add(roomSign);
    const ceilingLight=new THREE.PointLight('#f2d7a7',5,9,2);
    ceilingLight.position.set(x,3.9,z); interiorGroup.add(ceilingLight);
  });
  // Large command table in the center of the floor.
  box(interiorGroup,5.8,.22,2.2,woodMat,0,.95,3.1);
  for(const x of [-2.2,2.2]) for(const z of [2.5,3.7]){
    cylinder(interiorGroup,.22,.22,.12,mats.dark,x,.48,z,12);
    box(interiorGroup,.08,.8,.08,trimMat,x,.45,z);
  }
  const meetingLabel=labelSprite('SALLE DE COORDINATION'); meetingLabel.scale.set(6.2,1.2,1); meetingLabel.position.set(0,3.8,3.1); interiorGroup.add(meetingLabel);
}

// Roads, sidewalks and plaza.
function road(x,z,w,d) { box(city,w,.08,d,mats.road,x,-.02,z,{castShadow:false}); }
road(0,0,7,100); road(0,0,100,7);
road(-18,0,4,82); road(18,0,4,82); road(0,-16,82,4); road(0,17,82,4);
const plaza=new THREE.Mesh(new THREE.CylinderGeometry(8.2,8.2,.18,64),mats.pavement);
plaza.position.set(0,.02,0); plaza.receiveShadow=true; city.add(plaza);
const ring=new THREE.Mesh(new THREE.TorusGeometry(6.3,.12,8,80),mats.gold); ring.rotation.x=Math.PI/2; ring.position.y=.16; city.add(ring);
const monument=new THREE.Group(); monument.position.set(0,.18,0); city.add(monument);
cylinder(monument,1.6,2.1,.5,mats.dark,0,.25,0,32);
cylinder(monument,.9,1.2,1.7,mats.gold,0,1.2,0,12);
const orb=new THREE.Mesh(new THREE.SphereGeometry(.62,24,24),new THREE.MeshStandardMaterial({color:'#e0bc78',metalness:.7,roughness:.22,emissive:'#69451c',emissiveIntensity:.35}));
orb.position.y=2.45; monument.add(orb);

// Roads markings and pedestrian paths
const lineMat=new THREE.MeshBasicMaterial({color:'#c6a46d',transparent:true,opacity:.55});
for(let n=-40;n<=40;n+=4){const dash=new THREE.Mesh(new THREE.BoxGeometry(.12,.015,1.6),lineMat);dash.position.set(0,.04,n);city.add(dash); const dash2=dash.clone();dash2.position.set(n,.04,0);dash2.rotation.y=Math.PI/2;city.add(dash2);}

// Green spaces and trees, generated in fixed landscaped plots.
function tree(x,z,s=1) {
 const t=new THREE.Group(); t.position.set(x,0,z); t.scale.setScalar(s);
 cylinder(t,.18,.28,1.4,mats.trunk,0,.7,0,8);
 const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(.85,1),mats.green); crown.position.y=1.75; crown.castShadow=true; t.add(crown);
 const crown2=new THREE.Mesh(new THREE.IcosahedronGeometry(.56,1),new THREE.MeshStandardMaterial({color:'#52735c',roughness:1})); crown2.position.set(.25,2.15,.05);t.add(crown2);
 city.add(t);
}
for(const [x,z] of [[-9,-9],[-11,-11],[9,-9],[11,-11],[-9,9],[-11,11],[9,9],[11,11],[-31,0],[31,0],[0,-31],[0,31],[-30,27],[30,27],[-30,-28],[30,-28],[-7,30],[7,30]]) tree(x,z,.8+((Math.abs(x+z)%3)*.1));

// Small street lamps.
for(const [x,z] of [[-6,-6],[6,-6],[-6,6],[6,6],[-18,9],[18,9],[-18,-9],[18,-9]]) {
 cylinder(city,.07,.1,2.5,mats.dark,x,1.25,z,8);
 const lamp=new THREE.Mesh(new THREE.SphereGeometry(.16,12,12),new THREE.MeshBasicMaterial({color:'#f3d7a0'}));lamp.position.set(x,2.55,z);city.add(lamp);
 const light=new THREE.PointLight('#e7c58e',2.4,5);light.position.copy(lamp.position);city.add(light);
}

let target=new THREE.Vector3(0,2,0), radius=64, azimuth=.72, polar=1.05;
const minRadius=22,maxRadius=92;
function updateCamera(){
 polar=Math.max(.28,Math.min(1.38,polar));
 const x=target.x+radius*Math.sin(polar)*Math.sin(azimuth);
 const y=target.y+radius*Math.cos(polar);
 const z=target.z+radius*Math.sin(polar)*Math.cos(azimuth);
 camera.position.set(x,y,z); camera.lookAt(target);
}
updateCamera();

let dragging=false, moved=false, lastX=0,lastY=0;
renderer.domElement.addEventListener('pointerdown',e=>{dragging=true;moved=false;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);});
renderer.domElement.addEventListener('pointermove',e=>{
 if(!dragging)return;
 const dx=e.clientX-lastX,dy=e.clientY-lastY;
 if(Math.abs(dx)+Math.abs(dy)>3)moved=true;
 azimuth-=dx*.006;polar+=dy*.004;lastX=e.clientX;lastY=e.clientY;updateCamera();
});
renderer.domElement.addEventListener('pointerup',e=>{dragging=false;if(!moved)pick(e);});
renderer.domElement.addEventListener('pointercancel',()=>dragging=false);
renderer.domElement.addEventListener('wheel',e=>{radius=Math.max(minRadius,Math.min(maxRadius,radius+e.deltaY*.055));updateCamera();},{passive:true});

const raycaster=new THREE.Raycaster(), pointer=new THREE.Vector2();
let selected=null, hovered=null;
const highlightMat=new THREE.MeshBasicMaterial({color:'#e8c27d',wireframe:true,transparent:true,opacity:.55});
let outline=null;
function selectInstitution(data){
 selected=data;
 document.querySelector('#building-icon').textContent=data.icon;
 document.querySelector('#building-title').textContent=data.name;
 document.querySelector('#building-description').textContent=data.desc;
 document.querySelector('#building-category').textContent=data.type.toUpperCase();
 document.querySelector('#building-floor').textContent=data.floors;
 document.querySelector('#enter-button').disabled=false;
 document.querySelector('#current-zone').textContent=data.short;
 document.querySelectorAll('.rail-button').forEach(b=>b.classList.toggle('active',b.dataset.view===data.id || (b.dataset.view==='city'&&!data)));
 if(outline){scene.remove(outline);outline.geometry.dispose();outline=null;}
 const obj=selectable.find(g=>g.userData.institution.id===data.id);
 if(obj){const [w,h,d]=data.size;outline=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w+.35,h+.35,d+.35)),new THREE.LineBasicMaterial({color:'#e5bb72',transparent:true,opacity:.85}));outline.position.copy(obj.position);outline.position.y+=h/2+.42;scene.add(outline);}
}
function pick(e){
 const rect=renderer.domElement.getBoundingClientRect();
 pointer.x=((e.clientX-rect.left)/rect.width)*2-1;
 pointer.y=-((e.clientY-rect.top)/rect.height)*2+1;
 raycaster.setFromCamera(pointer,camera);
 const hits=raycaster.intersectObjects(selectable,true);
 if(hits.length){let obj=hits[0].object;while(obj&&!obj.userData.institution)obj=obj.parent;if(obj?.userData.institution)selectInstitution(obj.userData.institution);}
}
function openOffice(){
 if(!selected)return;
 buildInterior(selected);
 city.visible=false;
 interiorGroup.visible=true;
 document.body.classList.add('interior-mode');
 document.querySelector('#current-zone').textContent='INTÉRIEUR · '+selected.short;
 target.set(0,1.5,0);radius=27;azimuth=.12;polar=.88;updateCamera();
}
function exitInterior(){
 interiorGroup.visible=false;
 city.visible=true;
 document.body.classList.remove('interior-mode');
 document.querySelector('#current-zone').textContent=selected?.short || 'ESPLANADE';
 target.set(0,2,0);radius=64;azimuth=.72;polar=1.05;updateCamera();
}
document.querySelector('#enter-button').addEventListener('click',openOffice);
document.querySelector('#exit-interior').addEventListener('click',exitInterior);
document.querySelector('#close-office').addEventListener('click',()=>{const o=document.querySelector('#office-overlay');o.classList.remove('visible');o.setAttribute('aria-hidden','true');});
document.querySelector('#office-overlay').addEventListener('click',e=>{if(e.target.id==='office-overlay')document.querySelector('#close-office').click();});
document.querySelector('#reset-view').addEventListener('click',()=>{target.set(0,interiorGroup.visible?1.5:2,0);radius=interiorGroup.visible?27:64;azimuth=interiorGroup.visible?.12:.72;polar=interiorGroup.visible?.88:1.05;updateCamera();});
document.querySelectorAll('.rail-button').forEach(button=>button.addEventListener('click',()=>{
 const id=button.dataset.view;
 if(id==='city'){target.set(0,2,0);radius=64;azimuth=.72;polar=1.05;updateCamera();return;}
 const data=institutions.find(i=>i.id===id);if(!data)return;
 selectInstitution(data);target.set(data.position[0],3,data.position[2]);radius=25;polar=.95;updateCamera();
}));
document.querySelector('#help-button').addEventListener('click',()=>document.querySelector('#help-overlay').classList.add('visible'));
document.querySelector('#close-help').addEventListener('click',()=>document.querySelector('#help-overlay').classList.remove('visible'));
document.querySelector('#help-overlay').addEventListener('click',e=>{if(e.target.id==='help-overlay')e.currentTarget.classList.remove('visible');});
let toastTimer;
function showToast(message){const el=document.querySelector('#toast');el.textContent=message;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),2600);}
document.querySelectorAll('.office-tile').forEach(()=>{});
window.addEventListener('resize',resize);
function resize(){const w=sceneHost.clientWidth,h=sceneHost.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);}
resize();
const clock=new THREE.Clock();
function animate(){
 requestAnimationFrame(animate);
 const t=clock.getElapsedTime();
 orb.position.y=2.45+Math.sin(t*.7)*.08;
 renderer.render(scene,camera);
}
animate();


// Financial command centre. Values are intentionally not fabricated: live
// figures will appear only after the wallet, AI usage and revenue sources are wired.
const dashboard = document.querySelector('#command-dashboard');
const dashboardTitle = document.querySelector('#dashboard-title');
const dashboardSubtitle = document.querySelector('#dashboard-subtitle');
const dashboardKpis = document.querySelector('#dashboard-kpis');
const dashboardContent = document.querySelector('#dashboard-content');
const dashboardNote = document.querySelector('#dashboard-note');
const dashboardCopy = {
 budget:{title:'Budget central',subtitle:'Trésorerie, enveloppes et dépenses autorisées.',kpis:[['Budget total','—','En attente des données'],['Disponible','—','Solde consolidé'],['Engagé','—','Dépenses approuvées'],['Dépensé','—','Transactions exécutées']],heading:'Répartition budgétaire',body:'Les budgets seront ventilés par institution, mission et devise. Chaque sortie sera reliée à une demande, une validation et une transaction traçable.',items:[['Trésorerie centrale','Soldes EUR · USD · XOF'],['Demandes de financement','Soumises, approuvées ou rejetées'],['Dépenses des équipes','Montants et justificatifs']]},
 ai:{title:'Coût de l’intelligence artificielle',subtitle:'Mesure de la consommation IA par agent, modèle et mission.',kpis:[['Coût aujourd’hui','—','Consommation du jour'],['Coût ce mois','—','Cumul mensuel'],['Tokens utilisés','—','Entrées + sorties'],['Coût par mission','—','Moyenne calculée']],heading:'Contrôle de la consommation',body:'Chaque appel IA devra enregistrer le modèle, les tokens entrants et sortants, le coût estimé, l’agent et la mission. Des plafonds et alertes pourront ensuite limiter les dépenses.',items:[['Par agent','Identifier les agents les plus coûteux'],['Par modèle','Comparer les modèles utilisés'],['Par mission','Mesurer le coût réel de chaque opération']]},
 profits:{title:'Revenus & profits générés',subtitle:'Vision des revenus encaissés et de la rentabilité réelle.',kpis:[['Revenus générés','—','Sommes effectivement encaissées'],['Dépenses','—','Coûts opérationnels + IA'],['Bénéfice net','—','Revenus moins dépenses'],['Marge nette','—','Calculée sur les revenus']],heading:'Performance économique',body:'Les revenus seront comptabilisés uniquement lorsqu’ils sont confirmés. Le bénéfice net déduira les coûts opérationnels, les coûts IA et les autres charges enregistrées.',items:[['Sources de revenus','Clients, produits et missions'],['Coûts opérationnels','Personnel, outils et services'],['Rentabilité par mission','Revenu, coût total et marge']]}
};
// Indicative reference from PWIC: ECB USD/EUR rate converted at BCEAO's fixed EUR/XOF parity.
const USD_XOF_REFERENCE_RATE=612.6431;
const USD_XOF_RATE_DATE='21/12/2026';
function financeMoney(value,currency='USD'){
 const amount=Number(value||0);
 return new Intl.NumberFormat('fr-FR',{style:'currency',currency,maximumFractionDigits:currency==='XOF'?0:2}).format(Number.isFinite(amount)?amount:0);
}
function financeRow(container,label,value,detail='',xofAmount=null){
 const row=document.createElement('div');row.className='dashboard-row';
 const copy=document.createElement('div');const strong=document.createElement('strong');strong.textContent=label;const small=document.createElement('small');small.textContent=detail;
 if(xofAmount!==null)small.textContent+=(small.textContent?' · ':'')+'≈ '+financeMoney(xofAmount,'XOF')+' estimés';copy.append(strong,small);const amount=document.createElement('strong');amount.textContent=value;row.append(copy,amount);container.append(row);
}
async function renderDashboard(tab='budget'){
  if(tab==='decisions' || tab==='wallet'){
    dashboardKpis.replaceChildren();
    dashboardContent.replaceChildren();
    dashboardTitle.textContent=tab==='decisions'?'Décisions en attente':'Portefeuille central';
    dashboardSubtitle.textContent=tab==='decisions'
      ?'Propositions à examiner dans le cadre des délégations en vigueur.'
      :'Soldes, demandes et transactions enregistrés par le serveur.';
    dashboardNote.textContent='LECTURE SEULE · Toute action reste soumise aux permissions du serveur.';
    document.querySelectorAll('.dashboard-tab').forEach(button=>button.classList.toggle('active',button.dataset.tab===tab));
    document.querySelectorAll('.top-action').forEach(button=>button.classList.toggle('active',button.dataset.panel===tab));

    const panel=document.createElement('section');
    panel.className='dashboard-panel';
    const loading=document.createElement('p');
    loading.textContent='Chargement des données…';
    panel.append(loading);
    dashboardContent.append(panel);

    try{
      const response=await apiRequest(tab==='decisions'?'/api/decisions':'/api/wallet');
      panel.replaceChildren();
      const addRow=(title,detail,amount='')=>{
        const row=document.createElement('div');
        row.className='dashboard-row';
        const copy=document.createElement('div');
        const heading=document.createElement('strong');
        heading.textContent=title;
        const description=document.createElement('small');
        description.textContent=detail||'—';
        copy.append(heading,description);
        row.append(copy);
        if(amount){
          const value=document.createElement('strong');
          value.textContent=amount;
          row.append(value);
        }
        panel.append(row);
      };

      if(tab==='decisions'){
        const decisions=Array.isArray(response.decisions)?response.decisions:[];
        const heading=document.createElement('h3');
        heading.textContent='Propositions à examiner';
        panel.append(heading);
        if(!decisions.length){
          const empty=document.createElement('p');
          empty.textContent='Aucune décision en attente.';
          panel.append(empty);
        }
        for(const decision of decisions){
          const created=decision.created_at?new Date(decision.created_at).toLocaleString('fr-FR'):'Date non précisée';
          const detail=[decision.decision_type||'Décision',created,decision.description||''].filter(Boolean).join(' · ');
          addRow(decision.title||'Proposition sans titre',detail,'EN ATTENTE');
        }
      }else{
        const wallet=response.wallet||{};
        const balances=Array.isArray(wallet.balances)?wallet.balances:[];
        const requests=Array.isArray(wallet.requests)?wallet.requests:[];
        const transactions=Array.isArray(wallet.transactions)?wallet.transactions:[];

        const balanceHeading=document.createElement('h3');
        balanceHeading.textContent='Soldes par devise';
        panel.append(balanceHeading);
        if(!balances.length){
          const empty=document.createElement('p');
          empty.textContent='Aucun solde de portefeuille disponible.';
          panel.append(empty);
        }
        for(const item of balances){
          addRow(item.label||'Compte '+item.currency,item.status||'Statut non précisé',financeMoney(item.balance,item.currency));
        }

        const requestHeading=document.createElement('h3');
        requestHeading.textContent='Demandes récentes';
        requestHeading.style.marginTop='24px';
        panel.append(requestHeading);
        if(!requests.length){
          const empty=document.createElement('p');
          empty.textContent='Aucune demande enregistrée.';
          panel.append(empty);
        }
        for(const item of requests.slice(0,8)){
          const created=item.created_at?new Date(item.created_at).toLocaleString('fr-FR'):'Date non précisée';
          addRow(item.reason||item.request_type||'Demande',[item.status||'Statut inconnu',created].join(' · '),financeMoney(item.amount,item.currency||'USD'));
        }

        const transactionHeading=document.createElement('h3');
        transactionHeading.textContent='Transactions récentes';
        transactionHeading.style.marginTop='24px';
        panel.append(transactionHeading);
        if(!transactions.length){
          const empty=document.createElement('p');
          empty.textContent='Aucune transaction enregistrée.';
          panel.append(empty);
        }
        for(const item of transactions.slice(0,8)){
          const occurred=item.occurred_at?new Date(item.occurred_at).toLocaleString('fr-FR'):'Date non précisée';
          const detail=[item.direction||'',item.status||'',occurred].filter(Boolean).join(' · ');
          addRow(item.description||item.transaction_type||'Transaction',detail,financeMoney(item.amount,item.currency||'USD'));
        }
      }
      dashboardNote.textContent='DONNÉES RÉELLES · Lecture seule · '+new Date().toLocaleString('fr-FR');
    }catch(error){
      panel.replaceChildren();
      const heading=document.createElement('h3');
      heading.textContent='Données indisponibles ou accès refusé';
      const message=document.createElement('p');
      message.textContent=error.message||'Impossible de charger ce module.';
      const retry=document.createElement('button');
      retry.className='primary-button';
      retry.textContent='RÉESSAYER';
      retry.addEventListener('click',()=>renderDashboard(tab));
      panel.append(heading,message,retry);
      dashboardNote.textContent='AUCUNE DONNÉE FICTIVE · Vérifiez votre rôle et les autorisations.';
    }
    return;
  }
 if(tab==='ai-admin'){
  if(currentIdentity?.role!=='president'){dashboardContent.replaceChildren();dashboardContent.textContent='Accès réservé au Président.';return;}
  dashboardTitle.textContent='Gouvernance des dépenses IA';
  dashboardSubtitle.textContent='Contrôle présidentiel des plafonds, des modèles et des identités d’agents.';
  dashboardKpis.replaceChildren();
  if(dashboardNote) dashboardNote.textContent='CONFIGURATION EN DIRECT · Les modifications sont journalisées et appliquées par le serveur.';
  renderAiAdminDashboard({apiRequest,identity:currentIdentity,container:dashboardContent,kpis:dashboardKpis});
  document.querySelectorAll('.dashboard-tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
  document.querySelectorAll('.top-action').forEach(b=>b.classList.toggle('active',b.dataset.panel===tab));
  return;
 }
 const d=dashboardCopy[tab]; if(!d)return;
 dashboardTitle.textContent=d.title; dashboardSubtitle.textContent=d.subtitle;
 dashboardKpis.replaceChildren();dashboardContent.replaceChildren();
 if(dashboardNote) dashboardNote.textContent='CHARGEMENT DES DONNÉES FINANCIÈRES…';
 document.querySelectorAll('.dashboard-tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
 document.querySelectorAll('.top-action').forEach(b=>b.classList.toggle('active',b.dataset.panel===tab));
 try{
  const response=await apiRequest('/api/finance/overview');
  const finance=response.finance||{};
  const usd=(rows)=>Array.isArray(rows)?rows.find(row=>row.currency==='USD')||null:null;
  const walletUsd=usd(finance.wallet),aiUsd=usd(finance.ai?.totals),revenueUsd=usd(finance.revenue?.totals),expensesUsd=usd(finance.operatingExpenses),profitUsd=usd(finance.netProfit);
  const aiCost=Number(aiUsd?.month_cost||0);
  const operatingCost=Number(expensesUsd?.expenses||0);
  const revenue=Number(revenueUsd?.received||0);
  const net=Number(profitUsd?.net_profit||0);
  let kpis=[];
  if(tab==='budget') kpis=[['Solde disponible USD',financeMoney(walletUsd?.balance||0),'Trésorerie comptabilisée · ≈ '+financeMoney(Number(walletUsd?.balance||0)*USD_XOF_REFERENCE_RATE,'XOF')+' estimés'],['Coûts IA du mois',financeMoney(aiCost),'Consommation enregistrée · ≈ '+financeMoney(aiCost*USD_XOF_REFERENCE_RATE,'XOF')+' estimés'],['Devises suivies',String((finance.wallet||[]).length),'Soldes affichés séparément'],['Statut','EN DIRECT','Données du serveur']];
  if(tab==='ai') kpis=[['Coût IA aujourd’hui',financeMoney(aiUsd?.today_cost||0),'USD · ≈ '+financeMoney(Number(aiUsd?.today_cost||0)*USD_XOF_REFERENCE_RATE,'XOF')+' estimés'],['Coût IA ce mois',financeMoney(aiCost),'USD · ≈ '+financeMoney(aiCost*USD_XOF_REFERENCE_RATE,'XOF')+' estimés'],['Tokens utilisés',new Intl.NumberFormat('fr-FR').format(Number(aiUsd?.input_tokens||0)+Number(aiUsd?.output_tokens||0)),'Entrées + sorties · USD'],['Coût total enregistré',financeMoney(aiUsd?.total_cost||0),'USD · ≈ '+financeMoney(Number(aiUsd?.total_cost||0)*USD_XOF_REFERENCE_RATE,'XOF')+' estimés']];
  if(tab==='profits') kpis=[['Revenus encaissés',financeMoney(revenue),'USD · ≈ '+financeMoney(revenue*USD_XOF_REFERENCE_RATE,'XOF')+' estimés · confirmés uniquement'],['Dépenses opérationnelles',financeMoney(operatingCost),'USD · ≈ '+financeMoney(operatingCost*USD_XOF_REFERENCE_RATE,'XOF')+' estimés · hors coûts IA'],['Coûts IA',financeMoney(aiCost),'USD · ≈ '+financeMoney(aiCost*USD_XOF_REFERENCE_RATE,'XOF')+' estimés · enregistrés'],['Résultat net',financeMoney(net),'USD · ≈ '+financeMoney(net*USD_XOF_REFERENCE_RATE,'XOF')+' estimés · calculé par le serveur']];
  for(const [label,value,detail] of kpis){const card=document.createElement('article');card.className='kpi-card';const l=document.createElement('span');l.textContent=label;const v=document.createElement('strong');v.textContent=value;const small=document.createElement('small');small.textContent=detail;card.append(l,v,small);dashboardKpis.append(card);}
  const panel=document.createElement('section');panel.className='dashboard-panel';
  const eyebrow=document.createElement('div');eyebrow.className='eyebrow';eyebrow.textContent='DONNÉES COMPTABLES';panel.append(eyebrow);
  const heading=document.createElement('h3');heading.textContent=tab==='budget'?'Trésorerie par devise':tab==='ai'?'Consommation IA enregistrée':'Résultat par devise';panel.append(heading);
  const list=document.createElement('div');list.className='dashboard-list';
  if(tab==='budget'){
   for(const row of finance.wallet||[])financeRow(list,'Solde '+row.currency,financeMoney(row.balance,row.currency),row.label||'Compte de trésorerie',row.currency==='USD'?Number(row.balance||0)*USD_XOF_REFERENCE_RATE:null);
  }else if(tab==='ai'){
   for(const row of finance.ai?.totals||[])financeRow(list,'Coût IA · '+row.currency,financeMoney(row.total_cost,row.currency),new Intl.NumberFormat('fr-FR').format(Number(row.input_tokens||0)+Number(row.output_tokens||0))+' tokens',row.currency==='USD'?Number(row.total_cost||0)*USD_XOF_REFERENCE_RATE:null);
   for(const row of finance.ai?.byModel||[])financeRow(list,(row.provider||'Fournisseur')+' · '+row.model,financeMoney(row.cost,row.currency),row.currency+' · '+new Intl.NumberFormat('fr-FR').format(Number(row.tokens||0))+' tokens');
  }else{
   const currencies=new Set([...(finance.netProfit||[]).map(x=>x.currency),...(finance.revenue?.totals||[]).map(x=>x.currency)]);
   for(const currency of currencies){const p=(finance.netProfit||[]).find(x=>x.currency===currency);const r=(finance.revenue?.totals||[]).find(x=>x.currency===currency);financeRow(list,'Résultat net · '+currency,financeMoney(p?.net_profit||0,currency),'Revenus encaissés : '+financeMoney(r?.received||0,currency),currency==='USD'?Number(p?.net_profit||0)*USD_XOF_REFERENCE_RATE:null);}
  }
  if(!list.children.length){const empty=document.createElement('p');empty.textContent='Aucune donnée financière enregistrée pour le moment.';list.append(empty);}
  panel.append(list);dashboardContent.append(panel);
  const note=document.createElement('p');note.className='dashboard-note';note.textContent='Les montants comptables restent séparés par devise. L’équivalent FCFA est une estimation indicative au taux USD/XOF de 612,6431 du '+USD_XOF_RATE_DATE+' (source : PWIC, référence BCE/ECB convertie via la parité fixe BCEAO) ; il ne modifie jamais les soldes comptables.';dashboardContent.append(note);
  if(dashboardNote)dashboardNote.textContent='DONNÉES RÉELLES · Dernière lecture : '+new Date().toLocaleString('fr-FR');
 }catch(error){
  const panel=document.createElement('section');panel.className='dashboard-panel';
  const title=document.createElement('h3');title.textContent='Données indisponibles';const message=document.createElement('p');message.textContent=error.message||'Impossible de charger les données financières.';
  const retry=document.createElement('button');retry.className='primary-button';retry.textContent='RÉESSAYER';retry.addEventListener('click',()=>renderDashboard(tab));
  panel.append(title,message,retry);dashboardContent.append(panel);
  if(dashboardNote)dashboardNote.textContent='CONNEXION API REQUISE · Aucun chiffre fictif n’est affiché.';
 }
}
function openDashboard(tab){city.visible=false;interiorGroup.visible=false;dashboard.classList.add('visible');dashboard.setAttribute('aria-hidden','false');document.body.classList.add('dashboard-mode');renderDashboard(tab);}
function closeDashboard(){dashboard.classList.remove('visible');dashboard.setAttribute('aria-hidden','true');document.body.classList.remove('dashboard-mode');city.visible=true;interiorGroup.visible=false;}
document.querySelectorAll('.top-action').forEach(b=>b.addEventListener('click',()=>b.dataset.panel==='city'?closeDashboard():openDashboard(b.dataset.panel)));
document.querySelectorAll('.dashboard-tab').forEach(b=>b.addEventListener('click',()=>renderDashboard(b.dataset.tab)));
document.querySelector('#dashboard-close').addEventListener('click',closeDashboard);


/* Secure identity gate and presidential account administration. */
const authGate = document.querySelector('#auth-gate');
const authForm = document.querySelector('#auth-form');
const authMessage = document.querySelector('#auth-message');
const authEmail = document.querySelector('#auth-email');
const authPassword = document.querySelector('#auth-password');
const authName = document.querySelector('#auth-name');
const authNameField = document.querySelector('#auth-name-field');
const authNameLabel = document.querySelector('#auth-name-label');
const authModeToggle = document.querySelector('#auth-mode-toggle');
const forgotPasswordButton = document.querySelector('#forgot-password');
let authMode = 'signin';
const accountButton = document.querySelector('#account-button');
const aiAdminButton = document.querySelector('.ai-admin-nav');
const aiAdminTab = document.querySelector('.ai-admin-tab');
const accountOverlay = document.querySelector('#account-overlay');
const accountList = document.querySelector('#account-list');
let accessToken = null;
let currentIdentity = null;

// Public entry: authentication is optional and opened only when requested.
authGate.hidden = true;
accountButton.hidden = false;
accountButton.textContent = 'CONNEXION';

const authCloseButton = document.createElement('button');
authCloseButton.type = 'button';
authCloseButton.className = 'text-button';
authCloseButton.textContent = 'FERMER';
authCloseButton.setAttribute('aria-label', 'Fermer le formulaire de connexion');
authCloseButton.style.margin = '0';
authCloseButton.style.padding = '8px 10px';
authCloseButton.style.textDecoration = 'none';
document.querySelector('.auth-card-top')?.append(authCloseButton);
authCloseButton.addEventListener('click', () => {
  authGate.hidden = true;
  accountButton.focus();
});

function showAuthMessage(message, error=false) {
  authMessage.textContent = message;
  authMessage.style.color = error ? '#e69b8c' : '#d9bd8d';
}
async function getSessionToken() {
  // Neon Auth Managed Better Auth exposes the API JWT through token(),
  // not through session.access_token.
  const result = await neonAuth.token();
  if (result?.error) {
    throw new Error(result.error.message || 'Impossible de récupérer le jeton sécurisé.');
  }
  accessToken = result?.data?.token ?? null;
  return accessToken;
}
async function apiRequest(path, options={}) {
  if (!accessToken) throw new Error('Session expirée. Reconnectez-vous.');
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: { 'content-type':'application/json', authorization:'Bearer '+accessToken, ...(options.headers||{}) }
  });
  const payload = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(payload.error || 'Erreur API ('+response.status+').');
  return payload;
}
async function completeLogin() {
  const token = await getSessionToken();
  if (!token) throw new Error('La session Neon Auth est introuvable.');
  const result = await apiRequest('/api/me');
  currentIdentity = result.user;
  if (!currentIdentity) throw new Error('Identité introuvable.');

  // A valid identity can use the public city; role checks only reveal privileged controls.
  authGate.hidden = true;
  accountButton.hidden = false;
  const administrativeAccess = canManageAccounts(currentIdentity);
  accountButton.textContent = administrativeAccess
    ? (currentIdentity.role === 'admin' ? 'ADMIN' : 'PRÉSIDENCE')+' · '+(currentIdentity.email || 'COMPTE')
    : 'MON COMPTE';
  aiAdminButton.hidden = !canManageAiGovernance(currentIdentity);
  aiAdminTab.hidden = !canManageAiGovernance(currentIdentity);

  if (!administrativeAccess) {
    showAuthMessage(currentIdentity.status === 'active'
      ? 'Compte connecté. Les fonctions administratives nécessitent un rôle attribué.'
      : 'Compte en attente d’activation. La Cité publique reste accessible.');
    showToast('Connexion établie · accès public.');
    return true;
  }

  showToast('Connexion sécurisée établie.');
  return true;
}

function setAuthMode(mode) {
  authMode = mode === 'signup' ? 'signup' : 'signin';
  const registering = authMode === 'signup';
  // Keep the wrapper, input visibility and required state synchronized in one place.
  authNameField.hidden = !registering;
  authName.hidden = !registering;
  authNameLabel.hidden = !registering;
  authName.required = registering;
  authEmail.autocomplete = registering ? 'email' : 'username';
  authPassword.autocomplete = registering ? 'new-password' : 'current-password';
  document.querySelector('#auth-title').innerHTML = registering ? 'Créer votre<br><em>compte.</em>' : 'Bienvenue,<br><em>à la cité.</em>';
  document.querySelector('#auth-description').textContent = registering
    ? 'Créez votre identité. Les accès administrateur seront activés séparément après vérification.'
    : 'Connectez-vous pour accéder au siège général de Chapeau de paille.';
  authForm.querySelector('button[type="submit"]').innerHTML = registering ? 'CRÉER MON COMPTE <span>↗</span>' : 'SE CONNECTER <span>↗</span>';
  authModeToggle.textContent = registering ? 'J’ai déjà un compte' : 'Créer un compte';
  authModeToggle.hidden = Boolean(resetToken);
  forgotPasswordButton.hidden = registering || Boolean(resetToken);
  showAuthMessage('');
}
for (const [field, label] of [[authName, 'Nom complet'], [authEmail, 'Adresse e-mail'], [authPassword, 'Mot de passe']]) {
  field.addEventListener('invalid', () => {
    showAuthMessage(`${label} : vérifiez le champ avant de continuer.`, true);
  });
}
authForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (resetToken) return;
  const submit = authForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  showAuthMessage(authMode === 'signup' ? 'Création sécurisée du compte…' : 'Vérification sécurisée en cours…');
  let accountCreated = false;
  try {
    if (authMode === 'signup') {
      const name = authName.value.trim();
      const email = authEmail.value.trim().toLowerCase();
      const password = authPassword.value;
      if (name.length < 2 || name.length > 120) throw new Error('Saisissez un nom de 2 à 120 caractères.');
      if (password.length < 8 || password.length > 128) throw new Error('Le mot de passe doit contenir entre 8 et 128 caractères.');
      const signupResult = await neonAuth.signUp.email({ name, email, password });
      if (signupResult?.error) throw new Error(signupResult.error.message || 'Création du compte impossible.');
      accountCreated = true;
      showAuthMessage('Compte créé. Finalisation de la connexion sécurisée…');
      const token = await getSessionToken();
      if (!token) {
        showAuthMessage('Compte créé. Connectez-vous avec vos identifiants pour terminer la vérification.');
        setAuthMode('signin');
        authEmail.value = email;
        authPassword.value = '';
        return;
      }
      await completeLogin();
    } else {
      const signInResult = await neonAuth.signIn.email({ email:authEmail.value.trim(), password:authPassword.value, rememberMe:true });
      if (signInResult?.error) throw new Error(signInResult.error.message || 'Adresse e-mail ou mot de passe incorrect.');
      await completeLogin();
    }
  } catch (error) {
    const detail = error?.message || String(error || 'Erreur inconnue');
    showAuthMessage(accountCreated
      ? 'Compte créé, mais la connexion automatique a échoué : ' + detail + ' Vous pouvez vous connecter avec vos identifiants.'
      : detail || (authMode === 'signup' ? 'Création impossible.' : 'Connexion impossible.'), true);
  } finally { submit.disabled = false; }
});
authModeToggle.addEventListener('click', () => setAuthMode(authMode === 'signup' ? 'signin' : 'signup'));
forgotPasswordButton.addEventListener('click', async () => {
  try {
    if (!authEmail.value.trim()) {
      authEmail.focus();
      showAuthMessage('Saisissez votre adresse e-mail pour recevoir le lien.', true);
      return;
    }
    const resetResult = await neonAuth.requestPasswordReset({ email:authEmail.value.trim(), redirectTo:location.origin+'/?reset=1' });
    if (resetResult?.error) throw new Error(resetResult.error.message || 'Envoi du lien impossible.');
    showAuthMessage('Si cette adresse est enregistrée, un e-mail de réinitialisation vient d’être envoyé. Vérifiez aussi vos courriers indésirables.');
  } catch (error) { showAuthMessage(error.message || 'Envoi impossible.', true); }
});
let resetToken = new URLSearchParams(location.search).get('token');
if (resetToken) {
  authGate.hidden = false;
  setAuthMode('signin');
  document.querySelector('#auth-title').innerHTML='Définir votre<br><em>mot de passe.</em>';
  document.querySelector('#auth-description').textContent='Choisissez un mot de passe fort pour votre compte.';
  authModeToggle.hidden = true;
  const emailLabel = authEmail.previousElementSibling;
  if (emailLabel?.tagName === 'LABEL') emailLabel.hidden = true;
  authEmail.hidden = true;
  authPassword.autocomplete='new-password';
  authPassword.placeholder='Nouveau mot de passe (8 caractères minimum)';
  document.querySelector('#forgot-password').hidden=true;
  authForm.addEventListener('submit', async event => {
    event.preventDefault();
    try {
      await neonAuth.resetPassword({ newPassword:authPassword.value, token:resetToken });
      history.replaceState({},'',location.pathname);
      resetToken = null;
      showAuthMessage('Mot de passe défini. Vous pouvez maintenant vous connecter.');
      setAuthMode('signin');
      authEmail.hidden = false;
      if (emailLabel) emailLabel.hidden = false;
      authPassword.autocomplete='current-password';
      authPassword.placeholder='';
      forgotPasswordButton.hidden=false;
      authModeToggle.hidden=false;
    } catch (error) { showAuthMessage(error.message || 'Réinitialisation impossible.', true); }
  }, { once:true });
}
const roleOptions = [
  ['etat_major','État-major'],['premier_ministre','Premier ministre'],['ministre','Ministre'],
  ['gouverneur','Gouverneur'],['maire','Maire'],['chef_quartier','Chef de quartier'],['agent','Agent']
];
async function loadAccounts() {
  accountList.replaceChildren();
  const { users } = await apiRequest('/api/users');
  if (!users.length) { accountList.textContent='Aucun compte enregistré.'; return; }
  for (const user of users) {
    const row=document.createElement('div'); row.className='account-row';
    const identity=document.createElement('div');
    const name=document.createElement('strong'); name.textContent=user.name || user.email;
    const email=document.createElement('small'); email.textContent=user.email+' · '+(user.email_verified?'e-mail vérifié':'e-mail non vérifié');
    identity.append(name,email); row.append(identity);
    const select=document.createElement('select'); select.className='role-select';
    const empty=document.createElement('option'); empty.value=''; empty.textContent=user.role || 'Sans fonction'; select.append(empty);
    for(const [value,label] of roleOptions){const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);}
    if(user.role) select.value=user.role;
    row.append(select);
    const save=document.createElement('button'); save.className='role-save'; save.textContent='ATTRIBUER';
    save.disabled=Boolean(user.role==='president');
    save.addEventListener('click',async()=>{
      if(!select.value){document.querySelector('#account-message').textContent='Choisissez une fonction.';return;}
      save.disabled=true;
      try { await apiRequest('/api/users/'+encodeURIComponent(user.id)+'/role',{method:'PUT',body:JSON.stringify({role:select.value})}); document.querySelector('#account-message').textContent='Fonction attribuée à '+user.email+'.'; await loadAccounts(); }
      catch(error){document.querySelector('#account-message').textContent=error.message;}
      finally{save.disabled=false;}
    });
    row.append(save); accountList.append(row);
  }
}
accountButton.addEventListener('click',async()=>{
  if (!accessToken) {
    authGate.hidden = false;
    setAuthMode('signin');
    authEmail.focus();
    return;
  }

  accountOverlay.classList.add('visible');
  accountOverlay.setAttribute('aria-hidden','false');
  if (!canManageAccounts(currentIdentity)) {
    accountList.textContent = (currentIdentity?.email || 'Compte connecté') + ' · accès public uniquement.';
    document.querySelector('#account-message').textContent = 'Aucun rôle administratif actif n’est attribué à ce compte.';
    return;
  }

  document.querySelector('#account-message').textContent='Chargement des comptes…';
  try { await loadAccounts(); document.querySelector('#account-message').textContent='Les changements sont enregistrés immédiatement.'; }
  catch(error){document.querySelector('#account-message').textContent=error.message;}
});
document.querySelector('#account-close').addEventListener('click',()=>{accountOverlay.classList.remove('visible');accountOverlay.setAttribute('aria-hidden','true');});
document.querySelector('#sign-out').addEventListener('click',async()=>{
  try{await neonAuth.signOut();}
  finally{
    accessToken=null;
    currentIdentity=null;
    accountOverlay.classList.remove('visible');
    accountOverlay.setAttribute('aria-hidden','true');
    accountButton.hidden=false;
    accountButton.textContent='CONNEXION';
    aiAdminButton.hidden=true;
    aiAdminTab.hidden=true;
    authGate.hidden=true;
    showToast('Déconnexion effectuée. La Cité reste accessible.');
  }
});
(async()=>{
  try { await getSessionToken(); if(accessToken) await completeLogin(); }
  catch(error) { showAuthMessage(error.message || 'Veuillez vous connecter.', true); }
})();
