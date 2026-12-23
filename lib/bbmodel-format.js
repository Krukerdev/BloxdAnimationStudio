// Native Blockbench project (.bbmodel) writer — pure data, no DOM and no three.js.
//
// Targets the Generic Model ("free") format, format_version 5.0, exactly as
// Blockbench 5.x itself writes it (checked against js/formats/bbmodel.js in 5.2.4):
//   • `groups` is a flat list holding the group data,
//   • `outliner` holds only {uuid,isOpen,children} nodes and element UUID strings,
//   • mesh vertices are relative to the element origin; everything else is absolute,
//   • mesh faces reference textures by INDEX and store UVs in texture pixels, v down,
//   • textures are embedded as data URLs, so the file has no external dependencies.
// The output is assembled as many small strings: one giant JSON.stringify would
// freeze the page and can exceed the engine's maximum string length.
export const BBMODEL_FORMAT_VERSION='5.0';
/** Blockbench's convention for block models: one block is 16 units wide. */
export const UNITS_PER_BLOCK=16;

/** RFC 4122 v4 id. crypto.randomUUID only exists in secure contexts (not on http LAN hosts). */
export function uuid4(){
  if(globalThis.crypto?.randomUUID)return crypto.randomUUID();
  const b=new Uint8Array(16);
  if(globalThis.crypto?.getRandomValues)crypto.getRandomValues(b);else for(let i=0;i<16;i++)b[i]=Math.random()*256;
  b[6]=b[6]&15|64;b[8]=b[8]&63|128;
  const h=[...b].map(v=>v.toString(16).padStart(2,'0')).join('');
  return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}

const round=v=>{const r=Math.round(v*1e4)/1e4;return Object.is(r,-0)?0:r;};
const vec=v=>v.map(round);
const cleanName=(name,fallback)=>String(name??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,120)||fallback;

/**
 * Growable polygon soup in absolute Blockbench units. Every face has 3 or 4
 * corners in counter-clockwise order (seen from the front), one UV pair per
 * corner in texture pixels, and a texture index (-1 = untextured).
 */
export class FaceList{
  constructor(){this.pos=[];this.uv=[];this.tex=[];this.corners=[];}
  get count(){return this.tex.length;}
  /** p: 9 or 12 numbers, uv: 6 or 8 numbers. */
  add(p,uv,tex){
    const n=p.length/3;
    for(let i=0;i<12;i++)this.pos.push(i<p.length?p[i]:0);
    for(let i=0;i<8;i++)this.uv.push(i<uv.length?uv[i]:0);
    this.tex.push(tex);this.corners.push(n);
  }
}

/** Outliner folder. `origin` is its pivot in absolute units, `rotation` in degrees (ZYX order). */
export function groupNode(name,{origin=[0,0,0],rotation=[0,0,0],color=0,visible=true,open=false}={}){
  return {kind:'group',uuid:uuid4(),name:cleanName(name,'Group'),origin,rotation,color,visible,open,children:[]};
}
/** Mesh element. `order`:'in_front' makes see-through geometry draw after solid geometry. */
export function meshNode(name,{origin=[0,0,0],rotation=[0,0,0],color=0,visible=true,order='default'}={}){
  return {kind:'mesh',uuid:uuid4(),name:cleanName(name,'Mesh'),origin,rotation,color,visible,order,faces:new FaceList()};
}

/** Drops groups that ended up without geometry; returns how many meshes remain below `node`. */
export function pruneTree(node){
  if(node.kind==='mesh')return node.faces.count?1:0;
  let n=0;node.children=node.children.filter(c=>{const k=pruneTree(c);n+=k;return k>0;});
  return n;
}
export function walkTree(node,visit,depth=0){visit(node,depth);for(const c of node.children||[])walkTree(c,visit,depth+1);}

/**
 * Serializes one mesh element. Corners that share a position share one vertex, so the
 * mesh stays editable. Yields empty strings as pause points, then the element JSON.
 */
export function* meshPieces(mesh){
  const {pos,uv,tex,corners}=mesh.faces,o=mesh.origin,ids=new Map(),vertices=[],faces=[];
  // Faces are ordered by texture: Blockbench starts a new draw call whenever the material changes.
  const order=Array.from({length:tex.length},(_,i)=>i).sort((a,b)=>tex[a]-tex[b]||a-b);
  let written=0;
  let step=0;
  for(const f of order){
    if(!(++step&2047))yield '';
    const keys=[],uvs=[];
    for(let c=0;c<corners[f];c++){
      const p=f*12+c*3,x=round(pos[p]-o[0]),y=round(pos[p+1]-o[1]),z=round(pos[p+2]-o[2]),at=x+','+y+','+z;
      let key=ids.get(at);
      if(!key){key='v'+ids.size.toString(36);ids.set(at,key);vertices.push('"'+key+'":['+at+']');}
      if(keys.includes(key))continue; // a collapsed corner turns the quad into a triangle
      keys.push(key);uvs.push('"'+key+'":['+round(uv[f*8+c*2])+','+round(uv[f*8+c*2+1])+']');
    }
    if(keys.length<3)continue;
    faces.push('"f'+(written++).toString(36)+'":{"uv":{'+uvs.join(',')+'},"vertices":["'+keys.join('","')+'"],"texture":'+(tex[f]<0?'null':tex[f])+'}');
  }
  const head={name:mesh.name,color:mesh.color,origin:vec(o),rotation:vec(mesh.rotation),export:true,visibility:mesh.visible,locked:false,render_order:mesh.order,shading:'flat',allow_mirror_modeling:true};
  yield JSON.stringify(head).slice(0,-1)+',"vertices":{'+vertices.join(',')+'},"faces":{'+faces.join(',')+'},"type":"mesh","uuid":"'+mesh.uuid+'"}';
}

function groupData(g){
  return {name:g.name,origin:vec(g.origin),rotation:vec(g.rotation),color:g.color,uuid:g.uuid,export:true,mirror_uv:false,isOpen:g.open,locked:false,visibility:g.visible,autouv:0};
}
function outlinerNode(g){
  return {uuid:g.uuid,isOpen:g.open,children:g.children.map(c=>c.kind==='mesh'?c.uuid:outlinerNode(c))};
}
/** texture: {name,width,height,source,double,wrap} → Blockbench texture entry. */
export function textureData(t,index){
  if(!/^data:image\/png;base64,/.test(t.source))throw new Error('Texture '+t.name+' is not an embedded PNG.');
  // uv_width / uv_height equal the image size: a different aspect ratio would be
  // interpreted as an animated texture strip.
  return {name:cleanName(t.name,'texture')+(/\.png$/i.test(t.name)?'':'.png'),folder:'',namespace:'',id:String(index),width:t.width,height:t.height,uv_width:t.width,uv_height:t.height,
    particle:false,layers_enabled:false,render_mode:'default',render_sides:t.double?'double':'front',wrap_mode:t.wrap||'repeat',
    visible:true,internal:true,saved:false,uuid:uuid4(),source:t.source};
}

/**
 * Yields the file as string pieces: `root` is a group node (or an array of nodes),
 * `textures` the list the faces index into. Pieces concatenate to valid JSON.
 */
export function* bbmodelPieces({name,root,textures}){
  const roots=Array.isArray(root)?root:[root],groups=[],meshes=[];
  for(const r of roots)walkTree(r,n=>{(n.kind==='mesh'?meshes:groups).push(n);});
  yield '{"meta":'+JSON.stringify({format_version:BBMODEL_FORMAT_VERSION,model_format:'free',box_uv:false})+
    ',"name":'+JSON.stringify(cleanName(name,'environment'))+',"resolution":{"width":16,"height":16},"elements":[';
  let first=true;
  for(const m of meshes){if(!first)yield ',';first=false;yield* meshPieces(m);}
  yield '],"groups":'+JSON.stringify(groups.map(groupData))+',"outliner":'+JSON.stringify(roots.map(r=>r.kind==='mesh'?r.uuid:outlinerNode(r)))+',"textures":[';
  first=true;
  for(let i=0;i<textures.length;i++){yield (first?'':',')+JSON.stringify(textureData(textures[i],i));first=false;}
  yield ']}';
}
