// Blockbench export, data side: file structure, block classification, folders,
// face merging with UVs, placement records and slicing. No browser needed.
import assert from 'node:assert/strict';
import {groupNode,meshNode,pruneTree,walkTree,bbmodelPieces,uuid4,UNITS_PER_BLOCK as U} from '../lib/bbmodel-format.js';
import {KIND,describeBlock,readCells,segmentWorld,meshCells,encodePlacement,sanitizePlacements} from '../lib/bbmodel-voxels.js';

const drain=g=>{let r,worst=0,steps=0,t=performance.now();while(!(r=g.next()).done){const n=performance.now();worst=Math.max(worst,n-t);t=n;steps++;}return {value:r.value,worst,steps};};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,PNG='data:image/png;base64,iVBORw0KGgo=';

// ── File structure (Blockbench 5: `groups` is flat, `outliner` only holds the tree) ──
{
  const root=groupNode('Environment',{open:true}),house=groupNode('House "1"',{origin:[16,0,-8],rotation:[0,90,0]}),empty=groupNode('Empty'),mesh=meshNode('Walls\n',{origin:[16,0,0]});
  mesh.faces.add([0,16,16, 16,16,16, 16,16,0, 0,16,0],[0,8, 8,8, 8,0, 0,0],0);
  mesh.faces.add([0,16,16, 16,16,16, 16,16,16, 0,16,0],[0,8, 8,8, 8,8, 0,0],1);          // collapsed corner → triangle
  mesh.faces.add([0,16,16, 16,16,16, 16,16,16, 16,16,16],[0,0, 0,0, 0,0, 0,0],1);        // degenerate → dropped
  house.children.push(mesh);root.children.push(house,empty);assert.equal(pruneTree(root),1);assert.equal(root.children.length,1,'empty folders are removed');
  const file=JSON.parse([...bbmodelPieces({name:'My world',root,textures:[{name:'grass',width:8,height:8,source:PNG,wrap:'repeat'},{name:'x.png',width:16,height:32,source:PNG,double:true,wrap:'limited'}]})].join(''));
  assert.deepEqual(file.meta,{format_version:'5.0',model_format:'free',box_uv:false});assert.equal(file.name,'My world');
  assert.deepEqual(file.groups.map(g=>g.name),['Environment','House "1"']);assert.ok(file.groups.every(g=>!('children' in g)&&UUID.test(g.uuid)));
  assert.deepEqual(file.groups[1].origin,[16,0,-8]);assert.deepEqual(file.groups[1].rotation,[0,90,0]);
  assert.deepEqual(file.outliner,[{uuid:file.groups[0].uuid,isOpen:true,children:[{uuid:file.groups[1].uuid,isOpen:false,children:[file.elements[0].uuid]}]}]);
  const e=file.elements[0];assert.equal(e.type,'mesh');assert.equal(e.name,'Walls');assert.equal(Object.keys(e.vertices).length,4,'corners at one place share a vertex');
  assert.deepEqual(Object.values(e.vertices)[0],[-16,16,16],'vertices are relative to the element origin');
  const faces=Object.values(e.faces);assert.deepEqual(faces.map(f=>[f.vertices.length,f.texture]),[[4,0],[3,1]]);
  for(const f of faces)assert.deepEqual(Object.keys(f.uv),f.vertices);
  assert.deepEqual(file.textures.map(t=>[t.name,t.uv_width,t.uv_height,t.render_sides,t.wrap_mode,t.internal]),[['grass.png',8,8,'front','repeat',true],['x.png',16,32,'double','limited',true]]);
  assert.ok(file.textures.every(t=>t.source.startsWith('data:image/png;base64,')&&!t.path),'textures are embedded, never linked');
  assert.throws(()=>[...bbmodelPieces({name:'x',root,textures:[{name:'a',width:1,height:1,source:'https://example.com/a.png'}]})],/embedded/);
  const ids=new Set(Array.from({length:500},uuid4));assert.equal(ids.size,500);assert.ok([...ids].every(i=>UUID.test(i)));
}

// ── Classification ──
const def=(name,shape='cube')=>({id:name,name,shape});
for(const [name,shape,kind,material] of [['Maple Grass Block','cube',KIND.SOIL,'Grass'],['Messy Stone','cube',KIND.BUILT],['Dirt','cube',KIND.SOIL,'Dirt'],['Red Sand','cube',KIND.SOIL,'Sand'],['Iron Ore','cube',KIND.ROCK,'Ores'],['Stone','cube',KIND.ROCK,'Stone'],['Maple Log','cube',KIND.LOG],['Maple Leaves','cube',KIND.LEAF],['Poppy','CentreCross',KIND.PLANT],['Bricks','cube',KIND.BUILT],['Stone','Stairs',KIND.BUILT],['Lava','cube',KIND.LAVA]]){
  const d=describeBlock(def(name,shape));assert.equal(d.kind,kind,name+' '+shape);if(material)assert.equal(d.material,material);
}
assert.equal(describeBlock({id:'water',name:'Water'}).kind,KIND.WATER);

// ── A small world with plain cube looks ──
const DEFS={grass:def('Maple Grass Block'),dirt:def('Dirt'),log:def('Maple Log'),leaves:def('Maple Leaves'),bricks:def('Bricks'),glass:def('Glass'),planks:def('Maple Wood Planks'),stone:def('Stone'),water:{id:'water',name:'Water'}};
// Corners of the six faces (+x,-x,+y,-y,+z,-z) in the plane axes the mesher uses, counter-clockwise from outside.
const AX=[[0,2,1],[0,2,1],[1,0,2],[1,0,2],[2,0,1],[2,0,1]],CCW=[[0,0],[1,0],[1,1],[0,1]];
const look=(tex,see=false)=>({opaque:!see,water:false,solid:!see,full:AX.map(([a,s,t],d)=>{
  // With normal axis a and in-plane axes s,t: s × t points along ±a, which decides the direction.
  const cross=(s+1)%3===t?1:-1,out=d&1?-1:1;return {corners:cross===out?CCW:[...CCW].reverse(),uv0:[0,8],du:[8,0],dv:[0,-8],size:[8,8],tex,flat:null};})});
function convert(map,{merge=true,placements=[],include={},region=null}={}){
  const C=drain(readCells(map,map.size,{region})).value,root=groupNode('Environment'),info=C.types.map(t=>describeBlock(DEFS[t])),looks=C.types.map((t,i)=>look(i,t==='glass'||t==='water'));
  const biomes=[{surface:'grass',log:'log',leaves:'leaves'}],S=drain(segmentWorld(C,info,{placements,include,biomes,root,looks}));
  const M=drain(meshCells(S.value,{merge,emit:(part,p,uv,tex)=>S.value.parts[part].node.faces.add(p.map(v=>v*U),uv,tex)}));pruneTree(root);
  const paths=new Map(),walk=(n,at)=>{const here=at?at+'/'+n.name:n.name;if(n.kind==='mesh')paths.set(here,n);for(const c of n.children||[])walk(c,here);};walk(root,'');
  return {root,paths,C,stats:S.value.stats,worst:Math.max(S.worst,M.worst)};
}
const volume=paths=>{ // signed volume through the divergence theorem: exact only when every shell is closed and faces outwards
  let v=0;for(const n of paths.values())for(let f=0;f<n.faces.count;f++){const p=n.faces.pos.slice(f*12,f*12+12),q=i=>p.slice(i*3,i*3+3);for(const [a,b,c] of [[0,1,2],[0,2,3]]){const [A,B,D]=[q(a),q(b),q(c)];v+=(A[0]*(B[1]*D[2]-B[2]*D[1])-A[1]*(B[0]*D[2]-B[2]*D[0])+A[2]*(B[0]*D[1]-B[1]*D[0]))/6;}}return v/U**3;};
const total=paths=>[...paths.values()].reduce((n,m)=>n+m.faces.count,0);
{
  const slab=new Map();for(let x=-6;x<-2;x++)for(let z=0;z<4;z++)slab.set(x+',0,'+z,'grass');
  const merged=convert(slab),single=convert(slab,{merge:false});
  assert.deepEqual([...merged.paths.keys()],['Environment/Terrain/Grass']);
  assert.equal(total(merged.paths),6,'a flat slab is one box');assert.equal(total(single.paths),16*2+16,'one face per visible block side');
  for(const r of [merged,single])assert.ok(Math.abs(volume(r.paths)-16)<1e-6,'closed, outward-facing and in scale: '+volume(r.paths));
  const n=[...merged.paths.values()][0],xs=n.faces.pos.filter((_,i)=>i%3===0);assert.equal(Math.min(...xs),-96);assert.equal(Math.max(...xs),-32,'16 units per block, no offset');
  assert.equal(Math.max(...n.faces.uv)-Math.min(...n.faces.uv),32,'merged faces repeat the 8 px texture once per block');
  assert.ok([...single.paths.values()][0].faces.uv.every(v=>v>=0&&v<=8),'single faces stay inside the image');
}
// ── Folders: a house, a tree, a pond and a stamped prefab on generated ground ──
{
  const w=new Map(),set=(x,y,z,t)=>w.set([x,y,z].join(),t);
  for(let x=-14;x<14;x++)for(let z=-14;z<14;z++){set(x,-1,z,'dirt');set(x,0,z,'grass');}
  for(let x=-10;x<-3;x++)for(let z=-10;z<-4;z++){set(x,5,z,'planks');for(let y=1;y<5;y++)if(x===-10||x===-4||z===-10||z===-5)set(x,y,z,y===2&&x===-7?'glass':'bricks');}
  for(let y=1;y<6;y++)set(8,y,8,'log');for(let x=6;x<11;x++)for(let z=6;z<11;z++)for(let y=5;y<7;y++)if(w.get([x,y,z].join())!=='log')set(x,y,z,'leaves');
  for(let x=3;x<6;x++)for(let z=-9;z<-5;z++)set(x,0,z,'water');
  const stamp=[];for(let y=1;y<4;y++)for(let x=-9;x<-6;x++){set(x,y,6,'bricks');stamp.push([[x,y,6].join(),'bricks']);}
  const placements=[encodePlacement('p1','Garden wall.bloxdschem',{kind:'schematic'},stamp)];
  const all=convert(w,{placements}),names=[...all.paths.keys()];
  const has=re=>assert.ok(names.some(n=>re.test(n)),re+' in\n'+names.join('\n'));
  has(/Terrain\/Grass/);has(/Terrain\/Dirt/);has(/Buildings\/House 1\/Walls/);has(/Buildings\/House 1\/Windows/);has(/Buildings\/House 1\/Roof/);has(/Vegetation\/Trees\/.*Trunk/);has(/Vegetation\/Trees\/.*Leaves/);has(/Water\//);has(/Prefabs & schematics\/Garden wall\//);
  assert.equal(all.stats.buildings,1);assert.equal(all.stats.trees,1);assert.equal(all.stats.schematics,1);
  for(const [key,re] of [['terrain',/Terrain\//],['buildings',/Buildings\//],['vegetation',/Vegetation\//],['water',/Water\//],['prefabs',/Prefabs/]]){
    const some=[...convert(w,{placements,include:{[key]:false}}).paths.keys()];assert.ok(!some.some(n=>re.test(n)),key+' can be left out');assert.ok(some.length>2&&some.length<names.length);
  }
  const box=convert(w,{region:{min:[3,0,-9],max:[5,0,-6]}});assert.deepEqual([...box.paths.keys()].map(n=>n.split('/')[1]),['Water'],'a block area exports only its own cells');
  // Placement records survive a save, ignore junk and never claim cells that changed completely.
  const saved=sanitizePlacements(JSON.parse(JSON.stringify(placements)));assert.deepEqual(saved,placements);
  assert.deepEqual(sanitizePlacements([null,{},{id:'a',name:'b',types:['x'],runs:'<script>'},...placements]),placements);assert.deepEqual(sanitizePlacements('x'),[]);
  const other=new Map(w);for(const [k] of stamp)other.set(k,'dirt');assert.ok(![...convert(other,{placements}).paths.keys()].some(n=>/Garden wall/.test(n)));
}
// ── Natural stone walls: floor, roof, door-sized parts and windows stay one building; its neighbour stays another ──
{
  const w=new Map(),set=(x,y,z,t)=>w.set([x,y,z].join(),t);
  for(let x=-16;x<16;x++)for(let z=-16;z<16;z++){set(x,-1,z,'dirt');set(x,0,z,'grass');}
  for(const o of [-12,-3])for(let x=0;x<8;x++)for(let z=0;z<7;z++){set(o+x,1,z,'planks');set(o+x,6,z,'planks');for(let y=2;y<6;y++)if(x%7===0||z%6===0)set(o+x,y,z,x===3&&y===3?'glass':'stone');}
  const r=convert(w),names=[...r.paths.keys()].filter(n=>/Buildings/.test(n)).sort();
  assert.deepEqual(names,['House 1','House 2'].flatMap(h=>['Floors','Roof','Walls','Windows'].map(k=>'Environment/Buildings/'+h+'/'+k)));
}
// ── Large worlds: work is split into short steps ──
{
  const w=new Map();for(let x=-120;x<120;x++)for(let z=-120;z<120;z++){const h=Math.round(3*Math.sin(x/9)+3*Math.cos(z/11));for(let y=-4;y<=h;y++)w.set(x+','+y+','+z,y===h?'grass':'dirt');}
  const start=performance.now(),r=convert(w),ms=performance.now()-start,faces=total(r.paths);
  assert.ok(w.size>200000);assert.ok(faces<w.size/2,'hidden faces disappear and neighbours merge: '+faces);assert.ok(Math.abs(volume(r.paths)-w.size)<1e-3*w.size,'no holes or flipped faces: '+volume(r.paths)+' vs '+w.size);
  assert.ok(r.paths.size>4&&r.paths.size<200,'split into areas, not into blocks: '+r.paths.size);assert.ok(r.worst<400,'longest uninterrupted step '+r.worst.toFixed(0)+' ms');
  console.log('PASS Blockbench export data: format 5.0 structure, classification, folders, UVs, placement records; '+w.size+' blocks → '+faces+' faces in '+ms.toFixed(0)+' ms, longest step '+r.worst.toFixed(0)+' ms');
}
