// Blockbench export through the real dialog. The downloaded file is rebuilt by an
// independent reader that follows Blockbench 5.x rules (16 units per block, group
// rotations ZYX, mesh rotations XYZ, faces by texture index) and compared with the
// live scene by shooting the same rays through both.
import {launch,boot} from './browser.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const browser=await launch(),context=await browser.newContext({viewport:{width:1100,height:720},acceptDownloads:true}),page=await context.newPage(),errors=[];
page.setDefaultTimeout(120000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await boot(page);
const results={};

// ── A scene with every kind of content ──
await page.evaluate(async()=>{
  const real=STUDIO.renderer.render;window.__draw=on=>{STUDIO.renderer.render=on?real:()=>{};};__draw(false); // software GL: leave the time to the export
  const S=STUDIO,T=S.THREE,w=S.world,d=S.projectData();d.objects=[];d.world={blocks:[],size:18,seed:1};d.groups=[];d.camera.keys=[];await S.loadProject(d);
  const set=(x,y,z,t)=>w.set(x,y,z,t);
  for(let x=-12;x<12;x++)for(let z=-12;z<12;z++){set(x,-1,z,'dirt');set(x,0,z,'grass');}
  for(let x=-10;x<-3;x++)for(let z=-10;z<-4;z++){set(x,5,z,'planks');for(let y=1;y<5;y++)if(x===-10||x===-4||z===-10||z===-5)set(x,y,z,y>1&&y<4&&x===-7?'Glass':'cobble');}
  set(-6,1,-5,'Maple Door');set(-6,2,-5,'_Maple Door Top');
  for(let x=4;x<9;x++)for(let z=-9;z<-5;z++)set(x,0,z,'water');
  set(2,1,2,'Bricks Stairs|meta|rot2');set(3,1,2,'Bricks Slab');w.rebuild();
  S.placeSchematic('Watch tower.schem',{unmapped:[],cells:new Map(Array.from({length:45},(_,i)=>[[i%3,Math.floor(i/9),Math.floor(i/3)%3].join(),'Stone Bricks']))},8,1,6);
  const bob=S.bob.add(new T.Vector3(0,1,4),'Runner'),c=bob.character;c.manual=true;c.live=false;const p=S.presetPose('run',.4,true);p.head=[10,30,5];p.armL=[-60,20,35];S.applyPose(c,p);c.pose=p;
  bob.root.rotation.set(.1,.8,-.15);S.equip(c,'Diamond Axe');
  const tree=S.addProp('tree',new T.Vector3(-6,1,6));tree.root.rotation.set(.15,.4,.1);tree.root.scale.set(-1,1.2,.8);
  const block=S.addProp('block',new T.Vector3(3,3,-1),{block:'cobble'});block.root.rotation.set(.3,.5,.2);
  S.addProp('particles',new T.Vector3(2,1,6),{ptype:'fire'});S.addProp('point-light',new T.Vector3(1,4,1));S.state.block='cobble';
});
const art=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d');x.fillStyle='#e8d44d';x.fillRect(0,0,32,32);x.fillStyle='#d11';x.fillRect(0,0,16,8);x.fillStyle='#15c';x.fillRect(24,24,8,8);x.fillStyle='#0a0';x.fillRect(0,28,6,4);return c.toDataURL();});
await page.setInputFiles('#block-tex-file',{name:'marker.png',mimeType:'image/png',buffer:Buffer.from(art.split(',')[1],'base64')});
await page.waitForFunction(()=>STUDIO.getBlockPrototype('cobble').materials[0].map.image.width===32);
assert.equal(await page.evaluate(()=>STUDIO.world.placements.length),1,'a stamped build remembers its cells');

// ── Independent reader ──
await page.evaluate(()=>{
  const T=STUDIO.THREE;
  window.readBB=async file=>{
    const D=Math.PI/180,groups=new Map(file.groups.map(g=>[g.uuid,g])),elements=new Map(file.elements.map(e=>[e.uuid,e])),seen=new Set(),paths=[];
    const pixels=await Promise.all(file.textures.map(async t=>{const im=new Image();im.src=t.source;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);if(im.width!==t.uv_width||im.height!==t.uv_height)throw new Error('uv size '+t.name);return {w:im.width,h:im.height,data:x.getImageData(0,0,im.width,im.height).data,double:t.render_sides==='double'};}));
    const root=new T.Group(),meshes=[];
    const place=(o,d,order,parent,origin)=>{o.rotation.order=order;o.position.set(d.origin[0]-origin[0],d.origin[1]-origin[1],d.origin[2]-origin[2]);o.rotation.set(d.rotation[0]*D,d.rotation[1]*D,d.rotation[2]*D);parent.add(o);};
    const walk=(list,parent,origin,path)=>{for(const n of list){
      const id=typeof n==='string'?n:n.uuid;if(seen.has(id))throw new Error('listed twice: '+id);seen.add(id);
      if(typeof n!=='string'){const g=groups.get(id);if(!g)throw new Error('unknown group');const o=new T.Group();place(o,g,'ZYX',parent,origin);o.visible=g.visibility;walk(n.children,o,g.origin,path+'/'+g.name);continue;}
      const e=elements.get(id);if(!e)throw new Error('unknown element');const pos=[],uv=[],tex=[];
      for(const f of Object.values(e.faces)){if(f.texture===null||!pixels[f.texture])throw new Error('face without texture in '+e.name);const v=f.vertices;for(const [a,b,c] of v.length===4?[[0,1,2],[0,2,3]]:[[0,1,2]]){for(const k of [a,b,c]){pos.push(...e.vertices[v[k]]);uv.push(...f.uv[v[k]]);}tex.push(f.texture);}}
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      const mats=[new T.MeshBasicMaterial(),new T.MeshBasicMaterial({side:T.DoubleSide})];tex.forEach((t,i)=>geo.addGroup(i*3,3,pixels[t].double?1:0));
      const m=new T.Mesh(geo,mats);m.visible=e.visibility;m.userData={tex,name:e.name};place(m,e,'XYZ',parent,origin);meshes.push(m);paths.push((path+'/'+e.name).slice(1));
    }};
    walk(file.outliner,root,[0,0,0],'');if(seen.size!==groups.size+elements.size)throw new Error('something is missing from the outliner');
    root.updateMatrixWorld(true);return {root,meshes,pixels,paths};
  };
  const texel=(p,u,v)=>{const m=(a,n)=>((Math.floor(a)%n)+n)%n,i=(m(v,p.h)*p.w+m(u,p.w))*4;return [...p.data.slice(i,i+4)];};
  window.compareScenes=(model,count)=>{
    let seed=11;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,rc=new T.Raycaster(),out={hit:0,none:0,miss:0,far:0,color:0,bad:[]};rc.far=1e6;
    const roots=[STUDIO.world.group,...STUDIO.objects.filter(o=>!['particles','point-light'].includes(o.type)).map(o=>o.root)];for(const r of roots)r.updateWorldMatrix(true,true);
    const cache=new Map(),read=im=>{if(!cache.has(im)){const c=document.createElement('canvas');c.width=im.naturalWidth||im.width;c.height=im.naturalHeight||im.height;const x=c.getContext('2d');x.drawImage(im,0,0);cache.set(im,{w:c.width,h:c.height,data:x.getImageData(0,0,c.width,c.height).data});}return cache.get(im);};
    const shown=o=>{for(;o;o=o.parent)if(!o.visible||o.userData.lightMarker)return false;return true;};
    for(let n=0;n<count;n++){
      const target=new T.Vector3(-12+24*rnd(),-1+8*rnd(),-12+24*rnd()),a=rnd()*Math.PI*2,b=-1.2+2.4*rnd(),dir=new T.Vector3(Math.cos(a)*Math.cos(b),Math.sin(b),Math.sin(a)*Math.cos(b)),from=target.clone().addScaledVector(dir,50);dir.negate();
      let A=null,B=null;rc.set(from,dir);
      for(const h of rc.intersectObjects(roots,true)){if(!shown(h.object)||!h.object.isMesh||h.object.name==='Joint overlay')continue;const m=[h.object.material].flat()[h.face.materialIndex]||[h.object.material].flat()[0];let c=null;if(m.map&&h.uv){m.map.updateMatrix();const u=h.uv.clone().applyMatrix3(m.map.matrix),p=read(m.map.image);c=texel(p,u.x*p.w,(m.map.flipY?1-u.y:u.y)*p.h);if(c[3]<128&&(m.alphaTest>0||m.transparent))continue;if(m.color.getHex()!==0xffffff||m.vertexColors)c=null;}A={t:h.distance,c,name:h.object.name};break;}
      rc.set(from.clone().multiplyScalar(16),dir);
      for(const h of rc.intersectObjects(model.meshes,false)){if(!shown(h.object))continue;const c=texel(model.pixels[h.object.userData.tex[h.faceIndex]],h.uv.x,h.uv.y);if(c[3]<3)continue;B={t:h.distance/16,c,name:h.object.userData.name};break;}
      if(!A&&!B)out.none++;else if(!A||!B){out.miss++;out.bad.push([A,B]);}else if(Math.abs(A.t-B.t)>.02){out.far++;out.bad.push([A,B]);}else{out.hit++;if(A.c&&[0,1,2].some(k=>Math.abs(A.c[k]-B.c[k])>3)){out.color++;out.bad.push([A,B]);}}
    }
    out.bad=out.bad.slice(0,6);return out;
  };
});
async function exportWith({name,faces='merged',scope='all',exclude=[]}={}){
  await page.evaluate(()=>{document.querySelector('#bbmodel-dialog').open&&document.querySelector('#bbmodel-dialog').close();document.querySelector('#open-export').click();});
  await page.click('#export-bbmodel');assert.ok(await page.evaluate(()=>document.querySelector('#bbmodel-dialog').open&&!document.querySelector('#export-dialog').open),'the export menu leads to the Blockbench dialog');
  if(name)await page.fill('#bbmodel-name',name);await page.selectOption('#bbmodel-scope',scope);await page.selectOption('#bbmodel-faces',faces);
  await page.evaluate(ex=>document.querySelectorAll('#bbmodel-include input').forEach(i=>{i.checked=!ex.includes(i.value);}),exclude);
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#bbmodel-export')]);
  assert.match(download.suggestedFilename(),/\.bbmodel$|^download$/); // Chromium drops non-ASCII names on systems without a UTF-8 locale
  const text=fs.readFileSync(await download.path(),'utf8');await page.waitForFunction(()=>!document.querySelector('#bbmodel-ready').hidden);
  const paths=await page.evaluate(async text=>{window.__model=await readBB(JSON.parse(text));return __model.paths;},text);
  return {file:JSON.parse(text),filename:await page.evaluate(()=>document.querySelector('#bbmodel-download').download),paths,report:await page.locator('#bbmodel-report').innerText()};
}
const snapshot=()=>page.evaluate(()=>{const d=STUDIO.projectData();return JSON.stringify([d.world,d.objects,d.customTextures,d.groups,d.camera,d.light,d.settings,STUDIO.history.length,STUDIO.projectDirty]);});

// ── Everything ──
const before=await snapshot();
for(const faces of ['merged','single']){
  const out=await exportWith({name:'Test wörld: 1/2',faces});
  assert.equal(out.filename,'Test wörld_ 1_2.bbmodel');assert.equal(out.file.name,'Test wörld: 1/2');assert.deepEqual(out.file.meta,{format_version:'5.0',model_format:'free',box_uv:false});
  assert.ok(out.file.textures.length>8&&out.file.textures.every(t=>t.source.startsWith('data:image/png;base64,')),'every texture is inside the file');assert.ok(!/https?:|blob:/.test(JSON.stringify({...out.file,textures:out.file.textures.map(t=>({...t,source:''}))})),'no links to other files');
  assert.ok(out.file.textures.some(t=>/· custom/.test(t.name)&&t.width===32),'the custom block texture is included');
  for(const re of [/^Environment\/Terrain\/Grass/,/^Environment\/Buildings\/House 1\/Walls$/,/House 1\/Windows$/,/House 1\/Doors$/,/House 1\/Roof$/,/^Environment\/Vegetation\/Trees\/Maple tree\/Leaves$/,/^Environment\/Water\//,/^Environment\/Prefabs & schematics\/Watch tower\//,/^Environment\/Objects\//,/^Environment\/Characters\/Runner\/Torso\/Head\/head$/,/Right elbow\/Diamond Axe/])assert.ok(out.paths.some(p=>re.test(p)),re+'\n'+out.paths.join('\n'));
  assert.match(out.report,/Not exported: particle effects/);assert.match(out.report,/Not exported: lights/);
  const rays=await page.evaluate(()=>compareScenes(__model,1500));
  assert.ok(rays.hit>700,'enough rays hit something: '+JSON.stringify(rays));assert.deepEqual([rays.miss,rays.far,rays.color],[0,0,0],faces+': the file shows the same surfaces and colours\n'+JSON.stringify(rays.bad,null,1));
  results[faces]={faces:out.file.elements.reduce((n,e)=>n+Object.keys(e.faces).length,0),meshes:out.file.elements.length,rays:{hit:rays.hit,none:rays.none}};
}
assert.ok(results.single.faces>results.merged.faces*2,'merging removes most faces');
assert.equal(await snapshot(),before,'exporting never changes the scene, its history or its saved state');

// ── Parts of a scene ──
let out=await exportWith({exclude:['terrain','characters','water']});
assert.ok(!out.paths.some(p=>/\/(Terrain|Characters|Water)\//.test(p))&&out.paths.some(p=>/House 1/.test(p)));
await page.evaluate(()=>{document.querySelector('#bbmodel-dialog').close();STUDIO.select(STUDIO.objects.find(o=>o.name==='Runner'));});
out=await exportWith({scope:'objects'});assert.ok(out.paths.length>10&&out.paths.every(p=>p.startsWith('Environment/Characters/Runner/')),out.paths.join('\n'));
await page.evaluate(()=>{document.querySelector('#bbmodel-dialog').close();STUDIO.zone.select([4,0,-9],[8,0,-6]);});
out=await exportWith({scope:'zone'});assert.ok(out.paths.length===1&&out.paths[0].startsWith('Environment/Water/'),out.paths.join('\n'));
await page.evaluate(()=>{document.querySelector('#bbmodel-dialog').close();STUDIO.zone.clear();});

// ── Nothing selected, cancel, and a readable error ──
await page.evaluate(()=>STUDIO.bbmodel.open());
await page.evaluate(()=>document.querySelectorAll('#bbmodel-include input').forEach(i=>{i.checked=false;}));await page.click('#bbmodel-export');
await page.waitForFunction(()=>/nothing to export/.test(document.querySelector('#bbmodel-state').textContent));errors.splice(0,errors.length,...errors.filter(e=>!/nothing to export/.test(e)));
await page.evaluate(()=>{document.querySelectorAll('#bbmodel-include input').forEach(i=>{i.checked=true;});const w=STUDIO.world;w.__keep=new Map(w.map);for(let x=-130;x<130;x++)for(let z=-130;z<130;z++)for(let y=-6;y<-1;y++)w.map.set(x+','+y+','+z,(x*7+z*13+y)%5?'dirt':'Stone');});
let downloads=0;page.on('download',()=>downloads++);
await page.evaluate(()=>{window.__ticks=0;window.__timer=setInterval(()=>__ticks++,16);document.querySelector('#bbmodel-export').click();});
await page.waitForFunction(()=>document.querySelector('#bbmodel-progress-bar').value>.1);
const live=await page.evaluate(()=>({ticks:__ticks,label:document.querySelector('#bbmodel-progress-label').textContent,locked:document.querySelector('#bbmodel-name').disabled}));
assert.ok(live.ticks>3,'the page keeps running during a big export: '+JSON.stringify(live));assert.match(live.label,/%$/);assert.ok(live.locked);
await page.click('#bbmodel-cancel');await page.waitForFunction(()=>/cancelled/.test(document.querySelector('#bbmodel-state').textContent));
await page.waitForTimeout(300);assert.equal(downloads,0,'a cancelled export saves nothing');assert.ok(await page.evaluate(()=>!STUDIO.bbmodel.busy&&!document.querySelector('#bbmodel-export').disabled));
await page.evaluate(()=>{clearInterval(__timer);const w=STUDIO.world;w.map=w.__keep;delete w.__keep;document.querySelector('#bbmodel-dialog').close();});

// ── Remembered builds follow undo / redo and the project file ──
const placed=await page.evaluate(async()=>{
  const S=STUDIO,n=()=>S.world.placements.map(p=>p.name),seen=[n()];
  S.placeSchematic('Second.schem',{unmapped:[],cells:new Map([['0,0,0','Bricks'],['1,0,0','Bricks']])},0,1,-2);seen.push(n());S.undo();seen.push(n());S.redo();seen.push(n());
  const saved=JSON.parse(JSON.stringify(S.projectData()));await S.loadProject(saved);seen.push(n());
  const old=JSON.parse(JSON.stringify(saved));delete old.world.placements;await S.loadProject(old);seen.push(n());return seen;
});
const one=['Watch tower.schem'],two=[...one,'Second.schem'];assert.deepEqual(placed,[one,two,one,two,two,[]],'older projects without the record still open');
// A script applied from the Code Editor rebuilds the scene from a snapshot; remembered builds must survive that, and its undo.
await page.evaluate(()=>STUDIO.placeSchematic('Kept.schem',{unmapped:[],cells:new Map([['0,0,0','Bricks'],['1,0,0','Bricks']])},0,3,-2));
await page.evaluate(()=>document.querySelector('#open-code').click());await page.fill('#code-source',"async function main(api){await api.terrain.setBlock({x:0,y:9,z:0,blockName:'Bricks'});}");await page.click('#code-validate');
await page.waitForFunction(()=>!document.querySelector('#code-apply').disabled);await page.click('#code-apply');
assert.deepEqual(await page.evaluate(()=>[STUDIO.world.get(0,9,0),STUDIO.world.placements.map(p=>p.name)]),['Bricks',['Kept.schem']]);
assert.deepEqual(await page.evaluate(()=>{STUDIO.undo();return [STUDIO.world.get(0,9,0)||null,STUDIO.world.placements.map(p=>p.name)];}),[null,['Kept.schem']]);
assert.deepEqual(errors,[]);
await browser.close();
fs.mkdirSync('tests/results',{recursive:true});fs.writeFileSync('tests/results/bbmodel-browser.json',JSON.stringify(results,null,2));
console.log('PASS Blockbench export: dialog, download, hierarchy, embedded textures, geometry and colours equal to the scene, scopes, exclusions, cancel, errors, undo/save of remembered builds',JSON.stringify(results));
