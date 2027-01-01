import { decodeReplay, prepareReplayWorld, isReplayFileName, REPLAY_TICKS_PER_SECOND } from './bloxd-replay.js';
import { loadReplaySkin } from './replay-skins.js';

const $ = selector => document.querySelector(selector);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Find a replay in a drag data transfer when the browser exposes file names. */
export function replayFileFromDataTransfer(dataTransfer){
  if(!dataTransfer)return null;
  for(const file of [...(dataTransfer.files || [])])if(isReplayFileName(file.name))return file;
  for(const item of [...(dataTransfer.items || [])]){
    if(item.kind !== 'file')continue;
    let file=null;try{file=item.getAsFile();}catch{}
    if(file&&isReplayFileName(file.name))return file;
  }
  return null;
}

/**
 * Small, single-purpose import dialog. The bridge owns all scene mutation;
 * this module only reads the file, decodes/culls it, loads optional skins and
 * reports progress. No second export path or timeline implementation is added.
 */
export function initReplayImport(bridge){
  const dialog=$('#replay-dialog'),fileInput=$('#replay-file'),start=$('#replay-import');
  const radius=$('#replay-radius'),optimization=$('#replay-optimization');
  let pending=null,busy=false;

  function syncSettings(){
    $('#replay-radius-value').textContent=radius.value+' blocks';
    $('#replay-optimization-value').textContent=+optimization.value?'+'+optimization.value+'%':'Off';
  }
  function setBusy(value){
    busy=value;
    for(const element of [start,$('#replay-choose'),radius,optimization,$('#replay-cancel'),dialog.querySelector('.dialog-close')])element.disabled=value;
    start.textContent=value?'Importing…':'Import';
  }
  function open(file){
    if(busy)return;
    if(!file||!isReplayFileName(file.name)){bridge.toast('Choose a .bloxdreplay replay file.');return;}
    if(file.size>20*1024*1024){bridge.toast(file.name+': please use a replay under 20 MB.');return;}
    pending=file;
    $('#replay-file-name').textContent=file.name+' · '+(file.size<1048576?Math.max(1,Math.round(file.size/1024))+' KB':(file.size/1048576).toFixed(1)+' MB');
    $('#replay-state').textContent='Ready to import.';
    start.disabled=false;syncSettings();
    if(!dialog.open)dialog.showModal();
  }
  function choose(){if(!busy){fileInput.value='';fileInput.click();}}

  async function run(){
    if(!pending||busy)return;
    if(bridge.isBusy()){bridge.toast('Wait for the current project or import to finish.');return;}
    const file=pending,area=clamp(+radius.value||32,4,128),optimizationValue=clamp(+optimization.value||0,0,100);
    setBusy(true);$('#replay-state').textContent='Reading replay…';
    // Yield once so the progress text is painted before a large Avro pass.
    await new Promise(resolve=>setTimeout(resolve,20));
    try{
      const bytes=new Uint8Array(await file.arrayBuffer());
      const decoded=decodeReplay(file.name,bytes,{radius:area,resolveBlock:bridge.resolveBlock});
      $('#replay-state').textContent='Culling hidden blocks and collecting players…';
      const world=prepareReplayWorld(decoded,{isSolid:bridge.isSolid,cull:true});
      const players=await Promise.all(decoded.players.map(async player=>({...player,skinSource:player.skin,skin:await loadReplaySkin(player.skin)})));
      $('#replay-state').textContent='Building the scene and timeline…';
      const result=await bridge.apply({file,decoded,world,players,radius:area,optimization:optimizationValue/100});
      dialog.close();
      bridge.toast(result?.message||'Replay imported · '+decoded.players.length+' players · '+world.total.toLocaleString()+' visible blocks · '+REPLAY_TICKS_PER_SECOND+' ticks/second.');
    }catch(error){
      console.error('Replay import failed',error);
      $('#replay-state').textContent='Could not import: '+error.message;
      bridge.toast('Replay import failed: '+error.message);
    }finally{setBusy(false);if(!dialog.open)pending=null;}
  }

  fileInput.onchange=event=>{const file=event.target.files?.[0];event.target.value='';if(file)open(file);};
  $('#replay-choose').onclick=choose;
  start.onclick=run;
  $('#replay-cancel').onclick=()=>{if(!busy)dialog.close();};
  radius.oninput=syncSettings;optimization.oninput=syncSettings;
  dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
  dialog.addEventListener('click',event=>{if(busy&&event.target===dialog){event.preventDefault();event.stopImmediatePropagation();}},true);
  dialog.addEventListener('close',()=>{if(!busy)pending=null;});
  syncSettings();
  return {open,choose,run,get busy(){return busy;},get file(){return pending;}};
}
