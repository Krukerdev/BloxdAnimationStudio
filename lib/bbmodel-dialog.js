// "Blockbench model" dialog: collects the export settings, runs the exporter with a
// progress bar and hands the finished .bbmodel to the browser's download.
import { exportBBModel, EXPORT_CATEGORIES } from './bbmodel-export.js';

const $=s=>document.querySelector(s);
const number=n=>n.toLocaleString();
const size=b=>b<1048576?Math.max(1,Math.round(b/1024))+' KB':(b/1048576).toFixed(1)+' MB';
const plural=(n,one,many=one+'s')=>number(n)+' '+(n===1?one:many);
/** Keeps letters of any language; only characters that file systems reject are replaced. */
export const modelFileName=name=>(String(name).replace(/[\u0000-\u001f<>:"/\\|?*]/g,'_').replace(/[. ]+$/,'').trim().slice(0,80)||'environment')+'.bbmodel';

/**
 * bridge: {scene():{name,world,placements,objects,groups,selection,zone,names,notes}, prepare(), download(blob,name), toast(text), blocked():string|null}
 */
export function initBBModelDialog(bridge){
  const dialog=$('#bbmodel-dialog'),start=$('#bbmodel-export'),scope=$('#bbmodel-scope'),nameInput=$('#bbmodel-name'),list=$('#bbmodel-include');
  let running=null,result=null,typedName=null;
  for(const [id,label] of Object.entries(EXPORT_CATEGORIES)){
    const row=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=true;box.value=id;row.append(box,label);list.append(row);
  }
  function release(){if(result?.url)URL.revokeObjectURL(result.url);result=null;$('#bbmodel-ready').hidden=true;}
  function busy(on){
    for(const el of dialog.querySelectorAll('input,select,#bbmodel-export'))el.disabled=on;
    $('#bbmodel-progress').hidden=!on;if(!on)syncScope();
  }
  /** Which boxes matter for the chosen scope: a block selection holds no objects, an object selection no terrain. */
  function syncScope(){
    const objectsOnly=scope.value==='objects',blocksOnly=scope.value==='zone';
    for(const box of list.querySelectorAll('input')){const isObject=['objects','characters'].includes(box.value);box.disabled=objectsOnly?!isObject&&box.value!=='vegetation':blocksOnly&&isObject;}
  }
  function open(){
    const why=bridge.blocked();if(why){bridge.toast(why);return;}
    bridge.prepare();
    const s=bridge.scene(),objects=scope.querySelector('[value=objects]'),zone=scope.querySelector('[value=zone]');
    if(!typedName)nameInput.value=s.name;
    objects.textContent=s.selection.length?'Selected objects only · '+(s.selection.length===1?s.selection[0].name:s.selection.length+' objects'):'Selected objects only · nothing selected';objects.disabled=!s.selection.length;
    zone.textContent=s.zone?'Selected block area · '+s.zone.region.size.join(' × '):'Selected block area · none selected';zone.disabled=!s.zone;
    if(scope.selectedOptions[0]?.disabled)scope.value='all';
    $('#bbmodel-state').textContent=plural(s.world.size,'block')+' and '+plural(s.objects.length,'object')+' in this scene.';
    release();busy(false);dialog.showModal();
  }
  async function run(){
    if(running)return;
    const s=bridge.scene(),name=nameInput.value.trim()||s.name,include={};
    for(const box of list.querySelectorAll('input'))include[box.value]=box.checked;
    release();busy(true);running=new AbortController();
    const label=$('#bbmodel-progress-label'),bar=$('#bbmodel-progress-bar');bar.value=0;label.textContent='Preparing…';
    try{
      const world=scope.value==='objects'?null:s.world,out=await exportBBModel({name,world,placements:s.placements,region:scope.value==='zone'?s.zone.region:null,
        objects:scope.value==='all'?s.objects:scope.value==='objects'?s.selection:[],groups:s.groups,include,merge:$('#bbmodel-faces').value==='merged',names:s.names,extraNotes:scope.value==='all'?s.notes:[]},
        {signal:running.signal,onProgress:(v,stage)=>{bar.value=v;label.textContent=stage+'… '+Math.round(v*100)+'%';}});
      const filename=modelFileName(name);
      result={...out,filename,url:URL.createObjectURL(out.blob)};
      show(result);bridge.download(out.blob,filename);
      bridge.toast(filename+' exported · '+plural(out.stats.meshes,'mesh','meshes')+' · open it in Blockbench with File › Open Model.');
    }catch(error){
      if(error.name==='AbortError'){$('#bbmodel-state').textContent='Export cancelled. Nothing was saved and your scene is unchanged.';}
      else{console.error(error);$('#bbmodel-state').textContent='Could not export: '+error.message;bridge.toast('Could not export the model: '+error.message);}
    }finally{running=null;busy(false);}
  }
  function show(r){
    const {stats}=r,w=stats.world,link=$('#bbmodel-download');link.href=r.url;link.download=r.filename;
    $('#bbmodel-filename').textContent=r.filename;$('#bbmodel-info').textContent=size(r.blob.size)+' · '+number(stats.faces)+' faces';
    const found=[];if(w){if(w.buildings)found.push(plural(w.buildings,'building'));if(w.prefabs)found.push(plural(w.prefabs,'prefab'));if(w.schematics)found.push(plural(w.schematics,'schematic'));if(w.trees)found.push(plural(w.trees,'tree'));if(w.water)found.push(plural(w.water,'water or lava area'));}
    const rows=[plural(stats.meshes,'mesh','meshes')+' in '+plural(stats.groups,'folder')+' · '+plural(stats.textures,'texture')+' inside the file'+(found.length?' · '+found.join(', '):'')+'.'];
    for(const s of r.skipped)rows.push('Not exported: '+s.what.toLowerCase()+' ('+s.names.slice(0,3).join(', ')+(s.names.length>3?' and '+(s.names.length-3)+' more':'')+'). Blockbench models only hold geometry.');
    rows.push(...r.notes);
    if(stats.faces>150000)rows.push('This is a large model. Blockbench can take a while to open it; hide folders you are not working on.');
    $('#bbmodel-report').replaceChildren(...rows.map(t=>{const li=document.createElement('li');li.textContent=t;return li;}));
    $('#bbmodel-ready').hidden=false;$('#bbmodel-state').textContent='Download started. If your browser blocked it, use the button above.';
    requestAnimationFrame(()=>$('#bbmodel-ready').scrollIntoView({block:'nearest'}));
  }
  nameInput.oninput=()=>{typedName=nameInput.value.trim();};
  scope.onchange=syncScope;start.onclick=run;
  $('#bbmodel-cancel').onclick=()=>running?.abort();
  dialog.addEventListener('cancel',e=>{if(running){e.preventDefault();running.abort();}});
  dialog.addEventListener('close',()=>{running?.abort();});
  return {open,run,get busy(){return !!running;},get result(){return result;}};
}
