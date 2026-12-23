// Voxel side of the Blockbench export: turns the studio's block map into a small
// number of named, editable meshes. Pure data (no DOM, no three.js) and written as
// generators, so the caller can run hundreds of thousands of blocks in short slices
// without freezing the page.
//
//   1. describeBlock  – what a block IS (soil, rock, plant, log, leaves, water, built)
//   2. segmentWorld   – which outliner folder every cell belongs to
//   3. meshCells      – visible faces only, coplanar neighbours merged, UVs preserved
import { groupNode, meshNode, UNITS_PER_BLOCK } from './bbmodel-format.js';

export const KIND={SOIL:1,ROCK:2,PLANT:3,LOG:4,LEAF:5,WATER:6,LAVA:7,BUILT:8};
/** Outliner marker colours (Blockbench palette indices) per top-level category. */
export const CATEGORY_COLOR={terrain:7,buildings:2,prefabs:1,vegetation:6,water:5,objects:4,characters:3};
const TICK=8191;
const CATEGORY_NAME={terrain:'Terrain',buildings:'Buildings',vegetation:'Vegetation',water:'Water'};

const SOIL=/Grass Block$|^(Messy |Rocky )?Dirt$|Dirt Path$|Soil$|^(Red |Pink )?Sand$|^Gravel$|^Clay$|^(Packed )?Snow$/;
const ROCK=/^(Stone|Andesite|Diorite|Granite|(Red )?Sandstone|Bedrock|Obsidian|Basalt|Magma|Yellowstone|Green Stone|Dark Red Stone|Ice|Melting Ice|.* Ore)$/;
const PLANT_NAME=/Lily Pad$|Mushroom$|Vines?$|^Fallen |Pepper (Plant|Seeds)|^(Dry )?Fat Cactus$/;
const FURNITURE=/Chest$|Bookshelf$|Furnace$|Workbench$|Bench$|Crate$|Lamp O|Lantern$|Jack o|Table$|Beacon$|Mailbox$|Neon$|Pumpkin|Hay Bale|TNT/;

/** Classifies a catalogue block definition by its public name and shape. */
export function describeBlock(def){
  const name=String(def.name||def.label||def.id).split('|')[0].replace(/^_/,''),shape=def.shape;
  let kind=KIND.BUILT;
  if(def.id==='water')kind=KIND.WATER;
  else if(name==='Lava')kind=KIND.LAVA;
  else if(/^(CentreCross|SquareSided|CustomPlanes)/.test(shape)&&!/Cobweb|^Net$/.test(name)||PLANT_NAME.test(name))kind=KIND.PLANT;
  else if(shape==='cube'&&/ (Leaves|Mushroom Block)$/.test(name))kind=KIND.LEAF;
  else if(shape==='cube'&&/ Log$|^Mushroom Stem$/.test(name))kind=KIND.LOG;
  else if(shape==='cube'&&SOIL.test(name))kind=KIND.SOIL;
  else if(shape==='cube'&&ROCK.test(name))kind=KIND.ROCK;
  const material=/Grass Block$/.test(name)?'Grass':/Dirt|Soil$/.test(name)?'Dirt':/ ?Sand$/.test(name)?'Sand':/^(Gravel|Clay)$/.test(name)?'Gravel & clay':/Snow$|^(Melting )?Ice$/.test(name)?'Snow & ice':/ Ore$/.test(name)?'Ores':kind===KIND.ROCK?'Stone':name;
  return {name,kind,material,shape,glass:/Glass/.test(name),door:shape==='door'||shape==='trapdoor',furniture:FURNITURE.test(name)||!['cube','Slab','Stairs'].includes(shape)};
}

/** Sparse 16³-chunked lookup from cell coordinates to a cell index (-1 = empty). */
export class CellGrid{
  constructor(){this.chunks=new Map();this.key=NaN;this.chunk=null;}
  _find(x,y,z,create){
    const key=((x>>4)+2048)*16777216+((y>>4)+2048)*4096+((z>>4)+2048);
    if(key===this.key)return this.chunk;
    let c=this.chunks.get(key);
    if(!c){if(!create)return null;c=new Int32Array(4096);this.chunks.set(key,c);}
    this.key=key;this.chunk=c;return c;
  }
  get(x,y,z){const c=this._find(x,y,z,false);return c?c[(y&15)<<8|(z&15)<<4|x&15]-1:-1;}
  set(x,y,z,i){this._find(x,y,z,true)[(y&15)<<8|(z&15)<<4|x&15]=i+1;}
}

/** Reads `entries` (iterable of ["x,y,z",type]) into flat arrays. `region` optionally limits the box (inclusive). */
export function* readCells(entries,size,{region=null}={}){
  const x=new Int16Array(size),y=new Int16Array(size),z=new Int16Array(size),t=new Uint16Array(size),types=[],index=new Map(),grid=new CellGrid();
  let n=0,seen=0;const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const [key,type] of entries){
    if(!(++seen&TICK))yield seen/size;
    const a=key.indexOf(','),b=key.indexOf(',',a+1),cx=+key.slice(0,a),cy=+key.slice(a+1,b),cz=+key.slice(b+1);
    if(region&&(cx<region.min[0]||cx>region.max[0]||cy<region.min[1]||cy>region.max[1]||cz<region.min[2]||cz>region.max[2]))continue;
    let id=index.get(type);if(id===undefined){id=types.length;types.push(type);index.set(type,id);}
    x[n]=cx;y[n]=cy;z[n]=cz;t[n]=id;grid.set(cx,cy,cz,n);n++;
    if(cx<min[0])min[0]=cx;if(cx>max[0])max[0]=cx;if(cy<min[1])min[1]=cy;if(cy>max[1])max[1]=cy;if(cz<min[2])min[2]=cz;if(cz>max[2])max[2]=cz;
  }
  return {n,x:x.subarray(0,n),y:y.subarray(0,n),z:z.subarray(0,n),t:t.subarray(0,n),types,grid,min,max};
}

// ── Placement records ────────────────────────────────────────────────────────
// Stamped prefabs and schematics become ordinary blocks in the world map. These
// compact records only remember which cells belonged together, so an export can
// put them back into one named folder. Runs along +X: x,y,z,length,typeIndex.
export function encodePlacement(id,name,meta,cells){
  const types=[],index=new Map(),list=[];
  for(const [key,type] of cells){const p=key.split(',').map(Number);let t=index.get(type);if(t===undefined){t=types.length;types.push(type);index.set(type,t);}list.push([p[0],p[1],p[2],t]);}
  list.sort((a,b)=>a[1]-b[1]||a[2]-b[2]||a[0]-b[0]);
  const runs=[];let last=null;
  for(const c of list){if(last&&last[1]===c[1]&&last[2]===c[2]&&last[4]===c[3]&&last[0]+last[3]===c[0])last[3]++;else runs.push(last=[c[0],c[1],c[2],1,c[3]]);}
  return {id,name:String(name).slice(0,80),kind:meta?.kind==='prefab'?'prefab':'schematic',type:String(meta?.type||'').slice(0,20),types,runs:runs.map(r=>r.join(' ')).join(',')};
}
/** Keeps only well-formed records from an opened project; anything else is ignored, never fatal. */
export function sanitizePlacements(list){
  if(!Array.isArray(list))return [];
  return list.filter(p=>p&&typeof p==='object'&&typeof p.id==='string'&&typeof p.name==='string'&&Array.isArray(p.types)&&p.types.every(t=>typeof t==='string')&&typeof p.runs==='string'&&/^[-\d ,]*$/.test(p.runs)).slice(-2000)
    .map(p=>({id:p.id.slice(0,60),name:p.name.slice(0,80),kind:p.kind==='prefab'?'prefab':'schematic',type:String(p.type||'').slice(0,20),types:p.types,runs:p.runs}));
}
/** Indices of the cells of `record` that still belong to it in the current world. */
function placementCells(record,C){
  const same=[],other=[];let total=0;
  for(const run of record.runs.split(',')){
    if(!run)continue;const [x,y,z,len,type]=run.split(' ').map(Number);
    for(let k=0;k<len;k++){total++;const i=C.grid.get(x+k,y,z);if(i<0)continue;(C.types[C.t[i]]===record.types[type]?same:other).push(i);}
  }
  // Recoloured or repaired parts still belong to a mostly intact build. Once most of
  // it is gone (new terrain was generated there), only exact matches are trusted.
  return same.length*2>=total?same.concat(other):same.length*10>=total?same:[];
}

// ── Segmentation ─────────────────────────────────────────────────────────────
const N6=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],N26=[];
for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let c=-1;c<=1;c++)if(a||b||c)N26.push([a,b,c]);
const colKey=(x,z)=>(x+2048)*4096+(z+2048);

/**
 * Assigns every cell to a named mesh. Returns {part,unit,parts,stats}: `part[i]` is
 * an index into `parts` (-1 = excluded, treated as air), `unit[i]` identifies the
 * building / tree / terrain body, so a separately movable unit keeps closed sides.
 * `include` switches categories; `looks` tells which blocks are see-through.
 */
export function* segmentWorld(C,info,{placements=[],include={},biomes=[],root,looks}){
  const S={C,info,looks,include,part:new Int32Array(C.n).fill(-1),unit:new Int32Array(C.n),own:new Int32Array(C.n).fill(-1),kind:new Uint8Array(C.n),
    base:new Uint8Array(C.n),label:new Int32Array(C.n),queue:new Int32Array(C.n),parts:[],units:0,biomes,
    stats:{terrain:0,water:0,buildings:0,trees:0,prefabs:0,schematics:0,plants:0,cells:C.n,excluded:0}};
  const span=Math.max(C.max[0]-C.min[0],C.max[2]-C.min[2])+1;
  S.region=span<=64?0:span<=160?32:64;
  for(let i=0;i<C.n;i++)S.kind[i]=info[C.t[i]].kind;
  const homes=homeGroups(root),prefabRoot=lazyGroup(root,'Prefabs & schematics',CATEGORY_COLOR.prefabs);
  const used=new Map(),unique=name=>{const k=(used.get(name)||0)+1;used.set(name,k);return k>1?name+' ('+k+')':name;};
  // Later stamps overwrite earlier ones, exactly as they do in the world.
  const stamped=[];
  for(const p of placements){const list=placementCells(p,C);if(list.length){const id=stamped.length;for(const i of list)S.own[i]=id;stamped.push({p,list});}yield 0;}
  for(let id=0;id<stamped.length;id++){
    const {p}=stamped[id],list=Int32Array.from(stamped[id].list.filter(i=>S.own[i]===id));
    if(!list.length)continue;
    yield .05+.25*id/stamped.length;
    const name=unique(p.name.replace(/\.(json|schem|schematic|vf|vfsh|bloxd|bloxdschem|bloxsd|bschem|litematic|nbt)$/i,''));
    if(p.kind==='prefab'&&p.type==='tree'){if(include.vegetation!==false)S.stats.trees++;yield* treeUnit(S,list,homes.trees(),name,'vegetation');}
    else if(p.kind==='prefab'&&p.type==='rock'){const g=homes.terrain('Rocks'),u=++S.units;for(const i of list)assign(S,i,partFor(S,g,name,u,'terrain',boundsOrigin(S,list)));}
    else if(p.kind==='prefab'){if(include.prefabs!==false)S.stats.prefabs++;yield* structureUnit(S,list,prefabRoot(),name,'prefabs');}
    else{
      const group=groupNode(name,{origin:boundsOrigin(S,list),color:CATEGORY_COLOR.prefabs});
      if(include.prefabs===false)for(const i of list)drop(S,i);
      else{S.stats.schematics++;prefabRoot().children.push(group);yield* segmentCells(S,id,list,homeGroups(group));flatten(group);}
    }
  }
  const free=[];for(let i=0;i<C.n;i++)if(S.own[i]<0)free.push(i);
  yield .35;
  yield* segmentCells(S,-1,Int32Array.from(free),homes);
  return S;
}

function lazyGroup(parent,name,color,origin){let g=null;return()=>g||(parent.children.push(g=groupNode(name,{color,origin:origin||parent.origin,open:true})),g);}
/** Category folders are created in a fixed order so every export reads the same way. */
function homeGroups(parent){
  const make={},sub=new Map();
  for(const k of ['terrain','buildings','vegetation','water'])make[k]=lazyGroup(parent,CATEGORY_NAME[k],CATEGORY_COLOR[k]);
  const nested=(cat,name)=>{const key=cat+':'+name;if(!sub.has(key))sub.set(key,lazyGroup(make[cat](),name,CATEGORY_COLOR[cat]));return sub.get(key)();};
  return {terrain:n=>n?nested('terrain',n):make.terrain(),buildings:n=>n?nested('buildings',n):make.buildings(),vegetation:n=>n?nested('vegetation',n):make.vegetation(),water:()=>make.water(),trees:()=>nested('vegetation','Trees')};
}
/** A schematic that is just one house should not hide it under Buildings > House 1. */
function flatten(group){
  if(group.children.length===1&&group.children[0].kind==='group')group.children=group.children[0].children;
  if(group.children.length===1&&group.children[0].kind==='group')group.children=group.children[0].children;
}
function partFor(S,parent,name,unit,category,origin,order){
  const cache=parent.parts||(Object.defineProperty(parent,'parts',{value:new Map(),enumerable:false}),parent.parts),key=name+'|'+unit;
  let id=cache.get(key);
  if(id===undefined){
    id=S.parts.length;const node=meshNode(name,{origin:origin||parent.origin,color:CATEGORY_COLOR[category],order});
    S.parts.push({node,unit,category});parent.children.push(node);cache.set(key,id);
  }
  return id;
}
function drop(S,i){S.part[i]=-1;S.stats.excluded++;}
function assign(S,i,part){const p=S.parts[part];if(S.include[p.category]===false)drop(S,i);else{S.part[i]=part;S.unit[i]=p.unit;}}
function bounds(S,list){const {x,y,z}=S.C,b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(const i of list){if(x[i]<b[0])b[0]=x[i];if(y[i]<b[1])b[1]=y[i];if(z[i]<b[2])b[2]=z[i];if(x[i]>b[3])b[3]=x[i];if(y[i]>b[4])b[4]=y[i];if(z[i]>b[5])b[5]=z[i];}return b;}
/** Pivot: bottom centre of the occupied box, in Blockbench units. */
function boundsOrigin(S,list){const b=bounds(S,list);return [(b[0]+b[3]+1)*UNITS_PER_BLOCK/2,b[1]*UNITS_PER_BLOCK,(b[2]+b[5]+1)*UNITS_PER_BLOCK/2];}
const regionName=(S,x,z)=>S.region?' x'+Math.floor(x/S.region)*S.region+' z'+Math.floor(z/S.region)*S.region:'';
const isGround=k=>k===KIND.SOIL||k===KIND.ROCK,isMass=k=>isGround(k)||k===KIND.BUILT;

/** Marks the contiguous solid run that starts at the lowest solid cell of each column: the ground. */
function* baseRuns(S,list,at){
  const {x,y,z}=S.C,{kind,base}=S,low=new Map(),top=new Map(),columns=new Map();let tick=0;
  for(const i of list){
    if(!(++tick&TICK))yield;
    base[i]=0;if(!isMass(kind[i]))continue;
    const k=colKey(x[i],z[i]),a=low.get(k),b=top.get(k);if(a===undefined||y[i]<a)low.set(k,y[i]);if(b===undefined||y[i]>b)top.set(k,y[i]);
  }
  for(const [k,y0] of low){
    if(!(++tick&TICK))yield;
    const cx=Math.floor(k/4096)-2048,cz=k%4096-2048;let cy=y0,soil=null;
    for(let i;(i=at(cx,cy,cz))>=0&&isMass(kind[i]);cy++){base[i]=1;if(kind[i]===KIND.SOIL)soil=cy;}
    columns.set(k,{run:cy-1,soil,open:cy-1===top.get(k)});
  }
  return columns;
}

function* segmentCells(S,owner,list,home){
  const {x,y,z,t}=S.C,{kind,base,own,label,queue,info,stats}=S,grid=S.C.grid,ground=++S.units;
  const at=(a,b,c)=>{const i=grid.get(a,b,c);return i>=0&&own[i]===owner?i:-1;};
  let tick=0;
  let columns=yield* baseRuns(S,list,at);
  // Landscapes may be made of building blocks (alien and volcanic biomes use concrete).
  // A material counts as ground when it is open-air surface over a large area and
  // there is no real soil underneath it.
  if(columns.size>=256){
    const cover=new Map(),inBase=new Map(),total=new Map();
    for(const i of list)if(kind[i]===KIND.BUILT){total.set(t[i],(total.get(t[i])||0)+1);if(base[i])inBase.set(t[i],(inBase.get(t[i])||0)+1);}
    for(const [k,c] of columns){
      if(!(++tick&TICK))yield;
      if(!c.open||c.soil!==null)continue;
      const cx=Math.floor(k/4096)-2048,cz=k%4096-2048,seen=new Set();
      for(let cy=c.run,i;(i=at(cx,cy,cz))>=0&&base[i];cy--)if(kind[i]===KIND.BUILT)seen.add(t[i]);
      for(const type of seen)cover.set(type,(cover.get(type)||0)+1);
    }
    const promoted=new Set([...cover].filter(([type,n])=>n>=columns.size*.25&&inBase.get(type)>=total.get(type)*.7).map(e=>e[0]));
    // Their trees are made of odd materials too (blue concrete trunks, wool leaves).
    const counts=new Map();for(const i of list)counts.set(t[i],(counts.get(t[i])||0)+1);
    const typeIndex=id=>S.C.types.indexOf(id),logs=new Set(),leaves=new Set();
    for(const b of S.biomes){
      const s=typeIndex(b.surface),l=typeIndex(b.log),f=typeIndex(b.leaves);
      if(s<0||l<0||f<0||(counts.get(s)||0)<100||!(promoted.has(s)||isGround(info[s].kind)))continue;
      if(info[l].kind===KIND.BUILT&&!promoted.has(l))logs.add(l);if(info[f].kind===KIND.BUILT)leaves.add(f);
    }
    if(promoted.size||logs.size){
      for(const i of list){
        if(!(++tick&TICK))yield;
        if(logs.has(t[i]))kind[i]=KIND.LOG;else if(leaves.has(t[i])&&!(base[i]&&promoted.has(t[i])))kind[i]=KIND.LEAF;else if(promoted.has(t[i])&&base[i])kind[i]=KIND.ROCK;
      }
      columns=yield* baseRuns(S,list,at);
    }
  }
  for(const i of list)label[i]=0;
  let labels=0;
  const flood=(start,member,steps)=>{ // breadth-first component; members get label `labels`
    const id=++labels;let head=0,tail=0;queue[tail++]=start;label[start]=id;
    while(head<tail){const i=queue[head++];for(const [a,b,c] of steps){const j=at(x[i]+a,y[i]+b,z[i]+c);if(j>=0&&!label[j]&&member(j)){label[j]=id;queue[tail++]=j;}}}
    return queue.slice(0,tail);
  };

  // Trees: a trunk with leaves around it. Leaves go to the nearest trunk, so a
  // forest with touching crowns still splits into individual trees.
  const trees=[],treeOf=new Map();
  for(const i of list){
    if(!(++tick&TICK))yield;
    if(kind[i]!==KIND.LOG||label[i])continue;
    const logs=flood(i,j=>kind[j]===KIND.LOG,N26);let leaf=0,built=0,foot=logs[0];
    for(const j of logs){if(y[j]<y[foot])foot=j;for(const [a,b,c] of N6){const n=at(x[j]+a,y[j]+b,z[j]+c);if(n>=0){if(kind[n]===KIND.LEAF)leaf++;else if(kind[n]===KIND.BUILT)built++;}}}
    if(leaf>=3&&built<=leaf*1.5){treeOf.set(label[i],trees.length);trees.push({foot,cells:[...logs]});}
  }
  {
    let head=0,tail=0;
    for(const tree of trees)for(const j of tree.cells)queue[tail++]=j;
    for(let end=tail,depth=0;depth<8&&head<tail;depth++){
      for(end=tail;head<end;){
        if(!(++tick&TICK))yield;
        const i=queue[head++];
        for(const [a,b,c] of N26){const j=at(x[i]+a,y[i]+b,z[i]+c);if(j>=0&&!label[j]&&kind[j]===KIND.LEAF){label[j]=label[i];queue[tail++]=j;trees[treeOf.get(label[i])].cells.push(j);}}
      }
    }
  }
  const isTree=i=>treeOf.has(label[i]);
  yield .45;

  // Buildings: connected man-made blocks, plus floating rock and spare logs.
  const structures=[],loose=[],paths=[],pieces=[],pieceOf=new Map();
  const candidate=j=>!isTree(j)&&(kind[j]===KIND.BUILT||kind[j]===KIND.LOG||isGround(kind[j])&&!base[j]);
  // Trunks that turned out not to be trees keep a label from the first pass.
  for(const i of list)if(kind[i]===KIND.LOG&&!isTree(i))label[i]=0;
  for(const i of list){
    if(!(++tick&TICK))yield;
    if(label[i]||!candidate(i))continue;
    let cells=flood(i,candidate,N26),made=0;
    for(const j of cells)if(kind[j]===KIND.BUILT||kind[j]===KIND.LOG)made++;
    if(!made){for(const j of cells)label[j]=0;labels--;for(const j of cells)label[j]=-1;continue;} // overhanging terrain
    // A paved path or plaza lies flush in the ground: it is part of the terrain.
    let skin=0,edge=0,flush=0;
    for(const j of cells){
      const below=at(x[j],y[j]-1,z[j]),c=columns.get(colKey(x[j],z[j]));if(base[j]&&c.run===y[j]&&below>=0&&isGround(kind[below]))skin++;
      for(const [a,,c2] of [N6[0],N6[1],N6[4],N6[5]]){const n=at(x[j]+a,y[j],z[j]+c2);if(n>=0&&label[n]===label[j])continue;edge++;if(n>=0&&isGround(kind[n]))flush++;}
    }
    if(skin>=cells.length*.85&&flush>=edge*.5){paths.push(...cells);continue;}
    const box=bounds(S,cells);let walls=0;
    if(made>=24){
      // Stone walls stand directly on the ground, so they look like terrain. Rock above
      // the soil line that touches the building (and stays in its footprint) joins it.
      const b=box,more=[],inside=j=>x[j]>=b[0]-1&&x[j]<=b[3]+1&&z[j]>=b[2]-1&&z[j]<=b[5]+1;
      let work=[...cells];
      while(work.length){const j=work.pop();for(const [a,d,c] of N6){const n=at(x[j]+a,y[j]+d,z[j]+c);if(n<0||label[n]||kind[n]!==KIND.ROCK||!inside(n))continue;const col=columns.get(colKey(x[n],z[n]));if(!col||col.soil===null||y[n]<=col.soil)continue;label[n]=label[j];more.push(n);work.push(n);}}
      if(more.length)cells=Int32Array.from([...cells,...more]);walls=more.length;
    }
    pieceOf.set(label[i],pieces.length);pieces.push({cells,box,walls,to:pieces.length});
  }
  // Floor, roof, doors and windows that only meet through such a stone wall are one
  // building, as long as they share a footprint (neighbouring houses do not).
  const rootOf=n=>{while(pieces[n].to!==n)n=pieces[n].to=pieces[pieces[n].to].to;return n;};
  for(let n=0;n<pieces.length;n++){
    if(!pieces[n].walls)continue;
    const a=pieces[n];
    for(const j of a.cells){
      if(!(++tick&TICK))yield;
      if(kind[j]!==KIND.ROCK)continue;
      for(const [d,e,f] of N6){
        const m=at(x[j]+d,y[j]+e,z[j]+f);if(m<0||label[m]===label[j])continue;
        const o=pieceOf.get(label[m]);if(o===undefined||rootOf(o)===rootOf(n))continue;
        const b=pieces[o].box,near=pieces[o].cells.length<12?1:0;
        if(b[0]<=a.box[3]+near&&b[3]>=a.box[0]-near&&b[2]<=a.box[5]+near&&b[5]>=a.box[2]-near)pieces[rootOf(o)].to=rootOf(n);
      }
    }
  }
  const joined=new Map();
  for(let n=0;n<pieces.length;n++){const r=rootOf(n);(joined.get(r)||joined.set(r,[]).get(r)).push(pieces[n].cells);}
  for(const parts of joined.values()){
    const cells=parts.length>1?Int32Array.from(parts.flatMap(c=>[...c])):parts[0];
    if(cells.length>=12)structures.push(cells);else loose.push(...cells);
  }
  yield .6;
  structures.sort((a,b)=>b.length-a.length);
  for(const s of structures.splice(150))loose.push(...s);
  let houses=0,others=0;
  const taken=new Uint8Array(S.C.n);
  for(const cells of structures){
    let doors=0,glass=0;for(const i of cells){taken[i]=1;const d=info[t[i]];if(d.door)doors++;if(d.glass)glass++;}
    const roles=structureRoles(S,cells),house=doors>0||glass>0&&roles.rooms>=6;
    if(S.include.buildings!==false)stats.buildings++;
    yield* structureUnit(S,cells,home.buildings(),house?'House '+(++houses):'Structure '+(++others),'buildings',roles);
  }
  // Single lamps, crates and other small pieces: one mesh per kind of block.
  if(loose.length&&S.include.buildings===false)for(const i of loose){taken[i]=1;drop(S,i);}
  else if(loose.length){
    const u=++S.units,count=new Map();for(const i of loose)count.set(info[t[i]].name,(count.get(info[t[i]].name)||0)+1);
    const named=new Set([...count].sort((a,b)=>b[1]-a[1]).slice(0,120).map(e=>e[0])),parent=home.buildings('Small builds');
    for(const i of loose){taken[i]=1;const name=info[t[i]].name;assign(S,i,partFor(S,parent,named.has(name)?name:'Other blocks',u,'buildings',[0,0,0]));}
  }
  yield .7;

  // Individual folders for a readable number of trees, area folders for forests.
  if(S.include.vegetation!==false)stats.trees+=trees.length;
  if(trees.length&&trees.length<=120){
    const counts=new Map();
    for(const tree of trees){
      const kindName=info[t[tree.foot]].kind===KIND.LOG?info[t[tree.foot]].name.replace(/ Log$| Stem$/,'').replace(/^Barkless /,''):'',base=kindName==='Mushroom'?'Giant mushroom':kindName?kindName+' tree':'Tree',n=(counts.get(base)||0)+1;counts.set(base,n);
      for(const i of tree.cells)taken[i]=1;
      yield* treeUnit(S,tree.cells,home.trees(),base+' '+n,'vegetation',tree.foot);
    }
  }else for(const tree of trees){
    if(!(++tick&TICK))yield;
    const area='Trees'+regionName(S,x[tree.foot],z[tree.foot]),parent=home.trees();
    let g=parent.children.find(c=>c.name===area);
    if(!g){const size=S.region||64,ox=Math.floor(x[tree.foot]/size)*size+size/2,oz=Math.floor(z[tree.foot]/size)*size+size/2;g=groupNode(area,{origin:[ox*UNITS_PER_BLOCK,0,oz*UNITS_PER_BLOCK],color:CATEGORY_COLOR.vegetation});parent.children.push(g);g.unit=++S.units;}
    for(const i of tree.cells){taken[i]=1;assign(S,i,partFor(S,g,kind[i]===KIND.LOG?'Trunks':'Leaves',g.unit,'vegetation'));}
  }
  yield .8;

  // Water and lava: one mesh per connected body.
  for(const [k,name] of [[KIND.WATER,'Water'],[KIND.LAVA,'Lava']]){
    const bodies=[];
    for(const i of list){if(!(++tick&TICK))yield;if(kind[i]!==k||label[i])continue;bodies.push(flood(i,j=>kind[j]===k,N6));}
    bodies.sort((a,b)=>b.length-a.length);
    bodies.forEach((cells,n)=>{const small=bodies.length>1&&(cells.length<4||n>=24),part=partFor(S,home.water(),small?name+' (small pools)':bodies.length===1?name:name+' '+(n+1),ground,'water',[0,0,0],k===KIND.WATER?'in_front':'default');for(const i of cells){taken[i]=1;assign(S,i,part);}});
    if(S.include.water!==false)stats.water+=bodies.length;
  }

  // Everything else: terrain by material, ground plants and loose leaves.
  const path=new Set(paths),terrainParts=new Map();
  for(const i of list){
    if(!(++tick&TICK))yield .85;
    if(taken[i])continue;
    const d=info[t[i]],rx=S.region?Math.floor(x[i]/S.region)+64:0,rz=S.region?Math.floor(z[i]/S.region)+64:0;
    if(kind[i]===KIND.PLANT||kind[i]===KIND.LEAF){
      if(kind[i]===KIND.PLANT&&S.include.vegetation!==false)stats.plants++;
      const name=kind[i]===KIND.LEAF?'Loose leaves':S.region?'Plants':d.name.replace(/_stage\d+$/,'');
      assign(S,i,partFor(S,home.vegetation('Plants'),name+regionName(S,x[i],z[i]),ground,'vegetation',[0,0,0]));continue;
    }
    const material=path.has(i)?'Paths':d.material,key=material+'|'+rx+'|'+rz;
    let part=terrainParts.get(key);
    if(part===undefined)terrainParts.set(key,part=S.region?partFor(S,home.terrain(material),material+regionName(S,x[i],z[i]),ground,'terrain',[0,0,0]):partFor(S,home.terrain(),material,ground,'terrain',[0,0,0]));
    assign(S,i,part);if(S.include.terrain!==false)stats.terrain++;
  }
}

function* treeUnit(S,list,parent,name,category,foot){
  const {x,y,z}=S.C,u=++S.units,origin=foot===undefined?boundsOrigin(S,list):[(x[foot]+.5)*UNITS_PER_BLOCK,y[foot]*UNITS_PER_BLOCK,(z[foot]+.5)*UNITS_PER_BLOCK];
  const g=groupNode(name,{origin,color:CATEGORY_COLOR[category]});parent.children.push(g);
  let tick=0;
  for(const i of list){if(!(++tick&TICK))yield;const k=S.kind[i];assign(S,i,partFor(S,g,k===KIND.LEAF?'Leaves':k===KIND.LOG||k===KIND.BUILT?'Trunk':'Details',u,category));}
}

const ROLES=['Floors','Walls','Windows','Doors','Roof','Details','Plants','Water'];
/** Reads a building the way a person would: what covers a room is roof, what it stands on is floor. */
function structureRoles(S,list){
  const {x,y,z,t,grid}=S.C,{info,kind}=S,roles=new Uint8Array(list.length).fill(1),columns=new Map(),own=new Set(list);
  for(let n=0;n<list.length;n++){
    const i=list[n],d=info[t[i]],k=kind[i];
    if(k===KIND.WATER||k===KIND.LAVA)roles[n]=7;else if(k===KIND.PLANT||k===KIND.LEAF)roles[n]=6;else if(d.door)roles[n]=3;else if(d.glass)roles[n]=2;else if(d.furniture)roles[n]=5;
    if(roles[n]<=2){const key=colKey(x[i],z[i]);(columns.get(key)||columns.set(key,[]).get(key)).push(n);}
  }
  let rooms=0,roofLow=Infinity,floorLow=Infinity;const roofs=[],set=(n,r)=>{if(roles[n]===1)roles[n]=r;};
  // Houses often stand straight on the grass. The ground is the floor of a covered column
  // when the build closes it off on at least three sides (so a bridge is not a room).
  const wallAt=(cx,cy,cz)=>own.has(grid.get(cx,cy,cz))||own.has(grid.get(cx,cy+1,cz));
  const groundBelow=i=>{
    let d=1;while(d<=24&&grid.get(x[i],y[i]-d,z[i])<0)d++;
    if(d<3||d>24)return null;
    const g=grid.get(x[i],y[i]-d,z[i]);if(own.has(g)||kind[g]!==KIND.SOIL&&kind[g]!==KIND.ROCK)return null;
    let sides=0;for(const n of [0,1,4,5])for(let k=1;k<=24;k++)if(wallAt(x[i]+N6[n][0]*k,y[g]+1,z[i]+N6[n][2]*k)){sides++;break;}
    return sides>=3?y[g]:null;
  };
  for(const col of columns.values()){
    col.sort((a,b)=>y[list[a]]-y[list[b]]);
    const ground=groundBelow(list[col[0]]);if(ground!==null)floorLow=Math.min(floorLow,ground);
    let gap=-1;for(let k=0;k+1<col.length;k++)if(y[list[col[k+1]]]-y[list[col[k]]]>=3){gap=k;set(col[k],0);floorLow=Math.min(floorLow,y[list[col[k]]]);}
    if(gap<0&&ground===null)continue;
    rooms++;col.roof=true;roofs.push(col);
    for(let k=col.length-1,run=0;k>gap&&run<3;k--,run++){if(k<col.length-1&&y[list[col[k+1]]]-y[list[col[k]]]!==1)break;set(col[k],4);roofLow=Math.min(roofLow,y[list[col[k]]]);}
  }
  // Eaves and ridges rest on walls: follow the roof surface sideways from the rooms.
  while(roofs.length){
    const col=roofs.pop(),top=list[col[col.length-1]];
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const next=columns.get(colKey(x[top]+a,z[top]+b));if(!next||next.roof)continue;const n=next[next.length-1],i=list[n];if(y[i]<roofLow||Math.abs(y[i]-y[top])>1)continue;next.roof=true;set(n,4);roofs.push(next);}
  }
  if(rooms)for(let n=0;n<list.length;n++)if(y[list[n]]<=floorLow)set(n,0);
  return {roles,rooms};
}
function* structureUnit(S,list,parent,name,category,known){
  const {roles,rooms}=known||structureRoles(S,list),u=++S.units,g=groupNode(name,{origin:boundsOrigin(S,list),color:CATEGORY_COLOR[category]});
  parent.children.push(g);
  const present=new Set(roles);
  const parts=ROLES.map((r,k)=>present.has(k)?partFor(S,g,k===1&&!rooms?'Blocks':r,u,category,null,k===7?'in_front':'default'):-1);
  let tick=0;for(let n=0;n<list.length;n++){if(!(++tick&TICK))yield;assign(S,list[n],parts[roles[n]]);}
}

// ── Meshing ──────────────────────────────────────────────────────────────────
// A block "look" is prepared once per block type by the caller:
//   {water, solid, opaque, full:[6 faces]|null, quads:[{p,uv,tex,hide}]|null}
// solid  = full cube without any see-through pixel: hides whatever it touches
// opaque = drawn single-sided; coincident faces of two such units do not flicker
// full[d]= {corners:[[s,t]…], uv0, du, dv, tex, flat}, UVs in texture pixels
const AXES=[[0,2,1],[0,2,1],[1,0,2],[1,0,2],[2,0,1],[2,0,1]]; // [normal, s, t] axis per direction
/** Should the face of cell i towards cell j be drawn? `d` is the direction index (even = positive). */
function faceVisible(S,i,j,d){
  if(j<0||S.part[j]<0)return true;
  const A=S.looks[S.C.t[i]],B=S.looks[S.C.t[j]];
  if(A.water)return !B.water&&!B.solid;
  if(B.solid)return A.opaque&&S.unit[i]!==S.unit[j];
  // Two touching see-through cubes share one plane: draw it once (two-sided) instead of twice.
  if(!A.solid&&!B.water&&B.full&&!B.solid&&!B.empty)return !(d&1);
  return true;
}

/**
 * Emits the visible faces of every assigned cell through `emit(part,p,uv,tex)`, with
 * p in blocks. With `merge`, equal coplanar neighbours inside a 16³ chunk become one
 * rectangle whose UVs run past the texture edge, i.e. the texture repeats per block.
 */
export function* meshCells(S,{merge=true,emit}){
  const {C,part,looks}=S,{x,y,z,t,grid}=C,mask=new Float64Array(6*4096),dirty=new Uint8Array(6*16);
  const step=[1,-1,256,-256,16,-16];
  let done=0;const chunks=[...grid.chunks.values()];
  for(const chunk of chunks){
    let first=-1,any=false;
    for(let e=0;e<4096;e++){
      const i=chunk[e]-1;if(i<0||part[i]<0)continue;
      if(first<0)first=i;
      const look=looks[t[i]];if(look.empty)continue;
      const lx=e&15,lz=e>>4&15,ly=e>>8;
      const near=d=>{
        const inside=d===0?lx<15:d===1?lx>0:d===2?ly<15:d===3?ly>0:d===4?lz<15:lz>0;
        return inside?chunk[e+step[d]]-1:grid.get(x[i]+N6[d][0],y[i]+N6[d][1],z[i]+N6[d][2]);
      };
      if(look.quads){
        for(const q of look.quads){
          if(q.hide>=0){const j=near(q.hide);if(j>=0&&part[j]>=0&&looks[t[j]].solid&&!(look.opaque&&S.unit[i]!==S.unit[j]))continue;}
          const p=q.p.slice();for(let k=0;k<p.length;k+=3){p[k]+=x[i];p[k+1]+=y[i];p[k+2]+=z[i];}
          emit(part[i],p,q.uv,q.tex);
        }
        continue;
      }
      const code=part[i]*65536+t[i]+1;
      for(let d=0;d<6;d++){
        if(!faceVisible(S,i,near(d),d))continue;
        const a=d>>1,layer=a===0?lx:a===1?ly:lz,s=a===0?lz:lx,v=a===1?lz:ly;
        mask[d*4096+layer*256+v*16+s]=code;dirty[d*16+layer]=1;any=true;
      }
    }
    if(any){
      const ox=x[first]>>4<<4,oy=y[first]>>4<<4,oz=z[first]>>4<<4,o=[ox,oy,oz];
      for(let d=0;d<6;d++)for(let layer=0;layer<16;layer++){
        if(!dirty[d*16+layer])continue;dirty[d*16+layer]=0;
        const m=d*4096+layer*256,[n,sa,ta]=AXES[d];
        for(let v=0;v<16;v++)for(let s=0;s<16;){
          const code=mask[m+v*16+s];if(!code){s++;continue;}
          let w=1,h=1;
          if(merge){
            while(s+w<16&&mask[m+v*16+s+w]===code)w++;
            grow:while(v+h<16){for(let k=0;k<w;k++)if(mask[m+(v+h)*16+s+k]!==code)break grow;h++;}
          }
          for(let b=0;b<h;b++)mask.fill(0,m+(v+b)*16+s,m+(v+b)*16+s+w);
          const type=(code-1)%65536,f=looks[type].full[d],p=[],uv=[];
          // Tiled UVs start at a whole tile so they stay close to the texture.
          const du=f.du,dv=f.dv,shift=[0,0];
          if(!f.flat)for(let c=0;c<2;c++){const low=Math.min(f.uv0[c],f.uv0[c]+du[c]*w)+Math.min(0,dv[c]*h);shift[c]=-Math.floor(low/f.size[c]+1e-6)*f.size[c];}
          for(let c=0;c<4;c++){
            const [cs,ct]=f.corners[c],q=[0,0,0];q[n]=o[n]+layer+(d&1?0:1);q[sa]=o[sa]+s+cs*w;q[ta]=o[ta]+v+ct*h;p.push(q[0],q[1],q[2]);
            if(f.flat)uv.push(f.flat[c*2],f.flat[c*2+1]);
            else uv.push(f.uv0[0]+du[0]*cs*w+dv[0]*ct*h+shift[0],f.uv0[1]+du[1]*cs*w+dv[1]*ct*h+shift[1]);
          }
          emit(Math.floor((code-1)/65536),p,uv,f.tex);
          s+=w;
        }
      }
    }
    if(!(++done&15))yield done/chunks.length;
  }
}
