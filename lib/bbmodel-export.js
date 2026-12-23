// Scene side of the Blockbench export. Reads the live studio scene (never writes to
// it) and turns it into a .bbmodel Blob: textures are collected and embedded, world
// blocks go through bbmodel-voxels.js, placed objects are converted with their own
// pivots, and bbmodel-format.js writes the file. Everything runs locally, in slices.
import * as THREE from 'three';
import { blockDefs, getBlockPrototype, textures as bankTextures, catalog } from './assets.js';
import { waterMaterial } from './water.js';
import { BIOMES, pick } from './terrain-brush.js';
import { groupNode, meshNode, pruneTree, walkTree, bbmodelPieces, UNITS_PER_BLOCK as U } from './bbmodel-format.js';
import { describeBlock, readCells, segmentWorld, meshCells, KIND, CATEGORY_COLOR } from './bbmodel-voxels.js';

/** Dialog switches: every category of world content and placed object can be left out. */
export const EXPORT_CATEGORIES={terrain:'Terrain',buildings:'Buildings',vegetation:'Trees & plants',water:'Water & lava',prefabs:'Prefabs & schematics',objects:'Placed objects',characters:'Characters'};
const FOLDER={terrain:'Terrain',buildings:'Buildings',prefabs:'Prefabs & schematics',vegetation:'Vegetation',water:'Water',objects:'Objects',characters:'Characters'};
const MAX_TEXTURE=4096,PALETTE=32;

// ── Textures ─────────────────────────────────────────────────────────────────
const toLinear=Float64Array.from({length:256},(_,i)=>{const c=i/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});
const toByte=v=>{v=Math.min(1,Math.max(0,v));return Math.round((v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055)*255);};
const canvasOf=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const context=c=>c.getContext('2d',{willReadFrequently:true});

/**
 * Collects every image the model needs, each one once. Blockbench draws texture
 * pixels as they are, so tints, vertex colours, opacity and alpha tests that the
 * studio applies in its materials are baked into the embedded copy.
 */
class TextureBank{
  constructor(names){this.names=names;this.images=new Map();this.keys=new Map();this.list=[];this.used=new Map();this.pages=[];this.colors=new Map();this.failed=new Set();}
  image(img){
    if(this.images.has(img))return this.images.get(img);
    let info=null;
    try{
      const w0=img.naturalWidth||img.width,h0=img.naturalHeight||img.height;
      if(w0&&h0){
        const k=Math.min(1,MAX_TEXTURE/Math.max(w0,h0)),w=Math.max(1,Math.round(w0*k)),h=Math.max(1,Math.round(h0*k)),canvas=canvasOf(w,h),ctx=context(canvas);
        if(img.data&&!(img instanceof HTMLElement)){
          if(img.data.length!==w0*h0*4||!(img.data instanceof Uint8Array||img.data instanceof Uint8ClampedArray))throw new Error('unsupported pixel format');
          const raw=canvasOf(w0,h0);context(raw).putImageData(new ImageData(new Uint8ClampedArray(img.data),w0,h0),0,0);ctx.drawImage(raw,0,0,w,h);
        }else ctx.drawImage(img,0,0,w,h);
        const data=ctx.getImageData(0,0,w,h).data;let solid=true,binary=true;
        for(let i=3;i<data.length;i+=4){const a=data[i];if(a!==255){solid=false;if(a){binary=false;break;}}}
        const src=typeof img.src==='string'&&k===1&&img.src.startsWith('data:image/png;base64,')?img.src:null;
        info={id:this.images.size,w,h,data,solid,binary,src,canvas,name:this.names.get(img)||'texture'};
      }
    }catch{info=null;}
    if(!info)this.failed.add(this.names.get(img)||'an image');
    this.images.set(img,info);return info;
  }
  _name(name){const n=(this.used.get(name)||0)+1;this.used.set(name,n);return n>1?name+' '+n:name;}
  /** tint: linear rgb factors. Returns the texture entry (with its `index`). */
  textured(info,{tint,opacity,cutoff,blend,double}){
    const plain=tint.every(v=>Math.abs(v-1)<.002),t=plain?'':tint.map(v=>v.toFixed(3)).join('/');
    // What the renderer would do with alpha: cut it, blend it, or ignore it completely.
    const mode=info.solid?(blend&&opacity<1?'blend':'solid'):blend?'blend':cutoff>0?(info.binary?'binary':'cut'+cutoff):'opaque';
    const o=mode==='blend'?opacity:1,key=[info.id,t,mode,o.toFixed(3),double].join('|');
    let e=this.keys.get(key);if(e)return e;
    let source=info.src;
    if(!source||!plain||mode==='opaque'||mode.startsWith('cut')||o<1){
      const canvas=canvasOf(info.w,info.h),ctx=context(canvas),im=ctx.createImageData(info.w,info.h),d=im.data,s=info.data,min=cutoff*255;
      for(let i=0;i<d.length;i+=4){
        for(let c=0;c<3;c++)d[i+c]=plain?s[i+c]:toByte(toLinear[s[i+c]]*tint[c]);
        d[i+3]=mode==='opaque'||mode==='solid'?255:mode==='blend'?Math.round(s[i+3]*o):s[i+3]>=min?255:0;
      }
      ctx.putImageData(im,0,0);source=canvas.toDataURL('image/png');
    }
    e={index:this.list.length,name:this._name(info.name),width:info.w,height:info.h,source,double,opaque:!double&&(mode==='opaque'||mode==='solid')};
    this.list.push(e);this.keys.set(key,e);return e;
  }
  /** Untextured surfaces share small palette images: one pixel per colour. rgb is linear. */
  color(rgb,alpha,double){
    const c=[toByte(rgb[0]),toByte(rgb[1]),toByte(rgb[2]),Math.round(Math.min(1,Math.max(0,alpha))*255)],key=c.join('|')+'|'+double;
    let hit=this.colors.get(key);if(hit)return hit;
    const kind=(double?'d':'f')+(c[3]<255?'t':'');
    let page=this.pages.find(p=>p.kind===kind&&p.n<PALETTE*PALETTE);
    if(!page){const canvas=canvasOf(PALETTE,PALETTE);page={kind,n:0,canvas,entry:{index:this.list.length,name:this._name('colors'),width:PALETTE,height:PALETTE,source:'',double,opaque:kind==='f'}};this.pages.push(page);this.list.push(page.entry);}
    const x=page.n%PALETTE,y=Math.floor(page.n/PALETTE);page.n++;
    const ctx=context(page.canvas),im=ctx.createImageData(1,1);im.data.set(c);ctx.putImageData(im,x,y);
    hit={entry:page.entry,uv:[x+.25,y+.25,x+.25,y+.75,x+.75,y+.75,x+.75,y+.25]};this.colors.set(key,hit);return hit;
  }
  finish(wrap){for(const p of this.pages)p.entry.source=p.canvas.toDataURL('image/png');for(const e of this.list)e.wrap=wrap;return this.list;}
}

/** The studio's water is a shader. This paints an equivalent still tile from its colours for a given depth. */
function waterTile(depth){
  const size=16,canvas=canvasOf(size,size),ctx=context(canvas),im=ctx.createImageData(size,size),uni=waterMaterial().uniforms,shallow=uni.uShallow.value,deep=uni.uDeep.value,sky=uni.uSkyColor.value,tau=Math.PI*2/size;
  const mix=Math.min(1,depth/5)*.85+.05;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const wave=Math.sin(x*tau+Math.sin(y*tau)*1.4)*.5+Math.sin((x+y*2)*tau+1.1)*.3+Math.sin(y*3*tau+Math.sin(x*tau)*2)*.2,crest=wave>.62?.16:wave>.3?.05:0,i=(y*size+x)*4;
    ['r','g','b'].forEach((k,c)=>{const v=(shallow[k]*(1-mix)+deep[k]*mix)*.8+sky[k]*.2;im.data[i+c]=toByte(v*(1+wave*.08)+crest*(1-v));});im.data[i+3]=Math.round(255*Math.min(.92,.64+mix*.2+crest*.3));
  }
  ctx.putImageData(im,0,0);return canvas;
}

// ── Geometry conversion ──────────────────────────────────────────────────────
class Converter{
  constructor(names){this.names=names;this.bank=new TextureBank(names);this.water=new Map();this.notes=new Map();}
  note(text){this.notes.set(text,(this.notes.get(text)||0)+1);}
  waterMaterial(depth){
    if(!this.water.has(depth)){const canvas=waterTile(depth);this.names.set(canvas,depth>2?'water deep':depth>1?'water':'water shallow');this.water.set(depth,new THREE.MeshBasicMaterial({map:new THREE.Texture(canvas),transparent:true,side:THREE.DoubleSide}));}
    return this.water.get(depth);
  }
  /** Resolves a three.js material (times an optional linear colour) for one polygon. uv: normalized pairs. */
  surface(material,color,uv){
    if(material.isShaderMaterial){
      if(material.uniforms===waterMaterial().uniforms)material=this.waterMaterial(1);
      else{this.note('A custom shader material was exported as a plain colour.');material={color:new THREE.Color(.6,.6,.6),side:material.side,opacity:1};}
    }
    const base=material.color||{r:1,g:1,b:1},tint=[base.r*(color?.[0]??1),base.g*(color?.[1]??1),base.b*(color?.[2]??1)];
    const double=material.side===THREE.DoubleSide,blend=!!material.transparent,opacity=blend?material.opacity??1:1,map=material.map,info=map?.image?this.bank.image(map.image):null;
    if(!info||!uv){const c=this.bank.color(tint,opacity,double);return {entry:c.entry,flat:c.uv};}
    map.updateMatrix();
    const v=new THREE.Vector2(),px=[];
    for(let i=0;i<uv.length;i+=2){v.set(uv[i],uv[i+1]).applyMatrix3(map.matrix);px.push(v.x*info.w,(map.flipY?1-v.y:v.y)*info.h);}
    let spread=0;for(let i=2;i<px.length;i+=2)spread=Math.max(spread,Math.abs(px[i]-px[0]),Math.abs(px[i+1]-px[1]));
    if(spread<1e-3){ // the polygon samples one pixel (edges of extruded sprites): use that colour
      const x=Math.min(info.w-1,Math.max(0,Math.floor(px[0]))),y=Math.min(info.h-1,Math.max(0,Math.floor(px[1]))),i=(y*info.w+x)*4,d=info.data;
      const c=this.bank.color([toLinear[d[i]]*tint[0],toLinear[d[i+1]]*tint[1],toLinear[d[i+2]]*tint[2]],blend?opacity*d[i+3]/255:1,double);return {entry:c.entry,flat:c.uv};
    }
    // glTF models may tile: bring the polygon back next to the image.
    for(let c=0;c<2;c++){const s=c?info.h:info.w;let low=Infinity;for(let i=c;i<px.length;i+=2)low=Math.min(low,px[i]);const k=Math.floor(low/s+1e-6);if(k)for(let i=c;i<px.length;i+=2)px[i]-=k*s;}
    return {entry:this.bank.textured(info,{tint,opacity,cutoff:material.alphaTest||0,blend,double}),uv:px};
  }
  /**
   * Polygons of a BufferGeometry: triangle pairs that form a flat quad with a continuous
   * texture become one quad, which is what makes the result pleasant to edit.
   * Returns [{p,uv,entry}] with p transformed by `matrix`.
   */
  polygons(geometry,materials,{matrix=null,color=null,mesh=null}={}){
    const pos=geometry.attributes.position,uvs=geometry.attributes.uv,col=geometry.attributes.color,index=geometry.index,count=index?index.count:pos.count,at=i=>index?index.getX(i):i;
    const groups=geometry.groups.length&&Array.isArray(materials)?geometry.groups:[{start:0,count,materialIndex:0}],list=Array.isArray(materials)?materials:[materials];
    const v=new THREE.Vector3(),out=[],flip=!!matrix&&matrix.determinant()<0,deform=mesh&&(mesh.isSkinnedMesh||geometry.morphAttributes?.position?.length);
    const point=i=>{if(deform)mesh.getVertexPosition(i,v);else v.fromBufferAttribute(pos,i);if(matrix)v.applyMatrix4(matrix);return [v.x,v.y,v.z];};
    const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const tri=i=>{const c=[at(i),at(i+1),at(i+2)];return {c,p:c.map(point),t:c.map(k=>uvs?[uvs.getX(k),uvs.getY(k)]:[0,0])};};
    for(const g of groups){
      const material=list[g.materialIndex??0]||list[0];if(!material||material.visible===false)continue;
      const end=Math.min(count,g.start+(g.count===Infinity?count:g.count)),tinted=material.vertexColors&&col;
      for(let i=g.start;i+2<end;){
        const A=tri(i);i+=3;
        let p=A.p,t=A.t;const n=cross(sub(p[1],p[0]),sub(p[2],p[0])),area=Math.hypot(...n);
        if(!(area>1e-12))continue;
        const shade=T=>{const s=[0,0,0];for(const k of T.c){s[0]+=col.getX(k)/3;s[1]+=col.getY(k)/3;s[2]+=col.getZ(k)/3;}return s.map(x=>Math.round(x*32)/32);};
        const tone=tinted?shade(A):null;
        if(i+2<end){
          const B=tri(i),eps=Math.sqrt(area)*1e-4,same=(a,b)=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])<eps;
          // The shared edge a→b of A runs b→a in B; B's third corner goes between them.
          for(let e=0;e<3;e++){
            const a=e,b=(e+1)%3,o=(e+2)%3,k=[0,1,2].find(k=>same(B.p[k],p[b])&&same(B.p[(k+1)%3],p[a]));if(k===undefined)continue;
            const q=B.p[(k+2)%3],qt=B.t[(k+2)%3],near=(x,y)=>Math.abs(x[0]-y[0])+Math.abs(x[1]-y[1])<1e-4;
            const m=cross(sub(B.p[1],B.p[0]),sub(B.p[2],B.p[0]));
            if(dot(n,m)<area*Math.hypot(...m)*.99999)break;
            if(!near(B.t[k],t[b])||!near(B.t[(k+1)%3],t[a]))break;
            // Convex, and the texture mapping of A continues over B?
            const Q=[p[a],q,p[b],p[o]];if([0,1,2,3].some(j=>dot(n,cross(sub(Q[(j+1)%4],Q[j]),sub(Q[(j+2)%4],Q[(j+1)%4])))<=area*1e-6))break;
            const u=sub(p[b],p[a]),w=sub(p[o],p[a]),d=sub(q,p[a]),uu=dot(u,u),uw=dot(u,w),ww=dot(w,w),du=dot(d,u),dw=dot(d,w),D=uu*ww-uw*uw,s=(du*ww-dw*uw)/D,r=(dw*uu-du*uw)/D;
            if(!near([0,1].map(c=>t[a][c]+(t[b][c]-t[a][c])*s+(t[o][c]-t[a][c])*r),qt))break;
            if(tone&&shade(B).some((x,j)=>x!==tone[j]))break;
            p=Q;t=[t[a],qt,t[b],t[o]];i+=3;break;
          }
        }
        const mix=tone||color?[0,1,2].map(c=>(tone?.[c]??1)*(color?.[c]??1)):null,s=this.surface(material,mix,uvs?t.flat():null);
        let uv=s.flat?s.flat.slice(0,p.length*2):s.uv;
        // Reverse for mirrored transforms and for materials that only show their back.
        if(flip!==(material.side===THREE.BackSide)){p=p.slice().reverse();if(!s.flat){const r=[];for(let k=uv.length-2;k>=0;k-=2)r.push(uv[k],uv[k+1]);uv=r;}}
        out.push({p:p.flat(),uv,entry:s.entry,flat:!!s.flat});
      }
    }
    return out;
  }
  /** Prepares a block type for the voxel mesher (see bbmodel-voxels.js, "look"). */
  look(geometry,materials,def,water=false){
    const polys=this.polygons(geometry,materials,{matrix:new THREE.Matrix4().makeTranslation(.5,.5,.5)});
    if(!polys.length)return {empty:true,quads:[]};
    const opaque=polys.every(q=>q.entry.opaque),full=(water||def.fullCube)&&polys.length===6?this.cubeFaces(polys):null;
    if(full)return {full,opaque,water,solid:!!def.occludes&&opaque};
    const quads=polys.map(q=>{
      let hide=-1;for(let d=0;d<6&&hide<0;d++){const a=d>>1,side=d&1?0:1;let on=true;for(let k=a;k<q.p.length;k+=3)if(Math.abs(q.p[k]-side)>1e-4){on=false;break;}if(on)hide=d;}
      return {p:q.p,uv:q.uv,tex:q.entry.index,hide};
    });
    return {quads,opaque,water,solid:false};
  }
  /** The six faces of a full cube as "corner order + UV steps per block", or null if they are not simple. */
  cubeFaces(polys){
    const AX=[[0,2,1],[0,2,1],[1,0,2],[1,0,2],[2,0,1],[2,0,1]],full=[];
    for(const q of polys){
      if(q.p.length!==12)return null;
      let d=-1;for(let k=0;k<6;k++){const a=k>>1,side=k&1?0:1;if([0,3,6,9].every(o=>Math.abs(q.p[o+a]-side)<1e-6))d=k;}
      if(d<0||full[d])return null;
      const [,s,t]=AX[d],corners=[],uv={};
      for(let c=0;c<4;c++){const cs=Math.round(q.p[c*3+s]),ct=Math.round(q.p[c*3+t]);corners.push([cs,ct]);uv[cs+','+ct]=[q.uv[c*2],q.uv[c*2+1]];}
      if(Object.keys(uv).length!==4)return null;
      const size=[q.entry.width,q.entry.height],uv0=uv['0,0'],du=uv['1,0'].map((v,c)=>v-uv0[c]),dv=uv['0,1'].map((v,c)=>v-uv0[c]);
      if(!q.flat){const whole=x=>[0,1].every(c=>{const k=Math.abs(x[c])/size[c];return k<1e-4||Math.abs(k-1)<1e-4;});if(!whole(du)||!whole(dv))return null;}
      full[d]={corners,uv0,du,dv,size,tex:q.entry.index,flat:q.flat?q.uv:null};
    }
    return full;
  }
}

// ── Placed objects ───────────────────────────────────────────────────────────
const Q=()=>new THREE.Quaternion(),V=()=>new THREE.Vector3(),M=()=>new THREE.Matrix4();
/** Blockbench applies group rotations in ZYX order, in degrees. */
export function eulerZYX(q){const e=new THREE.Euler().setFromQuaternion(q,'ZYX');return [e.x,e.y,e.z].map(THREE.MathUtils.radToDeg);}

/**
 * Coordinate frame of one outliner group. Blockbench stores geometry in the UNROTATED
 * pose and turns each group around its pivot, parents last. `rest` maps the object's
 * local space to that pose; `turn` is the rotation all groups up to here add up to.
 */
function frameFor(object,parent){
  const W=object.matrixWorld,t=V(),q=Q(),s=V();W.decompose(t,q,s);
  const check=M().compose(t,q,s),size=Math.max(Math.abs(s.x),Math.abs(s.y),Math.abs(s.z),1e-9);
  // A non-uniformly scaled parent can shear its children; no group rotation can express
  // that, so the shape is baked and the group itself stays unrotated.
  const sheared=check.elements.some((v,i)=>i<12&&Math.abs(v-W.elements[i])>size*1e-4)||!(Math.min(Math.abs(s.x),Math.abs(s.y),Math.abs(s.z))>0);
  const above=parent?.turn||Q(),turn=sheared?above.clone():q,origin=parent?V().setFromMatrixPosition(W).applyMatrix4(parent.inverse).applyMatrix4(parent.rest):t.clone();
  const linear=W.clone().setPosition(0,0,0),rest=M().makeTranslation(origin.x,origin.y,origin.z).multiply(M().makeRotationFromQuaternion(turn.clone().invert())).multiply(linear);
  return {inverse:W.clone().invert(),rest,turn,origin:[origin.x*U,origin.y*U,origin.z*U],rotation:eulerZYX(above.clone().invert().multiply(turn))};
}
const isJunk=o=>o.userData.lightMarker||o.isLight||o.name==='Joint overlay';

function* convertRecord(ctx,record,parentGroup,parentFrame,category){
  const {conv,byRoot,records}=ctx,root=record.root;
  root.updateWorldMatrix(true,true);
  const visible=root.visible!==false,color=CATEGORY_COLOR[category];
  let hidden=!visible;
  const open=(object,name,group,frame)=>{const f=frameFor(object,frame),g=groupNode(name,{origin:f.origin,rotation:f.rotation,color,visible:!hidden});group.children.push(g);return [g,f];};
  const [group,frame]=open(root,record.type==='block'?record.name.replace(/\|.*$/,''):record.name,parentGroup,parentFrame);
  if(record.type==='tree'||record.type==='rock'){if(yield* convertBlocks(ctx,root,group,frame,color,!hidden))return finish(parentGroup,group);}
  let part=0;
  const visit=function*(object,g,f){
    if(isJunk(object))return;
    if(object!==root){
      if(object.visible===false)return;
      const other=byRoot.get(object);
      if(other){if(records.has(other))yield* convertRecord(ctx,other,g,f,category);return;}
      // Joints, armour pieces and held items keep their own pivot; a plain wrapper around one mesh is folded into it.
      if(object.userData.jointId)[g,f]=open(object,object.name||'Part',g,f);
      else if(object.userData.armorSlot||object.userData.asset&&object.children.length){
        const above=g;[g,f]=open(object,object.name||'Part',g,f);
        for(const child of object.children)yield* visit(child,g,f);
        finish(above,g);return;
      }
    }
    if(object.isMesh){
      const name=object.userData.part?object.name.replace(/ mesh$/,''):object.name||object.geometry.name||(part?conv.names.get([object.material].flat()[0]?.map?.image)||record.name+' part '+(part+1):record.name).replace(/\|.*$/,''),mesh=meshNode(name,{origin:g.origin,color,visible:!hidden});part++;
      const water=[object.material].flat().some(m=>m.uniforms&&m.uniforms===waterMaterial().uniforms);if(water)mesh.order='in_front';
      const matrix=M().makeScale(U,U,U).multiply(f.rest).multiply(f.inverse).multiply(object.matrixWorld);
      if(!(object.isInstancedMesh&&(yield* convertVoxels(ctx,object,mesh,matrix)))){
        const each=object.isInstancedMesh?object.count:1,m=M(),c=new THREE.Color();
        for(let i=0;i<each;i++){
          let local=matrix,tint=null;
          if(object.isInstancedMesh){object.getMatrixAt(i,m);local=matrix.clone().multiply(m);if(object.instanceColor){object.getColorAt(i,c);tint=[c.r,c.g,c.b];}}
          for(const q of conv.polygons(object.geometry,object.material,{matrix:local,color:tint,mesh:object}))mesh.faces.add(q.p,q.uv,q.entry.index);
          if(!(i&31))yield 0;
        }
      }
      if(mesh.faces.count)g.children.push(mesh);
    }else if(object.isPoints)ctx.skip('Particle effects',record.name);
    else if(object.isSprite||object.isLine)ctx.skip('Lines & sprites',record.name);
    for(const child of object.children)yield* visit(child,g,f);
  };
  yield* visit(root,group,frame);
  finish(parentGroup,group);
}
/**
 * An object that is a single mesh becomes that mesh: same pivot and rotation, one click less.
 * Only for turns around one axis: Blockbench 5.2 applies combined rotations of groups in ZYX
 * order but of mesh elements in XYZ order, so those stay on the group.
 */
function finish(parent,group){
  if(!pruneTree(group)){parent.children.splice(parent.children.indexOf(group),1);return;}
  const only=group.children[0];
  if(group.children.length===1&&only.kind==='mesh'&&group.rotation.filter(v=>Math.abs(v)>1e-4).length<2){only.name=group.name;only.rotation=group.rotation;only.origin=group.origin;parent.children[parent.children.indexOf(group)]=only;}
}
/** Runs a loose set of cells through the voxel mesher into `emit(part,p,uv,tex)`. */
function* meshLoose(entries,size,looksFor,partOf,emit){
  const C=yield* readCells(entries,size),S={C,part:new Int32Array(C.n),unit:new Int32Array(C.n),looks:C.types.map(looksFor)};
  for(let i=0;i<C.n;i++)S.part[i]=partOf(C.types[C.t[i]]);
  yield* meshCells(S,{merge:true,emit});
}
/** Placed trees and rocks are small block builds: hide inner faces and split them into named parts. */
function* convertBlocks(ctx,root,group,frame,color,visible){
  const meshes=[];let plain=true;
  root.traverse(o=>{if(o!==root&&ctx.byRoot.has(o))plain=false;else if(o.isMesh){if(o.isInstancedMesh&&o.userData.cells&&o.parent===root)meshes.push(o);else plain=false;}});
  if(!plain||!meshes.length)return false;
  const cells=[],byType=new Map(),nodes=[],parts=new Map(),toRest=M().makeScale(U,U,U).multiply(frame.rest),v=V();
  for(const m of meshes){byType.set(m.userData.block,m);for(const c of m.userData.cells)cells.push([c.join(','),m.userData.block]);}
  const partOf=type=>{const d=describeBlock(blockDefs[type]),name=d.kind===KIND.LEAF?'Leaves':d.kind===KIND.LOG?'Trunk':'Blocks';if(!parts.has(name)){parts.set(name,nodes.length);nodes.push(meshNode(name,{origin:group.origin,color,visible}));}return parts.get(name);};
  const flip=toRest.determinant()<0;
  yield* meshLoose(cells,cells.length,type=>{const m=byType.get(type);return ctx.conv.look(m.geometry,m.material,blockDefs[type]);},partOf,(part,p,uv,tex)=>add(nodes[part],p,uv,tex,toRest,v,flip));
  group.children.push(...nodes.filter(n=>n.faces.count));return true;
}
function add(node,p,uv,tex,matrix,v,flip){
  const out=[],t=[];const n=p.length/3;
  for(let k=0;k<n;k++){const i=flip?n-1-k:k;v.set(p[i*3],p[i*3+1],p[i*3+2]).applyMatrix4(matrix);out.push(v.x,v.y,v.z);t.push(uv[i*2],uv[i*2+1]);}
  node.faces.add(out,t,tex);
}
/** Voxelised models: equal boxes on a regular grid, one colour each. Inner faces disappear, flat colour areas merge. */
function* convertVoxels(ctx,object,mesh,matrix){
  const geometry=object.geometry,material=object.material;
  if(geometry.type!=='BoxGeometry'||!object.instanceColor||Array.isArray(material)||material.map||object.count<2)return false;
  const m=M(),e=m.elements,c=new THREE.Color(),raw=[],axis=[new Set(),new Set(),new Set()];
  for(let i=0;i<object.count;i++){object.getMatrixAt(i,m);if(Math.abs(e[1])+Math.abs(e[2])+Math.abs(e[4])+Math.abs(e[6])+Math.abs(e[8])+Math.abs(e[9])>1e-6)return false;object.getColorAt(i,c);raw.push([e[12],e[13],e[14],toByte(c.r)<<16|toByte(c.g)<<8|toByte(c.b)]);for(let a=0;a<3;a++)axis[a].add(Math.round(e[12+a]*1e5)/1e5);if(!(i&4095))yield 0;}
  let cell=Infinity;for(const set of axis){const s=[...set].sort((a,b)=>a-b);for(let i=1;i<s.length;i++)if(s[i]-s[i-1]>1e-4)cell=Math.min(cell,s[i]-s[i-1]);}
  if(!Number.isFinite(cell)||Math.abs(geometry.parameters.width/cell-1)>.03)return false;
  const min=axis.map(s=>Math.min(...s)),entries=new Map();
  for(const r of raw){const k=[0,1,2].map(a=>(r[a]-min[a])/cell);if(k.some(v=>Math.abs(v-Math.round(v))>.02))return false;entries.set(k.map(Math.round).join(','),r[3]);}
  const box=new THREE.BoxGeometry(1,1,1),place=matrix.clone().multiply(M().makeTranslation(min[0]-cell/2,min[1]-cell/2,min[2]-cell/2)).multiply(M().makeScale(cell,cell,cell)),v=V(),flip=place.determinant()<0,solid={fullCube:true,occludes:true};
  const base=new THREE.MeshBasicMaterial({side:material.side,transparent:material.transparent,opacity:material.opacity});
  yield* meshLoose(entries,entries.size,rgb=>{const own=base.clone();own.color.setRGB(toLinear[rgb>>16]*material.color.r,toLinear[rgb>>8&255]*material.color.g,toLinear[rgb&255]*material.color.b,THREE.LinearSRGBColorSpace);return ctx.conv.look(box,own,solid);},()=>0,(_,p,uv,tex)=>add(mesh,p,uv,tex,place,v,flip));
  return true;
}
const categoryOf=r=>r.type==='character'?'characters':r.type==='tree'?'vegetation':'objects';

// ── Export ───────────────────────────────────────────────────────────────────
function* build(options){
  const {name='environment',world,placements=[],objects=[],groups=[],region=null,include={},merge=true,names=new Map(),extraNotes=[]}=options;
  const conv=new Converter(names),root=groupNode('Environment',{open:true}),skipped=new Map();
  const report=(stage,value)=>({stage,value});
  for(const [key,tex] of Object.entries(bankTextures))if(tex?.image&&!names.has(tex.image))names.set(tex.image,catalog.textureMeta?.[key]?.name?.replace(/\.png$/i,'')||key);
  let blocks=0,S=null,missing=0;
  if(world&&world.size){
    let C;{const g=readCells(world,world.size,{region});let r;while(!(r=g.next()).done)yield report('Reading blocks',.05*r.value);C=r.value;}
    blocks=C.n;
    if(C.n){
      const info=C.types.map(t=>describeBlock(blockDefs[t]||{id:t})),depths=waterDepths(C);
      const looks=[];
      for(const type of C.types){
        const def=blockDefs[type];let look;
        try{
          if(type==='water')look=conv.look(new THREE.BoxGeometry(1,1,1),conv.waterMaterial(1),{},true);
          else{const proto=getBlockPrototype(type);look=conv.look(proto.geometry,proto.materials,def);}
        }catch{look={empty:true,quads:[]};missing++;}
        looks.push(look);yield report('Preparing textures',.05+.05*looks.length/C.types.length);
      }
      const biomes=Object.values(BIOMES).map(b=>({surface:pick(b.surface),log:pick(b.log),leaves:pick(b.leaves)}));
      {const g=segmentWorld(C,info,{placements,include,biomes,root,looks});let r;while(!(r=g.next()).done)yield report('Sorting blocks into folders',.1+.25*(r.value||0));S=r.value;}
      // Deeper water is darker in the studio, so each water column gets the tile of its depth.
      const deep=new Map();
      for(const [i,d] of depths){if(d===1)continue;if(!deep.has(d)){deep.set(d,looks.length);looks.push(conv.look(new THREE.BoxGeometry(1,1,1),conv.waterMaterial(d),{},true));}C.t[i]=deep.get(d);}
      const emit=(part,p,uv,tex)=>{for(let k=0;k<p.length;k++)p[k]*=U;S.parts[part].node.faces.add(p,uv,tex);};
      for(const v of meshCells(S,{merge,emit}))yield report('Building geometry',.35+.35*v);
    }
  }
  // Placed objects keep their own pivot and rotation.
  const chosen=objects.filter(r=>include[categoryOf(r)]!==false),byRoot=new Map(objects.map(r=>[r.root,r])),records=new Set(chosen);
  const ctx={conv,byRoot,records,skip:(what,who)=>{if(!skipped.has(what))skipped.set(what,new Set());skipped.get(what).add(who);}};
  const nested=r=>{for(let o=r.root.parent;o;o=o.parent){const p=byRoot.get(o);if(p&&records.has(p))return true;}return false;};
  const folders=new Map();
  const folder=c=>{let f=root.children.find(n=>n.kind==='group'&&n.name===FOLDER[c]);if(!f)root.children.push(f=groupNode(FOLDER[c],{color:CATEGORY_COLOR[c]}));return f;};
  const child=(parent,name,c)=>{let g=parent.children.find(n=>n.kind==='group'&&n.name===name);if(!g)parent.children.push(g=groupNode(name,{color:CATEGORY_COLOR[c]}));return g;};
  const holder=(r,c)=>{
    const g=groups.find(g=>g.id===r.groupId||g.members?.includes(r.id));if(!g)return r.type==='tree'?child(folder(c),'Trees',c):folder(c);
    const key=g.id+c;if(!folders.has(key)){const own=chosen.filter(o=>g.members.includes(o.id)),mid=V();for(const o of own){o.root.updateWorldMatrix(true,false);mid.add(V().setFromMatrixPosition(o.root.matrixWorld));}mid.divideScalar(own.length||1);const n=groupNode(g.name,{origin:[mid.x*U,mid.y*U,mid.z*U],color:CATEGORY_COLOR[c]});folder(c).children.push(n);folders.set(key,n);}
    return folders.get(key);
  };
  let done=0;
  for(const r of chosen){
    yield report('Converting objects',.7+.1*done++/chosen.length);
    if(['point-light','spot-light'].includes(r.type)){ctx.skip('Lights',r.name);continue;}
    if(r.type==='particles'){ctx.skip('Particle effects',r.name);continue;}
    if(nested(r))continue;
    const c=categoryOf(r);
    for(const _ of convertRecord(ctx,r,holder(r,c),null,c))yield report('Converting objects',.7+.1*done/chosen.length);
  }
  pruneTree(root);
  const order=Object.values(FOLDER);root.children.sort((a,b)=>order.indexOf(a.name)-order.indexOf(b.name));
  for(const c of root.children)c.open=c.children?.length<=14;
  // Area meshes ("Grass x-64 z32") read best in map order.
  const area=n=>/ x(-?\d+) z(-?\d+)$/.exec(n.name);
  walkTree(root,n=>n.children?.sort((a,b)=>{const p=area(a),q=area(b);return p&&q?a.name.slice(0,p.index).localeCompare(b.name.slice(0,q.index))||p[1]-q[1]||p[2]-q[2]:0;}));
  let meshes=0,groupsOut=0,faces=0;const usedTex=new Set();
  walkTree(root,n=>{if(n.kind==='group')groupsOut++;else{meshes++;faces+=n.faces.count;for(const t of n.faces.tex)usedTex.add(t);}});
  if(!meshes)throw new Error('There is nothing to export with these settings. Tick at least one category that is in the scene.');
  // Categories that were switched off (or hidden blocks) may leave textures nobody uses.
  const all=conv.bank.finish(merge?'repeat':'limited'),remap=new Map(),textures=all.filter((t,i)=>usedTex.has(i)&&remap.set(i,remap.size));
  walkTree(root,n=>{if(n.kind==='mesh')for(let i=0;i<n.faces.tex.length;i++)n.faces.tex[i]=remap.get(n.faces.tex[i]);});
  // Text is handed over to Blobs regularly so a big scene never exists twice in memory.
  const parts=[];let text=[],length=0,written=0;
  for(const piece of bbmodelPieces({name,root,textures})){
    text.push(piece);length+=piece.length;if(piece.length>1)written++;
    if(length>4e6){parts.push(new Blob([text.join('')]));text=[];length=0;}
    yield report('Writing file',.8+.19*Math.min(1,written/(meshes+textures.length+3)));
  }
  parts.push(text.join(''));
  const notes=[...extraNotes];
  if(missing)notes.push(missing+' block type(s) have no public model and stay invisible, as in the studio.');
  if(conv.bank.failed.size)notes.push('Some images could not be read and were replaced by a plain colour: '+[...conv.bank.failed].slice(0,4).join(', ')+'.');
  notes.push(...conv.notes.keys());
  return {blob:new Blob(parts,{type:'application/json'}),stats:{blocks,meshes,groups:groupsOut,faces,textures:textures.length,world:S?.stats||null,objects:chosen.length},
    skipped:[...skipped].map(([what,who])=>({what,names:[...who]})),notes,root};
}
/** Depth class of every water cell: 1 shallow, 2 medium, 4 deep (column height, as the water shader measures it). */
function waterDepths(C){
  const id=C.types.indexOf('water'),out=new Map();if(id<0)return out;
  const cols=new Map();for(let i=0;i<C.n;i++)if(C.t[i]===id){const k=C.x[i]+','+C.z[i],c=cols.get(k);if(!c)cols.set(k,[C.y[i],C.y[i]]);else{c[0]=Math.min(c[0],C.y[i]);c[1]=Math.max(c[1],C.y[i]);}}
  for(let i=0;i<C.n;i++)if(C.t[i]===id){const c=cols.get(C.x[i]+','+C.z[i]),d=c[1]-c[0]+1;out.set(i,d<=1?1:d<=3?2:4);}
  return out;
}

/**
 * Exports the scene. Resolves to {blob, stats, skipped, notes}. Work happens in slices
 * of about 12 ms, so the page keeps painting; `signal` (AbortSignal) cancels it.
 */
export async function exportBBModel(options,{onProgress=()=>{},signal=null,slice=12}={}){
  const run=build(options),pause=()=>new Promise(r=>setTimeout(r,0));
  let last=0,step=run.next();
  while(!step.done){
    const until=performance.now()+slice;
    while(!step.done&&performance.now()<until)step=run.next();
    if(signal?.aborted)throw new DOMException('Export cancelled.','AbortError');
    if(step.done)break;
    const now=performance.now();if(now-last>60){last=now;onProgress(step.value.value,step.value.stage);}
    await pause();
  }
  onProgress(1,'Done');return step.value;
}
