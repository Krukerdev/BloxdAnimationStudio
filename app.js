import {sealMaterialBaseline,serializeSceneObject,prepareLoadedMaterials} from './lib/scene-materials.js';
import * as THREE from 'three';
import { CameraWorkspace } from './lib/camera-workspace.js';
import { migrateProject, recoveryStore, MAX_DURATION, PROJECT_VERSION, SCENE_VERSION } from './lib/project-format.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { TransformControls } from './vendor/controls/TransformControls.js';
import { GLTFExporter } from './vendor/exporters/GLTFExporter.js';
import { loadAssets, blockDefs, assetData, textures, toolNames, toolIcon, textureURL, makeTool, makeLamp, makeBlock, pixelTexture, toolTextureName, setToolLighting, decode64, catalog, itemDefs, blockIcon, fallbackIcon, renderAssetThumbnail, resolveBlock, baseTexture, updateAssetAnimations, getBlockPrototype } from './lib/assets.js';
import { VoxelWorld, createTree, createRock } from './lib/world.js';
import { encodePlacement, sanitizePlacements } from './lib/bbmodel-voxels.js';
import { initBBModelDialog } from './lib/bbmodel-dialog.js';
import { exportBBModel } from './lib/bbmodel-export.js';
import { JOINTS, createCharacter, copyPose, neutralPose, presetPose, applyPose, equip, ensurePoseExtras, partMove, setDetached, jointRootMatrix, rebasePose } from './lib/character.js';
import { ShortcutManager, SHORTCUT_ACTIONS, CONTEXT_LABELS, comboFromEvent, comboLabel, keyName, isModifierName, isTypingTarget } from './lib/shortcuts.js';
import { FLY_DEFAULTS, anglesFromDirection, directionFromAngles, applyLook, moveVector, smoothVelocity, PITCH_LIMIT } from './lib/fly-camera.js';
import { emptySelection, isSelected, selectOnly, toggleKey, rangeSelect, rectSelect, selectAll as selectAllKeys, selectedKeys, copyKeys, pasteKeys, moveKeys, deleteKeys, duplicateStart, clampDelta, round2 } from './lib/key-selection.js';
import { FILL_MAX_BLOCKS, resolvePlane, fillBox, describeBox, boxCells, normalAxis } from './lib/block-fill.js';
import { rigAdapter, topLevelParts } from './lib/rig.js';
import { CameraTrack, samplePose, sampleTransform, sampleScalar, putKey, KEY_EPS } from './lib/tracks.js';
import { bakeClip, bakeWalkPath, mirrorPose, planSequence, CLIP_DEFAULTS } from './lib/anim-clips.js';
import { BUILD_ORDERS, BUILD_ORDER_LABELS, BUILD_STYLES, BUILD_STYLE_LABELS, BUILD_EASES, BUILD_EASE_LABELS, MAX_ZONE_BLOCKS, ZONE_DEFAULTS, normalizeRegion, zoneCells, buildEntries, planBuild, planSummary, cameraPlan, zoneWarning } from './lib/cinematic-build.js';
import { PARTICLE_TYPES, createEmitter, setEmitterTexture, createImageObject, fxIcon } from './lib/fx.js';
import { interpolateRotation } from './lib/interpolation.js';
import { parseModel, voxelise } from './lib/importers.js';
import { setWaterTime, updateWaterEnv } from './lib/water.js';
import { readSchematicFile } from './lib/schematics.js';
import { isBloxdschem } from './lib/bloxdschem.js';
import { loadPrefabs, prefabAssets, prefabCells } from './lib/prefabs.js';
import { apply as applyBrush, topAt, BRUSH_TOOLS, BRUSH_LABELS } from './lib/terrain-brush.js';
import { generateTerrain } from './lib/terrain-gen.js';
import { wearArmor, armorSpec, ARMOR_SETS, ARMOR_SLOTS } from './lib/armor.js';
import { renderDistanceUniform, clampRenderDistance } from './lib/render-dist.js';
import { chooseVideoConfig, renderVideoFrames, renderRealtimeVideo } from './lib/video-export.js';
import { buildTimeline, timelineAt, fitRect, sanitizeTrim, MAX_ASSEMBLY_SECONDS } from './lib/video-editor.js';
import { Soundtrack } from './lib/audio.js';
import { plainState, stageEdit, mergeEdit, keyFromState, stateFromKey, validateDraft } from './lib/key-edit.js';
import { compilePlan, makeSceneContext } from './lib/ai-commands.js';
import { initPromptBuilder } from './lib/prompt-builder.js';
import { initTours } from './lib/studio-tour.js';
import { initChangelog } from './lib/changelog.js';
import { generateSceneCode } from './lib/scene-to-code.js';
import { initCodeStudio } from './lib/code-studio.js';
import { attachLightRig, applyLightConfig, normalizeLightConfig, disposeLightRig, disposeLightsOf, updateLightsAtTime, setLightVisualsHidden, lightMarker, LIGHT_PRESETS, MAX_EMITTER_LIGHTS, emitterLightCount, canAddEmitterLight } from './lib/lights.js';
import { applyMaterialSpec as applySpecToRoot, restoreOriginalMaterials, normalizeMaterialSpec, specHasContent, applyGlobalMaterialOverrides, materialOverrideEligible, globalOverrideSummary, resolveSpecTexture } from './lib/scene-materials.js';
import { normalizeAppearance, applyAppearance, appearanceSummary, SKIN_TINTS, tintHex } from './lib/character-look.js';
import { createMeshEditor, extractMeshParts } from './lib/mesh-editor.js';
import { listMeshAssets, saveMeshAsset, deleteMeshAsset, meshStorageEstimate } from './lib/mesh-assets.js';
import { SceneProject, DEFAULT_LIGHT, MAX_PROJECT_BYTES } from './lib/film-project.js';
import { FilmSceneRenderer } from './lib/film-scene-renderer.js';
import { initFilmWorkspace } from './lib/film-workspace.js';
import { disposeSceneRoots } from './lib/dispose-scene.js';
import { initThumbnailEditor } from './lib/thumbnail-editor.js';
import { MOB_AUDIT } from './lib/mob-audit-data.js';
import { initReplayImport, replayFileFromDataTransfer } from './lib/replay-import.js';
import { isBloxdReplayBytes, isReplayFileName } from './lib/bloxd-replay.js';
import { replayTimelineKeys } from './lib/replay-timeline.js';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const clone=v=>JSON.parse(JSON.stringify(v));
const deg=THREE.MathUtils.degToRad, rad=THREE.MathUtils.radToDeg, clamp=THREE.MathUtils.clamp;
const icon=(name)=>`<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const PANEL_CLASS={library:'panel-library',inspector:'panel-inspector',timeline:'panel-timeline'};
let toastTimer;
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3400);}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.hidden=true;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function safeName(name){return String(name).replace(/[^\w .-]/g,'_').slice(0,64)||'scene';}
function readDataURL(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});}
function transformOf(root){return{position:root.position.toArray(),rotation:[root.rotation.x,root.rotation.y,root.rotation.z],scale:root.scale.toArray()};}
function setTransform(root,t){root.position.fromArray(t.position);root.rotation.set(...t.rotation);root.scale.fromArray(t.scale);root.updateMatrixWorld(true);}

async function main(){
  await loadAssets(p=>{$('#load-progress').style.width=(p*100)+'%';});
  loadPrefabs();
  $('#load-message').textContent='Arranging the maple clearing…';
  const viewport=$('#viewport'),canvas=$('#scene');
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.13;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,4000);
  const orbit=new OrbitControls(camera,canvas);orbit.enableDamping=true;orbit.dampingFactor=.09;orbit.minDistance=1.2;orbit.maxDistance=1600;orbit.maxPolarAngle=Math.PI*.495;
  camera.position.set(15,12,19);orbit.target.set(0,1.5,0);orbit.update();
  const sun=new THREE.DirectionalLight(0xffe6b9,3.1);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.025;sun.shadow.bias=-.00008;
  Object.assign(sun.shadow.camera,{left:-70,right:70,top:70,bottom:-70,near:.5,far:300});sun.shadow.camera.updateProjectionMatrix();
  const hemi=new THREE.HemisphereLight(0xe8f4f5,0x84917c,1.5);scene.add(sun,sun.target,hemi);
  const light={az:-38,el:42,power:3.1,fill:1.5,color:'#ffe6b9',sky:'#c5d6d3',shadows:true,soft:true,fog:true,renderDist:125,toolLit:false,preset:'golden',keys:[],exposure:1.13,fogColor:null};
  const LIGHTS={
    golden:{az:-38,el:42,power:3.1,fill:1.5,color:'#ffe6b9',sky:'#c5d6d3'},
    day:{az:25,el:65,power:3.1,fill:1.7,color:'#fffaf0',sky:'#c2dce8'},
    night:{az:-65,el:38,power:.95,fill:.38,color:'#9bbaff',sky:'#263947'},
    studio:{az:-25,el:52,power:2.8,fill:1.85,color:'#ffffff',sky:'#d1d4cb'},
    sunrise:{az:75,el:12,power:2.4,fill:1.05,color:'#ffc890',sky:'#d6b9bd'},
    sunset:{az:-100,el:10,power:2.5,fill:.9,color:'#ffad78',sky:'#b98f9c'},
    moonlight:{az:-65,el:38,power:.7,fill:.32,color:'#a8c3ff',sky:'#202f48'},
    cinematic:{az:-48,el:28,power:2.6,fill:.7,color:'#ffddb2',sky:'#879eab'},
  };
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(1250,1250),new THREE.MeshStandardMaterial({color:0xabb9a9,roughness:1}));floor.rotation.x=-Math.PI/2;floor.position.y=-3.04;floor.receiveShadow=true;scene.add(floor);
  const world=new VoxelWorld().generate();scene.add(world.group);
  const objectGroup=new THREE.Group();objectGroup.name='Scene objects';scene.add(objectGroup);
  const helpers=new THREE.Group();helpers.name='Editor guides';scene.add(helpers);
  const grid=new THREE.GridHelper(60,60,0x829d83,0xaabdae);grid.position.y=-3.015;grid.material.transparent=true;grid.material.opacity=.4;grid.visible=false;helpers.add(grid);
  const ring=new THREE.Mesh(new THREE.RingGeometry(.67,.685,48),new THREE.MeshBasicMaterial({color:0xe0f7a3,transparent:true,opacity:.75,depthWrite:false,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;helpers.add(ring);
  const selectionBox=new THREE.BoxHelper(new THREE.Object3D(),0xd4ef9a);selectionBox.material.transparent=true;selectionBox.material.opacity=.45;selectionBox.visible=false;helpers.add(selectionBox);
  const sunGuide=new THREE.DirectionalLightHelper(sun,1.1,0xffdd7f);sunGuide.visible=false;helpers.add(sunGuide);
  let pathLine=null;
  const gizmo=new TransformControls(camera,canvas);gizmo.setSize(.85);helpers.add(gizmo);
  scene.add(camera);
  const cameraWorkspace=new CameraWorkspace(camera,orbit,canvas,helpers);
  const viewCamera=()=>cameraWorkspace.camera,viewOrbit=()=>cameraWorkspace.controls;
  const objects=[];let selected=null,serial=0,frames=0;
  // ── v4.4 shared studio state: persistent groups, global overrides, settings ──
  let groups=[]; // [{id,name,members:[record id],expanded}]
  const studioSettings={material:{texture:'',smoothness:null,shininess:null},sky:{enabled:false,color:'#c5d6d3'}};
  const state={mode:'select',scope:'root',joint:'head',parts:[],toolAction:'place',category:'blocks',block:'grass',inspector:'object',selectedKey:null,keySel:emptySelection(),clean:false,libraryPage:0,libraryGroup:'',libraryAdvanced:false,pathMode:false,autoKey:false,onion:true,chainMode:false,chainQueue:[],fill:{on:false,plane:'auto',layers:1,raise:0},multi:[]};
  // Centralized keyboard shortcuts (persisted per browser) and navigation (fly) camera state.
  let shortcutStore=null;try{shortcutStore=window.localStorage;}catch(e){}
  const shortcuts=new ShortcutManager({storage:shortcutStore});
  const nav={active:false,held:new Set(),velocity:[0,0,0],look:null,speed:FLY_DEFAULTS.speed,sensitivity:1,invert:false};
  try{const saved=JSON.parse(shortcutStore?.getItem('studioFlyV1')||'null');if(saved){nav.speed=clamp(+saved.speed||FLY_DEFAULTS.speed,1,30);nav.sensitivity=clamp(+saved.sensitivity||1,.5,3);nav.invert=!!saved.invert;}}catch(e){}
  let keyClipboard=null,fillDrag=null;
  // Multi-part gizmo pivot: TransformControls drives this proxy and the delta is applied to every selected part.
  const partProxy=new THREE.Object3D();partProxy.name='Part group pivot';let partDrag=null;
  const partHighlights=new THREE.Group();partHighlights.name='Selected part outlines';scene.add(partProxy);helpers.add(partHighlights);
  // Drag-fill preview: translucent box plus crisp edges, sized to the grid-snapped fill.
  const fillPreview=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0xd6f29e,transparent:true,opacity:.2,depthWrite:false}));
  fillPreview.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)),new THREE.LineBasicMaterial({color:0xd6f29e,transparent:true,opacity:.95,depthTest:false})));
  fillPreview.visible=false;fillPreview.renderOrder=3;fillPreview.name='Fill preview';helpers.add(fillPreview);
  const timeline={time:0,duration:8,playing:false,loop:false,cameraEnabled:true,fps:24,interpolation:null};
  const timelineView={pixelsPerSecond:null,autoScroll:true};let timelinePointerBusy=false,timelineScrollFrame=0;
  const camTrack=new CameraTrack(),soundtrack=new Soundtrack();
  let viewOverride=false,importBusy=false,recording=null,skinThumb='',playbackLast=performance.now(),sceneName='Maple clearing';
  let replayImport=null;
  // Custom visuals: an optional skybox image (data URL) and per-block-type texture overrides.
  let skyboxTex=null,skyboxURL=null;const customBlockTex=new Map();
  // Lens distortion (playback-only) + imported image registry for FX.
  let distKeys=[],distBase=null,distBaseQ=null,particleTexDefault='';
  const imageAssets=[],knownSkinTextures=new Map();
  const history=[],future=[],ownedSceneRoots=new Set();
  let projectManager=null,filmWorkspace=null,renderSuspended=false,suspendedRatio=null,loadingRoots=null;
  let projectDirty=false,projectRevision=0,recoveredRevision=-1,loadingProject=false,recoveryBusy=false;
  function markDirty(){if(loadingProject)return;projectDirty=true;projectRevision++;const el=$('#project-status');if(el){el.textContent='● Unsaved changes';el.dataset.dirty='true';}}
  function markSaved(label='Project saved'){projectDirty=false;const el=$('#project-status');if(el){el.textContent=label;el.dataset.dirty='false';}}

  function pushHistory(label,undo,redo){markDirty();const entry={label,undo,redo};history.push(entry);if(history.length>60)history.shift();future.length=0;historyUI();return entry;}
  function historyUI(){$('#undo').disabled=!history.length;$('#redo').disabled=!future.length;}
  function undo(){const a=history.pop();if(!a)return;markDirty();setPlaying(false);a.undo();future.push(a);refreshAll();toast('Undid '+a.label);}
  function redo(){const a=future.pop();if(!a)return;markDirty();setPlaying(false);a.redo();history.push(a);refreshAll();toast('Redid '+a.label);}
  function heldOf(c){const item=c?.mount.children[0];return item?transformOf(item):null;}
  function setHeld(c,t){const item=c?.mount.children[0];if(item&&t){setTransform(item,t);c.heldTransform=clone(t);}}
  function poseState(r){return{transform:transformOf(r.root),pose:r.character?copyPose(r.character.displayPose):null,held:heldOf(r.character)};}
  function actorSnapshot(r){return{...poseState(r),draft:r.draft?clone(r.draft):null};}
  function applyActorState(r,s){setTransform(r.root,s.transform);if(r.character){r.character.pose=copyPose(s.pose);applyPose(r.character,s.pose);setHeld(r.character,s.held);}}
  function restoreActor(r,s){applyActorState(r,s);r.draft=s.draft?clone(s.draft):null;if(r.draft&&r===selected)r.draft.time=timeline.time;if(r.character){r.character.manual=true;r.character.live=false;}refreshInspector();}
  function keysOf(r){return r.character?r.character.keys:r.keys;}
  function sampledState(r,time){
    const key=r.character?samplePose(keysOf(r),time,r.rotationMode):sampleTransform(keysOf(r),time,r.rotationMode);
    if(key){const result=stateFromKey(key,!!r.character);if(r.character&&!result.held)result.held=heldOf(r.character);return result;}
    return r.draft?plainState(r.draft.original):poseState(r);
  }
  function finishInputEdit(){const el=document.activeElement;if(el?.dataset?.actorInput==='true')el.blur();}
  function stageActorEdit(r,before){r.draft=stageEdit(plainState(before),poseState(r),before.draft||null,timeline.time);updateKeyUI();}
  function trackSnapshot(r){return{keys:clone(keysOf(r)),actor:actorSnapshot(r)};}
  function restoreTrack(r,s){if(r.character)r.character.keys=clone(s.keys);else r.keys=clone(s.keys);restoreActor(r,s.actor);refreshTimeline();}
  function applyObjectKey(r,time=timeline.time,silent=false){
    const before=trackSnapshot(r),keys=keysOf(r),draft=r.draft;
    const value=draft?mergeEdit(sampledState(r,time),draft):poseState(r);
    const addedStart=time>KEY_EPS&&!keys.some(k=>k.time<=KEY_EPS);
    if(addedStart){const first=keys.slice().sort((a,b)=>a.time-b.time)[0],start=first?stateFromKey(first,!!r.character):(draft?.original||value);putKey(keys,keyFromState(start,0,!!r.character));}
    putKey(keys,keyFromState(value,time,!!r.character));r.draft=null;
    applyActorState(r,sampledState(r,timeline.time));const after=trackSnapshot(r);
    if(!silent)pushHistory(r.character?'apply pose key':'apply transform key',()=>restoreTrack(r,before),()=>restoreTrack(r,after));
    return addedStart;
  }
  function applyPendingEdits(){
    finishInputEdit();let count=0;for(const r of objects)if(r.draft){applyObjectKey(r,clamp(r.draft.time,0,MAX_DURATION));count++;}
    if(count){refreshTimeline();refreshInspector();}return count;
  }
  function clearObjectKeys(r){
    if(!r)return;finishInputEdit();const before=trackSnapshot(r);if(r.character)r.character.keys=[];else r.keys=[];r.draft=null;
    const after=trackSnapshot(r);pushHistory('clear animation keys',()=>restoreTrack(r,before),()=>restoreTrack(r,after));refreshTimeline();refreshInspector();toast('Animation keys cleared. Your current pose is kept.');
  }
  function revertEdit(){
    const r=selected;if(!r?.draft)return;finishInputEdit();const before=actorSnapshot(r),base=sampledState(r,timeline.time);r.draft=null;applyActorState(r,base);const after=actorSnapshot(r);
    pushHistory('revert unapplied edit',()=>restoreActor(r,before),()=>restoreActor(r,after));refreshInspector();updateKeyUI();
  }
  function updateKeyUI(){
    const r=selected,draft=r?.draft;$('#pending-edit').hidden=!draft;
    if(draft)$('#pending-edit-label').textContent='Edit ready · apply at '+timeline.time.toFixed(2)+' s';
    $('#key-pose').classList.toggle('pending-key',!!draft);
    $('#key-pose').title=r?'Apply '+(r.character?'pose':'transform')+' to '+r.name+' at '+timeline.time.toFixed(2)+' s':'Select a player or object';
    $('#keyframe-hint').textContent=draft?'Edit kept while choosing a time. Apply the key, then use From start to preview.':r&&!keysOf(r).length?'First key at a later time? The original starting pose is added at 0 s automatically.':'Choose a time → edit → Apply pose / transform. From start previews the full animation.';
  }
  function selectedParts(){const c=selected?.character;if(!c||state.scope!=='part')return[];const list=state.parts.filter(id=>c.joints[id]);return list.length?list:[state.joint];}
  function selectedTarget(){if(!selected)return null;const c=selected.character;if(c&&state.scope==='part'){const parts=selectedParts();return parts.length>1?partProxy:c.joints[state.joint];}if(c&&state.scope==='held')return c.mount.children[0]||selected.root;return selected.root;}
  function targetLabel(){if(!selected)return 'Nothing selected';if(selected.character){if(state.scope==='part'){const parts=selectedParts();return parts.length>1?parts.length+' parts':JOINTS[state.joint];}if(state.scope==='held')return selected.character.tool;return 'Whole player';}return selected.name;}
  function setScope(scope,joint=state.joint,parts=null){
    if(!selected?.character)scope='root';
    if(scope==='held'&&!selected.character.mount.children.length){toast('Equip a tool before selecting the held item.');scope='root';}
    state.scope=scope;state.joint=JOINTS[joint]?joint:'head';$('#joint-select').value=state.joint;
    state.parts=scope==='part'?(parts?parts.filter(id=>JOINTS[id]):[state.joint]):[];if(scope==='part'&&!state.parts.includes(state.joint))state.parts.unshift(state.joint);
    setMode(state.mode);refreshInspector();
  }
  // Read the live joint transforms of the selected parts back into the pose.
  function syncTargetToActor(){
    const c=selected?.character;if(!c)return;
    if(state.scope==='part'){
      for(const id of selectedParts()){
        const j=c.joints[id];c.pose[id]=['x','y','z'].map(a=>rad(j.rotation[a]));
        const base=c.detached?.[id]||j.userData.rest,moved=base&&j.position.toArray().some((v,i)=>Math.abs(v-base[i]-partMove(c.pose,id)[i])>1e-7),scaled=j.scale.toArray().some(v=>Math.abs(v-1)>1e-7)||c.pose.scale?.[id];
        if(moved||c.pose.move?.[id]){c.pose.move=c.pose.move||{};c.pose.move[id]=j.position.toArray().map((v,i)=>v-base[i]);}
        if(scaled){c.pose.scale=c.pose.scale||{};c.pose.scale[id]=j.scale.toArray();}
      }
      c.preset='custom';applyPose(c,c.pose);placePartProxy();
    }
    else if(state.scope==='held')c.heldTransform=heldOf(c);
  }
  // Group pivot for several parts: centre of their pivots, oriented like the primary part.
  function placePartProxy(){
    const c=selected?.character;if(!c||state.scope!=='part'||selectedParts().length<2||partDrag)return;
    c.root.updateMatrixWorld(true);const parts=topLevelParts(c,selectedParts()),centre=new THREE.Vector3(),v=new THREE.Vector3();
    for(const id of parts)centre.add(c.joints[id].getWorldPosition(v));centre.divideScalar(parts.length||1);
    partProxy.position.copy(centre);c.joints[state.joint].getWorldQuaternion(partProxy.quaternion);partProxy.scale.set(1,1,1);partProxy.updateMatrixWorld(true);
  }
  function beginPartDrag(){
    const c=selected?.character;partDrag=null;if(!c||state.scope!=='part'||gizmo.object!==partProxy)return;
    c.root.updateMatrixWorld(true);partProxy.updateMatrixWorld(true);
    partDrag={start:partProxy.matrixWorld.clone(),quat:partProxy.quaternion.clone(),scale:partProxy.scale.clone(),
      parts:topLevelParts(c,selectedParts()).map(id=>{const j=c.joints[id];return{id,world:j.matrixWorld.clone(),position:j.position.clone(),scale:j.scale.clone(),worldQuat:j.getWorldQuaternion(new THREE.Quaternion())};})};
  }
  // Move: the whole group shifts together. Rotate / scale: each part turns or grows
  // around its own joint pivot, so a multi-part rotation never dislocates the rig.
  function applyPartDrag(){
    const c=selected?.character;if(!c||!partDrag||gizmo.object!==partProxy)return;
    partProxy.updateMatrixWorld(true);const m=new THREE.Matrix4(),pq=new THREE.Quaternion();
    if(gizmo.mode==='translate'){
      const delta=partProxy.matrixWorld.clone().multiply(partDrag.start.clone().invert());
      for(const p of partDrag.parts){const j=c.joints[p.id];j.parent.updateMatrixWorld(true);m.copy(j.parent.matrixWorld).invert().multiply(delta).multiply(p.world);const q=new THREE.Quaternion(),sc=new THREE.Vector3();m.decompose(j.position,q,sc);}
      return;
    }
    const turn=partProxy.quaternion.clone().multiply(partDrag.quat.clone().invert()),grow=partProxy.scale.clone().divide(partDrag.scale);
    for(const p of partDrag.parts){
      const j=c.joints[p.id];j.parent.updateMatrixWorld(true);j.parent.getWorldQuaternion(pq);
      j.quaternion.copy(pq.invert().multiply(turn.clone().multiply(p.worldQuat)));j.position.copy(p.position);j.scale.copy(p.scale).multiply(grow);
    }
  }
  function equipTool(r,name){
    if(!r?.character)return;const c=r.character,old=c.tool,before=heldOf(c);prepEdit(r);equip(c,name);const after=heldOf(c);
    const restore=(tool,held)=>{equip(c,tool);setHeld(c,held);if(selected===r){if(tool==='none'&&state.scope==='held')state.scope='root';setMode(state.mode);refreshInspector();}};
    pushHistory('equip '+name,()=>restore(old,before),()=>restore(name,after));if(name==='none'&&state.scope==='held')state.scope='root';setMode(state.mode);refreshInspector();
  }

  function recordActorChange(r,before,label){
    if(JSON.stringify(plainState(before))===JSON.stringify(poseState(r)))return;
    // Auto-key: commit the edit straight onto the track at the playhead — animate by performing.
    if(state.autoKey&&r){r.draft=null;applyObjectKey(r,timeline.time);refreshTimeline();return;}
    stageActorEdit(r,before);const after=actorSnapshot(r);pushHistory(label,()=>restoreActor(r,before),()=>restoreActor(r,after));
  }
  function prepEdit(r=selected){if(!r)return;setPlaying(false);viewOverride=true;if(r.character){r.character.pose=copyPose(r.character.displayPose);r.character.manual=true;r.character.live=false;$('#live-motion').checked=false;}}

  const batchIds=new Set();
  function register(root,type,name,extra={}){
    const rec={id:'object-'+(++serial),type,name,root,keys:[],draft:null,rotationMode:'shortest',...extra};root.name=name;root.userData.studioId=rec.id;
    objectGroup.add(root);objects.push(rec);ownedSceneRoots.add(root);loadingRoots?.add(root);return rec;
  }
  function attachRecord(r){if(!objects.includes(r))objects.push(r);if(!r.lightRig?.light.parent)attachManagedLight(r);const a=r.options?.attach,p=a&&objects.find(o=>o.id===a.parent),anchor=a?.part&&p?.character?.joints[a.part]||p?.root;(anchor||objectGroup).add(r.root);selectObject(r);}
  function detachRecord(r){disposeLightsOf(r.root);r.root.removeFromParent();const idx=objects.indexOf(r);if(idx>=0)objects.splice(idx,1);if(state.multi.includes(r)){state.multi=state.multi.filter(x=>x!==r);groupAnchor=null;disposeMultiHelpers();if(gizmo.object===multiProxy)gizmo.detach();}if(selected===r)selectObject(objects.find(o=>o.character)||objects[0]||null);else refreshAll();}
  // ── Managed dynamic lights ─────────────────────────────────────────────────
  // Every light-producing object owns exactly one LightRig whose config lives in
  // r.options.light: the inspector edits it, project files save it, scrubbing
  // and video export sample it through updateLightsAtTime.
  function attachManagedLight(r){
    if(!r?.root)return null;
    const isEmitter=r.type==='particles';
    const kind=isEmitter?(r.options?.ptype||'fire'):r.type;
    if(isEmitter&&!['fire','sparkle'].includes(kind))return null;
    if(!LIGHT_PRESETS[kind])return null;
    if(isEmitter&&!canAddEmitterLight()){
      r.options.light={...normalizeLightConfig(r.options?.light,kind),enabled:false};
      return null;
    }
    const rig=attachLightRig(r.root,normalizeLightConfig(r.options?.light,kind),{isEmitter});
    if(!rig)return null;
    r.lightRig=rig;r.options.light={...rig.cfg};
    return rig;
  }
  function applyRecordLight(r,cfg){
    if(!r?.lightRig)return;
    applyLightConfig(r.lightRig,cfg);
    r.options.light={...r.lightRig.cfg};
  }
  // ── Persistent object groups ───────────────────────────────────────────────
  // A group is metadata only: members keep their identities, transforms,
  // materials, lights, rigs and animation tracks. Selecting the group feeds its
  // members into the existing multi-selection transform path, so group moves,
  // rotations and scales are pivot-correct and undoable without new math.
  function groupOf(r){return r?.groupId?groups.find(g=>g.id===r.groupId)||null:null;}
  function groupMembers(g){return g?objects.filter(r=>g.members.includes(r.id)):[];}
  function purgeEmptyGroups(){groups=groups.filter(g=>{g.members=g.members.filter(id=>objects.some(r=>r.id===id));return g.members.length>0;});}
  function syncGroupIds(){for(const g of groups)for(const id of g.members){const r=objects.find(o=>o.id===id);if(r)r.groupId=g.id;}}
  function createGroupFromSelection(){
    const members=[...new Set(state.multi.filter(eligibleForMulti))];
    if(members.length<2){toast('Select at least two objects (Shift-click) to group them.');return;}
    finishInputEdit();setPlaying(false);viewOverride=true;
    const g={id:'group-'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),name:'Group '+(groups.length+1),members:members.map(r=>r.id),expanded:true};
    const before=groups.slice();
    groups.push(g);members.forEach(r=>r.groupId=g.id);
    pushHistory('create '+g.name,
      ()=>{groups=before.slice();members.forEach(r=>r.groupId=null);clearMulti();},
      ()=>{groups=before.concat([g]);members.forEach(r=>r.groupId=g.id);});
    clearMulti();selectGroupMembers(g);
    refreshAll();
    toast(g.name+' created from '+members.length+' objects · it moves, rotates and scales as one · Ungroup restores every individual object.');
  }
  function ungroupSelection(){
    const targets=new Set();
    if(state.multi.length>1)state.multi.forEach(r=>r.groupId&&targets.add(r.groupId));
    else if(selected?.groupId)targets.add(selected.groupId);
    if(!targets.size){toast('Select a group (or its members) to ungroup.');return;}
    const before=groups.slice();
    const affected=objects.filter(r=>r.groupId&&targets.has(r.groupId));
    groups=groups.filter(g=>!targets.has(g.id));
    affected.forEach(r=>r.groupId=null);
    pushHistory('ungroup',()=>{groups=before.slice();syncGroupIds();},()=>{groups=groups.filter(g=>!targets.has(g.id));affected.forEach(r=>r.groupId=null);});
    clearMulti();refreshAll();
    toast('Ungrouped · every object keeps its identity, materials, lights and animation.');
  }
  function renameGroup(g,name){
    if(!g)return;const old=g.name,n=String(name||'').trim().slice(0,60)||old;
    if(n===old)return;g.name=n;
    pushHistory('rename group',()=>{g.name=old;},()=>{g.name=n;});
    refreshOutliner();refreshInspector();
  }
  function selectGroupMembers(g){
    const members=groupMembers(g);
    if(!members.length)return;
    finishInputEdit();setPlaying(false);viewOverride=true;
    state.multi=members.slice();
    if(!state.multi.includes(selected))selectObject(members.find(r=>r.character)||members[0]);
    rebaseGroupAnchor();refreshMultiHelpers();refreshOutliner();refreshInspector();
    setMode('translate');
    toast(g.name+' · '+members.length+' members selected — transform handles move the group.');
  }
  function added(r){selectObject(r);showInspector('object');pushHistory('add '+r.name,()=>detachRecord(r),()=>attachRecord(r));toast(r.name+' added');}
  function spawnPosition(){const x=clamp(Math.round(orbit.target.x)+2,-7,7),z=clamp(Math.round(orbit.target.z)+2,-5,5);return new THREE.Vector3(x,world.heightAt(x,z),z);}
  function addBob(position,name='Bob',look=null){
    const character=createCharacter(name);
    // `look` is the dialog payload {appearance:{tint,armor,skin},skin}; the full
    // normalized appearance is persisted so save/load and the inspector agree.
    const appearance=normalizeAppearance(look?.appearance);
    if(appearance)applyAppearance(character,appearance);
    const r=register(character.root,'character',name,{character,options:appearance?{appearance}:{}});
    character.root.position.copy(position);equip(character,'Diamond Pickaxe');
    const skin=appearance?.skin;
    if(skin){
      new THREE.TextureLoader().loadAsync(skin).then(tex=>{character.material.map=pixelTexture(tex);character.skinData=skin;character.material.needsUpdate=true;}).catch(()=>toast('Custom skin could not be loaded.'));
    }
    return r;
  }
  function addProp(type,position,options={}){
    if(type==='block')options={...options,block:resolveBlock(options.block||'grass')||options.block};
    let root,em=null;
    if(type==='particles'){em=createEmitter(options.ptype||'fire');root=em.root;}
    if(type==='tree')root=createTree(!!options.autumn);
    if(type==='rock')root=createRock();
    if(type==='lamp')root=makeLamp();
    if(type==='tool')root=makeTool(options.asset,1.2);
    if(type==='block')root=makeBlock(options.block||'grass');
    if(type==='point-light'||type==='spot-light'){root=new THREE.Group();root.name=type==='point-light'?'Point light':'Spot light';root.add(lightMarker(type==='spot-light'?'spot':'point'));}
    if(!root)throw new Error('Unknown prop type: '+type);
    const r=register(root,type,options.name||root.name,em?{options,emitter:em}:{options});root.position.copy(position);if(type==='tool')root.position.y+=.65;
    attachManagedLight(r);
    return r;
  }
  const bob=addBob(new THREE.Vector3(1,1,1),'Bob');bob.root.rotation.y=.2;
  const tree1=addProp('tree',new THREE.Vector3(-4,1,-4));tree1.root.scale.setScalar(.88);
  const tree2=addProp('tree',new THREE.Vector3(4,2,-4),{name:'Maple tree 02'});tree2.root.scale.setScalar(.82);
  const tree3=addProp('tree',new THREE.Vector3(-7,1,-.5),{autumn:true});tree3.root.scale.setScalar(.62);
  addProp('lamp',new THREE.Vector3(3.2,1,2.6));
  for(const[x,z,name]of[[4.8,.9,'Diamond Sword'],[5.4,-.5,'Diamond Axe']]){
    const stand=addProp('block',new THREE.Vector3(x,1.375,z),{block:'log',name:name+' stand'});stand.root.scale.setScalar(.75);
    addProp('tool',new THREE.Vector3(x,1.75,z),{asset:name});
  }
  function makePoseKey(r,time,pose){return{time,pose:copyPose(pose||r.character.displayPose),held:heldOf(r.character),...transformOf(r.root)};}
  bob.character.keys=[
    makePoseKey(bob,0,presetPose('idle')),
    makePoseKey(bob,1.7,presetPose('wave')),
    makePoseKey(bob,3.2,presetPose('idle')),
    makePoseKey(bob,4.3,presetPose('mine')),
    makePoseKey(bob,4.7,{...presetPose('mine'),armR:[-28,0,-8],forearmR:[-10,0,0]}),
    makePoseKey(bob,5.5,presetPose('mine')),
    makePoseKey(bob,6,{...presetPose('mine'),armR:[-28,0,-8],forearmR:[-10,0,0]}),
    makePoseKey(bob,8,presetPose('idle')),
  ];
  function tour(name){
    const d=timeline.duration,c=selected?.character?selected:objects.find(o=>o.character),p=c?.root.position||new THREE.Vector3(0,1,0),target=[p.x,p.y+1.1,p.z];
    let keys;
    if(name==='orbit'){
      keys=Array.from({length:9},(_,i)=>{const a=Math.PI*.25+i*Math.PI/4;return{time:i*d/8,position:[Math.sin(a)*16,9,Math.cos(a)*16],target:[0,2,0],fov:48};});
    }else if(name==='close'){
      keys=[{time:0,position:[p.x+4,p.y+3.3,p.z+6],target,fov:42},{time:d/2,position:[p.x+.5,p.y+2.2,p.z+4.5],target,fov:40},{time:d,position:[p.x-3,p.y+2.8,p.z+5.5],target,fov:44}];
    }else{
      keys=[{time:0,position:[15,12,19],target:[0,1.5,0],fov:45},{time:d/2,position:[7,6,13],target:[0,2,0],fov:45},{time:d,position:[-6,5.5,13],target:[0,2,0],fov:46}];
    }
    camTrack.keys=keys;camTrack.rebuild();updatePath();refreshTimeline();refreshCameraKeys();
  }
  tour('dolly');

  function updateLight(){
    const az=deg(light.az),el=deg(light.el),distance=36;
    sun.position.set(Math.sin(az)*Math.cos(el)*distance,Math.sin(el)*distance,Math.cos(az)*Math.cos(el)*distance);
    sun.target.position.set(0,1,0);sun.target.updateMatrixWorld();sun.color.set(light.color);sun.intensity=light.power;hemi.intensity=light.fill;
    // Studio settings' custom sky is an override layer above the Light tab's sky color.
    const skyColor=studioSettings.sky.enabled?studioSettings.sky.color:light.sky;
    scene.background=skyboxTex||new THREE.Color(skyColor);floor.material.color.set(skyColor).multiplyScalar(.88);
    renderDistanceUniform.value=clampRenderDistance(light.renderDist);
    // Fog fades out exactly where the render distance cuts, so nothing pops in/out.
    scene.fog=light.fog?new THREE.Fog(studioSettings.sky.enabled?skyColor:(light.fogColor||skyColor),Math.max(4,renderDistanceUniform.value*.45),Math.max(20,renderDistanceUniform.value*1.02)):null;viewport.classList.toggle('night-scene',light.fill<.6);
    renderer.toneMappingExposure=light.exposure??1.13;
    updateWaterEnv({sunDir:sun.position,sky:skyColor,fog:scene.fog?{color:skyColor,near:scene.fog.near,far:scene.fog.far}:null});
    if(renderer.shadowMap.enabled!==light.shadows||renderer.shadowMap.type!==(light.soft?THREE.PCFSoftShadowMap:THREE.PCFShadowMap)){
      renderer.shadowMap.enabled=light.shadows;renderer.shadowMap.type=light.soft?THREE.PCFSoftShadowMap:THREE.PCFShadowMap;
      scene.traverse(o=>{if(o.material)for(const m of (Array.isArray(o.material)?o.material:[o.material]))m.needsUpdate=true;});
    }
    sun.castShadow=light.shadows;sunGuide.update();setToolLighting(light.toolLit,scene);
    $('#sun-handle').style.left=((light.az+180)/360*100)+'%';$('#sun-handle').style.top=((90-light.el)/85*78+6)+'%';
  }
  function syncLightUI(){
    for(const[id,key,fmt]of [['sun-az','az',v=>Math.round(v)+'°'],['sun-el','el',v=>Math.round(v)+'°'],['sun-power','power',v=>v.toFixed(1)],['fill-power','fill',v=>v.toFixed(1)]]){
      $('#'+id).value=light[key];$('#'+id+'-value').textContent=fmt(light[key]);
    }
    $('#tool-shading').checked=light.toolLit;$('#sun-color').value=light.color;$('#sky-color').value=light.sky;$('#shadows').checked=light.shadows;$('#soft-shadow').checked=light.soft;$('#show-fog').checked=light.fog;
    $('#render-dist').value=light.renderDist;$('#render-dist-value').textContent=Math.round(light.renderDist)+' blk';
    $$('[data-light]').forEach(b=>b.classList.toggle('active',b.dataset.light===light.preset));
  }
  // ── Skybox image: any picture becomes the sky; equirectangular panoramas wrap seamlessly. ──
  function setSkybox(url){
    if(!url){if(skyboxTex)skyboxTex.dispose();skyboxTex=null;skyboxURL=null;$('#skybox-clear').hidden=true;updateLight();return Promise.resolve();}
    return new THREE.TextureLoader().loadAsync(url).then(tex=>{
      if(skyboxTex)skyboxTex.dispose();
      tex.colorSpace=THREE.SRGBColorSpace;tex.mapping=THREE.EquirectangularReflectionMapping;tex.anisotropy=4;
      skyboxTex=tex;skyboxURL=url;$('#skybox-clear').hidden=false;updateLight();
    });
  }
  // ── Custom block textures: simple cube blocks swap their six face maps for your PNG. ──
  function blockTexEligible(id){const d=blockDefs[id];return !!d&&d.available&&d.fullCube&&!d.water&&id!=='water'&&!d.animation?.length&&!d.faceAnimations?.some(Boolean);}
  function applyBlockTexture(id,url){
    return new THREE.TextureLoader().loadAsync(url).then(img=>{
      const proto=getBlockPrototype(id),tex=pixelTexture(img);
      const entry=customBlockTex.get(id)||{url:null,orig:null,tex:null};
      if(!entry.orig)entry.orig=proto.materials.map(m=>m.map);
      if(entry.tex&&entry.tex!==tex)entry.tex.dispose();
      entry.url=url;entry.tex=tex;customBlockTex.set(id,entry);
      for(const m of proto.materials){m.map=tex;m.needsUpdate=true;}
      syncBlockTexUI();
    });
  }
  function clearBlockTexture(id){
    const entry=customBlockTex.get(id);if(!entry)return;
    const proto=getBlockPrototype(id);
    (entry.orig||[]).forEach((t,i)=>{const m=proto.materials[i];if(m){m.map=t;m.needsUpdate=true;}});
    if(entry.tex)entry.tex.dispose();
    customBlockTex.delete(id);syncBlockTexUI();
  }
  function syncBlockTexUI(){const btn=$('#block-texture-clear');if(btn)btn.hidden=!customBlockTex.has(state.block);}
  function updatePath(){
    if(pathLine){helpers.remove(pathLine);pathLine.geometry.dispose();pathLine.material.dispose();pathLine=null;}
    if(camTrack.keys.length<2)return;
    const points=[];for(let i=0;i<=120;i++){const smp=camTrack.sample(i/120*timeline.duration);if(smp)points.push(smp.position);}
    pathLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineDashedMaterial({color:0x52a7bc,dashSize:.25,gapSize:.12,transparent:true,opacity:.8}));pathLine.computeLineDistances();pathLine.visible=$('#show-path').checked;helpers.add(pathLine);
  }
  function setCamera(sample){if(!sample)return;camera.position.copy(sample.position);orbit.target.copy(sample.target);camera.fov=sample.fov;camera.updateProjectionMatrix();if(sample.quaternion)camera.quaternion.copy(sample.quaternion);else camera.lookAt(sample.target);}
  // Perspective warp: widens FOV (+ subtle roll sway) from the distortion key track.
  // Active ONLY while the clip plays or records — the editing view stays undistorted.
  function applyDistortion(camSetThisFrame){
    const active=timeline.playing||!!recording;
    const amt=active&&distKeys.length?clamp(sampleScalar(distKeys,timeline.time),0,1):0;
    if(amt>.001){
      if(distBase===null){distBase=camera.fov;distBaseQ=camera.quaternion.clone();}
      if(!camSetThisFrame&&distBaseQ)camera.quaternion.copy(distBaseQ);
      camera.fov=clamp(distBase*(1+amt*.85)+amt*amt*14,20,150);
      camera.updateProjectionMatrix();
      camera.rotateZ(Math.sin(timeline.time*1.7)*amt*.05);
    }else if(distBase!==null){
      camera.fov=distBase;camera.updateProjectionMatrix();
      if(!camSetThisFrame&&distBaseQ)camera.quaternion.copy(distBaseQ);
      distBase=null;distBaseQ=null;
    }
  }
  function sampleSunKeys(keys,t){
    if(!keys?.length)return null;
    const sorted=keys.slice().sort((a,b)=>a.time-b.time);
    let a=sorted[0],b=null;
    for(const k of sorted){if(k.time<=t)a=k;if(k.time>=t){b=k;break;}}
    if(!b||b===a)return a;
    const f=(t-a.time)/Math.max(1e-6,b.time-a.time);
    const lerp=(x,y)=>x+(y-x)*f;
    const out={};
    if(a.azimuth!==undefined&&b.azimuth!==undefined)out.azimuth=lerp(a.azimuth,b.azimuth);
    if(a.elevation!==undefined&&b.elevation!==undefined)out.elevation=lerp(a.elevation,b.elevation);
    if(a.intensity!==undefined&&b.intensity!==undefined)out.intensity=lerp(a.intensity,b.intensity);
    if(a.color!==undefined&&b.color!==undefined){const c=new THREE.Color(a.color).lerp(new THREE.Color(b.color),f);out.color='#'+c.getHexString();}
    return out;
  }
  function applySunKeys(t){
    const s=sampleSunKeys(light.keys,t);if(!s)return;
    if(s.azimuth!==undefined)light.az=s.azimuth;
    if(s.elevation!==undefined)light.el=s.elevation;
    if(s.intensity!==undefined)light.power=s.intensity;
    if(s.color!==undefined)light.color=s.color;
    updateLight();
  }
  function applyAtTime(t,includeCamera=true,includeDrafts=false){
    updateAssetAnimations(t);
    applySunKeys(t);
    updateLightsAtTime(t);
    for(const r of objects){
      if(r.emitter)r.emitter.update(t);if(r.mixer&&r.animPlaying)r.mixer.setTime(t);
      const c=r.character;if(!c){const s=sampleTransform(r.keys||[],t,r.rotationMode);if(s)setTransform(r.root,s);if(includeDrafts&&r.draft)applyActorState(r,mergeEdit(sampledState(r,t),r.draft));continue;}
      const s=samplePose(c.keys,t,r.rotationMode);
      if(s){setTransform(r.root,s);c.pose=copyPose(s.pose);applyPose(c,s.pose);setHeld(c,s.held);}
      else if(c.live)applyPose(c,presetPose(c.preset,t*c.speed,true));
      if(includeDrafts&&r.draft)applyActorState(r,mergeEdit(sampledState(r,t),r.draft));
    }
    const camSet=includeCamera&&timeline.cameraEnabled;
    if(camSet)setCamera(camTrack.sample(t));
    applyDistortion(camSet);cameraWorkspace.update();
  }
  function setPlaying(play){
    if(!play)soundtrack.stopPreview();if(play===timeline.playing)return;if(play)applyPendingEdits();
    if(play&&timeline.time>=timeline.duration-.001)timeline.time=0;
    timeline.playing=play;orbit.enabled=cameraWorkspace.mode==='first-person'&&!play&&!nav.active;cameraWorkspace.orbit.enabled=cameraWorkspace.mode==='scene'&&!nav.active;gizmo.enabled=!play&&!nav.active;
    if(play){playbackLast=performance.now();viewOverride=false;objects.forEach(r=>{if(r.character)r.character.manual=false;});applyAtTime(timeline.time);}
    else objects.forEach(r=>{if(r.character){r.character.pose=copyPose(r.character.displayPose);r.character.manual=true;}});
    if(!play)applyDistortion(false);
    if(play&&!recording&&$('#preview-audio').checked)soundtrack.preview(timeline.time,timeline.duration).catch(e=>toast(e.message));
    $('#play').innerHTML=icon(play?'pause':'play');$('#play').classList.toggle('paused',play);
    $('#playback-status').innerHTML='<i></i> '+(play?'PREVIEWING':'EDIT MODE');
    if(play)updateTimeUI();
    if(!play&&document.activeElement?.dataset?.actorInput!=='true')refreshInspector();
  }
  function seek(time,previewCamera=true){finishInputEdit();setPlaying(false);timeline.time=clamp(time,0,timeline.duration);if(selected?.draft)selected.draft.time=timeline.time;viewOverride=false;applyAtTime(timeline.time,true,true);updateTimeUI();refreshInspector();syncFov();refreshDistKeys();}
  function updateTimeUI(){
    const t=timeline.time,secs=Math.floor(t)%60,mins=Math.floor(t/60),frac=Math.floor((t%1)*100+1e-5);
    $('#time-display').textContent=`${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}.${String(frac).padStart(2,'0')}`;
    $('#duration-display').textContent=timeline.duration.toFixed(2).padStart(5,'0');$('#playhead').style.left=(t/timeline.duration*100)+'%';
    if(timeline.playing&&timelineView.autoScroll!==false){const scroll=$('#timeline-scroll'),x=t/timeline.duration*$('#track-area').offsetWidth;if(x>scroll.scrollLeft+scroll.clientWidth-28||x<scroll.scrollLeft)scroll.scrollLeft=Math.max(0,x-scroll.clientWidth*.2);}
    if(document.activeElement!==$('#key-time'))$('#key-time').value=t.toFixed(2);$('#key-time').max=timeline.duration;updateKeyUI();
  }
  const terrainCfg={tool:'raise',biome:'temperate',radius:6,strength:2,falloff:'smooth',depth:3,seed:'studio'};
  function setMode(mode){
    setPlaying(false);
    if(fillDrag)cancelFill();
    state.mode=mode;$$('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));
    gizmo.detach();placePartProxy();const target=cameraWorkspace.editing?camera:(state.multi.length>1?multiProxy:selectedTarget());if(target&&['translate','rotate','scale'].includes(mode)){gizmo.attach(target);gizmo.setMode(mode);gizmo.setSpace(mode==='rotate'&&state.multi.length>1?'local':mode==='translate'&&state.scope!=='held'?'world':'local');}
    hover.visible=false;const building=mode==='build'||mode==='erase',terrain=mode==='terrain',zoneMode=mode==='zone';$('#build-badge').hidden=!(building||terrain||zoneMode);
    $('#build-badge').textContent=mode==='erase'?'Remove blocks · click any block':terrain?BRUSH_LABELS[terrainCfg.tool]+' brush · drag over terrain':zoneMode?'Cinematic build · drag a box over the world':'Placing '+blockDefs[state.block].label+' · right-click to erase';
    const filling=building&&state.fill.on;if(filling)$('#build-badge').textContent=(mode==='erase'?'Drag-remove':'Drag-fill '+blockDefs[state.block].label)+' · drag a rectangle · Esc cancels';
    $('#fill-blocks').classList.toggle('active',state.fill.on);$('#fill-blocks').setAttribute('aria-pressed',String(state.fill.on));$('#fill-panel').hidden=!(filling&&state.category==='blocks');
    $('#viewport-hint').innerHTML=nav.active?navHint():filling?'Left-drag fills a rectangle <b>·</b> Wheel = layers <b>·</b> Right-drag turns the camera <b>·</b> Click places one block':(building||terrain||zoneMode)?(mode==='erase'?'Click a block to remove <b>·</b> Ctrl+Z to undo <b>·</b> V to select':terrain?'Left-drag sculpts <b>·</b> Right-drag turns the camera <b>·</b> Each stroke is one undo step':zoneMode?'Left-drag selects a zone <b>·</b> Right-drag turns the camera <b>·</b> V to select':'Click to place <b>·</b> Right-click to erase <b>·</b> V to select'):mode==='rotate'?'Drag a colored ring <b>·</b> XYZ angles in inspector <b>·</b> Key to animate':'Drag to orbit <b>·</b> Click a block, part or item <b>·</b> E to rotate';
    $('#place-blocks').classList.toggle('active',mode==='build');$('#erase-blocks').classList.toggle('active',mode==='erase');$('#terrain-toggle').classList.toggle('active',terrain);$('#zone-toggle').classList.toggle('active',zoneMode);
    $('#terrain-panel').hidden=!terrain;$('#zone-panel').hidden=!zoneMode;
    if(zoneMode)zoneRefreshUI();
    if(terrain||zoneMode||filling){orbit.mouseButtons={LEFT:null,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.ROTATE};orbit.touches={ONE:null,TWO:THREE.TOUCH.DOLLY_PAN};}
    else{orbit.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.PAN};orbit.touches={ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN};}
    canvas.style.cursor=(building||terrain||zoneMode)?'crosshair':'default';
  }
  // ── Multi-object selection and group transformation ───────────────────────
  // Separate from body-part and timeline-key selection: state.multi holds whole
  // scene-object records (characters, blocks, props, imports) that move, rotate
  // and scale together around a shared pivot. Single-selection behavior is
  // untouched whenever the group is empty.
  const multiProxy=new THREE.Object3D();multiProxy.name='Multi-selection pivot';multiProxy.visible=false;helpers.add(multiProxy);
  const multiHelpers=[];let groupAnchor=null;
  const eligibleForMulti=r=>r&&objects.includes(r)&&r.root.parent===objectGroup&&(!r.options||r.options.visibility!==false);
  function multiCount(){return state.multi.length;}
  function disposeMultiHelpers(){for(const h of multiHelpers){helpers.remove(h);h.geometry?.dispose();h.material?.dispose();}multiHelpers.length=0;}
  function refreshMultiHelpers(){
    disposeMultiHelpers();
    for(const r of state.multi){
      if(r===selected)continue;
      const h=new THREE.BoxHelper(r.root,0xd4ef9a);h.material.transparent=true;h.material.opacity=.55;h.material.depthWrite=false;
      h.update();helpers.add(h);multiHelpers.push(h);
    }
  }
  function multiCentroid(){const c=new THREE.Vector3();if(!state.multi.length)return c;for(const r of state.multi)c.add(r.root.position);return c.multiplyScalar(1/state.multi.length);}
  function rebaseGroupAnchor(){
    if(state.multi.length<2){groupAnchor=null;return;}
    groupAnchor={members:state.multi.slice(),base:state.multi.map(poseState),centroid:multiCentroid(),quat:new THREE.Quaternion()};
    multiProxy.position.copy(groupAnchor.centroid);multiProxy.quaternion.identity();multiProxy.scale.set(1,1,1);multiProxy.updateMatrix();
  }
  function clearMulti(){if(!state.multi.length)return;state.multi=[];groupAnchor=null;disposeMultiHelpers();if(gizmo.object===multiProxy)gizmo.detach();refreshOutliner();refreshInspector();}
  function toggleMultiMember(r){
    if(!eligibleForMulti(r))return;
    finishInputEdit();setPlaying(false);viewOverride=true;
    const i=state.multi.indexOf(r);
    if(i>=0)state.multi.splice(i,1);else state.multi.push(r);
    if(!state.multi.includes(selected))selectObject(r);else refreshInspector();
    if(state.multi.length&&selected&&state.multi[0]!==selected)state.multi.sort((a,b)=>a===selected?-1:b===selected?1:0);
    if(state.multi.length>1){
      rebaseGroupAnchor();refreshMultiHelpers();
      setMode('translate');
      toast(state.multi.length+' objects selected · transform handles move them together.');
    }else{groupAnchor=null;disposeMultiHelpers();if(gizmo.object===multiProxy)gizmo.detach();}
    refreshOutliner();
  }
  function selectAllSceneObjects(){
    const eligible=objects.filter(eligibleForMulti);
    if(eligible.length<2){toast('Nothing extra to select.');return;}
    finishInputEdit();setPlaying(false);viewOverride=true;
    state.multi=eligible.slice();
    if(!state.multi.includes(selected))selectObject(eligible.find(r=>r.character)||eligible[0]);
    rebaseGroupAnchor();refreshMultiHelpers();refreshOutliner();refreshInspector();
    setMode('translate');
    toast(state.multi.length+' objects selected.');
  }
  // Apply the gizmo's proxy delta to every member while preserving each
  // object's own pose: p' = pivot + R·(s·(p−pivot)), q' = ΔR·q, scale' = s·scale.
  function updateMultiMembers(){
    if(!groupAnchor||state.multi.length<2)return;
    const dQuat=multiProxy.quaternion.clone();
    const s=Math.max(.05,(multiProxy.scale.x+multiProxy.scale.y+multiProxy.scale.z)/3);
    groupAnchor.members.forEach((r,i)=>{
      const base=groupAnchor.base[i],root=r.root;
      const rel=new THREE.Vector3(base.transform.position[0]-groupAnchor.centroid.x,base.transform.position[1]-groupAnchor.centroid.y,base.transform.position[2]-groupAnchor.centroid.z).multiplyScalar(s).applyQuaternion(dQuat);
      root.position.copy(multiProxy.position).add(rel);
      const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(base.transform.rotation[0],base.transform.rotation[1],base.transform.rotation[2])).premultiply(dQuat);
      root.quaternion.copy(q);
      root.scale.set(base.transform.scale[0]*s,base.transform.scale[1]*s,base.transform.scale[2]*s);
      root.updateMatrixWorld(true);
    });
    refreshMultiHelpers();
  }
  function restoreGroupStates(states){
    for(const {r,state:s} of states)restoreActor(r,s);
    state.multi=states.map(x=>x.r).filter(eligibleForMulti);
    rebaseGroupAnchor();refreshMultiHelpers();refreshOutliner();refreshInspector();refreshTimeline();
  }
  function recordGroupChange(label){
    if(!groupAnchor||state.multi.length<2)return;
    const before=groupAnchor.members.map((r,i)=>({r,anchor:groupAnchor.base[i]}));
    const after=groupAnchor.members.map(r=>({r,state:poseState(r)}));
    // Auto-key commits the whole group at the playhead as one undoable step.
    if(state.autoKey){
      const tracksBefore=groupAnchor.members.map(r=>trackSnapshot(r));
      for(const r of groupAnchor.members){r.draft=null;applyObjectKey(r,timeline.time,false);}
      const tracksAfter=groupAnchor.members.map(r=>trackSnapshot(r));
      const undoRestore=()=>{groupAnchor.members.forEach((r,i)=>restoreTrack(r,tracksBefore[i]));restoreGroupStates(before.map(b=>({r:b.r,state:b.anchor})));};
      const redoRestore=()=>{groupAnchor.members.forEach((r,i)=>restoreTrack(r,tracksAfter[i]));restoreGroupStates(after);};
      pushHistory(label+' · auto-key',undoRestore,redoRestore);
      refreshTimeline();return;
    }
    for(const b of before)stageActorEdit(b.r,b.anchor);
    const undoRestore=()=>{for(const b of before)restoreActor(b.r,b.anchor);restoreGroupStates(before.map(b=>({r:b.r,state:b.anchor})));};
    const redoRestore=()=>{for(const a of after)restoreActor(a.r,a.state);restoreGroupStates(after);};
    pushHistory(label+' ('+state.multi.length+' objects)',undoRestore,redoRestore);
    refreshInspector();
  }
  function applyGroupKey(time){
    if(state.multi.length<2)return false;
    const members=state.multi.slice(),tracksBefore=members.map(r=>trackSnapshot(r));
    for(const r of members){r.draft=null;applyObjectKey(r,time,false);}
    const tracksAfter=members.map(r=>trackSnapshot(r));
    pushHistory('apply keys to '+(members.length===2?'2 objects':members.length+' objects'),
      ()=>members.forEach((r,i)=>restoreTrack(r,tracksBefore[i])),
      ()=>members.forEach((r,i)=>restoreTrack(r,tracksAfter[i])));
    return true;
  }
  function selectObject(r,scope='root',joint=state.joint){cameraWorkspace.editing=false;finishInputEdit();const changed=r!==selected;selected=r;if(r?.draft)r.draft.time=timeline.time;state.selectedKey=null;if(changed&&state.keySel.type==='pose')state.keySel=emptySelection();state.scope=r?.character?scope:'root';state.joint=joint;state.parts=state.scope==='part'?[joint]:[];$('#joint-select').value=joint;if(!r||!state.multi.includes(r))clearMulti();refreshOutliner();refreshInspector();refreshTimeline();setMode(['build','erase'].includes(state.mode)?'select':state.mode);}
  function showInspector(tab){$('.inspector-scroll').scrollTop=0;state.inspector=tab;$$('[data-inspector]').forEach(b=>b.classList.toggle('active',b.dataset.inspector===tab));for(const n of ['object','light','camera'])$('#inspect-'+n).hidden=n!==tab;syncDock();}
  function refreshOutliner(){
    const host=$('#outliner');host.replaceChildren();$('#obj-count').textContent=objects.length+1;
    const terrain=document.createElement('button');terrain.className='object-row';terrain.innerHTML=icon('grid')+'<span>Terrain</span><small>BLOCKS</small>';terrain.title='Select an individual block in the viewport';terrain.onclick=()=>{state.category='blocks';refreshLibrary();setMode('select');toast('Click a block to select it, or use Place / Remove in the library.');};host.append(terrain);
    const rowFor=(r,indent)=>{
      const b=document.createElement('button');b.className='object-row'+(r===selected||state.multi.includes(r)?' active':'');b.dataset.object=r.id;
      if(indent)b.style.paddingLeft='26px';
      b.innerHTML=icon(r.character?'person':r.type==='lamp'||r.lightRig?'sun':'cube');
      const label=document.createElement('span');label.textContent=r.name;b.append(label);
      if(r===selected){const s=document.createElement('small');s.textContent='SELECTED';b.append(s);}
      else if(state.multi.includes(r)){const s=document.createElement('small');s.textContent='GROUP';b.append(s);}
      b.onclick=()=>{selectObject(r);showInspector('object');};b.ondblclick=()=>focusObject(r);host.append(b);
    };
    const grouped=new Set(groups.flatMap(g=>g.members));
    for(const g of groups){
      const members=groupMembers(g);if(!members.length)continue;
      const b=document.createElement('button');b.className='object-row'+(members.every(m=>state.multi.includes(m))?' active':'');b.dataset.group=g.id;
      const chev=document.createElement('span');chev.className='group-chevron';chev.textContent=g.expanded?'▾':'▸';b.append(chev);
      const ico=document.createElement('span');ico.innerHTML=icon('folder');ico.style.cssText='width:13px;height:13px;display:inline-flex';b.append(ico);
      const label=document.createElement('span');label.textContent=g.name+' ('+members.length+')';b.append(label);
      b.title='Click: select the whole group · double-click: rename · chevron: expand / collapse';
      b.onclick=e=>{if(e.target===chev){g.expanded=!g.expanded;refreshOutliner();return;}selectGroupMembers(g);showInspector('object');};
      b.ondblclick=e=>{e.preventDefault();const n=prompt('Rename group:',g.name);if(n)renameGroup(g,n);};
      host.append(b);
      if(g.expanded)members.forEach(m=>rowFor(m,true));
    }
    for(const r of objects)if(!grouped.has(r.id))rowFor(r,false);
  }
  function refreshInspector(){
    refreshPartPanel();const r=selected;
    const group=state.multi.length>1;
    for(const id of ['obj-x','obj-y','obj-z','rot-x','rot-y','rot-z','obj-scale'])$('#'+id).disabled=group;
    $('#object-empty').hidden=group?false:!!r;$('#object-controls').hidden=group?false:!r;
    $('#selection-type').textContent=group?'MULTI · '+state.multi.length:r?(state.scope==='part'?'BODY PART':state.scope==='held'?'HELD ITEM':r.type.toUpperCase()):'NOTHING';
    $('#selected-target').textContent=group?state.multi.length+' objects · group transform':r?(r.character?r.name+' · '+targetLabel():r.name):'Click a block, tool or player';updateKeyUI();
    if(group){$('#target-name').textContent=state.multi.length+' objects (group)';$('#scope-actions').hidden=true;$('#object-name').value=r?r.name:'';$('#pending-edit').hidden=true;syncGroupUI();$('#material-controls').hidden=true;$('#light-controls').hidden=true;return;}
    if(!r)return;
    if(r.character&&state.scope==='held'&&!r.character.mount.children.length)state.scope='root';
    const target=selectedTarget(),part=state.scope==='part',multi=part&&selectedParts().length>1;
    $('#object-name').value=r.name;$('#object-kind').textContent=r.character?'Classic skin · recreated rig':r.type==='import'?'Your imported model':r.type==='voxel'?'Converted voxel model':r.type==='mesh'?'Custom mesh · editable parts':r.type==='tool'?(itemDefs[r.options.asset]?.sprite?'Textured inventory sprite':'Original source geometry'):r.type==='block'?'Individual editable block':'Scene prop';
    $('#object-icon').innerHTML=r.character&&skinThumb?`<img src="${skinThumb}" alt="Bob">`:icon(r.type==='lamp'?'sun':'cube');
    $('#target-name').textContent=targetLabel();$('#scope-actions').hidden=!r.character;
    for(const[id,scope]of[['whole-player','root'],['pose-part','part'],['scope-held','held']])$('#'+id).classList.toggle('active',state.scope===scope);
    $('#scope-held').disabled=!r.character?.mount.children.length;$('#select-held-tool').disabled=!r.character?.mount.children.length;
    $('#drop-ground').disabled=state.scope!=='root';$('#delete-object').title=state.scope==='held'?'Remove held item':part?'Choose Whole player to delete the character':'Delete selected object';
    for(let i=0;i<3;i++){const axis='xyz'[i];$('#obj-'+axis).value=target.position.getComponent(i).toFixed(2);$('#obj-'+axis).disabled=multi;$('#rot-'+axis).value=rad(target.rotation[axis]).toFixed(1);$('#rot-'+axis).disabled=multi;}
    $('#rotation-path').value=r.rotationMode||'shortest';$('#rotation-path-note').textContent=r.rotationMode==='spins'?'Full turns are intentional: numeric angle values set the turn count.':'Direct motion between saved poses; drag direction and extra turns are ignored.';
    $('#obj-scale').value=target.scale.x.toFixed(2);$('#obj-scale').disabled=multi;$('#char-controls').hidden=!r.character;$('#model-controls').hidden=!['import','voxel'].includes(r.type);$('#clear-object-track').hidden=!!r.character||!r.keys?.length;
    const tool=r.type==='tool'?r.options.asset:(r.character&&!part&&r.character.tool!=='none'?r.character.tool:null),texture=tool?toolTextureName(tool):r.type==='block'?blockDefs[resolveBlock(r.options.block)]?.icon:null;
    $('#texture-preview').hidden=!texture||!textureURL(texture);if(texture&&textureURL(texture)){const meta=catalog.textureMeta[texture]||{};$('#texture-image').src=textureURL(texture);$('#texture-image').alt=meta.name||texture;$('#texture-filename').textContent=meta.name||texture+'.png';$('#download-texture').dataset.texture=texture;$('#tool-shading-row').hidden=!tool;$('#tool-shading').checked=light.toolLit;$('#texture-preview p').textContent=meta.kind==='palette-tint'?'Original grayscale art + the game’s equipment color palette.':meta.kind==='model-image'?'Texture extracted from the source model.':tool?'Original PNG colors are preserved by default.':'Source texture / inventory icon; individual block faces can differ.';}
    if(r.character){
      $('#bob-tint').value=r.options.appearance?.tint||'default';
      $('#bob-appearance-note').textContent=appearanceSummary(r.options.appearance);
      $('#held-tool').value=r.character.tool;$('#live-motion').checked=r.character.live;$('#show-joints').checked=r.character.markers.visible;refreshJointUI();
      for(const s of ARMOR_SLOTS){const sel=$('#armor-'+s);if(sel)sel.value=r.character.armor?.[s]||'';}
      $$('[data-pose]').forEach(b=>b.classList.toggle('active',b.dataset.pose===r.character.preset));
    }
    if(['import','voxel'].includes(r.type)){
      $('#model-anim').disabled=!r.animations?.length;$('#model-anim').checked=!!r.animPlaying;$('#voxelize').disabled=r.type==='voxel';
      $('#model-note').textContent=r.animations?.length?`${r.animations.length} embedded clip(s). Playback uses the first clip.`:'No embedded animation in this model.';
    }
    if(r.type==='mesh'&&r.options?.meshAssetName)$('#object-kind').textContent='Custom mesh · from saved asset "'+r.options.meshAssetName+'"';
    $('#edit-mesh').hidden=r.type!=='mesh';
    syncMaterialControls();syncObjectLightUI();syncGroupUI();
  }
  function refreshJointUI(){
    const c=selected?.character;if(!c)return;const p=c.displayPose,id=$('#joint-select').value||'head';
    for(let i=0;i<3;i++){const ax='xyz'[i],v=p[id]?.[i]||0;$('#joint-'+ax).value=v;$('#joint-'+ax+'-value').textContent=Math.round(v)+'°';}
    $('#body-height').value=p.offset||0;$('#body-height-value').textContent=(p.offset||0).toFixed(2);
  }
  let libraryToken=0,thumbnailQueue=[],thumbnailTimer=0;
  function queueThumbnail(image,kind,id,token){thumbnailQueue.push({image,kind,id,token});if(!thumbnailTimer)thumbnailTimer=setTimeout(runThumbnail,30);}
  function runThumbnail(){
    thumbnailTimer=0;if(recording||timeline.playing){thumbnailTimer=setTimeout(runThumbnail,200);return;}
    let job;while(thumbnailQueue.length){const next=thumbnailQueue.shift();if(next.image.isConnected&&next.token===libraryToken){job=next;break;}}
    if(job){try{job.image.src=renderAssetThumbnail(job.kind,job.id);job.image.className='model-thumb';}catch{}}
    if(thumbnailQueue.length)thumbnailTimer=setTimeout(runThumbnail,18);
  }
  function showTextureAsset(key){
    const meta=catalog.textureMeta[key];if(!meta)return;$('#asset-detail-name').textContent=meta.name;$('#asset-detail-image').src=textureURL(key);$('#asset-detail-download').dataset.texture=key;
    $('#asset-detail-note').textContent=meta.width+' × '+meta.height+' pixels · '+(meta.kind==='original-pack'?'Unchanged PNG from the official public default pack.':meta.kind==='live-png'?'Newer public game texture, retrieved from the BloxdHub live asset mirror.':meta.kind==='palette-tint'?'Derived from '+meta.base+' using the game’s '+meta.color+' equipment tint.':'Image extracted from source model '+meta.model+'.')+' This view is a texture file, not a promise that every atlas is a placeable block.';$('#asset-dialog').showModal();
  }
  function fxRows(){
    const rows=Object.entries(PARTICLE_TYPES).map(([id,p])=>({id,name:p.label,kind:'particle',group:'Particles',available:true}));
    rows.push({id:'import-png',name:'Import image (PNG)',kind:'png-import',group:'Images',available:true});
    for(const a of imageAssets)rows.push({id:a.id,name:a.name,kind:'image-asset',group:'Images',available:true,meta:a});
    return rows;
  }
  function refreshParticleTexOptions(){
    const sel=$('#particle-tex');if(!sel)return;
    const cur=selected?.type==='particles'&&selected.options?.ptex?selected.options.ptex:particleTexDefault;
    sel.replaceChildren();
    const none=document.createElement('option');none.value='';none.textContent='Soft dot (default)';sel.append(none);
    for(const a of imageAssets){const o=document.createElement('option');o.value=a.id;o.textContent=a.name;sel.append(o);}
    sel.value=imageAssets.some(a=>a.id===cur)?cur:'';
  }
  function refreshLibrary(){
    const token=++libraryToken,isBlocks=state.category==='blocks',isItems=state.category==='tools',isModels=state.category==='models',isTextures=state.category==='textures',isBob=state.category==='characters',isBuilds=state.category==='builds',isFx=state.category==='fx',isLights=state.category==='lights',isMeshes=state.category==='meshes',isMobs=state.category==='mobs';
    $$('[data-library]').forEach(b=>b.classList.toggle('active',b.dataset.library===state.category));$('#block-edit-actions').hidden=!isBlocks;if(isBlocks)syncBlockTexUI();$('#tool-edit-actions').hidden=!(isItems||isModels);$('#fx-actions').hidden=!isFx;if(isFx)refreshParticleTexOptions();$('#mesh-actions').hidden=!isMeshes;if(isMeshes)refreshMeshAssetsCache();$('#terrain-panel').hidden=!(isBlocks&&state.mode==='terrain');$('#zone-panel').hidden=!(isBlocks&&state.mode==='zone');$('#fill-panel').hidden=!(isBlocks&&state.fill.on&&['build','erase'].includes(state.mode));
    $('#asset-action-note').textContent=isBlocks?'Place / Remove to build. Select + Rotate to animate a block.':isItems||isModels?(state.toolAction==='place'?'Place a separate, rotatable asset. A ghost preview follows your cursor — click to set it down, Esc cancels. Models are static source geometry.':'Select a player, then choose an asset to hold. Adjust its grip in Held item.') :isBuilds?'Whole builds from the open map-editor pack. Click one, then click the world — a ghost shows where it lands. Esc cancels.':isTextures?'All PNG files, embedded model images and labeled palette variants. Click to inspect / download.':isLights?'Point and spot lights are real scene lights with per-object controls (intensity, color, range, flicker, cone). Fire, sparkles and the lantern already emit light on their own.':isMeshes?'Meshes you saved in the Custom Mesh Workshop. Add them to any project, edit them again, or delete them — they live in your browser storage.':isMobs?'Every official Bloxd mob type with its verified integration status from the reproducible audit (tools/audit-mobs.py). No substitute mobs are offered.':'The built-in, editable classic Bob recreation.';
    $('#place-tools').classList.toggle('active',state.toolAction==='place');$('#equip-tools').classList.toggle('active',state.toolAction==='equip');
    $('#catalog-summary').textContent=isBuilds?prefabAssets.length.toLocaleString()+' prefab builds · houses, trees, rocks & stands':isMobs?MOB_AUDIT.officialTypes+' official mob types audited · '+MOB_AUDIT.usable+' with animation-ready rigs':isMeshes?meshAssetsCache.length+' saved mesh asset'+(meshAssetsCache.length===1?'':'s'):catalog.counts.liveBlockRoots.toLocaleString()+' base blocks · '+catalog.counts.liveItemEntries.toLocaleString()+' item entries';
    const query=$('#asset-search').value.trim().toLowerCase(),words=query.split(/\s+/).filter(Boolean),host=$('#asset-grid');host.replaceChildren();host.classList.toggle('characters',isBob);
    let rows=isBlocks?catalog.blockOrder.map(id=>({id,...blockDefs[id],name:blockDefs[id].label,kind:'block'})):isItems?catalog.itemOrder.map(id=>({id,...itemDefs[id]})):isModels?catalog.sourceModels.map(r=>({...r,id:r.asset,name:r.name,kind:'model'})):isBuilds?prefabAssets.map(a=>({id:a.n,name:prefabLabel(a),kind:'build',group:a.t[0].toUpperCase()+a.t.slice(1),available:true,meta:a})):isTextures?Object.entries(catalog.textureMeta).map(([id,m])=>({id,name:m.name,kind:'texture',group:({'original-pack':'Original pack PNGs','live-png':'Live additions','model-image':'Model images','palette-tint':'Equipment color variants'})[m.kind],available:true,meta:m})):isFx?fxRows():isLights?[
      {id:'point-light',name:'Point light',kind:'light',group:'Light objects',available:true},
      {id:'spot-light',name:'Spot light',kind:'light',group:'Light objects',available:true},
      {id:'info-lamp',name:'Lantern (existing)',kind:'light-note',group:'Already luminous',available:true},
      {id:'info-fire',name:'Fire particles (existing)',kind:'light-note',group:'Already luminous',available:true},
      {id:'info-sparkle',name:'Sparkles (existing)',kind:'light-note',group:'Already luminous',available:true},
    ]:isMeshes?meshAssetsCache.map(a=>({id:a.id,name:a.name,kind:'mesh-asset',group:'Saved meshes',available:true,meta:a})):isMobs?MOB_AUDIT.mobs.map(m=>({id:m.name,name:m.name,kind:'mob',group:'Official mobs',available:true,meta:m})):[{id:'bob',name:'Bob',kind:'character',group:'Poseable',available:true}];
    const groupSelect=$('#catalog-group'),groups=[...new Set(rows.map(r=>r.group).filter(Boolean))].sort();groupSelect.replaceChildren();const all=document.createElement('option');all.value='';all.textContent='All groups';groupSelect.append(all);for(const g of groups){const o=document.createElement('option');o.value=g;o.textContent=g;groupSelect.append(o);}groupSelect.value=groups.includes(state.libraryGroup)?state.libraryGroup:'';state.libraryGroup=groupSelect.value;
    $('.catalog-filters').hidden=isBob;$('.catalog-filters label').hidden=isTextures||isModels||isBuilds||isFx;$('#catalog-advanced').checked=state.libraryAdvanced;
    rows=rows.filter(r=>(!state.libraryGroup||r.group===state.libraryGroup)&&((query||state.libraryAdvanced)||(!r.variant&&!r.internal))&&words.every(w=>(r.name+' '+r.id+' '+(r.group||'')).toLowerCase().includes(w)));
    const pageSize=48,pages=Math.max(1,Math.ceil(rows.length/pageSize));state.libraryPage=Math.max(0,Math.min(state.libraryPage,pages-1));const offset=state.libraryPage*pageSize,visible=rows.slice(offset,offset+pageSize);
    $('#catalog-count').textContent=rows.length?(offset+1)+'–'+(offset+visible.length)+' of '+rows.length.toLocaleString():'No matches';$('#catalog-page').textContent=(state.libraryPage+1)+' / '+pages;$('#catalog-prev').disabled=state.libraryPage===0;$('#catalog-next').disabled=state.libraryPage>=pages-1;$('.catalog-pages').hidden=isBob;
    for(const r of visible){
      const button=document.createElement('button');button.className='asset-card'+(!r.available?' unavailable':'');button.title=r.name;button.dataset.asset=r.id;
      const image=document.createElement('img');image.alt='';image.loading='lazy';image.src=isBlocks?blockIcon(r.id):isBuilds?prefabIcon(r.meta.t):isTextures?textureURL(r.id):isBob?skinThumb:isFx?(r.kind==='image-asset'?r.meta.url:fxIcon(r.kind==='png-import'?'png':r.id)):isMeshes?(r.meta.thumb||fallbackIcon()):isLights?lightIcon(r.kind):isMobs?mobGlyph():toolIcon(isModels?r.asset:r.id)||fallbackIcon();if(isBlocks&&!r.model&&r.shape==='cube')image.className='block-thumb';button.append(image);
      const label=document.createElement('span');label.textContent=r.name;button.append(label);const tag=document.createElement('i');tag.className='asset-tag';tag.textContent=!r.available?'No published visual':isBuilds?r.meta.b.toLocaleString()+' blocks':r.variant?'State variant':isModels?'Source model':r.kind==='light'?'Real light':r.kind==='light-note'?'Emits light':r.kind==='mesh-asset'?'Saved mesh':r.kind==='mob'?(r.meta.variations.length>1?r.meta.variations.length+' variations':'Official mob'):r.kind==='block-item'?'Held block':r.kind==='texture'?(r.meta.kind==='original-pack'?'Original PNG':r.group):r.kind==='particle'?'Emitter':r.kind==='png-import'?'PNG · JPG · WebP':r.kind==='image-asset'?'3D panel':isBlocks&&r.shape!=='cube'?r.shape.replace('|rotatable',''):'';button.append(tag);
      if(isMobs){const badge=document.createElement('span');badge.className='mob-status unavailable';badge.textContent='Not riggable';button.append(badge);}
      if(!r.available){button.disabled=true;button.title=r.name+' — listed in the catalog, but no published graphic was found.';}
      else button.onclick=()=>{
        if(isBlocks){state.block=r.id;setPlaying(false);setMode('build');touchClosePanels();refreshLibrary();}
        else if(isTextures)showTextureAsset(r.id);
        else if(isBob){openBobDialog('add');touchClosePanels();}
        else if(isBuilds){try{startSchemGhost(prefabLabel(r.meta),prefabCells(r.meta),{kind:'prefab',type:r.meta.t});}catch(err){toast('Could not read '+r.meta.n+': '+err.message);}}
        else if(isFx){
          if(r.kind==='particle'){
            const count=objects.filter(o=>o.type==='particles'&&o.options?.ptype===r.id).length+1;
            const rec=addProp('particles',spawnPosition(),{ptype:r.id,name:r.name+' '+count});
            if(particleTexDefault){rec.options={...rec.options,ptex:particleTexDefault};imageAssetTexture(particleTexDefault).then(tex=>{if(tex&&rec.emitter)setEmitterTexture(rec.emitter,tex);}).catch(()=>{});}
            added(rec);touchClosePanels();
          }
          else if(r.kind==='png-import')$('#image-file').click();
          else if(r.kind==='image-asset')placeImageAsset(r.meta);
          return;
        }
        else if(isLights){
          if(r.kind==='light'){const n=objects.filter(o=>o.type===r.id).length+1;added(addProp(r.id,spawnPosition(),{name:(r.id==='point-light'?'Point light ':'Spot light ')+n}));touchClosePanels();}
          else toast(r.name+' already emits light — place it from its own category, then adjust it in the Object inspector.');
        }
        else if(isMeshes)addMeshAssetToScene(r.meta);
        else if(isMobs)showMobDetail(r.meta);
        else{const asset=isModels?r.asset:r.id;if(state.toolAction==='equip'){if(!selected?.character){toast('Select a player first, then choose an item.');return;}equipTool(selected,asset);setScope('held');setMode('rotate');touchClosePanels();showInspector('object');}else startPropGhost(asset);}
      };
      if(isBlocks&&state.mode==='build'&&r.id===state.block)button.classList.add('active');
      if(isBob){button.classList.add('character-card');const note=document.createElement('small');note.textContent='Classic skin recreation · 10-joint rig';button.append(note);}
      host.append(button);
      if(r.available&&(isModels||isBlocks&&(r.model||r.shape!=='cube')||isItems&&!itemDefs[r.id]?.sprite))queueThumbnail(image,isBlocks?'block':'item',isModels?r.asset:r.id,token);
    }
    $('#asset-empty').hidden=rows.length>0;
  }
  function refreshCameraKeys(){
    const host=$('#camera-keys');host.replaceChildren();
    if(!camTrack.keys.length){host.innerHTML='<p class="muted">No keys yet. Move the view, then key it.</p>';return;}
    camTrack.keys.forEach((k,i)=>{
      const row=document.createElement('div');row.className='key-list-row';const s=document.createElement('span');s.textContent=`${String(i+1).padStart(2,'0')}   ·   ${k.time.toFixed(2)} s   ·   ${Math.round(k.fov)}°`;
      const jump=document.createElement('button');jump.className='icon-btn';jump.innerHTML=icon('play');jump.title='Preview this key';jump.onclick=()=>seek(k.time);
      const del=document.createElement('button');del.className='icon-btn';del.innerHTML=icon('trash');del.title='Delete this camera key';del.onclick=()=>deleteKey('camera',i);
      row.append(s,jump,del);host.append(row);
    });
    refreshDistKeys();
  }
  function refreshDistKeys(){
    const host=$('#dist-keys');if(!host)return;
    host.replaceChildren();
    const atPlayhead=distKeys.find(k=>Math.abs(k.time-timeline.time)<=KEY_EPS);
    if(atPlayhead){const pct=Math.round(atPlayhead.amount*100);$('#dist-amount').value=pct;$('#dist-amount-value').textContent=pct+'%';}
    if(!distKeys.length){host.innerHTML='<p class="muted">No distortion keys — the clip plays with a normal lens.</p>';return;}
    distKeys.forEach((k,i)=>{
      const row=document.createElement('div');row.className='key-list-row';
      const s=document.createElement('span');s.textContent=`${String(i+1).padStart(2,'0')}   ·   ${k.time.toFixed(2)} s   ·   ${Math.round(k.amount*100)}%`;
      const jump=document.createElement('button');jump.className='icon-btn';jump.innerHTML=icon('play');jump.title='Go to this key';jump.onclick=()=>seek(k.time);
      const del=document.createElement('button');del.className='icon-btn';del.innerHTML=icon('trash');del.title='Delete this distortion key';
      del.onclick=()=>{const before=clone(distKeys);distKeys=distKeys.filter((_,j)=>j!==i);const after=clone(distKeys);pushHistory('delete distortion key',()=>{distKeys=clone(before);refreshDistKeys();},()=>{distKeys=clone(after);refreshDistKeys();});refreshDistKeys();};
      row.append(s,jump,del);host.append(row);
    });
  }
  function updateTimelineRange(){
    const scroll=$('#timeline-scroll'),area=$('#track-area');if(!scroll||!area)return;
    const pps=area.offsetWidth/timeline.duration||1,start=scroll.scrollLeft/pps,end=Math.min(timeline.duration,(scroll.scrollLeft+scroll.clientWidth)/pps);
    $('#timeline-visible-range').textContent=start.toFixed(1)+'–'+end.toFixed(1)+' s';
    $('#timeline-zoom').value=Math.max(0,Math.min(100,Math.log(pps/.1)/Math.log(8000)*100));
  }
  function zoomTimeline(factor,fit=false){
    const scroll=$('#timeline-scroll'),area=$('#track-area'),old=area.offsetWidth/timeline.duration;
    const playX=timeline.time*old-scroll.scrollLeft,anchor=playX>=0&&playX<=scroll.clientWidth?playX:scroll.clientWidth/2,time=(scroll.scrollLeft+anchor)/old;
    timelineView.pixelsPerSecond=fit?null:clamp(old*factor,.1,800);refreshTimeline();
    scroll.scrollLeft=time*area.offsetWidth/timeline.duration-anchor;updateTimelineRange();markDirty();
  }
  function drawTimelineRuler(){
    const area=$('#track-area'),scroll=$('#timeline-scroll'),pps=area.offsetWidth/timeline.duration||1;
    const raw=60/pps,power=10**Math.floor(Math.log10(raw)),step=[1,2,5,10].map(n=>n*power).find(n=>n>=raw)||power*10;
    area.style.setProperty('--tick-step',(step/timeline.duration*100)+'%');
    const ruler=$('#ruler');ruler.replaceChildren();const first=Math.max(0,Math.floor(scroll.scrollLeft/pps/step)-1),last=Math.min(Math.ceil(timeline.duration/step),Math.ceil((scroll.scrollLeft+scroll.clientWidth)/pps/step)+1);
    for(let i=first;i<=last;i++){const t=i*step;if(t>timeline.duration+1e-6)continue;const el=document.createElement('span');el.textContent=Number(t.toFixed(3))+'s';el.style.left=(t/timeline.duration*100)+'%';ruler.append(el);}
  }
  function refreshTimeline(){
    $('#duration').value=timeline.duration;$('#loop').checked=timeline.loop;$('#camera-enabled').checked=timeline.cameraEnabled;$('#camera-smooth').checked=camTrack.smooth;
    const area=$('#track-area'),scroll=$('#timeline-scroll'),width=Math.max(1,scroll.clientWidth);
    const pps=timelineView.pixelsPerSecond||width/timeline.duration;area.style.width=Math.max(width,Math.min(2000000,timeline.duration*pps))+'px';
    drawTimelineRuler();
    const poseKeys=selected?(selected.character?.keys||selected.keys||[]):[];$('#camera-key-count').textContent=camTrack.keys.length;$('#pose-key-count').textContent=poseKeys.length;$('#pose-track-name').textContent=selected?selected.name+(selected.character?' · pose':' · transform'):'Select an object';
    for(const[type,keys,host]of [['camera',camTrack.keys,$('#cam-track')],['pose',poseKeys,$('#pose-track')]]){
      host.replaceChildren();keys.forEach((k,i)=>{
        if(k.time>timeline.duration+.001)return;
        const x=k.time/timeline.duration*area.offsetWidth;if(keys.length>600&&(x<scroll.scrollLeft-200||x>scroll.scrollLeft+width+200))return;
        const b=document.createElement('button');b.className='key-marker'+(type==='pose'?' pose-key':'');b.style.left=(k.time/timeline.duration*100)+'%';b.title=`${type} key at ${k.time.toFixed(2)}s · drag to retime`;b.setAttribute('aria-label',b.title);
        const ownerId=type==='camera'?null:selected?.id||null;
        if(state.selectedKey?.type===type&&state.selectedKey.index===i)b.classList.add('selected-key','primary-key');
        if(isSelected(state.keySel,type,ownerId,k.time))b.classList.add('selected-key');
        b.dataset.time=k.time;b.dataset.track=type;
        b.addEventListener('pointerdown',e=>{
          e.stopPropagation();if(e.button!==0)return;setPlaying(false);const owner=selected;
          // Ctrl/Cmd toggles and Shift extends; neither ever drags, so modifier clicks cannot move keys by accident.
          if(e.ctrlKey||e.metaKey||e.shiftKey){
            state.keySel=e.shiftKey?rangeSelect(state.keySel,type,ownerId,k.time,keys):toggleKey(state.keySel,type,ownerId,k.time);
            const primary=state.keySel.times.length?keys.findIndex(o=>Math.abs(o.time-(isSelected(state.keySel,type,ownerId,k.time)?k.time:state.keySel.times[0]))<=KEY_EPS):-1;
            state.selectedKey=primary>=0?{type,index:primary,owner:owner?.id}:null;refreshTimeline();return;
          }
          if(!isSelected(state.keySel,type,ownerId,k.time)||state.keySel.times.length<2)state.keySel=selectOnly(type,ownerId,k.time);
          else state.keySel.anchor=k.time;
          timelinePointerBusy=true;const group=state.keySel.times.length>1,before=clone(keys),sel={...state.keySel,times:state.keySel.times.slice()};
          state.selectedKey={type,index:i,owner:owner?.id};seek(k.time,type==='camera');b.classList.add('selected-key');
          const start=e.clientX,rect=area.getBoundingClientRect(),siblings=group?[...host.querySelectorAll('.key-marker.selected-key')]:[b];b.setPointerCapture(e.pointerId);let dragging=false,delta=0;
          const move=ev=>{if(!dragging&&Math.abs(ev.clientX-start)<4)return;dragging=true;
            const raw=Math.round((ev.clientX-rect.left)/rect.width*timeline.duration*100)/100-k.time;delta=round2(clampDelta(sel,raw,timeline.duration));
            for(const m of siblings){const t=+m.dataset.time+delta;m.style.left=(t/timeline.duration*100)+'%';}
            timeline.time=clamp(k.time+delta,0,timeline.duration);applyAtTime(timeline.time,true,true);updateTimeUI();};
          const up=()=>{timelinePointerBusy=false;b.removeEventListener('pointermove',move);b.removeEventListener('pointerup',up);
            if(!dragging||!delta){if(group&&!dragging)state.keySel=selectOnly(type,ownerId,k.time); // a plain click narrows a group to that key
              refreshTimeline();return;}
            const result=moveKeys(before,sel,delta,timeline.duration),after=result.keys,newTime=round2(k.time+result.delta);
            state.keySel={...sel,times:result.times,anchor:newTime};
            state.selectedKey={type,index:after.findIndex(other=>Math.abs(other.time-newTime)<=KEY_EPS),owner:owner?.id};
            replaceKeys(type,owner,after);if(JSON.stringify(before)!==JSON.stringify(after))pushHistory(group?'move '+sel.times.length+' keys':'retime key',()=>{state.keySel=sel;replaceKeys(type,owner,before);},()=>{state.keySel={...sel,times:result.times};replaceKeys(type,owner,after);});
            timeline.time=clamp(newTime,0,timeline.duration);if(owner?.draft)owner.draft.time=timeline.time;applyAtTime(timeline.time,true,true);updatePath();refreshTimeline();refreshCameraKeys();};
          b.addEventListener('pointermove',move);b.addEventListener('pointerup',up,{once:true});
        });host.append(b);
      });
    }
    updateTimelineRange();
    $('#key-pose').disabled=!selected;$('#key-pose').innerHTML=icon('key')+(selected?.character?'Apply pose':'Apply transform');
    const selKeys=activeSelectionKeys();$('#delete-key').disabled=!state.selectedKey&&!selKeys.length;
    const info=$('#key-selection-info');info.hidden=selKeys.length<2&&!keyClipboard;
    info.textContent=(selKeys.length>1?selKeys.length+' '+state.keySel.type+' keys selected · Ctrl+C copy · drag to move together':'')+(keyClipboard&&selKeys.length<2?keyClipboard.keys.length+' '+keyClipboard.type+' key'+(keyClipboard.keys.length===1?'':'s')+' copied · Ctrl+V pastes at the playhead':'');
    const easeSel=$('#key-ease'),sk=state.selectedKey;
    const skKey=sk?(sk.type==='camera'?camTrack.keys[sk.index]:(sk.owner===selected?.id?keysOf(selected)[sk.index]:null)):null;
    easeSel.disabled=!skKey;easeSel.value=skKey?.ease||'';
    $('#auto-key').classList.toggle('active',state.autoKey);
    updateTimeUI();
  }
  function replaceKeys(type,owner,keys){if(type==='camera'){camTrack.keys=clone(keys);camTrack.rebuild();updatePath();refreshCameraKeys();}else if(owner){if(owner.character)owner.character.keys=clone(keys);else owner.keys=clone(keys);}refreshTimeline();refreshInspector();}
  function addPoseKey(){
    finishInputEdit();setPlaying(false);
    if(state.multi.length>1){applyGroupKey(timeline.time);refreshTimeline();refreshInspector();toast('Keys applied to '+state.multi.length+' objects at '+timeline.time.toFixed(2)+' s as one undoable step.');return;}
    const r=selected;if(!r){toast('Select a player, block, tool or model first.');return;}
    const addedStart=applyObjectKey(r,timeline.time),keys=keysOf(r);
    state.selectedKey={type:'pose',index:keys.findIndex(k=>Math.abs(k.time-timeline.time)<=KEY_EPS),owner:r.id};refreshTimeline();refreshInspector();
    toast((r.character?'Pose':'Transform')+' applied at '+timeline.time.toFixed(2)+' s'+(addedStart?' · starting key added at 0 s':'')+'. Use From start to preview.');
  }
  function addCameraKey(){
    setPlaying(false);const before=clone(camTrack.keys);
    putKey(camTrack.keys,{time:timeline.time,position:camera.position.toArray(),target:orbit.target.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov});camTrack.rebuild();updatePath();const after=clone(camTrack.keys);
    pushHistory('camera key',()=>replaceKeys('camera',null,before),()=>replaceKeys('camera',null,after));state.selectedKey={type:'camera',index:camTrack.keys.findIndex(k=>Math.abs(k.time-timeline.time)<=KEY_EPS)};refreshTimeline();refreshCameraKeys();toast('Camera keyed at '+timeline.time.toFixed(2)+'s');
  }
  function deleteKey(type,index){
    const owner=selected,keys=type==='camera'?camTrack.keys:(owner?.character?.keys||owner?.keys);if(!keys?.[index])return;
    const before=clone(keys);keys.splice(index,1);const after=clone(keys);replaceKeys(type,owner,after);state.selectedKey=null;
    pushHistory('delete key',()=>replaceKeys(type,owner,before),()=>replaceKeys(type,owner,after));refreshTimeline();
  }
  function refreshAll(){historyUI();refreshOutliner();refreshInspector();refreshTimeline();refreshCameraKeys();refreshLibrary();}
  // ── One-click animation helpers: onion skin, baked clips, pose clipboard, walk paths, follow cam ──
  const onionGroup=new THREE.Group();onionGroup.name='Onion skin';scene.add(onionGroup);
  let onionPrev=null,onionNext=null;
  function makeOnionGhost(color){
    const c=createCharacter('Onion ghost');
    c.root.traverse(o=>{if(o.isMesh){o.material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.16,depthWrite:false});o.castShadow=false;o.receiveShadow=false;}});
    c.markers.visible=false;c.root.visible=false;onionGroup.add(c.root);
    return c;
  }
  function updateOnion(){
    const show=state.onion&&selected?.character&&!timeline.playing&&!recording;
    if(!show){if(onionPrev){onionPrev.root.visible=false;onionNext.root.visible=false;}return;}
    if(!onionPrev){onionPrev=makeOnionGhost(0xf0ad7d);onionNext=makeOnionGhost(0x7dcedb);}
    let prev=null,next=null;
    for(const k of keysOf(selected)){if(!k.pose)continue;if(k.time<timeline.time-KEY_EPS)prev=k;else if(k.time>timeline.time+KEY_EPS){next=k;break;}}
    for(const[g,k]of[[onionPrev,prev],[onionNext,next]]){
      if(!k){g.root.visible=false;continue;}
      g.root.visible=true;
      g.root.position.fromArray(k.position);g.root.rotation.set(...k.rotation);g.root.scale.fromArray(k.scale);
      applyPose(g,k.pose);
    }
  }
  function bakeOptions(){
    const num=sel=>{const v=parseFloat($(sel).value);return Number.isFinite(v)&&v>0?v:0;};
    return {duration:num('#bake-duration'),speed:num('#bake-speed'),direction:$('#bake-backwards').checked?-1:1,all:$('#bake-all').checked,stagger:$('#bake-all').checked?Math.max(0,parseFloat($('#bake-stagger').value)||0):0};
  }
  function bakeTargets(all){
    if(all){const list=objects.filter(r=>r?.character);return list.length?list:null;}
    return selected?.character?[selected]:null;
  }
  function extendTimeline(need){
    if(need<=timeline.duration)return;
    timeline.duration=Math.min(MAX_DURATION,Math.ceil(need*2)/2+.5);
    $('#duration').value=timeline.duration;
  }
  function afterBakeFlags(r){
    const c=r.character;c.live=false;c.manual=true;r.draft=null;
    if(r===selected)$('#live-motion').checked=false;
  }
  function bakeHistory(label,snaps){
    const after=snaps.map(s=>({r:s.r,before:s.before,track:trackSnapshot(s.r)}));
    pushHistory(label,()=>after.forEach(s=>restoreTrack(s.r,s.before)),()=>after.forEach(s=>restoreTrack(s.r,s.track)));
  }
  function bakeClipInto(clip){
    if(state.chainMode){pushChain(clip);return;}
    const opts=bakeOptions(),targets=bakeTargets(opts.all);
    if(!targets){toast(opts.all?'No characters in the scene — add a player first.':'Select a player first — clips bake real pose keys onto a character.');return;}
    finishInputEdit();setPlaying(false);
    const d=CLIP_DEFAULTS[clip]||CLIP_DEFAULTS.walk;
    const dur=Math.max(d.step,opts.duration||d.dur);
    extendTimeline(timeline.time+(targets.length-1)*opts.stagger+dur);
    const snaps=targets.map(r=>({r,before:trackSnapshot(r)}));
    let keyCount=0,firstStart=0;
    targets.forEach((r,i)=>{
      const start=Math.min(timeline.time+i*opts.stagger,Math.max(0,timeline.duration-dur));
      if(!i)firstStart=start;
      const gen=bakeClip({clip,start,duration:dur,from:r.root.position.toArray(),yaw:r.root.rotation.y,speed:opts.speed,direction:opts.direction,heightAt:(x,z)=>world.heightAt(x,z)});
      for(const k of gen.keys)putKey(keysOf(r),k);
      keyCount+=gen.keys.length;afterBakeFlags(r);
    });
    bakeHistory('bake '+clip+' clip',snaps);
    applyAtTime(timeline.time,true,true);
    refreshTimeline();refreshInspector();
    toast((targets.length>1?targets.length+' characters · ':'')+clip+' baked · '+keyCount+' keys from '+firstStart.toFixed(2)+'s · Undo restores.');
  }
  function pushChain(clip){
    state.chainQueue.push(clip);refreshChainUI();
    toast(clip+' queued · '+state.chainQueue.length+' in sequence.');
  }
  function refreshChainUI(){
    const n=state.chainQueue.length,btn=$('#chain-mode');
    btn.textContent=state.chainMode?(n?'✔ Bake '+n:'✔ Bake'):'＋ Chain';
    btn.classList.toggle('active',state.chainMode);
    $('#chain-queue').hidden=!state.chainMode||!n;
    $('#chain-queue-text').textContent=state.chainQueue.join(' → ');
  }
  function setChainMode(on){
    state.chainMode=!!on;
    if(!on)state.chainQueue=[];
    refreshChainUI();
    if(on)toast('Chain mode · click clips to queue them in order, then ✔ Bake (Enter works too).');
  }
  function bakeSequence(){
    const opts=bakeOptions(),targets=bakeTargets(opts.all);
    if(!targets){toast(opts.all?'No characters in the scene — add a player first.':'Select a player first — clips bake real pose keys onto a character.');return;}
    if(!state.chainQueue.length){toast('Click clips to queue them first.');return;}
    finishInputEdit();setPlaying(false);
    let plan;
    try{plan=planSequence(state.chainQueue,{duration:opts.duration,start:timeline.time});}catch(err){toast(err.message);return;}
    extendTimeline(timeline.time+(targets.length-1)*opts.stagger+plan.totalTime);
    const snaps=targets.map(r=>({r,before:trackSnapshot(r)}));
    let keyCount=0;
    targets.forEach((r,i)=>{
      const off=i*opts.stagger;
      let pos=r.root.position.toArray(),yaw=r.root.rotation.y;
      for(const seg of plan.plan){
        const start=Math.min(seg.start+off,Math.max(0,timeline.duration-seg.duration));
        const gen=bakeClip({clip:seg.clip,start,duration:seg.duration,from:pos,yaw,speed:opts.speed,direction:opts.direction,heightAt:(x,z)=>world.heightAt(x,z)});
        for(const k of gen.keys)putKey(keysOf(r),k);
        keyCount+=gen.keys.length;
        const L=gen.keys.at(-1);pos=L.position.slice();yaw=L.rotation[1];
      }
      afterBakeFlags(r);
    });
    bakeHistory('bake clip sequence',snaps);
    const names=state.chainQueue.join(' → ');
    setChainMode(false);
    applyAtTime(timeline.time,true,true);
    refreshTimeline();refreshInspector();
    toast('Baked '+names+' · '+keyCount+' keys'+(targets.length>1?' on '+targets.length+' characters':'')+' · Undo restores.');
  }
  let poseClip=null;
  function selectedPoseKey(){
    const r=selected;if(!r?.character)return null;
    const sel=state.selectedKey;
    if(sel?.type==='pose'&&sel.owner===r.id){const k=keysOf(r)[sel.index];if(k?.pose)return k;}
    return null;
  }
  function copyPoseClip(){
    const r=selected;if(!r?.character){toast('Select a player first.');return;}
    const k=selectedPoseKey();
    poseClip=copyPose(k?k.pose:r.character.displayPose);
    toast('Pose copied'+(k?' from the key at '+k.time.toFixed(2)+'s':'')+'. Paste turns it into a key — on any player.');
  }
  function pastePoseClip(){
    const r=selected;if(!r?.character){toast('Select a player first.');return;}
    if(!poseClip){toast('Copy a pose first.');return;}
    finishInputEdit();prepEdit(r);
    r.character.pose=copyPose(poseClip);r.character.preset='custom';
    applyPose(r.character,r.character.pose);
    r.draft=null;applyObjectKey(r,timeline.time);
    refreshTimeline();refreshInspector();
    toast('Pose pasted as a key at '+timeline.time.toFixed(2)+' s.');
  }
  function mirrorCurrentPose(){
    const r=selected;if(!r?.character){toast('Select a player first.');return;}
    const k=selectedPoseKey();
    if(k){
      const before=trackSnapshot(r);
      k.pose=mirrorPose(k.pose);
      applyAtTime(timeline.time,true,true);
      const after=trackSnapshot(r);
      pushHistory('mirror key pose',()=>restoreTrack(r,before),()=>restoreTrack(r,after));
      refreshTimeline();refreshInspector();
      toast('Key at '+k.time.toFixed(2)+' s mirrored left ↔ right.');
      return;
    }
    const before=actorSnapshot(r);prepEdit(r);
    r.character.preset='custom';r.character.pose=mirrorPose(r.character.displayPose);
    applyPose(r.character,r.character.pose);
    recordActorChange(r,before,'mirror pose');refreshInspector();
    toast('Pose mirrored left ↔ right. Use Apply pose to key it.');
  }
  let pathPoints=null,pathMarkers=[];
  function clearPathMarkers(){for(const m of pathMarkers){helpers.remove(m);m.geometry?.dispose();m.material?.dispose();}pathMarkers=[];}
  function setPathMode(on){
    state.pathMode=!!on;
    const btn=$('#walk-path');btn.textContent=on?'✔ Bake path':'＋ Path';btn.classList.toggle('active',!!on);
    if(!on){clearPathMarkers();pathPoints=null;$('#ghost-status').hidden=true;canvas.style.cursor='';}
    else{pathPoints=[];canvas.style.cursor='crosshair';setGhostStatus('Walk path · click the ground to add points · Bake path or Enter finishes · Esc cancels',false);}
  }
  function addPathPoint(hit){
    const x=hit.point.x,z=hit.point.z,y=world.heightAt(x,z);
    pathPoints.push([x,y,z]);
    const dot=new THREE.Mesh(new THREE.SphereGeometry(.15,12,10),new THREE.MeshBasicMaterial({color:0xd0ee8e}));
    dot.position.set(x,y+.18,z);helpers.add(dot);pathMarkers.push(dot);
    if(pathPoints.length>1){
      const a=pathPoints.at(-2);
      const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0],a[1]+.18,a[2]),new THREE.Vector3(x,y+.18,z)]),new THREE.LineBasicMaterial({color:0xd0ee8e,transparent:true,opacity:.75}));
      helpers.add(line);pathMarkers.push(line);
    }
    setGhostStatus('Walk path · '+pathPoints.length+' point'+(pathPoints.length>1?'s':'')+' · click to add more · Bake path or Enter finishes · Esc cancels',false);
  }
  function bakePath(){
    const opts=bakeOptions(),targets=bakeTargets(opts.all);
    if(!targets){toast(opts.all?'No characters in the scene — add a player first.':'Select a player first — then draw the route.');return;}
    if(!pathPoints||pathPoints.length<2){toast('Click at least two points on the ground first.');return;}
    finishInputEdit();setPlaying(false);
    const speed=opts.speed||1.4,pts=pathPoints.map(p=>[p[0],p[2]]),hAt=(x,z)=>world.heightAt(x,z);
    let probe;
    try{probe=bakeWalkPath({points:pts,speed,heightAt:hAt});}
    catch(err){toast(err.message);return;}
    extendTimeline(timeline.time+(targets.length-1)*opts.stagger+probe.totalTime);
    const snaps=targets.map(r=>({r,before:trackSnapshot(r)}));
    let keyCount=0;
    targets.forEach((r,i)=>{
      const start=Math.min(timeline.time+i*opts.stagger,Math.max(0,timeline.duration-probe.totalTime));
      const gen=bakeWalkPath({points:pts,speed,start,heightAt:hAt});
      for(const k of gen.keys)putKey(keysOf(r),k);
      keyCount+=gen.keys.length;afterBakeFlags(r);
    });
    bakeHistory('bake walk path',snaps);
    setPathMode(false);
    timeline.time=0;applyAtTime(0,true,true);updateTimeUI();
    refreshTimeline();refreshInspector();
    toast('Walk path baked · '+keyCount+' keys over '+probe.totalTime.toFixed(1)+' s'+(targets.length>1?' on '+targets.length+' characters':'')+' · press From start to preview.');
  }
  function cameraFollow(){
    const r=selected;
    if(!r){toast('Select a player or object first.');return;}
    if(!keysOf(r).length){toast(r.name+' has no animation keys yet — nothing to follow.');return;}
    finishInputEdit();setPlaying(false);
    const before=clone(camTrack.keys);
    const offset=camera.position.clone().sub(orbit.target);
    const keys=[];
    for(let t=0;t<=timeline.duration+1e-6;t+=.5){
      const s=r.character?samplePose(keysOf(r),t,r.rotationMode):sampleTransform(keysOf(r),t,r.rotationMode);
      if(!s)continue;
      const center=new THREE.Vector3().fromArray(s.position);
      keys.push({time:Math.min(t,timeline.duration),position:center.clone().add(offset).toArray(),target:[center.x,center.y+1,center.z],fov:camera.fov});
    }
    if(keys.length<2){toast('Could not build a follow shot from this track.');return;}
    camTrack.keys=keys;camTrack.rebuild();updatePath();
    const after=clone(camTrack.keys);
    pushHistory('camera follow',()=>replaceKeys('camera',null,before),()=>replaceKeys('camera',null,after));
    refreshCameraKeys();refreshTimeline();
    toast('Camera now follows '+r.name+' for the whole clip · Undo restores the old camera track.');
  }

  function freeView(){setPlaying(false);viewOverride=true;orbit.enabled=cameraWorkspace.mode==='first-person'&&!nav.active;}
  function focusObject(r){const camera=viewCamera(),orbit=viewOrbit();
    if(!r)return;freeView();const box=new THREE.Box3().setFromObject(r.root),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
    const d=Math.max(3,Math.max(size.x,size.y,size.z)*2.2);camera.position.copy(center).add(new THREE.Vector3(d*.55,d*.35,d));orbit.target.copy(center);camera.fov=45;camera.updateProjectionMatrix();orbit.update();syncFov();
  }
  function frameScene(){const camera=viewCamera(),orbit=viewOrbit();freeView();camera.position.set(15,12,19);orbit.target.set(0,1.5,0);camera.fov=45;camera.updateProjectionMatrix();orbit.update();syncFov();}
  function syncFov(){$('#camera-fov').value=camera.fov;$('#camera-fov-value').textContent=Math.round(camera.fov)+'°';}
  function cameraView(name){const camera=viewCamera(),orbit=viewOrbit();
    if(name==='wide'){frameScene();return;}if(name==='close'){focusObject(selected||bob);return;}
    freeView();const target=selected?new THREE.Box3().setFromObject(selected.root).getCenter(new THREE.Vector3()):new THREE.Vector3(0,2,0);
    const offsets={front:[0,2,12],top:[.001,18,.001],side:[14,2,0]};camera.position.copy(target).add(new THREE.Vector3(...offsets[name]));orbit.target.copy(target);orbit.update();
  }
  orbit.addEventListener('start',()=>{if(!gizmo.dragging)freeView();});
  let gizmoBefore=null,cameraDragBefore=null;
  function cameraViewData(){return{position:camera.position.toArray(),target:orbit.target.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov};}
  function restoreCameraView(v){setCamera({position:new THREE.Vector3().fromArray(v.position),target:new THREE.Vector3().fromArray(v.target),quaternion:v.quaternion?new THREE.Quaternion().fromArray(v.quaternion):null,fov:v.fov});cameraWorkspace.update();}
  function editAnimationCamera(){if(cameraWorkspace.mode!=='scene')return;selectObject(null);cameraWorkspace.editing=true;showInspector('camera');setMode('translate');toast('Animation camera selected · W move / E rotate · Key camera to record');}
  function switchCameraMode(mode){releaseNavKeys();cameraWorkspace.setMode(mode);gizmo.camera=viewCamera();gizmo.detach();orbit.enabled=cameraWorkspace.mode==='first-person'&&!nav.active&&!timeline.playing;cameraWorkspace.orbit.enabled=cameraWorkspace.mode==='scene'&&!nav.active;$('#camera-mode').value=cameraWorkspace.mode;$('#camera-mode').classList.toggle('scene-active',cameraWorkspace.mode==='scene');$('#camera-body-toggle').checked=cameraWorkspace.showBody;$('#camera-frustum-toggle').checked=cameraWorkspace.showFrustum;$('#edit-animation-camera').disabled=cameraWorkspace.mode!=='scene';$('#focus-animation-camera').disabled=false;}
  // Move the editor navigation camera to a useful viewing spot aimed at the
  // animation camera object. Never changes the animation camera itself.
  function focusAnimationCamera(){
    if(cameraWorkspace.mode!=='scene'){switchCameraMode('scene');toast('Scene View: the cyan object is the animation camera.');}
    freeView();
    const c=camera,editor=cameraWorkspace.editor,orbitCtrl=cameraWorkspace.orbit;
    const dir=new THREE.Vector3();c.getWorldDirection(dir);
    let side=new THREE.Vector3().crossVectors(dir,new THREE.Vector3(0,1,0));
    if(side.lengthSq()<1e-6)side.set(1,0,0);side.normalize();
    const target=c.position.clone().add(dir.clone().multiplyScalar(2.4));
    editor.position.copy(c.position).addScaledVector(dir,-7.5).addScaledVector(side,4.5).add(new THREE.Vector3(0,3,0));
    if(editor.position.distanceTo(c.position)<3)editor.position.copy(c.position).add(new THREE.Vector3(6,4,6));
    orbitCtrl.target.copy(target);orbitCtrl.update();cameraWorkspace.update();
    toast('Scene View focused on the animation camera.');
  }
  $('#camera-mode').onchange=e=>{switchCameraMode(e.target.value);markDirty();};
  $('#camera-body-toggle').onchange=e=>{cameraWorkspace.showBody=e.target.checked;cameraWorkspace.update();markDirty();};
  $('#camera-frustum-toggle').onchange=e=>{cameraWorkspace.showFrustum=e.target.checked;cameraWorkspace.update();markDirty();};
  $('#focus-animation-camera').onclick=focusAnimationCamera;
  $('#edit-animation-camera').onclick=editAnimationCamera;
  gizmo.addEventListener('dragging-changed',e=>{
    if(cameraWorkspace.editing){viewOrbit().enabled=!e.value&&!nav.active;if(e.value){setPlaying(false);cameraDragBefore=cameraViewData();}else if(cameraDragBefore){const before=cameraDragBefore,after=cameraViewData();pushHistory('move animation camera',()=>restoreCameraView(before),()=>restoreCameraView(after));cameraDragBefore=null;}return;}
    if(state.multi.length>1&&gizmo.object===multiProxy){
      orbit.enabled=false;cameraWorkspace.orbit.enabled=false;
      if(!e.value){recordGroupChange(gizmo.mode==='translate'?'move objects':gizmo.mode==='rotate'?'rotate objects':'scale objects');markDirty();refreshInspector();}
      return;
    }
    orbit.enabled=cameraWorkspace.mode==='first-person'&&!e.value&&!nav.active;cameraWorkspace.orbit.enabled=cameraWorkspace.mode==='scene'&&!e.value&&!nav.active;if(e.value&&selected){finishInputEdit();prepEdit();
      // Moving or scaling parts uses the optional per-part channels; make them explicit so the edit is tracked.
      const c=selected.character;if(c&&state.scope==='part'&&gizmo.mode!=='rotate'){ensurePoseExtras(c.pose);applyPose(c,c.pose);}
      gizmoBefore=actorSnapshot(selected);orbit.enabled=false;beginPartDrag();}
    else if(selected&&gizmoBefore){partDrag=null;recordActorChange(selected,gizmoBefore,'transform '+selected.name);gizmoBefore=null;placePartProxy();refreshInspector();}
  });
  gizmo.addEventListener('objectChange',()=>{if(cameraWorkspace.editing){const distance=cameraDragBefore?new THREE.Vector3().fromArray(cameraDragBefore.position).distanceTo(new THREE.Vector3().fromArray(cameraDragBefore.target)):6;orbit.target.copy(camera.position).add(camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(distance));cameraWorkspace.update();markDirty();return;}if(state.multi.length>1&&gizmo.object===multiProxy){updateMultiMembers();return;}if(selected){applyPartDrag();syncTargetToActor();if(gizmoBefore)stageActorEdit(selected,gizmoBefore);refreshInspector();}});

  // Pointer picking uses the viewport rectangle, never the full window.
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
  const hover=new THREE.Mesh(new THREE.BoxGeometry(1.005,1.005,1.005),new THREE.MeshBasicMaterial({color:0xd6f29e,wireframe:true,transparent:true,opacity:.8,depthWrite:false}));hover.visible=false;helpers.add(hover);
  // Ghost placement preview (ported from the Bloxd Map Editor asset placer and the VoxelForge
  // ghost system): a translucent copy of the schematic/asset follows the cursor, the wheel
  // adjusts height, R rotates builds, overlapping destinations tint the ghost red,
  // left-click commits, right-click/Esc cancels.
  let ghostState=null;
  // Terrain brush ring (VoxelForge-style sculpting): drag stamps the brush along the surface.
  const brushRing=new THREE.Mesh(new THREE.RingGeometry(.97,1.05,64),new THREE.MeshBasicMaterial({color:0xd6f29e,transparent:true,opacity:.8,depthWrite:false,side:THREE.DoubleSide}));
  brushRing.rotation.x=-Math.PI/2;brushRing.visible=false;helpers.add(brushRing);
  let terrainStroke=null,terrainLast=null,terrainRebuild=false;
  // ── Cinematic build: drag a box over the world, then let it construct itself ──
  const zoneCfg={...ZONE_DEFAULTS,camera:true};
  const zone={from:null,to:null,cells:[],plan:null};
  const zoneBox=new THREE.Box3Helper(new THREE.Box3(new THREE.Vector3(),new THREE.Vector3()),0xd0ee8e);
  zoneBox.material.depthTest=false;zoneBox.material.transparent=true;zoneBox.material.opacity=.95;zoneBox.renderOrder=6;zoneBox.visible=false;helpers.add(zoneBox);
  let zoneDrag=null;
  const ZONE_Y_MIN=-8,ZONE_Y_MAX=44,ZONE_DRAG_MAX=40;
  // Vertical extent of real blocks inside an XZ rectangle — existing editable blocks
  // lifted out of the world count too, so re-selecting a built zone works.
  function zoneSpan(x0,x1,z0,z1){
    let y0=null,y1=null;
    const bump=(x,z)=>{
      let lo=null,hi=null;
      for(let y=ZONE_Y_MIN;y<=ZONE_Y_MAX;y++)if(world.get(x,y,z)){lo=y;break;}
      if(lo===null)return;
      for(let y=ZONE_Y_MAX;y>=ZONE_Y_MIN;y--)if(world.get(x,y,z)){hi=y;break;}
      if(y0===null||lo<y0)y0=lo;
      if(y1===null||hi>y1)y1=hi;
    };
    for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++)bump(x,z);
    for(const r of objects){
      if(r.type!=='block'||!r.options?.terrainCell)continue;
      const c=r.options.terrainCell;
      if(c[0]<x0||c[0]>x1||c[2]<z0||c[2]>z1)continue;
      if(y0===null||c[1]<y0)y0=c[1];
      if(y1===null||c[1]>y1)y1=c[1];
    }
    if(y0===null){const h=Math.floor(world.heightAt(Math.round((x0+x1)/2),Math.round((z0+z1)/2)));y0=h-1;y1=h+2;}
    return [y0,y1];
  }
  function zonePlanOptions(){
    return {order:zoneCfg.order,style:zoneCfg.style,ease:zoneCfg.ease,start:zoneCfg.start,duration:zoneCfg.duration,stagger:zoneCfg.stagger};
  }
  // Everything the zone currently holds: world cells plus editable blocks already
  // lifted out of the terrain, each remembering the record that owns it.
  function zoneCollect(){
    const lifted=[];
    for(const r of objects){
      if(r.type!=='block'||!r.options?.terrainCell)continue;
      const c=r.options.terrainCell;
      lifted.push({x:c[0],y:c[1],z:c[2],type:resolveBlock(r.options.block)||'stone',record:r});
    }
    return zoneCells(world,normalizeRegion(zone.from,zone.to),lifted);
  }
  function zoneRecompute(){
    zone.cells=zone.from&&zone.to?zoneCollect():[];
    zone.plan=zone.cells.length?planBuild(zone.cells,zonePlanOptions()):null;
    zoneRefreshUI();
  }
  function zoneRefreshUI(){
    if(zone.from&&zone.to){
      const {min,max}=normalizeRegion(zone.from,zone.to);
      zoneBox.box.min.set(min[0],min[1],min[2]);
      zoneBox.box.max.set(max[0]+1,max[1]+1,max[2]+1);
      zoneBox.visible=state.mode==='zone';
      zoneBox.updateMatrixWorld(true);
      for(const ax of ['x','y','z']){
        const i=ax==='x'?0:ax==='y'?1:2,f=$('#zone-from-'+ax),t=$('#zone-to-'+ax);
        if(document.activeElement!==f)f.value=min[i];
        if(document.activeElement!==t)t.value=max[i];
      }
    }else zoneBox.visible=false;
    const warn=zoneWarning(zone.cells.length);
    $('#zone-readout').textContent=zone.plan?planSummary(zone.plan):'No zone selected yet.';
    $('#zone-build').disabled=!zone.cells.length||!!warn;
    $('#zone-note').textContent=warn||'Left-drag a box over the world to select the blocks. The zone then constructs itself layer by layer — one Undo step brings the terrain back.';
  }
  function zoneSelect(from,to){
    const fit=normalizeRegion(from,to);
    zone.from=fit.min;zone.to=fit.max;zoneLastRect='';zoneRecompute();
  }
  function zoneClear(){zone.from=zone.to=null;zone.cells=[];zone.plan=null;zoneRefreshUI();}
  // Lifts every selected cell into its own editable block record and writes the baked
  // key track onto it, so playback, onion skin, project save and video export all work
  // through the ordinary object pipeline — no new render path is involved.
  function cinematicBuild(){
    if(!zone.cells.length){toast('Drag a box over the world first to select a zone.');return;}
    const warn=zoneWarning(zone.cells.length);
    if(warn){toast(warn);return;}
    setPlaying(false);finishInputEdit();
    const {plan,entries}=buildEntries(zone.cells,zonePlanOptions());
    const baked=[],created=[];
    for(const e of entries){
      const cell=[e.x,e.y,e.z];
      let rec=e.record,fresh=false;
      if(!rec){
        rec=register(makeBlock(e.type),'block',blockDefs[e.type]?.label||e.type,{options:{block:e.type,terrainCell:cell}});
        rec.root.position.set(e.x+.5,e.y+.5,e.z+.5);
        world.set(e.x,e.y,e.z,null);fresh=true;
      }
      baked.push({cell,type:e.type,rec,created:fresh,oldKeys:fresh?null:clone(rec.keys||[]),newKeys:e.keys});
      rec.keys=clone(e.keys);
      created.push(rec);
    }
    world.rebuild();
    const camBefore=camTrack.keys.length?clone(camTrack.keys):null;
    let camKeys=null;
    if(zoneCfg.camera&&zone.from&&zone.to){
      camKeys=cameraPlan(normalizeRegion(zone.from,zone.to),{start:zoneCfg.start,duration:zoneCfg.duration}).keys;
      camTrack.keys=clone(camKeys);camTrack.rebuild();updatePath();
      if(!timeline.cameraEnabled){timeline.cameraEnabled=true;$('#camera-enabled').checked=true;}
    }
    let grew=false;
    if(plan.total>timeline.duration){timeline.duration=Math.min(MAX_DURATION,Math.ceil(plan.total*2)/2);grew=true;}
    const dropRecord=r=>{objectGroup.remove(r.root);const i=objects.indexOf(r);if(i>=0)objects.splice(i,1);if(r.root)r.root.userData.studioId=undefined;};
    pushHistory('cinematic build',
      ()=>{setPlaying(false);
        for(const e of baked)if(e.created){dropRecord(e.rec);world.set(e.cell[0],e.cell[1],e.cell[2],e.type);}else e.rec.keys=clone(e.oldKeys);
        world.rebuild();
        if(camKeys){camTrack.keys=camBefore?clone(camBefore):[];camTrack.rebuild();updatePath();}
        if(selected&&!objects.includes(selected))selectObject(null);else refreshAll();},
      ()=>{setPlaying(false);
        for(const e of baked){if(e.created){objects.push(e.rec);objectGroup.add(e.rec);e.rec.root.userData.studioId=e.rec.id;world.set(e.cell[0],e.cell[1],e.cell[2],null);}e.rec.keys=clone(e.newKeys);}
        world.rebuild();
        if(camKeys){camTrack.keys=clone(camKeys);camTrack.rebuild();updatePath();}
        refreshAll();});
    if(created.length)selectObject(created[0]);
    // Land the view on the start of the build so Play immediately shows it rising.
    if(camKeys)seek(zoneCfg.start,true);else if(zoneCfg.start>0)seek(zoneCfg.start);
    zoneRefreshUI();
    toast(planSummary(plan)+' baked into '+created.length+' editable blocks'+(camKeys?' with a cinematic camera':'')+(grew?' · clip length grew to '+timeline.duration.toFixed(1)+' s':'')+'. Press From start to watch it build.');
  }
  function queueTerrainRebuild(){if(terrainRebuild)return;terrainRebuild=true;requestAnimationFrame(()=>{terrainRebuild=false;world.rebuild();});}
  function terrainCenter(e){
    const hit=sceneHit(e);if(!hit)return null;
    const x=Math.floor(hit.point.x),z=Math.floor(hit.point.z);
    if(Math.abs(x)>400||Math.abs(z)>400)return null;
    const t=topAt(world,x,z,Math.ceil(world.heightAt(x,z)),64);
    return [x,t==null?Math.floor(hit.point.y):t,z];
  }
  function stampTerrain(c){
    const changed=applyBrush(world,c,{...terrainCfg,targetY:c[1]});
    if(terrainStroke)for(const [k,v] of changed)if(!terrainStroke.has(k))terrainStroke.set(k,v);
    if(changed.size)queueTerrainRebuild();
    return changed.size;
  }
  function endTerrainStroke(){
    const entries=terrainStroke?[...terrainStroke]:[];terrainStroke=null;terrainLast=null;
    if(!entries.length)return;
    world.rebuild();
    const tool=terrainCfg.tool;
    pushHistory('terrain '+tool,
      ()=>{for(const [k,[old]] of entries){const [x,y,z]=k.split(',').map(Number);world.set(x,y,z,old);}world.rebuild();},
      ()=>{for(const [k,[,nw]] of entries){const [x,y,z]=k.split(',').map(Number);world.set(x,y,z,nw);}world.rebuild();});
  }
  function aim(e){const r=canvas.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);viewCamera().updateMatrixWorld();ray.setFromCamera(pointer,viewCamera());}
  function visibleMesh(o){if(!o.isMesh)return false;for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;}
  function recordForHit(hit){let obj=hit?.object;while(obj&&!obj.userData.studioId)obj=obj.parent;return objects.find(r=>r.id===obj?.userData.studioId)||null;}
  function sceneHit(e){aim(e);scene.updateMatrixWorld(true);return ray.intersectObjects([...world.meshes,...objectGroup.children,floor],true).find(h=>visibleMesh(h.object))||null;}
  function terrainHit(e){return sceneHit(e);}
  function cellFromHit(hit,dig=false){
    if(dig&&world.meshes.includes(hit.object)&&hit.instanceId!==undefined)return hit.object.userData.cells[hit.instanceId].slice();
    if(hit.object===floor)return[Math.floor(hit.point.x),-3,Math.floor(hit.point.z)];
    const normal=hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();
    if(hit.object.userData.waterCells){const p=hit.point.clone().addScaledVector(normal,-.5);return[Math.floor(p.x),Math.floor(p.y),Math.floor(p.z)];}
    const p=hit.point.clone().addScaledVector(normal,.025);return[Math.floor(p.x),Math.floor(p.y),Math.floor(p.z)];
  }
  function editableHit(hit,dig){if(!hit)return false;if(hit.object===floor)return !dig;if(world.meshes.includes(hit.object))return true;return recordForHit(hit)?.type==='block';}
  function editBlock(hit,dig){
    if(!editableHit(hit,dig))return false;
    const rec=recordForHit(hit);
    if(dig&&rec?.type==='block'){const mode=state.mode;detachRecord(rec);pushHistory('remove '+rec.name,()=>attachRecord(rec),()=>detachRecord(rec));setMode(mode);return true;}
    const p=cellFromHit(hit,dig);if(p.some(n=>Math.abs(n)>400)){toast('Keep the scene within 400 blocks of its center.');return false;}
    const old=world.get(...p),next=dig?null:state.block;if(old===next||(!old&&dig))return false;
    if(!dig&&objects.some(r=>r.type==='block'&&r.root.position.distanceTo(new THREE.Vector3(p[0]+.5,p[1]+.5,p[2]+.5))<.15)){toast('There is already an editable block in this cell.');return false;}
    world.set(...p,next);world.rebuild();
    pushHistory(dig?'erase block':'place '+blockDefs[next].label,()=>{world.set(...p,old||null);world.rebuild();},()=>{world.set(...p,next);world.rebuild();});return true;
  }
  function selectTerrainBlock(hit){
    if(!world.meshes.includes(hit.object))return null;
    let cell;
    if(hit.instanceId!==undefined)cell=hit.object.userData.cells[hit.instanceId].slice();
    else if(hit.object.userData.waterCells){const p=hit.point.clone().addScaledVector(hit.face.normal,-.5);cell=[Math.floor(p.x),Math.floor(p.y),Math.floor(p.z)];}
    else return null;
    const type=world.get(...cell);if(!type)return null;
    const r=addProp('block',new THREE.Vector3(cell[0]+.5,cell[1]+.5,cell[2]+.5),{block:type,terrainCell:cell});
    world.set(...cell,null);world.rebuild();selectObject(r);showInspector('object');
    pushHistory('make block editable',()=>{detachRecord(r);world.set(...cell,type);world.rebuild();},()=>{world.set(...cell,null);world.rebuild();attachRecord(r);});
    toast(type==='water'?'Water block selected. Rotate, move or add a transform key.':'Block selected. Rotate, move or add a transform key.');return r;
  }
  let pointerDown=null;
  // Zone picking: anchor on the surface under the cursor, then grow a rectangle from it.
  function zoneAnchor(e){
    const hit=sceneHit(e);if(!hit)return null;
    const x=Math.floor(hit.point.x),z=Math.floor(hit.point.z);
    if(Math.abs(x)>400||Math.abs(z)>400)return null;
    return [x,z];
  }
  let zoneLastRect='',zoneTrimmed=false;
  function zoneApply(from,to){
    const x0=Math.min(from[0],to[0]),z0=Math.min(from[1],to[1]);
    const rx=Math.max(from[0],to[0]),rz=Math.max(from[1],to[1]);
    const ex=Math.min(rx,x0+ZONE_DRAG_MAX-1),ez=Math.min(rz,z0+ZONE_DRAG_MAX-1);
    const trimmed=rx-x0+1>ZONE_DRAG_MAX||rz-z0+1>ZONE_DRAG_MAX;
    if(trimmed&&!zoneTrimmed){zoneTrimmed=true;toast('One drag selects at most '+ZONE_DRAG_MAX+' × '+ZONE_DRAG_MAX+' blocks — the box was trimmed. Type exact From / To values for anything larger.');}
    if(!trimmed)zoneTrimmed=false;
    const rect=x0+','+ex+','+z0+','+ez;
    if(rect===zoneLastRect)return;
    zoneLastRect=rect;
    const [y0,y1]=zoneSpan(x0,ex,z0,ez);
    zone.from=[x0,y0,z0];zone.to=[ex,y1,ez];
    zoneRecompute();
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{
    canvas.tabIndex=0;canvas.focus({preventScroll:true});
    pointerDown={x:e.clientX,y:e.clientY,button:e.button,gizmo:!!gizmo.axis};
    if(nav.active&&!ghostState&&!gizmo.axis&&(e.button===0||e.button===2)){nav.look={x:e.clientX,y:e.clientY};try{canvas.setPointerCapture(e.pointerId);}catch(err){}return;}
    if(['build','erase'].includes(state.mode)&&state.fill.on&&!ghostState&&e.button===0&&!state.pathMode){if(startFill(e)){e.preventDefault();try{canvas.setPointerCapture(e.pointerId);}catch(err){}return;}}
    if(state.mode==='terrain'&&!ghostState&&e.button===0){terrainStroke=new Map();terrainLast=null;const c=terrainCenter(e);if(c){terrainLast=c.join(',');stampTerrain(c);}}
    if(state.mode==='zone'&&!ghostState&&e.button===0){const a=zoneAnchor(e);if(a){zoneDrag={from:a,to:a};zoneTrimmed=false;zoneApply(a,a);}}
    // Shift+drag across empty space draws a selection rectangle (Select/move modes).
    if(!nav.active&&!ghostState&&!gizmo.axis&&e.button===0&&e.shiftKey&&!['build','erase','terrain','zone'].includes(state.mode)){
      aim(e);scene.updateMatrixWorld(true);
      const first=ray.intersectObjects([...world.meshes,...objectGroup.children,floor],true).find(h=>visibleMesh(h.object));
      if(!first||first.object===floor){startRectSelect(e);return;}
    }
  });
  // ── Rectangle selection across the scene (Shift+drag from empty space) ──
  let rectDrag=null;
  function startRectSelect(e){
    rectDrag={x0:e.clientX,y0:e.clientY,x1:e.clientX,y1:e.clientY};
    try{canvas.setPointerCapture(e.pointerId);}catch(err){}
    viewOrbit().enabled=false;
    pointerDown=null;
    const div=$('#select-rect');div.hidden=false;
    updateRectSelect(e);
  }
  function updateRectSelect(e){
    if(!rectDrag)return;
    rectDrag.x1=e.clientX;rectDrag.y1=e.clientY;
    const host=$('#viewport').getBoundingClientRect(),div=$('#select-rect');
    const x=Math.min(rectDrag.x0,rectDrag.x1)-host.left,y=Math.min(rectDrag.y0,rectDrag.y1)-host.top;
    div.style.left=x+'px';div.style.top=y+'px';div.style.width=Math.abs(rectDrag.x1-rectDrag.x0)+'px';div.style.height=Math.abs(rectDrag.y1-rectDrag.y0)+'px';
  }
  function finishRectSelect(e){
    const drag=rectDrag;rectDrag=null;
    $('#select-rect').hidden=true;
    orbit.enabled=cameraWorkspace.mode==='first-person'&&!nav.active&&!timeline.playing;cameraWorkspace.orbit.enabled=cameraWorkspace.mode==='scene'&&!nav.active;
    if(!drag)return;
    const host=$('#viewport').getBoundingClientRect();
    const left=Math.min(drag.x0,e.clientX)-host.left,right=Math.max(drag.x0,e.clientX)-host.left,top=Math.min(drag.y0,e.clientY)-host.top,bottom=Math.max(drag.y0,e.clientY)-host.top;
    const pick=new THREE.Vector3(),box=new THREE.Box3();
    const inside=[];
    for(const r of objects){
      if(!eligibleForMulti(r))continue;
      box.setFromObject(r.root);
      let hitIt=false;
      for(const cx of [box.min.x,box.max.x])for(const cy of [box.min.y,box.max.y])for(const cz of [box.min.z,box.max.z]){
        pick.set(cx,cy,cz).project(viewCamera());
        const sx=(pick.x*.5+.5)*host.width,sy=(-pick.y*.5+.5)*host.height;
        if(pick.z<1&&sx>=left&&sx<=right&&sy>=top&&sy<=bottom){hitIt=true;break;}
      }
      if(hitIt)inside.push(r);
    }
    if(e.shiftKey&&state.multi.length&&!inside.length){toast('Rectangle selected no new objects.');refreshMultiHelpers();return;}
    const base=e.shiftKey&&state.multi.length?state.multi.filter(r=>!inside.includes(r)):[];
    state.multi=[...base,...inside.filter(r=>!base.includes(r))];
    if(!state.multi.length){selectObject(null);return;}
    const primary=inside.find(r=>r.character)||inside[0];
    if(!state.multi.includes(selected))selectObject(primary);
    if(state.multi.length>1){rebaseGroupAnchor();refreshMultiHelpers();setMode('translate');toast(state.multi.length+' objects selected · transform handles move them together.');}
    else{groupAnchor=null;disposeMultiHelpers();if(gizmo.object===multiProxy)gizmo.detach();}
    refreshOutliner();refreshInspector();showInspector('object');
  }
  canvas.addEventListener('pointermove',e=>{
    if(rectDrag){updateRectSelect(e);return;}
    if(fillDrag){updateFill(e);return;}
    if(nav.look){lookBy(e.clientX-nav.look.x,e.clientY-nav.look.y);nav.look={x:e.clientX,y:e.clientY};return;}
    if(ghostState){hover.visible=false;brushRing.visible=false;updateGhost(e);return;}
    if(state.mode==='terrain'){
      hover.visible=false;
      const c=terrainCenter(e);
      if(!c){brushRing.visible=false;return;}
      brushRing.visible=true;brushRing.position.set(c[0]+.5,c[1]+1.03,c[2]+.5);brushRing.scale.setScalar(terrainCfg.radius+.5);
      if(terrainStroke){const k=c.join(',');if(k!==terrainLast){terrainLast=k;stampTerrain(c);}}
      return;
    }
    if(state.mode==='zone'){hover.visible=false;brushRing.visible=false;if(zoneDrag){const a=zoneAnchor(e);if(a)zoneApply(zoneDrag.from,a);}return;}
    if(!['build','erase'].includes(state.mode)){hover.visible=false;brushRing.visible=false;return;}brushRing.visible=false;const hit=sceneHit(e),dig=state.mode==='erase'||e.buttons===2||e.shiftKey;hover.visible=editableHit(hit,dig);
    if(hover.visible){const rec=recordForHit(hit);hover.rotation.set(0,0,0);hover.scale.set(1,1,1);if(dig&&rec?.type==='block'){hover.position.copy(rec.root.position);hover.rotation.copy(rec.root.rotation);hover.scale.copy(rec.root.scale);}else{const p=cellFromHit(hit,dig);hover.position.set(p[0]+.5,p[1]+.5,p[2]+.5);}hover.material.color.set(dig?0xf5a179:0xd6f29e);}
  });
  canvas.addEventListener('pointercancel',()=>{releaseNavKeys();pointerDown=null;rectDrag=null;$('#select-rect').hidden=true;orbit.enabled=cameraWorkspace.mode==='first-person'&&!nav.active&&!timeline.playing;cameraWorkspace.orbit.enabled=cameraWorkspace.mode==='scene'&&!nav.active;});
  canvas.addEventListener('pointerleave',()=>{hover.visible=false;brushRing.visible=false;zoneDrag=null;if(terrainStroke)endTerrainStroke();});
  // Capture phase on the viewport: while a fill is being dragged the wheel sets its size instead of zooming.
  viewport.addEventListener('wheel',e=>{if(!fillDrag||e.target!==canvas)return;e.preventDefault();e.stopPropagation();if(e.shiftKey)state.fill.raise=clamp(state.fill.raise+(e.deltaY<0?1:-1),-32,32);else state.fill.layers=clamp(state.fill.layers+(e.deltaY<0?1:-1),1,32);syncFillUI();updateFill(e);},{capture:true,passive:false});
  canvas.addEventListener('wheel',e=>{if(nav.active&&!ghostState){e.preventDefault();dollyNav(e.deltaY);return;}if(!ghostState)return;e.preventDefault();ghostState.yOffset+=(e.deltaY<0?1:-1);applyGhostOffset();},{passive:false});
  canvas.addEventListener('pointerup',e=>{
    if(rectDrag){finishRectSelect(e);pointerDown=null;return;}
    if(fillDrag){const down=pointerDown;pointerDown=null;if(finishFill(e,down)!=='click')return;pointerDown=down;}
    if(nav.look){nav.look=null;pointerDown=null;return;}
    if(state.mode==='terrain'&&!ghostState){if(terrainStroke)endTerrainStroke();pointerDown=null;return;}
    if(state.mode==='zone'&&!ghostState){const drag=zoneDrag;zoneDrag=null;pointerDown=null;if(drag)zoneApply(drag.from,drag.to);if(zone.plan)toast(planSummary(zone.plan)+' selected. Pick a build order, then Build it.');return;}
    const down=pointerDown;pointerDown=null;if(!down||Math.hypot(down.x-e.clientX,down.y-e.clientY)>5||down.gizmo)return;
    if(state.pathMode){if(down.button===0){const hit=sceneHit(e);if(hit)addPathPoint(hit);}else setPathMode(false);return;}
    if(ghostState){if(down.button===0){updateGhost(e);commitGhost();}else{cancelGhost();toast('Placement canceled.');}return;}
    if(['build','erase'].includes(state.mode)){editBlock(sceneHit(e),state.mode==='erase'||down.button===2||e.shiftKey);return;}
    if(down.button!==0)return;
    if(cameraWorkspace.mode==='scene'&&cameraWorkspace.guides){aim(e);cameraWorkspace.body.updateMatrixWorld(true);if(ray.intersectObject(cameraWorkspace.body,true).length){editAnimationCamera();return;}}
    const hit=sceneHit(e);if(!hit||hit.object===floor){selectObject(null);return;}
    if(world.meshes.includes(hit.object)){selectTerrainBlock(hit);return;}
    const rec=recordForHit(hit);if(rec){
      let scope='root',part=state.joint;if(rec.character){if(hit.object.userData.item||hit.object.userData.toolTexture)scope='held';else if(hit.object.userData.part||hit.object.userData.joint){scope='part';part=hit.object.userData.part||hit.object.userData.joint;}}
      // Ctrl/Shift-click adds or removes whole objects in the multi-selection.
      if((e.shiftKey||e.ctrlKey||e.metaKey)&&scope==='root'&&!['build','erase'].includes(state.mode)){toggleMultiMember(rec);showInspector('object');return;}
      selectObject(rec,scope,part);showInspector('object');if(scope!=='root')setMode('rotate');
    }
  });
  canvas.addEventListener('dblclick',()=>focusObject(selected));

  // Inspector wiring.
  for(const[id,label]of Object.entries(JOINTS)){const o=document.createElement('option');o.value=id;o.textContent=label;$('#joint-select').append(o);}$('#joint-select').value='head';
  const none=document.createElement('option');none.value='none';none.textContent='Empty hand';$('#held-tool').append(none);
  const itemGroups=new Map();for(const name of toolNames){const group=itemDefs[name]?.group||'Other';if(!itemGroups.has(group)){const g=document.createElement('optgroup');g.label=group;itemGroups.set(group,g);$('#held-tool').append(g);}const o=document.createElement('option');o.value=name;o.textContent=name;itemGroups.get(group).append(o);}
  for(const slot of ARMOR_SLOTS){const sel=$('#armor-'+slot);const no=document.createElement('option');no.value='';no.textContent='None';sel.append(no);for(const[id,set]of Object.entries(ARMOR_SETS)){const o=document.createElement('option');o.value=id;o.textContent=set.label;sel.append(o);}}
  function bindActorInput(el,apply,label,prepare=null){let before=null,owner=null;el.dataset.actorInput='true';
    const snap=()=>{if(prepare)prepare(selected);before=actorSnapshot(owner);};
    el.addEventListener('focus',()=>{if(selected){owner=selected;snap();}});
    el.addEventListener('pointerdown',()=>{if(selected){owner=selected;snap();}});
    el.addEventListener('input',()=>{if(!selected)return;if(!before){owner=selected;snap();}prepEdit();apply(selected,parseFloat(el.value)||0);stageActorEdit(selected,before);});
    el.addEventListener('change',()=>{if(owner&&before)recordActorChange(owner,before,label);before=null;owner=null;});
  }
  // Part move/scale edits use the optional per-part pose channels: make them explicit before the snapshot.
  function partExtrasPrep(r){const c=r?.character;if(c&&state.scope==='part'){c.pose=copyPose(c.displayPose);ensurePoseExtras(c.pose);applyPose(c,c.pose);}}
  for(let i=0;i<3;i++){
    const ax='xyz'[i];
    bindActorInput($('#obj-'+ax),(r,v)=>{selectedTarget().position.setComponent(i,clamp(v,-100,100));syncTargetToActor();},'move selection',partExtrasPrep);
    bindActorInput($('#rot-'+ax),(r,v)=>{selectedTarget().rotation[ax]=deg(clamp(v,-36000,36000));syncTargetToActor();refreshJointUI();},'rotate selection');
    bindActorInput($('#joint-'+ax),(r,v)=>{if(!r.character)return;const id=$('#joint-select').value;r.character.pose[id][i]=v;r.character.preset='custom';applyPose(r.character,r.character.pose);if(state.scope!=='part'||state.joint!==id)setScope('part',id);setMode('rotate');$('#joint-'+ax+'-value').textContent=v+'°';$('#rot-'+ax).value=v;},'pose joint');
  }
  bindActorInput($('#obj-scale'),(r,v)=>{selectedTarget().scale.setScalar(clamp(v,.05,20));syncTargetToActor();},'scale selection',partExtrasPrep);
  bindActorInput($('#body-height'),(r,v)=>{if(r.character){r.character.pose.offset=v;applyPose(r.character,r.character.pose);$('#body-height-value').textContent=v.toFixed(2);}},'body lift');
  $('#joint-select').onchange=e=>{setScope('part',e.target.value);setMode('rotate');};
  $('#whole-player').onclick=()=>{setScope('root');setMode('rotate');};$('#pose-part').onclick=()=>{setScope('part',$('#joint-select').value);setMode('rotate');};
  $('#scope-held').onclick=$('#select-held-tool').onclick=()=>{setScope('held');setMode('rotate');};
  $('#rotate-selected').onclick=()=>setMode('rotate');
  $('#snap-rotation').onchange=e=>gizmo.setRotationSnap(e.target.checked?deg(15):null);
  $$('[data-turn]').forEach(b=>b.onclick=()=>{const r=selected;if(!r)return;const before=actorSnapshot(r);prepEdit();selectedTarget().rotation[b.dataset.turn]+=Math.PI/2;syncTargetToActor();recordActorChange(r,before,'quarter turn');refreshInspector();setMode('rotate');});
  $('#place-blocks').onclick=()=>{setPlaying(false);setMode('build');touchClosePanels();refreshLibrary();};$('#erase-blocks').onclick=()=>{setPlaying(false);setMode('erase');touchClosePanels();refreshLibrary();};
  $('#terrain-toggle').onclick=()=>{setPlaying(false);state.category='blocks';setMode(state.mode==='terrain'?'build':'terrain');touchClosePanels();refreshLibrary();};
  $('#zone-toggle').onclick=()=>{setPlaying(false);state.category='blocks';setMode(state.mode==='zone'?'build':'zone');touchClosePanels();refreshLibrary();};
  for(const o of BUILD_ORDERS){const el=document.createElement('option');el.value=o;el.textContent=BUILD_ORDER_LABELS[o];$('#zone-order').append(el);}
  for(const st of BUILD_STYLES){const el=document.createElement('option');el.value=st;el.textContent=BUILD_STYLE_LABELS[st];$('#zone-style').append(el);}
  for(const ez of BUILD_EASES){const el=document.createElement('option');el.value=ez;el.textContent=BUILD_EASE_LABELS[ez];$('#zone-ease').append(el);}
  $('#zone-order').value=zoneCfg.order;$('#zone-style').value=zoneCfg.style;$('#zone-ease').value=zoneCfg.ease;
  $('#zone-order').onchange=e=>{zoneCfg.order=e.target.value;zoneRecompute();};
  $('#zone-style').onchange=e=>{zoneCfg.style=e.target.value;zoneRecompute();};
  $('#zone-ease').onchange=e=>{zoneCfg.ease=e.target.value;zoneRecompute();};
  $('#zone-start').value=zoneCfg.start;$('#zone-duration').value=zoneCfg.duration;
  $('#zone-start').oninput=e=>{zoneCfg.start=Math.max(0,+e.target.value||0);zoneRecompute();};
  $('#zone-duration').oninput=e=>{zoneCfg.duration=Math.max(.2,+e.target.value||4);zoneRecompute();};
  $('#zone-stagger').value=Math.round(zoneCfg.stagger*100);$('#zone-stagger-value').textContent=Math.round(zoneCfg.stagger*100)+'%';
  $('#zone-stagger').oninput=e=>{zoneCfg.stagger=Math.max(0,Math.min(.9,+e.target.value/100));$('#zone-stagger-value').textContent=e.target.value+'%';zoneRecompute();};
  $('#zone-camera').checked=zoneCfg.camera;
  $('#zone-camera').onchange=e=>zoneCfg.camera=e.target.checked;
  $('#zone-build').onclick=()=>cinematicBuild();
  $('#zone-clear').onclick=()=>{zoneClear();zoneLastRect='';zoneTrimmed=false;toast('Zone cleared.');};
  for(const ax of ['x','y','z']){
    const i=ax==='x'?0:ax==='y'?1:2;
    $('#zone-from-'+ax).oninput=$('#zone-to-'+ax).oninput=()=>{
      const axes=['x','y','z'];
      const from=axes.map(a=>Math.round(+$('#zone-from-'+a).value)||0);
      const to=axes.map(a=>Math.round(+$('#zone-to-'+a).value)||0);
      if(from[0]===to[0]&&from[1]===to[1]&&from[2]===to[2])return;
      zone.from=from;zone.to=to;zoneRecompute();
    };
  }
  for(const t of BRUSH_TOOLS){const o=document.createElement('option');o.value=t;o.textContent=BRUSH_LABELS[t];$('#terrain-tool').append(o);}
  $('#terrain-tool').onchange=e=>terrainCfg.tool=e.target.value;
  $('#terrain-biome').onchange=e=>terrainCfg.biome=e.target.value;
  $('#terrain-radius').oninput=e=>{terrainCfg.radius=+e.target.value;$('#terrain-radius-value').textContent=e.target.value;};
  $('#terrain-strength').oninput=e=>{terrainCfg.strength=+e.target.value;$('#terrain-strength-value').textContent=e.target.value;};
  $('#terrain-falloff').onchange=e=>terrainCfg.falloff=e.target.value;
  // ── Procedural worlds: one click rebuilds the terrain from a seeded noise pass. ──
  $('#gen-dice').onclick=()=>{$('#gen-seed').value=Math.random().toString(36).slice(2,10);};
  $('#terrain-generate').onclick=()=>{
    const btn=$('#terrain-generate');if(btn.disabled)return;btn.disabled=true;
    // Let the button paint its pressed state before the heavy generation starts.
    setTimeout(()=>{
      const run=()=>{
      try{
        const seed=$('#gen-seed').value.trim()||'arena',size=+$('#gen-size').value||128,style=$('#gen-style').value;
        const params={seed,size,style,biome:$('#terrain-biome').value,biome2:$('#gen-biome2').value||null,trees:$('#gen-trees').checked,vines:$('#gen-vines').checked};
        const gen=generateTerrain(params);
        if(!gen.map.size){toast('That combination produced an empty world — try another seed.');return;}
        setPlaying(false);
        const oldBlocks=[...world.map],oldSize=world.size,oldSeed=world.seed,oldPlacements=world.placements;
        // A fresh world should never be wider than the camera is allowed to draw:
        // raise the render distance to the footprint (Undo puts it back).
        const oldRD=light.renderDist;
        if(size>light.renderDist){light.renderDist=Math.min(500,size);updateLight();syncLightUI();}
        const newRD=light.renderDist;
        const movers=objects.map(r=>({r,oldY:r.root.position.y,dy:r.root.position.y-world.heightAt(r.root.position.x,r.root.position.z),newY:0}));
        world.map=gen.map;
        world.size=size;world.seed=seed;world.placements=[];
        world.rebuild();
        for(const m of movers){m.newY=clamp(world.heightAt(m.r.root.position.x,m.r.root.position.z)+(Math.abs(m.dy)>6?0:m.dy),-24,60);m.r.root.position.y=m.newY;}
        // Fly the camera back so the whole new landscape fits the frame; giant
        // worlds pull further out with a wider lens.
        viewOverride=true;
        const big=size>=240,dist=Math.max(30,size*(big?.95:.45)),peak=gen.stats.peak;
        {const camera=viewCamera(),orbit=viewOrbit();
          orbit.target.set(0,Math.max(2,peak*.25),0);
          camera.position.set(dist*.62,dist*.52,dist*.72);
          camera.fov=big?58:45;camera.updateProjectionMatrix();camera.lookAt(orbit.target);
        }
        syncFov();
        // Redo regenerates from the same parameters (deterministic) instead of
        // snapshotting a second multi-hundred-thousand-block map.
        pushHistory('generate '+style+' world',
          ()=>{world.map=new Map(oldBlocks);world.size=oldSize;world.seed=oldSeed;world.placements=oldPlacements;world.rebuild();for(const m of movers)m.r.root.position.y=m.oldY;light.renderDist=oldRD;updateLight();syncLightUI();},
          ()=>{const g=generateTerrain(params);world.map=g.map;world.size=size;world.seed=seed;world.placements=[];world.rebuild();for(const m of movers)m.r.root.position.y=m.newY;light.renderDist=newRD;updateLight();syncLightUI();});
        toast('World generated · '+gen.stats.cells.toLocaleString()+' blocks · peak '+peak+(gen.stats.biome.includes('+')?' · blended biomes: '+gen.stats.biome:'')+' · '+gen.stats.trees+' trees · '+gen.stats.vines+' vines. One Undo brings the old terrain back.');
      }catch(err){toast('Generation failed: '+err.message);}
      finally{btn.disabled=false;}
      };
      // Giant worlds announce themselves first, then run a frame later so the
      // busy toast actually paints before the main thread is busy carving.
      if((+$('#gen-size').value||128)>=240){toast('Carving a '+$('#gen-size').value+'×'+$('#gen-size').value+' world — this can take a few seconds…');setTimeout(run,60);}
      else run();
    },30);
  };
  // ── Custom block textures: swap the six face maps of a plain cube block for your own PNG. ──
  $('#block-texture').onclick=()=>{
    if(!blockTexEligible(state.block)){toast('Pick a plain cube block first — models, water and animated blocks keep their own art.');return;}
    $('#block-tex-file').click();
  };
  $('#block-tex-file').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    const id=state.block;
    if(!blockTexEligible(id)){toast('That block cannot take a custom texture.');return;}
    if(file.size>8*1024*1024){toast('Texture image is too large (8 MB limit).');return;}
    if(!/^image\//i.test(file.type||'')){toast('Pick a PNG, JPG or WebP image.');return;}
    try{
      const url=await readDataURL(file),oldUrl=customBlockTex.get(id)?.url||null;
      await applyBlockTexture(id,url);
      pushHistory('texture '+blockDefs[id].label,()=>{if(oldUrl)applyBlockTexture(id,oldUrl).catch(()=>{});else clearBlockTexture(id);},()=>applyBlockTexture(id,url).catch(()=>{}));
      toast(blockDefs[id].label+' now wears your texture — every placed copy updates instantly.');
    }catch(err){toast('Could not apply the texture: '+err.message);}
  };
  $('#block-texture-clear').onclick=()=>{
    const id=state.block,entry=customBlockTex.get(id);if(!entry)return;
    const url=entry.url;clearBlockTexture(id);
    pushHistory('reset '+blockDefs[id].label+' texture',()=>applyBlockTexture(id,url).catch(()=>{}),()=>clearBlockTexture(id));
  };
  $('#place-tools').onclick=()=>{state.toolAction='place';refreshLibrary();};$('#equip-tools').onclick=()=>{state.toolAction='equip';refreshLibrary();};
  function downloadTexture(key){const meta=catalog.textureMeta[key],url=textureURL(key);if(!url)return;const name=safeName(meta?.name||key);download(new Blob([decode64(url.split(',')[1])],{type:'image/png'}),name.endsWith('.png')?name:name+'.png');}
  $('#download-texture').onclick=()=>downloadTexture($('#download-texture').dataset.texture);$('#asset-detail-download').onclick=()=>downloadTexture($('#asset-detail-download').dataset.texture);
  $('#tool-shading').onchange=e=>{light.toolLit=e.target.checked;setToolLighting(light.toolLit,scene);};
  $('#rotation-path').onchange=e=>{const r=selected,after=e.target.value==='spins'?'spins':'shortest';if(!r)return;finishInputEdit();setPlaying(false);const before=r.rotationMode||'shortest';const set=mode=>{r.rotationMode=mode;seek(timeline.time);};set(after);pushHistory('rotation interpolation',()=>set(before),()=>set(after));toast(after==='shortest'?'Rotation now takes the shortest path between saved orientations.':'Explicit full turns enabled for this object’s animation track.');};
  $('#clear-object-track').onclick=()=>clearObjectKeys(selected);$('#revert-edit').onclick=revertEdit;
  $('#object-name').onchange=()=>{if(!selected)return;const r=selected,old=r.name,name=$('#object-name').value.trim().slice(0,40)||r.name;r.name=r.root.name=name;pushHistory('rename object',()=>{r.name=r.root.name=old;},()=>{r.name=r.root.name=name;});refreshOutliner();refreshTimeline();};
  $$('[data-inspector]').forEach(b=>b.onclick=()=>showInspector(b.dataset.inspector));
  $$('[data-library]').forEach(b=>b.onclick=()=>{state.category=b.dataset.library;state.libraryPage=0;state.libraryGroup='';$('#asset-search').value='';refreshLibrary();});
  $('#asset-search').oninput=()=>{state.libraryPage=0;refreshLibrary();};$('#catalog-group').onchange=e=>{state.libraryGroup=e.target.value;state.libraryPage=0;refreshLibrary();};$('#catalog-advanced').onchange=e=>{state.libraryAdvanced=e.target.checked;state.libraryPage=0;refreshLibrary();};$('#catalog-prev').onclick=()=>{state.libraryPage--;refreshLibrary();$('.asset-scroll').scrollTop=0;};$('#catalog-next').onclick=()=>{state.libraryPage++;refreshLibrary();$('.asset-scroll').scrollTop=0;};
  $('#catalog-info').onclick=()=>{const box=$('#catalog-coverage');box.replaceChildren();for(const[label,count]of[['Original pack PNGs',catalog.counts.officialPng],['Base blocks (docs + live)',catalog.counts.liveBlockRoots],['Block / state entries',catalog.counts.blockStates],['Item names (docs + live)',catalog.counts.liveItemEntries],['Source model choices',catalog.counts.modelChoices],['PNG images incl. model/tints',catalog.counts.texturesTotal]]){const d=document.createElement('div'),b=document.createElement('b'),span=document.createElement('span');b.textContent=count.toLocaleString();span.textContent=label;d.append(b,span);box.append(d);}$('#catalog-missing').textContent=[...catalog.unavailableItems,...catalog.unavailableBlocks].join('\n');$('#catalog-dialog').showModal();};
  $$('[data-mode]').forEach(b=>b.onclick=()=>{setMode(b.dataset.mode);refreshLibrary();});
  $$('[data-pose]').forEach(b=>b.onclick=()=>{
    const r=selected;if(!r?.character)return;const before=actorSnapshot(r);prepEdit();r.character.preset=b.dataset.pose;r.character.pose=presetPose(b.dataset.pose);applyPose(r.character,r.character.pose);recordActorChange(r,before,'pose preset');refreshInspector();
  });
  $('#reset-pose').onclick=()=>{const r=selected;if(!r?.character)return;const before=actorSnapshot(r);prepEdit();r.character.preset='idle';r.character.pose=neutralPose();applyPose(r.character,r.character.pose);recordActorChange(r,before,'reset pose');refreshInspector();};
  $('#clear-pose-track').onclick=()=>clearObjectKeys(selected);
  $('#live-motion').onchange=e=>{if(selected?.character){selected.character.live=e.target.checked;if(e.target.checked){selected.draft=null;updateKeyUI();}if(selected.character.preset==='custom')selected.character.preset='idle';selected.character.manual=true;}};
  $('#show-joints').onchange=e=>{if(selected?.character)selected.character.markers.visible=e.target.checked;};
  $('#onion-skin').onchange=e=>{state.onion=e.target.checked;try{localStorage.setItem('studioOnion',state.onion?'1':'0');}catch(err){}updateOnion();};
  // A drop bakes ordinary timeline keys. Refuse overlaps instead of silently replacing
  // manually authored work. The existing timeline/key editor and Undo remain authoritative.
  const customStorage='studioCustomAnimationsV1';let customAnimations=[];
  function validCustom(a){
    const vector=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<1000);
    const transform=t=>t&&vector(t.position)&&vector(t.rotation)&&vector(t.scale)&&t.scale.every(n=>n>0);
    if(!a||typeof a.name!=='string'||!a.name.trim()||a.name.length>80||typeof a.description!=='string'||a.description.length>240||!Number.isFinite(a.duration)||a.duration<=0||a.duration>MAX_DURATION||!Array.isArray(a.keys)||a.keys.length<2||a.keys.length>1000)return false;
    if(Math.abs(a.keys[0]?.time)>1e-6||Math.abs(a.keys.at(-1)?.time-a.duration)>1e-6)return false;
    return a.keys.every((k,i)=>k&&Number.isFinite(k.time)&&k.time>=0&&k.time<=a.duration&&(!i||k.time>a.keys[i-1].time)&&transform(k)&&(!k.held||transform(k.held))&&k.pose&&typeof k.pose==='object'&&!Array.isArray(k.pose)&&Number.isFinite(k.pose.offset)&&Object.keys(JOINTS).every(j=>vector(k.pose[j]))&&Object.keys(k.pose).every(j=>j==='offset'||j in JOINTS||((j==='move'||j==='scale')&&k.pose[j]&&typeof k.pose[j]==='object'&&Object.entries(k.pose[j]).every(([id,v])=>id in JOINTS&&vector(v)))));
  }
  try{const raw=localStorage.getItem(customStorage)||'[]';if(raw.length<2000000){const saved=JSON.parse(raw);if(Array.isArray(saved))customAnimations=saved.filter(validCustom).slice(0,50);}}catch(e){}
  function customUI(){const el=$('#custom-animation-list');el.replaceChildren(new Option('Custom animations',''));customAnimations.forEach((a,i)=>el.add(new Option(a.name,String(i))));}
  function persistCustom(){try{localStorage.setItem(customStorage,JSON.stringify(customAnimations));return true;}catch(e){toast('Could not save animations in browser storage.');return false;}}
  function insertAnimation(name,start,custom=null){
    const r=selected;if(!r?.character){toast('Select a character before dropping an animation.');return;}
    if(r.draft){toast('Apply or revert the pending edit before adding animation.');return;}
    const opts=bakeOptions(),dur=custom?custom.duration:(opts.duration||CLIP_DEFAULTS[name]?.dur);
    if(!Number.isFinite(dur)||!Number.isFinite(start)||start<0||start+dur>timeline.duration+1e-6){toast('Animation must fit within the timeline. Extend duration first.');return;}
    if(keysOf(r).some(k=>k.time>=start-KEY_EPS&&k.time<=start+dur+KEY_EPS)){toast('Animation overlaps existing keys. Choose an empty time range.');return;}
    finishInputEdit();setPlaying(false);const before=trackSnapshot(r),stateAt=sampledState(r,start),base=stateAt.transform;
    let generated;
    if(custom){const origin=custom.keys[0].position;generated=custom.keys.map(k=>({...clone(k),time:start+k.time,position:k.position.map((n,i)=>base.position[i]+n-origin[i])}));}
    else generated=bakeClip({clip:name,start,duration:dur,from:base.position,yaw:base.rotation[1],speed:opts.speed,direction:opts.direction}).keys;
    for(const k of generated)putKey(keysOf(r),k);afterBakeFlags(r);bakeHistory('add '+(custom?.name||name)+' animation',[{r,before}]);seek(start,true);refreshTimeline();refreshInspector();toast('Added '+(custom?.name||name)+' as editable keys. Undo is available.');
  }
  $$('[data-clip]').forEach(b=>{b.onclick=()=>bakeClipInto(b.dataset.clip);b.draggable=true;b.addEventListener('dragstart',e=>{e.dataTransfer.setData('application/x-studio-animation',JSON.stringify({type:'builtin',name:b.dataset.clip}));e.dataTransfer.effectAllowed='copy';});});
  const lane=$('#pose-track');lane.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('application/x-studio-animation')){e.preventDefault();e.dataTransfer.dropEffect='copy';lane.classList.add('animation-drop');}});lane.addEventListener('dragleave',()=>lane.classList.remove('animation-drop'));
  lane.addEventListener('drop',e=>{lane.classList.remove('animation-drop');const raw=e.dataTransfer.getData('application/x-studio-animation');if(!raw)return;e.preventDefault();try{const data=JSON.parse(raw),rect=lane.getBoundingClientRect(),start=clamp((e.clientX-rect.left)/rect.width,0,1)*timeline.duration;if(data.type==='builtin'&&CLIP_DEFAULTS[data.name])insertAnimation(data.name,start);if(data.type==='custom'&&Number.isInteger(data.index)&&customAnimations[data.index])insertAnimation('',start,customAnimations[data.index]);}catch(err){toast('Invalid animation drop.');}});
  $('#save-custom-animation').onclick=()=>{const r=selected;if(!r?.character){toast('Select a character first.');return;}const name=prompt('Name this animation:');if(!name?.trim())return;const range=prompt('Key range in seconds: start, end','0, '+timeline.duration);if(range===null)return;const bounds=range.split(',').map(Number);if(bounds.length!==2||!bounds.every(Number.isFinite)||bounds[0]<0||bounds[1]<=bounds[0]||bounds[1]>MAX_DURATION){toast('Enter a valid start, end range.');return;}const keys=clone(keysOf(r).filter(k=>k.time>=bounds[0]-KEY_EPS&&k.time<=bounds[1]+KEY_EPS&&k.pose));if(keys.length<2){toast('The range needs at least two pose keys.');return;}const first=keys[0].time;keys.forEach(k=>k.time-=first);const description=prompt('Description (optional):','')??'';const item={name:name.trim().slice(0,80),description:description.slice(0,240),duration:keys.at(-1).time,keys};if(!validCustom(item)||customAnimations.length>=50){toast('Cannot save this key range.');return;}customAnimations.push(item);if(!persistCustom())customAnimations.pop();customUI();};
  $('#custom-animation-add').onclick=()=>{const value=$('#custom-animation-list').value;if(value!=='')insertAnimation('',timeline.time,customAnimations[+value]);};
  $('#custom-animation-delete').onclick=()=>{const value=$('#custom-animation-list').value;if(value!==''&&confirm('Delete this saved animation?')){customAnimations.splice(+value,1);persistCustom();customUI();}};
  const customSelect=$('#custom-animation-list');customSelect.onchange=()=>{const item=customAnimations[+customSelect.value];customSelect.title=customSelect.value!==''&&item?item.description:'';};$('#custom-animation-drag').addEventListener('dragstart',e=>{if(customSelect.value===''){e.preventDefault();return;}e.dataTransfer.setData('application/x-studio-animation',JSON.stringify({type:'custom',index:+customSelect.value}));e.dataTransfer.effectAllowed='copy';});customUI();
  $('#pose-copy').onclick=copyPoseClip;$('#pose-paste').onclick=pastePoseClip;$('#pose-mirror').onclick=mirrorCurrentPose;
  $('#walk-path').onclick=()=>{if(state.pathMode){bakePath();return;}if(!bakeTargets(bakeOptions().all)){toast('Select a player first — or tick All chars — then draw the route.');return;}setPathMode(true);};
  $('#chain-mode').onclick=()=>{if(state.chainMode){bakeSequence();return;}setChainMode(true);};
  $('#chain-clear').onclick=()=>{state.chainQueue=[];refreshChainUI();};
  $('#bake-options-toggle').onclick=()=>{const o=$('#bake-options'),show=o.hidden;o.hidden=!show;$('#bake-options-toggle').textContent=show?'Hide options':'Options';};
  $('#bake-all').onchange=e=>{$('#bake-stagger').disabled=!e.target.checked;};
  $('#held-tool').onchange=e=>equipTool(selected,e.target.value);
  // Armor: each slot dresses the character independently; plates ride the pose joints.
  function wearSlot(slot,set){
    const r=selected;if(!r?.character)return;const c=r.character,old=armorSpec(c.armor),next={...old,[slot]:set||null};
    prepEdit(r);
    const apply=spec=>{wearArmor(c,spec);if(selected===r)refreshInspector();};
    apply(next);
    pushHistory(set?'equip '+ARMOR_SETS[set].label.toLowerCase()+' '+slot:'remove '+slot,()=>apply(old),()=>apply(next));
  }
  for(const slot of ARMOR_SLOTS)$('#armor-'+slot).onchange=e=>wearSlot(slot,e.target.value);
  function deleteObject(){const r=selected;if(!r)return;if(r.character&&state.scope==='held'){equipTool(r,'none');return;}if(r.character&&state.scope==='part'){toast('Choose Whole player to delete the character. Joints stay in the rig.');return;}detachRecord(r);pushHistory('delete '+r.name,()=>attachRecord(r),()=>detachRecord(r));}
  $('#delete-object').onclick=deleteObject;
  $('#drop-ground').onclick=()=>{const r=selected;if(!r||state.scope!=='root')return;const before=actorSnapshot(r);prepEdit();r.root.updateMatrixWorld(true);const minY=new THREE.Box3().setFromObject(r.root).min.y;r.root.position.y+=world.heightAt(r.root.position.x,r.root.position.z)-minY;recordActorChange(r,before,'ground object');refreshInspector();};
  async function duplicateSelected(){
    const r=selected;if(!r)return;finishInputEdit();if(r.draft)applyObjectKey(r,r.draft.time);const data=serializeRecord(r);data.name=r.name+' copy';data.transform.position[0]+=1.4;for(const key of(data.character?.keys||data.keys||[]))key.position[0]+=1.4;
    try{const copy=await recordFromData(data);added(copy);}catch(e){toast('Could not duplicate: '+e.message);}
  }
  $('#duplicate').onclick=duplicateSelected;
  $('#select-all-objects').onclick=selectAllSceneObjects;
  $('#add-tree').onclick=()=>added(addProp('tree',spawnPosition()));$('#add-rock').onclick=()=>added(addProp('rock',spawnPosition()));$('#add-lamp').onclick=()=>added(addProp('lamp',spawnPosition()));
  $('#focus').onclick=()=>focusObject(selected);$('#frame-scene').onclick=frameScene;$('#view-select').onchange=e=>cameraView(e.target.value);
  $('#grid-toggle').onclick=()=>{grid.visible=!grid.visible;$('#grid-toggle').classList.toggle('active',grid.visible);};
  $('#undo').onclick=undo;$('#redo').onclick=redo;

  for(const[id,key]of [['sun-az','az'],['sun-el','el'],['sun-power','power'],['fill-power','fill']])$('#'+id).oninput=e=>{light[key]=+e.target.value;light.preset='custom';updateLight();syncLightUI();};
  for(const[id,key]of [['sun-color','color'],['sky-color','sky']])$('#'+id).oninput=e=>{light[key]=e.target.value;light.preset='custom';updateLight();syncLightUI();};
  // ── Skybox image: replace the flat sky color with any picture. ──
  $('#skybox-btn').onclick=()=>$('#skybox-file').click();
  $('#skybox-file').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    if(file.size>12*1024*1024){toast('Skybox image is too large (12 MB limit).');return;}
    if(!/^image\//i.test(file.type||'')){toast('Pick a PNG or JPG image for the sky.');return;}
    try{
      const url=await readDataURL(file),old=skyboxURL;
      await setSkybox(url);
      pushHistory('skybox image',()=>setSkybox(old).catch(()=>{}),()=>setSkybox(url).catch(()=>{}));
      toast('Skybox applied — 2:1 panoramas wrap the horizon seamlessly.');
    }catch(err){toast('Could not load that image: '+err.message);}
  };
  $('#skybox-clear').onclick=()=>{
    const old=skyboxURL;if(!old)return;setSkybox(null);
    pushHistory('clear skybox',()=>setSkybox(old).catch(()=>{}),()=>setSkybox(null));
    toast('Back to the flat sky color.');
  };
  for(const[id,key]of [['shadows','shadows'],['soft-shadow','soft'],['show-fog','fog']])$('#'+id).onchange=e=>{light[key]=e.target.checked;updateLight();};
  $('#render-dist').oninput=e=>{light.renderDist=clampRenderDistance(e.target.value);updateLight();syncLightUI();};
  $('#sun-helper').onchange=e=>sunGuide.visible=e.target.checked;
  $$('[data-light]').forEach(b=>b.onclick=()=>{Object.assign(light,LIGHTS[b.dataset.light],{preset:b.dataset.light});updateLight();syncLightUI();});
  $('#sun-pad').onpointerdown=e=>{
    const pad=e.currentTarget;pad.setPointerCapture(e.pointerId);
    const move=ev=>{const r=pad.getBoundingClientRect();light.az=Math.round(clamp((ev.clientX-r.left)/r.width,0,1)*360-180);light.el=Math.round(90-clamp((ev.clientY-r.top)/r.height,0,1)*85);light.preset='custom';updateLight();syncLightUI();};
    move(e);const up=()=>{pad.removeEventListener('pointermove',move);pad.removeEventListener('pointerup',up);};pad.addEventListener('pointermove',move);pad.addEventListener('pointerup',up,{once:true});
  };
  $('#camera-fov').oninput=e=>{freeView();camera.fov=+e.target.value;camera.updateProjectionMatrix();syncFov();};
  $('#dist-amount').oninput=e=>{$('#dist-amount-value').textContent=Math.round(+e.target.value)+'%';};
  $('#dist-amount').onchange=()=>{
    const k=distKeys.find(kk=>Math.abs(kk.time-timeline.time)<=KEY_EPS);if(!k)return;
    const before=clone(distKeys);k.amount=clamp(+$('#dist-amount').value/100,0,1);const after=clone(distKeys);
    if(JSON.stringify(before)===JSON.stringify(after))return;
    pushHistory('distortion amount',()=>{distKeys=clone(before);refreshDistKeys();},()=>{distKeys=clone(after);refreshDistKeys();});
    refreshDistKeys();
  };
  $('#dist-key').onclick=()=>{
    finishInputEdit();
    const before=clone(distKeys);
    putKey(distKeys,{time:clamp(timeline.time,0,timeline.duration),amount:clamp(+$('#dist-amount').value/100,0,1)});
    const after=clone(distKeys);
    if(JSON.stringify(before)===JSON.stringify(after)){toast('That distortion key already exists.');return;}
    pushHistory('key distortion',()=>{distKeys=clone(before);refreshDistKeys();},()=>{distKeys=clone(after);refreshDistKeys();});
    refreshDistKeys();
    toast('Distortion keyed at '+timeline.time.toFixed(2)+' s — the warp shows while playing, never while editing.');
  };
  $('#dist-clear').onclick=()=>{
    if(!distKeys.length)return;
    const before=clone(distKeys);distKeys=[];
    pushHistory('clear distortion',()=>{distKeys=clone(before);refreshDistKeys();},()=>{distKeys=[];refreshDistKeys();});
    refreshDistKeys();toast('Distortion keys cleared.');
  };
  $('#import-image-btn').onclick=()=>$('#image-file').click();
  $('#image-file').onchange=e=>{if(e.target.files.length)handleFiles(e.target.files);};
  $('#particle-tex').onchange=async e=>{
    const id=e.target.value;particleTexDefault=id;
    const r=selected;
    if(r?.type!=='particles'||!r.emitter)return;
    const before=clone(r.options||{});
    const tex=id?await imageAssetTexture(id):null;
    setEmitterTexture(r.emitter,tex);
    if(id)r.options={...(r.options||{}),ptex:id};else{const o={...(r.options||{})};delete o.ptex;r.options=o;}
    const after=clone(r.options||{});
    pushHistory('particle texture',()=>{r.options=clone(before);setEmitterTexture(r.emitter,imageAssets.find(a=>a.id===before.ptex)?.tex||null);},()=>{r.options=clone(after);setEmitterTexture(r.emitter,tex);});
    toast(id?'Particles now use your image as their sprite.':'Back to the default soft dot.');
  };
  $('#cam-capture').onclick=addCameraKey;$('#key-camera').onclick=addCameraKey;$('#key-pose').onclick=addPoseKey;
  $$('[data-tour]').forEach(b=>b.onclick=()=>{const before=clone(camTrack.keys);tour(b.dataset.tour);const after=clone(camTrack.keys);pushHistory('camera tour',()=>replaceKeys('camera',null,before),()=>replaceKeys('camera',null,after));seek(0);toast('Camera move ready. Press Space to preview.');});
  $('#camera-enabled').onchange=e=>timeline.cameraEnabled=e.target.checked;
  $('#camera-smooth').onchange=e=>{camTrack.smooth=e.target.checked;updatePath();};
  $('#show-path').onchange=e=>{if(pathLine)pathLine.visible=e.target.checked;};
  $('#clear-cam').onclick=()=>{const before=clone(camTrack.keys);replaceKeys('camera',null,[]);pushHistory('clear camera keys',()=>replaceKeys('camera',null,before),()=>replaceKeys('camera',null,[]));};
  $('#camera-follow').onclick=cameraFollow;
  $('#play').onclick=()=>setPlaying(!timeline.playing);$('#stop').onclick=()=>seek(0);
  $('#preview-start').onclick=()=>{applyPendingEdits();seek(0);setPlaying(true);};
  $('#key-time').onchange=e=>seek(clamp(+e.target.value||0,0,timeline.duration));$('#key-time').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.target.blur();}};
  $('#loop').onchange=e=>timeline.loop=e.target.checked;
  $('#duration').onchange=e=>{const old=timeline.duration,next=clamp(+e.target.value||8,2,MAX_DURATION);timeline.duration=next;timeline.time=Math.min(timeline.time,next);refreshTimeline();updatePath();toast('Duration '+next+'s. Keys beyond the end remain saved.');pushHistory('clip duration',()=>{timeline.duration=old;updatePath();},()=>{timeline.duration=next;updatePath();});};
  $('#delete-key').onclick=()=>{if(activeSelectionKeys().length>1){deleteSelectedKeys();return;}const k=state.selectedKey;if(k)deleteKey(k.type,k.index);};
  $('#auto-key').onclick=()=>{state.autoKey=!state.autoKey;$('#auto-key').classList.toggle('active',state.autoKey);toast(state.autoKey?'Auto-key ON — every edit drops a key at the playhead automatically.':'Auto-key off — edits stay drafts until Apply.');};
  $('#key-ease').onchange=e=>{
    if(activeSelectionKeys().length>1){setSelectionEase(e.target.value||undefined);return;}
    const sel=state.selectedKey;if(!sel)return;
    const cam=sel.type==='camera',r=cam?null:(sel.owner===selected?.id?selected:null);
    if(!cam&&!r)return;
    const ease=e.target.value||undefined;
    if(cam){
      const before=clone(camTrack.keys),key=camTrack.keys[sel.index];
      if(!key)return;
      if(ease)key.ease=ease;else delete key.ease;
      camTrack.rebuild();updatePath();
      const after=clone(camTrack.keys);
      pushHistory('camera key easing',()=>replaceKeys('camera',null,before),()=>replaceKeys('camera',null,after));
    }else{
      const before=trackSnapshot(r),key=keysOf(r)[sel.index];
      if(!key)return;
      if(ease)key.ease=ease;else delete key.ease;
      applyAtTime(timeline.time,true,true);
      const after=trackSnapshot(r);
      pushHistory('key easing',()=>restoreTrack(r,before),()=>restoreTrack(r,after));
    }
    refreshTimeline();refreshInspector();refreshCameraKeys();
  };
  $('#timeline-zoom-in').onclick=()=>zoomTimeline(1.4);$('#timeline-zoom-out').onclick=()=>zoomTimeline(1/1.4);$('#timeline-fit').onclick=()=>zoomTimeline(1,true);
  $('#timeline-zoom').oninput=e=>{const pps=.1*8000**(+e.target.value/100);zoomTimeline(pps/($('#track-area').offsetWidth/timeline.duration));};
  $('#timeline-auto-scroll').onchange=e=>{timelineView.autoScroll=e.target.checked;markDirty();};
  // ── Timeline panel: draggable height, collapse and persistence ──
  // The track area is a protected flex region: whatever window size or stored
  // height, the toolbar stays visible and the lanes keep an editable minimum.
  const TL_UI_KEY='studioTimelinePanel';
  const timelineUI={height:0,collapsed:false};
  try{const stored=JSON.parse(localStorage.getItem(TL_UI_KEY)||'{}');if(Number.isFinite(stored.height))timelineUI.height=Math.max(0,Math.round(stored.height));timelineUI.collapsed=!!stored.collapsed;}catch(e){}
  function timelineChrome(){const t=$('.timeline-toolbar'),n=$('.timeline-navigation'),f=$('.timeline-footnote'),r=$('#ruler');return Math.round((t?.offsetHeight||46)+(n?.offsetHeight||31)+(f?.offsetHeight||24)+(r?.offsetHeight||24));}
  function timelineBounds(){
    const min=Math.max(150,timelineChrome()+86);
    const header=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header'))||62;
    const max=Math.max(min,Math.round(innerHeight-header-40));
    return {min,max};
  }
  function clampTimelineHeight(h){const {min,max}=timelineBounds();return Math.round(Math.min(Math.max(h,min),max));}
  function applyTimelinePanel(persist=true){
    document.body.classList.toggle('timeline-collapsed',timelineUI.collapsed);
    const root=document.documentElement;
    if(timelineUI.collapsed)root.style.removeProperty('--timeline');
    else if(timelineUI.height)root.style.setProperty('--timeline',clampTimelineHeight(timelineUI.height)+'px');
    const btn=$('#timeline-collapse');
    if(btn){btn.classList.toggle('active',timelineUI.collapsed);btn.title=timelineUI.collapsed?'Expand the timeline track area':'Collapse the track area (transport stays visible)';btn.setAttribute('aria-expanded',String(!timelineUI.collapsed));btn.firstElementChild.innerHTML='<use href="#i-chev-'+(timelineUI.collapsed?'up':'down')+'"/>';}
    if(persist!==false){try{localStorage.setItem(TL_UI_KEY,JSON.stringify(timelineUI));}catch(e){}}
  }
  let timelineResize=null;
  $('#timeline-resizer').addEventListener('pointerdown',e=>{
    if(timelineUI.collapsed||document.body.dataset.device==='touch')return;
    e.preventDefault();
    timelineResize={startY:e.clientY,startH:$('.timeline').getBoundingClientRect().height||timelineUI.height||210};
    try{$('#timeline-resizer').setPointerCapture(e.pointerId);}catch(err){}
    document.body.classList.add('resizing-timeline');
  });
  $('#timeline-resizer').addEventListener('pointermove',e=>{
    if(!timelineResize)return;
    const h=clampTimelineHeight(timelineResize.startH+(timelineResize.startY-e.clientY));
    timelineUI.height=h;document.documentElement.style.setProperty('--timeline',h+'px');
  });
  const endTimelineResize=()=>{if(!timelineResize)return;timelineResize=null;document.body.classList.remove('resizing-timeline');applyTimelinePanel();};
  $('#timeline-resizer').addEventListener('pointerup',endTimelineResize);
  $('#timeline-resizer').addEventListener('pointercancel',endTimelineResize);
  $('#timeline-resizer').addEventListener('dblclick',()=>{if(timelineUI.collapsed)return;timelineUI.height=0;document.documentElement.style.removeProperty('--timeline');applyTimelinePanel();toast('Timeline height reset to the default.');});
  $('#timeline-collapse').onclick=()=>{timelineUI.collapsed=!timelineUI.collapsed;applyTimelinePanel();};
  addEventListener('resize',()=>{if(timelineUI.height&&!timelineUI.collapsed)document.documentElement.style.setProperty('--timeline',clampTimelineHeight(timelineUI.height)+'px');});
  applyTimelinePanel(false);
  $('#timeline-scroll').onscroll=()=>{updateTimelineRange();if(timelineScrollFrame)return;timelineScrollFrame=requestAnimationFrame(()=>{timelineScrollFrame=0;drawTimelineRuler();if(!timelinePointerBusy&&(camTrack.keys.length>600||(selected&&keysOf(selected).length>600)))refreshTimeline();});};
  $('#timeline-scroll').addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();zoomTimeline(e.deltaY<0?1.15:1/1.15);}else if(!e.deltaX){e.preventDefault();$('#timeline-scroll').scrollLeft+=e.deltaY;}},{passive:false});
  new ResizeObserver(()=>{refreshTimeline();updateTimeUI();}).observe($('#timeline-scroll'));
  $('#track-area').onpointerdown=e=>{
    if(e.target.closest('.key-marker'))return;const area=e.currentTarget;
    if(e.shiftKey&&e.button===0){startKeyBox(e,area);return;}
    state.selectedKey=null;state.keySel=emptySelection();area.setPointerCapture(e.pointerId);
    const move=ev=>{const r=area.getBoundingClientRect();seek(clamp((ev.clientX-r.left)/r.width,0,1)*timeline.duration);};move(e);
    const up=()=>{area.removeEventListener('pointermove',move);area.removeEventListener('pointerup',up);refreshTimeline();};area.addEventListener('pointermove',move);area.addEventListener('pointerup',up,{once:true});
  };

  function importSchematic(name,sch){
    const cx=Math.round(orbit.target.x),cz=Math.round(orbit.target.z);
    placeSchematic(name,sch,cx,Math.max(0,Math.ceil(world.heightAt(cx,cz))),cz);
  }
  function placeSchematic(name,sch,cx,baseY,cz,meta=null){
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
    for(const key of sch.cells.keys()){const [x,y,z]=key.split(',').map(Number);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxZ=Math.max(maxZ,z);minZ=Math.min(minZ,z);}
    const ox=cx-Math.round((minX+maxX)/2),oy=baseY-minY,oz=cz-Math.round((minZ+maxZ)/2);
    const old=new Map(),placed=new Map();
    for(const [key,type] of sch.cells){
      const [x,y,z]=key.split(',').map(Number),p=[x+ox,y+oy,z+oz];
      if(p.some(n=>Math.abs(n)>400))continue;
      const k=p.join(',');if(!old.has(k))old.set(k,world.get(...p)||null);
      placed.set(k,type);world.set(...p,type);
    }
    if(!placed.size){toast('Nothing from '+name+' could be placed here.');return;}
    // The build becomes ordinary blocks; this note only remembers which cells belong
    // together, so a Blockbench export can give it its own named folder.
    const note=encodePlacement('build-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name,meta,[...placed].map(([k])=>[k,world.map.get(k)]).filter(e=>e[1]));
    world.placements=[...world.placements,note];
    world.rebuild();
    const undo=()=>{for(const [k,v] of old){const [x,y,z]=k.split(',').map(Number);world.set(x,y,z,v);}world.placements=world.placements.filter(p=>p.id!==note.id);world.rebuild();};
    const redo=()=>{for(const [k,v] of placed){const [x,y,z]=k.split(',').map(Number);world.set(x,y,z,v);}world.placements=[...world.placements,note];world.rebuild();};
    pushHistory('import schematic '+name,undo,redo);
    toast('Imported '+placed.size.toLocaleString()+' blocks from '+name+(sch.unmapped.length?' · '+sch.unmapped.length+' unknown type(s) skipped':'')+'.');
  }
  // ── Ghost placement previews ──────────────────────────────────────────────
  function prefabLabel(a){return a.t[0].toUpperCase()+a.t.slice(1)+' '+a.n.slice(a.t.length);}
  function prefabIcon(t){
    const c={house:'#d3a06a',tree:'#5aa757',rock:'#9aa3b2',stand:'#d07a7a'}[t]||'#8fa07f';
    const shape=t==='house'?'<path d="M8 19 20 8l12 11v13H8z"/><rect x="17" y="22" width="6" height="10" fill="#1c2318"/>':t==='tree'?'<rect x="18" y="22" width="4" height="12"/><circle cx="20" cy="14" r="9"/>':t==='rock'?'<path d="M8 30 14 14l8-4 10 8-2 12z"/>':'<rect x="13" y="8" width="14" height="24" rx="5"/>';
    return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" rx="7" fill="#1c2318"/><g fill="'+c+'">'+shape+'</g></svg>');
  }
  function setGhostStatus(text,collision){
    const chip=$('#ghost-status');chip.hidden=false;chip.classList.toggle('is-collision',!!collision);chip.textContent=text;
  }
  function cancelGhost(){
    if(!ghostState)return;
    ghostState.dispose();ghostState=null;canvas.style.cursor='';orbit.enableZoom=true;
    $('#ghost-status').hidden=true;
  }
  function buildSchemMesh(sch){
    let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
    for(const key of sch.cells.keys()){const [x,y,z]=key.split(',').map(Number);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxZ=Math.max(maxZ,z);minZ=Math.min(minZ,z);}
    const midX=Math.round((minX+maxX)/2),midZ=Math.round((minZ+maxZ)/2);
    const geo=new THREE.BoxGeometry(1,1,1),mat=new THREE.MeshLambertMaterial({transparent:true,opacity:.45,depthWrite:false});
    const mesh=new THREE.InstancedMesh(geo,mat,sch.cells.size);
    const m=new THREE.Matrix4(),col=new THREE.Color();let i=0;
    for(const [key,type] of sch.cells){
      const [x,y,z]=key.split(',').map(Number);
      m.setPosition(x-midX+.5,y-minY+.5,z-midZ+.5);mesh.setMatrixAt(i,m);
      const c=blockDefs[type]?.color;col.setRGB(c?c[0]:.62,c?c[1]:.72,c?c[2]:.55);mesh.setColorAt(i,col);i++;
    }
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=false;
    return {mesh,geo,mat,mid:[midX,minY,midZ]};
  }
  function ghostSetMesh(g,built){
    if(g.built){g.group.remove(g.built.mesh);g.built.geo.dispose();g.built.mat.dispose();}
    g.built=built;g.mid=built?built.mid:null;
    if(built)g.group.add(built.mesh);
  }
  function startSchemGhost(name,sch,meta=null){
    cancelGhost();touchClosePanels();
    const group=new THREE.Group();group.visible=false;helpers.add(group);
    const st={kind:'schem',name,sch,meta,group,built:null,yOffset:0,rot:0,anchor:null,lastAnchor:null,collisions:0,
      dispose(){helpers.remove(group);if(st.built){group.remove(st.built.mesh);st.built.geo.dispose();st.built.mat.dispose();st.built=null;}}};
    ghostSetMesh(st,buildSchemMesh(sch));
    ghostState=st;
    canvas.style.cursor='copy';orbit.enableZoom=false;
    toast('Ghost ready for '+name+' — click the world to build it. Wheel = height, R = rotate, right-click or Esc cancels.');
  }
  function startPropGhost(asset){
    cancelGhost();gizmo.detach();touchClosePanels();
    let root;try{root=makeTool(asset,1.2);}catch(e){toast('Could not build a preview for '+asset+'.');return;}
    const clones=[];
    root.traverse(o=>{if(o.isMesh){
      const list=Array.isArray(o.material)?o.material:[o.material];
      const ghostMats=list.map(mm=>{const g=mm.clone();g.transparent=true;g.opacity=.45;g.depthWrite=false;clones.push(g);return g;});
      o.material=Array.isArray(o.material)?ghostMats:ghostMats[0];o.castShadow=false;o.receiveShadow=false;
    }});
    const group=new THREE.Group();group.add(root);group.visible=false;helpers.add(group);
    ghostState={kind:'prop',asset,group,built:null,yOffset:0,rot:0,anchor:null,lastAnchor:null,collisions:0,
      dispose(){helpers.remove(group);for(const g of clones)g.dispose();}};
    canvas.style.cursor='copy';orbit.enableZoom=false;
    toast('Ghost ready for '+asset+' — click the world to place it. Wheel = height, right-click or Esc cancels.');
  }
  function rotateGhost(){
    const g=ghostState;if(!g||g.kind!=='schem'||!g.built)return;
    let maxZ=-Infinity;
    for(const key of g.sch.cells.keys()){const z=+key.split(',')[2];if(z>maxZ)maxZ=z;}
    const next=new Map();
    for(const [key,type] of g.sch.cells){const p=key.split(',').map(Number);next.set((maxZ-p[2])+','+p[1]+','+p[0],type);}
    g.sch.cells=next;g.rot=(g.rot+90)%360;
    ghostSetMesh(g,buildSchemMesh(g.sch));
    if(g.anchor){g.group.position.set(g.anchor[0],g.anchor[1]+g.yOffset,g.anchor[2]);g.group.visible=true;}
    g.lastAnchor=null;updateGhostStatus();
    toast('Rotated to '+g.rot+'°');
  }
  function updateGhost(e){
    if(!ghostState)return;
    const hit=sceneHit(e);if(!hit)return;
    const g=ghostState;
    const ax=Math.round(hit.point.x),az=Math.round(hit.point.z);
    const ay=g.kind==='schem'?Math.max(0,Math.ceil(world.heightAt(ax,az))):world.heightAt(ax,az);
    if(!g.anchor||g.anchor[0]!==ax||g.anchor[1]!==ay||g.anchor[2]!==az){g.anchor=[ax,ay,az];g.lastAnchor=null;}
    applyGhostOffset();
  }
  function applyGhostOffset(){
    const g=ghostState;if(!g||!g.anchor)return;
    g.group.position.set(g.anchor[0],g.anchor[1]+g.yOffset,g.anchor[2]);g.group.visible=true;
    updateGhostStatus();
  }
  function updateGhostStatus(){
    const g=ghostState;if(!g||!g.anchor)return;
    const ax=g.anchor[0],az=g.anchor[2],y=g.anchor[1]+g.yOffset;
    let hits=0;
    if(g.kind==='schem'&&g.built){
      const sig=ax+','+y+','+az+','+g.rot;
      if(sig!==g.lastAnchor){
        g.lastAnchor=sig;
        for(const key of g.sch.cells.keys()){const p=key.split(',').map(Number);if(world.get(p[0]-g.mid[0]+ax,p[1]-g.mid[1]+y,p[2]-g.mid[2]+az))hits++;}
        g.collisions=hits;
        g.built.mat.color.setHex(hits?0xff9a85:0xffffff);
        g.built.mat.opacity=hits?.32:.45;
        g.built.mat.emissive.setHex(hits?0x5c0a05:0x000000);
      }else hits=g.collisions;
    }
    setGhostStatus(hits?hits.toLocaleString()+' destination blocks overlap — placing replaces them'
      :'Ready at '+ax+', '+y+', '+az+(g.yOffset?' · wheel offset '+g.yOffset:'')+' · click = place · wheel = height'+(g.kind==='schem'?' · R = rotate':'')+' · right-click or Esc = cancel',hits>0);
  }
  function commitGhost(){
    const g=ghostState;if(!g)return;
    let ax,ay,az;
    if(g.anchor){ax=g.anchor[0];ay=g.anchor[1]+g.yOffset;az=g.anchor[2];}
    else{ax=Math.round(orbit.target.x);az=Math.round(orbit.target.z);ay=Math.max(0,Math.ceil(world.heightAt(ax,az)))+g.yOffset;}
    if(g.kind==='schem'){const {name,sch,meta}=g;cancelGhost();placeSchematic(name,sch,ax,ay,az,meta);}
    else{const asset=g.asset;cancelGhost();added(addProp('tool',new THREE.Vector3(ax,ay,az),{asset}));setMode('rotate');}
  }
  // ── FX: imported images as 3D panels + particle emitters with optional image sprites ──
  async function imageAssetTexture(id){
    const a=imageAssets.find(x=>x.id===id);if(!a)return null;
    if(!a.tex)a.tex=pixelTexture(await new THREE.TextureLoader().loadAsync(a.url));
    return a.tex;
  }
  async function importImageFile(f){
    if(f.size>8e6){toast(f.name+': please use an image under 8 MB.');return;}
    try{
      const url=await readDataURL(f),tex=pixelTexture(await new THREE.TextureLoader().loadAsync(url));
      const name=(f.name.replace(/\.[^.]+$/,'')||'Image').slice(0,40);
      const root=createImageObject(tex,name);
      const r=register(root,'image',name,{});
      root.position.copy(spawnPosition());
      imageAssets.push({id:r.id,name,url,tex});
      added(r);focusObject(r);refreshLibrary();
      toast(name+' is in the scene as a 3D panel — move it, key it, and find it again under the FX tab.');
    }catch(err){toast('Image import failed: '+err.message);}
  }
  async function placeImageAsset(a){
    try{
      const tex=await imageAssetTexture(a.id);
      const root=createImageObject(tex,a.name);
      const r=register(root,'image',a.name,{});
      root.position.copy(spawnPosition());
      added(r);focusObject(r);touchClosePanels();
    }catch(err){toast('Could not place the image: '+err.message);}
  }
  function replayPose(sample){
    const state=String(sample?.state||'').toLowerCase();
    const pose=['sit','jump','mine','wave'].includes(state)?presetPose(state):neutralPose();
    pose.head=[THREE.MathUtils.radToDeg(Number.isFinite(sample?.pitch)?sample.pitch:0),0,0];
    return pose;
  }
  function uniqueReplayName(value,created=[]){
    const base=String(value||'Player').slice(0,60)||'Player';let name=base,n=2;
    while(objects.some(r=>r.name===name)||created.some(r=>r.name===name))name=base+' '+(n++);
    return name;
  }
  async function applyReplayImport({file,decoded,world:replayWorld,players,optimization}){
    if(loadingProject||importBusy||recording)throw new Error('Wait for the current project or import to finish.');
    finishInputEdit();setPlaying(false);applyPendingEdits();
    const previousWorld=new Map(world.map),added=[],created=[];
    let afterWorld=previousWorld,keyCount=0,lastTime=0;
    function showRecords(present){
      for(const r of added){
        if(present){if(!objects.includes(r))objects.push(r);objectGroup.add(r.root);}
        else{r.root.removeFromParent();const index=objects.indexOf(r);if(index>=0)objects.splice(index,1);}
      }
      if(!present&&added.includes(selected))selectObject(objects.find(r=>r.character)||objects[0]||null);
      refreshAll();
    }
    try{
      // Build every rig and track before changing the live scene. A bad skin or
      // malformed player therefore cannot leave a half-imported scene behind.
      for(const player of players){
        const fallback={tick:0,x:0,y:0,z:0,yaw:0,pitch:0,state:null};
        const samples=player.samples?.length?player.samples:[fallback];
        const character=createCharacter(uniqueReplayName(player.name,created),textures.bob);
        if(player.skin?.texture){character.material.map=player.skin.texture;character.skinData=player.skin.data;character.material.needsUpdate=true;}
        const keys=replayTimelineKeys(samples,{optimization,maxTime:MAX_DURATION,pose:replayPose});
        if(!keys.length){const sample=samples[0]||fallback;keys.push({time:0,position:[sample.x,sample.y,sample.z],rotation:[0,sample.yaw||0,0],scale:[1,1,1],pose:replayPose(sample),held:null});}
        const first=keys[0];character.root.position.fromArray(first.position);character.root.rotation.set(...first.rotation);character.root.scale.fromArray(first.scale);
        character.pose=copyPose(first.pose);applyPose(character,first.pose);character.keys=keys;character.manual=true;character.live=false;
        created.push({character,name:character.root.name,player,keys});
      }
      for(const [key,type] of replayWorld.cells){const p=key.split(',').map(Number);if(p.length===3&&p.every(Number.isInteger)&&p.every(n=>Math.abs(n)<=260))world.set(p[0],p[1],p[2],type);}
      world.rebuild();afterWorld=new Map(world.map);
      for(const item of created){
        const r=register(item.character.root,'character',item.name,{character:item.character,options:{replay:{source:file.name,entityId:item.player.id}}});
        added.push(r);keyCount+=item.keys.length;for(const key of item.keys)lastTime=Math.max(lastTime,key.time);
      }
      extendTimeline(Math.max(2,lastTime+.5));timeline.time=clamp(timeline.time,0,timeline.duration);
      applyAtTime(timeline.time,true,true);if(added.length)selectObject(added[0]);refreshAll();
      pushHistory('import '+file.name,
        ()=>{showRecords(false);world.map=new Map(previousWorld);world.rebuild();refreshAll();},
        ()=>{world.map=new Map(afterWorld);world.rebuild();showRecords(true);if(added.length)selectObject(added[0]);refreshAll();});
      if(added.length)focusObject(added[0]);
      const skins=players.filter(p=>p.skin).length;
      return{message:'Replay imported · '+added.length+' players · '+replayWorld.total.toLocaleString()+' visible blocks · '+keyCount.toLocaleString()+' keys · '+skins+' custom skins'};
    }catch(error){
      showRecords(false);world.map=previousWorld;world.rebuild();refreshAll();throw error;
    }
  }
  async function handleFiles(files){
    if(importBusy)return;importBusy=true;
    try{
      for(const f of [...files]){
        if(f.size>20*1024*1024){toast(f.name+': please use a file under 20 MB.');continue;}
        if(isReplayFileName(f.name)){if(replayImport)replayImport.open(f);else toast('Replay importer is not ready.');return;}
        if(/^image\//i.test(f.type||'')||/\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)){await importImageFile(f);continue;}
        const SCHEMATIC_EXT=/\.(json|schem(atic)?|vf|vfsh|bloxd|bloxdschem|bloxsd|bschem)$/i;
        const u8=new Uint8Array(await f.arrayBuffer());
        if(isBloxdReplayBytes(u8)){if(replayImport)replayImport.open(f);else toast('Replay importer is not ready.');return;}
        const magic=isBloxdschem(u8);
        if(magic||SCHEMATIC_EXT.test(f.name)||/^[{[]/.test(new TextDecoder().decode(u8.subarray(0,64)).trimStart())){
          const r=readSchematicFile(f.name,u8);
          if(r?.sch){startSchemGhost(f.name,r.sch);continue;}
          if(magic||SCHEMATIC_EXT.test(f.name)){toast(f.name+': '+(r?.error||'no usable block list found inside.'));continue;}
        }
        toast('Importing '+f.name+'…');
        try{
          const result=await parseModel(f.name,await f.arrayBuffer()),r=register(result.root,'import',result.root.name,{animations:result.animations});r.root.position.copy(spawnPosition());added(r);focusObject(r);
        }catch(e){toast('Import failed: '+e.message);}
      }
    }finally{importBusy=false;$('#file').value='';$('#image-file').value='';}
  }
  $('#import-btn').onclick=()=>$('#file').click();$('#file').onchange=e=>handleFiles(e.target.files);
  $('#import-schematic').onclick=()=>$('#schematic-file').click();
  $('#schematic-file').onchange=e=>{if(e.target.files.length)handleFiles(e.target.files);e.target.value='';};
  replayImport=initReplayImport({toast,resolveBlock,apply:applyReplayImport,isBusy:()=>loadingProject||importBusy||recording,isSolid:type=>!!blockDefs[type]?.occludes});
  $('#import-replay').onclick=()=>replayImport.choose();
  let dragDepth=0;
  const dropOverlay=$('#drop-overlay'),dropTitle=dropOverlay.querySelector('h2'),dropText=dropOverlay.querySelector('p');
  const defaultDropText=dropText.textContent;
  function syncDropOverlay(event){
    const replay=replayFileFromDataTransfer(event.dataTransfer);
    dropTitle.textContent=replay?'Drop .bloxdreplay to Import':'Bring your world in.';
    dropText.textContent=replay?'Terrain and player telemetry will be added to this scene.':defaultDropText;
    dropOverlay.dataset.replay=replay?'true':'false';
  }
  addEventListener('dragenter',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();dragDepth++;dropOverlay.hidden=false;syncDropOverlay(e);}});
  addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files')){e.preventDefault();syncDropOverlay(e);}});
  addEventListener('dragleave',()=>{dragDepth=Math.max(0,dragDepth-1);if(!dragDepth){dropOverlay.hidden=true;dropTitle.textContent='Bring your world in.';dropText.textContent=defaultDropText;dropOverlay.dataset.replay='false';}});
  addEventListener('drop',e=>{e.preventDefault();dragDepth=0;dropOverlay.hidden=true;const replay=replayFileFromDataTransfer(e.dataTransfer);if(replay)replayImport.open(replay);else if(e.dataTransfer?.files.length){if(filmWorkspace?.workspace==='film')filmWorkspace.importMedia([...e.dataTransfer.files]).catch(e=>toast(e.message));else handleFiles(e.dataTransfer.files);}});
  $('#vox-res').oninput=e=>$('#vox-value').textContent=e.target.value;
  $('#voxelize').onclick=()=>{
    const r=selected;if(!r||r.type!=='import')return;toast('Converting model to voxels…');
    setTimeout(()=>{try{
      if(r.mixer)r.mixer.stopAllAction();const root=voxelise(r.root,+$('#vox-res').value),rec=register(root,'voxel',r.name+' · voxels');detachRecord(r);selectObject(rec);
      pushHistory('voxelise model',()=>{detachRecord(rec);attachRecord(r);},()=>{detachRecord(r);attachRecord(rec);});toast('Converted to '+root.children[0].count.toLocaleString()+' cubes.');
    }catch(e){toast(e.message);}},50);
  };
  $('#model-anim').onchange=e=>{
    const r=selected;if(!r?.animations?.length)return;r.animPlaying=e.target.checked;
    if(!r.mixer){r.mixer=new THREE.AnimationMixer(r.root);r.action=r.mixer.clipAction(r.animations[0]);r.action.play();}
    r.action.paused=!r.animPlaying;
  };
  $('#load-skin').onclick=()=>$('#skin-file').click();
  $('#skin-file').onchange=async e=>{
    const file=e.target.files[0],r=selected;if(!file||!r?.character)return;
    try{if(file.size>4e6)throw new Error('Use a PNG under 4 MB.');const data=await readDataURL(file),texture=pixelTexture(await new THREE.TextureLoader().loadAsync(data));
      if(texture.image.width!==64||texture.image.height!==64)throw new Error('Use a standard 64 × 64 character skin PNG.');
      const before=r.character.material.map,oldData=r.character.skinData;
      r.character.material.map=texture;r.character.skinData=data;r.character.material.needsUpdate=true;
      pushHistory('load skin',()=>{r.character.material.map=before;r.character.skinData=oldData;r.character.material.needsUpdate=true;},()=>{r.character.material.map=texture;r.character.skinData=data;r.character.material.needsUpdate=true;});toast('Skin applied to '+r.name);
    }catch(err){toast(err.message);}e.target.value='';
  };
  $('#export-model').onclick=async()=>{
    const r=selected;if(!r)return;const oldMarkers=r.character?.markers.visible;
    try{
      if(r.character)r.character.markers.visible=false;r.root.updateMatrixWorld(true);
      const data=await new GLTFExporter().parseAsync(selectedTarget(),{binary:true,onlyVisible:true,animations:r.animations||[]});
      download(new Blob([data],{type:'model/gltf-binary'}),safeName(r.name)+'.glb');toast('GLB exported with named, editable parts.');
    }catch(e){toast('Could not export model: '+e.message);}finally{if(r.character)r.character.markers.visible=oldMarkers;}
  };

  function setSceneName(name){sceneName=String(name||'Maple clearing').slice(0,80);$('#project-scene-name').firstChild.nodeValue=sceneName;$('#scene-title').firstChild.nodeValue=sceneName;}

  // Local transactional snapshots include skin data for undo. The separate
  // makeSceneContext adapter only exposes metadata, never image/audio bytes.
  function captureAIScene(){
    return{serial,sceneName,sceneInfo:{id:projectManager?.active.id||'active',name:sceneName,scenes:projectManager?.project.scenes.map(s=>s.id===projectManager.project.activeSceneId?{id:s.id,name:sceneName,duration:timeline.duration,fps:timeline.fps}:{id:s.id,name:s.name,duration:s.data.timeline.duration,fps:s.data.timeline.fps})||[]},groups:clone(groups),settings:clone(studioSettings),images:imageAssets.map(a=>({id:a.id,name:a.name})),skyboxURL:!!skyboxURL,customTextures:Object.fromEntries([...customBlockTex.keys()].map(k=>[k,true])),world:{blocks:[...world.map],size:world.size,seed:world.seed,placements:clone(world.placements)},objects:objects.map(r=>{
      const d={id:r.id,type:r.type,name:r.name,transform:transformOf(r.root),options:clone(r.options||{}),rotationMode:r.rotationMode||'shortest',keys:clone(r.keys||[]),draft:r.draft?clone(r.draft):null,animPlaying:!!r.animPlaying,mixerTime:r.mixer?.time||0};
      if(r.type==='mesh'&&!d.options.parts){try{d.options.parts=extractMeshParts(r.root);d.generationWarning=r.name+': primitive parts inferred from geometry. Custom UVs, nested pivots and image textures are not guaranteed; keep its project asset.';}catch{}}
      if(r.character){const c=r.character;d.character={skin:c.skinData||null,armor:clone(c.armor||null),pose:copyPose(c.displayPose),keys:clone(c.keys),tool:c.tool,held:heldOf(c),preset:c.preset,live:c.live,manual:c.manual,speed:c.speed,markers:c.markers.visible,detached:clone(c.detached||{})};}return d;
    }),light:clone(light),camera:{keys:clone(camTrack.keys),smooth:camTrack.smooth,distortion:clone(distKeys),view:{position:camera.position.toArray(),target:orbit.target.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov}},timeline:{...timeline,playing:false},selection:{id:selected?.id||null,scope:state.scope,joint:state.joint},mode:state.mode};
  }
  // Custom meshes are plain three.js groups built from primitive parts. The plan
  // only carries data, so the live scene stays an ordinary, editable object.
  function buildMeshParts(parts){
    const group=new THREE.Group();group.name='Custom mesh';
    for(const p of (parts||[])){
      let geo;
      if(p.kind==='box'||p.kind==='voxel')geo=new THREE.BoxGeometry(...(p.size||[1,1,1]));
      else if(p.kind==='sphere')geo=new THREE.SphereGeometry(p.radius??.5,p.width??24,p.height??16);
      else if(p.kind==='cylinder')geo=new THREE.CylinderGeometry(p.radius??.5,p.radius??.5,p.height??1,24);
      else if(p.kind==='cone')geo=new THREE.ConeGeometry(p.radius??.5,p.height??1,24);
      else if(p.kind==='plane')geo=new THREE.PlaneGeometry(...(p.size||[1,1]));
      else if(p.kind==='faces'){const pos=new Float32Array(p.vertices.flat());geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(pos,3));const idx=p.faces.flatMap(face=>Array.from({length:face.length-2},(_,i)=>[face[0],face[i+1],face[i+2]]).flat());geo.setIndex(idx);geo.computeVertexNormals();}
      else throw new Error('Unknown mesh part: '+p.kind);
      const mat=new THREE.MeshStandardMaterial({color:p.color??0xffffff,roughness:p.roughness??.9,metalness:p.metalness??0,opacity:p.opacity??1,transparent:(p.opacity??1)<1});
      if(p.emissive){mat.emissive=new THREE.Color(p.emissive);mat.emissiveIntensity=1;}
      const mesh=new THREE.Mesh(geo,mat);
      if(p.name)mesh.name=p.name;
      if(p.position)mesh.position.fromArray(p.position);
      if(p.rotation)mesh.rotation.set(p.rotation[0]*Math.PI/180,p.rotation[1]*Math.PI/180,p.rotation[2]*Math.PI/180);
      if(p.scale!==undefined){if(typeof p.scale==='number')mesh.scale.setScalar(p.scale);else mesh.scale.fromArray(p.scale);}
      mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);applySpecToRoot(mesh,p,{textures,imageAssets});sealMaterialBaseline(mesh);
    }
    return group;
  }
  // Delegates to the shared material system (scene-materials.js): one code path
  // for AI plans, the inspector and project restore. Originals are remembered so
  // reset / global-override-off can always restore them.
  function applyObjectMaterial(root,spec){
    if(!spec)return;
    applySpecToRoot(root,spec,{textures,imageAssets});
  }
  function createAIRecord(data){
    let root,character;
    if(data.type==='character'){character=createCharacter(data.name);root=character.root;}
    else if(data.type==='tool')root=makeTool(data.options.asset,1.2);
    else if(data.type==='block')root=makeBlock(data.options.block);
    else if(data.type==='tree')root=createTree(!!data.options.autumn);
    else if(data.type==='rock')root=createRock();
    else if(data.type==='lamp')root=makeLamp();
    else if(data.type==='point-light'||data.type==='spot-light')root=lightMarker(data.type==='spot-light'?'spot':'point');
    else if(data.type==='mesh')root=buildMeshParts(data.options?.parts);
    else throw new Error('AI cannot create this object type.');
    root.name=data.name;root.userData.studioId=data.id;
    const rec={id:data.id,type:data.type,name:data.name,root,character,options:clone(data.options||{}),keys:[],draft:null,rotationMode:data.rotationMode==='spins'?'spins':'shortest'};
    attachManagedLight(rec);ownedSceneRoots.add(root);
    return rec;
  }
  function restoreAIScene(snapshot,registry){
    setPlaying(false);gizmo.detach();for(const r of registry.values())if(!snapshot.objects.some(d=>d.id===r.id))disposeLightsOf(r.root);objectGroup.clear();objects.length=0;
    const attached=new Set();
    for(const d of snapshot.objects){
      const r=registry.get(d.id);if(!r||r.type!==d.type)throw new Error('Scene object could not be restored.');
      r.name=r.root.name=d.name;r.options=clone(d.options||{});r.rotationMode=d.rotationMode==='spins'?'spins':'shortest';r.keys=clone(d.keys||[]);r.draft=d.draft?clone(d.draft):null;r.animPlaying=!!d.animPlaying;
      if(r.mixer){if(r.action)r.action.paused=!r.animPlaying;r.mixer.setTime(d.mixerTime||0);}
      setTransform(r.root,d.transform);
      r.root.visible=r.options.visibility!==false;
      if(r.options.material)applyObjectMaterial(r.root,r.options.material);else restoreOriginalMaterials(r.root);
      if(!r.lightRig?.light.parent)attachManagedLight(r);if(r.lightRig)applyRecordLight(r,normalizeLightConfig(r.options.light,r.type==='particles'?r.options.ptype:r.type));
      if(r.character){const savedApp=normalizeAppearance(r.options.appearance);applyAppearance(r.character,savedApp||{tint:r.options.skin||'default'});wearArmor(r.character,d.character?.armor||savedApp?.armor||null);
        const skinId=r.options.appearance?.skinAsset,asset=imageAssets.find(a=>a.id===skinId);
        if(skinId&&!asset?.tex)throw new Error('Skin image asset must be loaded in this scene.');
        if(asset&&(asset.tex.image.width!==64||asset.tex.image.height!==64))throw new Error('Bob skin assets must be 64 × 64 PNG images.');
        r.character.material.map=asset?.tex||(d.character?.skin?knownSkinTextures.get(d.character.skin):textures.bob)||textures.bob;r.character.skinData=asset?.url||d.character?.skin||null;r.character.material.needsUpdate=true;
      }
      if(r.options.attach)attached.add(r.id);
      if(r.character){const c=r.character,a=d.character;if(a.detached&&typeof a.detached==='object')for(const id of Object.keys(JOINTS))setDetached(c,id,Array.isArray(a.detached[id])?a.detached[id]:null);c.keys=clone(a.keys);c.pose=copyPose(a.pose);c.preset=a.preset;c.live=!!a.live;c.manual=a.manual!==false;c.speed=a.speed||1;c.markers.visible=!!a.markers;if(c.tool!==a.tool||!c.mount.children.length&&a.tool!=='none')equip(c,a.tool);setHeld(c,a.held);applyPose(c,c.pose);}
      objects.push(r);if(!attached.has(r.id))objectGroup.add(r.root);
    }
    // Attachments are resolved after every object exists, so a child may attach
    // to a parent that appears later in the snapshot.
    for(const d of snapshot.objects){const r=registry.get(d.id),a=d.options?.attach;if(!a)continue;const parent=registry.get(a.parent);if(!parent)continue;
      const anchor=a.part&&parent.character?.joints?.[a.part]?parent.character.joints[a.part]:(a.part==='mount'&&parent.character?parent.character.mount:parent.root);
      if(!anchor)continue;anchor.add(r.root);
      // transform is the authoritative local transform, including explicit
      // setTransform calls or manual edits after attachment. The attachment
      // command writes its initial offsets into that transform at compilation.
    }
    serial=Math.max(serial,snapshot.serial);world.map=new Map(snapshot.world.blocks);world.size=snapshot.world.size;world.seed=snapshot.world.seed;world.placements=clone(snapshot.world.placements||[]);world.rebuild();
    groups=clone(snapshot.groups||[]);for(const r of objects)r.groupId=null;syncGroupIds();studioSettings.material={texture:'',smoothness:null,shininess:null,...snapshot.settings?.material};studioSettings.sky={enabled:false,color:'#c5d6d3',...snapshot.settings?.sky};distKeys=clone(snapshot.camera.distortion||[]);applyGlobalMaterialOverrides(objects,studioSettings,{textures,imageAssets});syncSettingsUI();
    Object.assign(light,clone(DEFAULT_LIGHT),clone(snapshot.light));updateLight();syncLightUI();camTrack.keys=clone(snapshot.camera.keys);camTrack.smooth=snapshot.camera.smooth;camTrack.rebuild();
    Object.assign(timeline,snapshot.timeline,{playing:false});viewOverride=true;setSceneName(snapshot.sceneName);
    const damping=orbit.enableDamping;orbit.enableDamping=false;orbit.update();orbit.enableDamping=damping;
    setCamera({position:new THREE.Vector3(...snapshot.camera.view.position),target:new THREE.Vector3(...snapshot.camera.view.target),fov:snapshot.camera.view.fov,quaternion:snapshot.camera.view.quaternion?new THREE.Quaternion().fromArray(snapshot.camera.view.quaternion):null});
    const picked=objects.find(r=>r.id===snapshot.selection?.id)||objects[0]||null;selectObject(picked,snapshot.selection?.scope||'root',snapshot.selection?.joint||'head');setMode(snapshot.mode||'select');updatePath();refreshAll();syncFov();syncAudioUI();
  }
  function applyAIPlan(result,expected,origin){
    if(recording)throw new Error('Stop video recording before applying scene changes.');
    for(const r of objects)if(r.character?.skinData)knownSkinTextures.set(r.character.skinData,r.character.material.map);
    const before=captureAIScene();if(JSON.stringify(before)!==expected)throw new Error('The scene changed after review. Validate the plan again before applying.');
    const registry=new Map(objects.map(r=>[r.id,r]));
    // Prepare all new roots off-scene. Failed creation/application also releases
    // their geometry and managed lights, not only the visible scene state.
    const created=[];
    try{
      for(const d of result.next.objects)if(!registry.has(d.id)){const r=createAIRecord(d);registry.set(d.id,r);created.push(r.root);}
      restoreAIScene(result.next,registry);
    }catch(e){
      try{restoreAIScene(before,registry);}finally{disposeSceneRoots(created,objects.map(r=>r.root),imageAssets.map(a=>a.tex));created.forEach(r=>ownedSceneRoots.delete(r));}
      throw new Error('Could not apply the plan; previous scene restored. '+e.message);
    }
    const after=captureAIScene(),entry=pushHistory(origin+': '+result.title,()=>restoreAIScene(before,registry),()=>restoreAIScene(after,registry));
    toast(result.stats.commands+' scene commands applied · Undo restores the previous scene');return entry;
  }

  // Self-contained project files. AI credentials are never part of this data.
  function serializeRecord(r){
    const data={id:r.id,name:r.name,type:r.type,transform:transformOf(r.root),options:r.options||{},rotationMode:r.rotationMode||'shortest'};if(r.draft)data.draft=clone(r.draft);
    if(r.character){const c=r.character;data.character={pose:copyPose(c.displayPose),keys:clone(c.keys),tool:c.tool,held:heldOf(c),preset:c.preset,live:c.live,speed:c.speed,manual:c.manual,skin:c.skinData||null,armor:c.armor||null};if(Object.keys(c.detached||{}).length)data.character.detached=clone(c.detached);}
    else if(r.type==='import'||r.type==='voxel'||r.type==='image'||r.type==='mesh')data.object=serializeSceneObject(r.root);
    if(!r.character)data.keys=clone(r.keys||[]);if(r.animations?.length){data.animPlaying=!!r.animPlaying;data.mixerTime=r.mixer?.time||0;}return data;
  }
  function projectData(){return{format:'bloxd-studio',version:SCENE_VERSION,editorVersion:'5.0.0',editor:{...cameraWorkspace.data(),timeline:{...timelineView,scrollLeft:$('#timeline-scroll').scrollLeft},timelineUI:{height:timelineUI.height,collapsed:timelineUI.collapsed},autoKey:state.autoKey,onion:state.onion,selection:objects.indexOf(selected),scope:state.scope,joint:state.joint,parts:state.parts},sceneName,audio:{...clone(soundtrack.state),preview:$('#preview-audio').checked,includeVideo:$('#record-audio').checked},world:{blocks:[...world.map],size:world.size,seed:world.seed,...(world.placements.length?{placements:clone(world.placements)}:{})},objects:objects.map(serializeRecord),groups:clone(groups.map(g=>({...g,members:g.members.filter(id=>objects.some(r=>r.id===id))}))).filter(g=>g.members.length),settings:clone(studioSettings),light:clone(light),camera:{keys:clone(camTrack.keys),smooth:camTrack.smooth,distortion:clone(distKeys),view:{position:camera.position.toArray(),target:orbit.target.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov}},images:imageAssets.map(a=>({id:a.id,name:a.name,url:a.url})),skybox:skyboxURL,customTextures:Object.fromEntries([...customBlockTex].map(([id,e])=>[id,e.url])),timeline:{...timeline,playing:false}};}
  async function recordFromData(data){
    if(!data||!['character','tree','rock','lamp','tool','block','import','voxel','image','particles','mesh','point-light','spot-light'].includes(data.type))throw new Error('Unknown object type.');
    const vec=v=>Array.isArray(v)&&v.length===3&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<1000);
    if(!data.transform||!vec(data.transform.position)||!vec(data.transform.rotation)||!vec(data.transform.scale))throw new Error('Invalid object transform.');
    let r;
    if(data.type==='character'){
      const cdata=data.character||{},c=createCharacter(String(data.name).slice(0,60));loadingRoots?.add(c.root);
      if(cdata.skin){if(!String(cdata.skin).startsWith('data:image/'))throw new Error('Only embedded skin images are supported.');c.material.map=pixelTexture(await new THREE.TextureLoader().loadAsync(cdata.skin));c.skinData=cdata.skin;}
      // Detached parts (v4.1, optional): validated pivots only; older projects have none.
      if(cdata.detached&&typeof cdata.detached==='object')for(const[id,b]of Object.entries(cdata.detached))if(JOINTS[id]&&vec(b))setDetached(c,id,b);
      const savedApp=normalizeAppearance(data.options?.appearance);if(savedApp){applyAppearance(c,savedApp);if(savedApp.skinAsset){const tex=await imageAssetTexture(savedApp.skinAsset);if(!tex||tex.image.width!==64||tex.image.height!==64)throw new Error('Skin asset must be a local 64 × 64 image.');c.material.map=tex;c.skinData=imageAssets.find(a=>a.id===savedApp.skinAsset).url;}}
      c.pose=copyPose(cdata.pose||neutralPose());c.keys=clone(cdata.keys||[]);c.preset=cdata.preset||'idle';c.live=!!cdata.live;c.speed=cdata.speed??1;c.manual=cdata.manual!==false;applyPose(c,c.pose);equip(c,toolNames.includes(cdata.tool)?cdata.tool:'none');setHeld(c,cdata.held);wearArmor(c,cdata.armor);r=register(c.root,'character',String(data.name).slice(0,60),{character:c,options:clone(data.options||{})});
    }else if(data.type==='import'||data.type==='voxel'||data.type==='image'||data.type==='mesh'){
      for(const image of data.object?.images||[]){const urls=Array.isArray(image.url)?image.url:[image.url];if(urls.some(u=>typeof u==='string'&&!u.startsWith('data:')))throw new Error('Projects must embed their textures, not link to external files.');}
      const root=prepareLoadedMaterials(await new THREE.ObjectLoader().parseAsync(data.object));r=register(root,data.type,String(data.name).slice(0,60),{animations:root.animations||[],options:clone(data.options||{})});
      if(r.animations.length&&(data.animPlaying||data.mixerTime>0)){r.animPlaying=!!data.animPlaying;r.mixer=new THREE.AnimationMixer(root);r.action=r.mixer.clipAction(r.animations[0]);r.action.play();r.mixer.setTime(data.mixerTime||0);r.action.paused=!r.animPlaying;}
    }else{r=addProp(data.type,new THREE.Vector3(),data.options||{});r.name=r.root.name=String(data.name).slice(0,60);
      if(data.type==='particles'&&data.options?.ptex){r.options={...r.options,ptex:String(data.options.ptex).slice(0,40)};const tex=await imageAssetTexture(r.options.ptex);if(tex&&r.emitter)setEmitterTexture(r.emitter,tex);}}
    // Keep the saved object id so groups (which reference ids) survive save/load.
    // batchIds tracks ids already claimed by this load batch (old records still
    // sit in `objects` while the new ones are being built).
    if(typeof data.id==='string'&&/^[\w-]{1,60}$/.test(data.id)&&!batchIds.has(data.id)){batchIds.add(data.id);r.id=data.id;r.root.userData.studioId=data.id;}
    setTransform(r.root,data.transform);r.rotationMode=data.rotationMode==='spins'?'spins':'shortest';if(!r.character)r.keys=clone(data.keys||[]);r.draft=validateDraft(data.draft,poseState(r));
    // Restore v4.4 per-object configuration: saved material edits, light config and Bob appearance.
    if(r.character){
      const app=normalizeAppearance(data.options?.appearance);
      if(app){applyAppearance(r.character,app);r.options.appearance=app;}
    }else if(specHasContent(data.options?.material)){
      const spec=clone(data.options.material);
      if(typeof spec.texture==='string'&&spec.texture.startsWith('asset:')){
        const tex=await imageAssetTexture(spec.texture.slice(6)).catch(()=>null);
        if(!tex){delete spec.texture;toast('An image asset used by '+r.name+' could not be loaded; its other material settings were restored.');}
      }
      applySpecToRoot(r.root,spec,{textures,imageAssets});
    }
    if(r.lightRig&&data.options?.light)applyRecordLight(r,normalizeLightConfig(data.options.light,data.type));
    return r;
  }
  function fullProjectData(){return projectManager?projectManager.snapshot():projectData();}
  async function loadProject(data){
    if(!projectManager)return loadScene(data);
    if(loadingProject||projectManager.busy||filmWorkspace?.busy||recording||importBusy)throw new Error('Wait for the current scene, import or export to finish.');
    const wasDirty=projectDirty;
    // Validate every scene/reference before switching away from existing data.
    migrateProject(data);
    try{if(filmWorkspace?.active)await filmWorkspace.open('studio');await projectManager.replace(data,migrateProject);filmWorkspace?.reset();markSaved('Project loaded');}
    catch(e){if(wasDirty)markDirty();throw e;}
  }
  async function loadScene(data){
    if(loadingProject)throw new Error('A project is already loading. Please wait.');
    const checked=migrateProject(data),backup=projectData(),dirtyBefore=projectDirty;loadingProject=true;loadingRoots=new Set(ownedSceneRoots);
    try{await loadProjectUnchecked(checked);}catch(error){try{await loadProjectUnchecked(backup);}catch(rollback){console.error('Project rollback failed',rollback);throw new Error(error.message+' Recovery failed; reload your last saved JSON.');}throw error;}finally{loadingProject=false;const live=objects.map(r=>r.root);disposeSceneRoots([...loadingRoots].filter(r=>!live.includes(r)),live);ownedSceneRoots.clear();live.forEach(r=>ownedSceneRoots.add(r));loadingRoots=null;if(dirtyBefore){projectDirty=true;const el=$('#project-status');if(el){el.textContent='Unsaved changes';el.dataset.dirty='true';}}}
  }
  async function loadProjectUnchecked(data){
    data=migrateProject(data);finishInputEdit();
    if(!Array.isArray(data.world?.blocks)||data.world.blocks.length>1500000||!Array.isArray(data.objects)||data.objects.length>1000)throw new Error('Invalid or oversized scene.');
    for(const[k,type]of data.world.blocks){const xyz=String(k).split(',').map(Number);if(xyz.length!==3||xyz.some(n=>!Number.isInteger(n)||Math.abs(n)>260)||!blockDefs[resolveBlock(type)]?.available)throw new Error('Invalid or unavailable terrain data.');}
    if(!data.camera?.keys?.every(k=>Number.isFinite(k.time)&&Number.isFinite(k.fov)&&k.position?.every(Number.isFinite)&&k.target?.every(Number.isFinite)))throw new Error('Invalid camera keys.');
    for(const a of imageAssets)a.tex?.dispose();
    imageAssets.length=0;
    for(const im of Array.isArray(data.images)?data.images.slice(0,60):[]){if(typeof im?.id==='string'&&typeof im?.url==='string'&&im.url.startsWith('data:image/')&&im.url.length<12e6)imageAssets.push({id:im.id.slice(0,40),name:String(im.name||'Image').slice(0,40),url:im.url,tex:null});}
    for(const a of imageAssets)await imageAssetTexture(a.id);
    distKeys=(Array.isArray(data.camera?.distortion)?data.camera.distortion:[]).filter(k=>Number.isFinite(k?.time)&&Number.isFinite(k?.amount)).map(k=>({...clone(k),time:clamp(+k.time,0,MAX_DURATION),amount:clamp(+k.amount,0,1)}));
    const oldObjects=objects.slice(),newObjects=[];clearMulti();state.selectedKey=null;state.keySel=emptySelection();state.parts=[];for(const r of oldObjects)disposeLightsOf(r.root);batchIds.clear();
    try{for(const d of data.objects){const rec=await recordFromData(d);if(data.version===1&&d.type==='tool'){const matrix=rec.root.matrix.clone(),stand=addProp('block',new THREE.Vector3(0,.375,0).applyMatrix4(matrix),{block:'log',name:rec.name+' stand'});stand.root.rotation.copy(rec.root.rotation);stand.root.scale.copy(rec.root.scale).multiplyScalar(.75);newObjects.push(stand);rec.root.position.set(0,1.43,0).applyMatrix4(matrix);}newObjects.push(rec);}await soundtrack.loadState(data.audio||{source:'builtin',volume:.7,offset:0,loop:false});}
    catch(e){for(const r of objects.slice())if(!oldObjects.includes(r))detachRecord(r);throw e;}
    setPlaying(false);releaseNavKeys();gizmo.detach();for(const r of oldObjects){r.root.removeFromParent();objects.splice(objects.indexOf(r),1);}
    world.map=new Map(data.world.blocks.map(([key,type])=>[key,resolveBlock(type)]));world.size=data.world.size||18;world.seed=data.world.seed||42;world.placements=sanitizePlacements(data.world.placements);world.rebuild();
    Object.assign(light,clone(DEFAULT_LIGHT),clone(data.light||{}));
    // Studio settings + groups (v4): defaults keep v1–v3 projects untouched.
    const savedSettings=data.settings&&typeof data.settings==='object'?data.settings:{};
    studioSettings.material={texture:typeof savedSettings.material?.texture==='string'?savedSettings.material.texture:'',smoothness:Number.isFinite(savedSettings.material?.smoothness)?savedSettings.material.smoothness:null,shininess:Number.isFinite(savedSettings.material?.shininess)?savedSettings.material.shininess:null};
    studioSettings.sky={enabled:!!savedSettings.sky?.enabled,color:/^#[\da-fA-F]{6}$/.test(savedSettings.sky?.color||'')?savedSettings.sky.color:'#c5d6d3'};
    groups=Array.isArray(data.groups)?data.groups.filter(g=>g&&typeof g.id==='string'&&Array.isArray(g.members)).map(g=>({id:g.id,name:String(g.name||'Group').slice(0,60),members:g.members.filter(m=>typeof m==='string').slice(0,1000),expanded:false})):[];
    // Restore custom visuals: clear this session's overrides, then re-apply the project's.
    for(const id of [...customBlockTex.keys()])clearBlockTexture(id);
    const ct=data.customTextures&&typeof data.customTextures==='object'?data.customTextures:{};
    for(const[id,url]of Object.entries(ct).slice(0,40)){const rid=resolveBlock(id);if(rid&&typeof url==='string'&&url.startsWith('data:image/')&&url.length<12e6&&blockTexEligible(rid))await applyBlockTexture(rid,url);}
    if(typeof data.skybox==='string'&&data.skybox.startsWith('data:image/')&&data.skybox.length<18e6)await setSkybox(data.skybox);else await setSkybox(null);
    camTrack.keys=clone(data.camera.keys);camTrack.smooth=data.camera.smooth!==false;camTrack.rebuild();
    timeline.duration=clamp(+data.timeline?.duration||8,2,MAX_DURATION);timeline.time=clamp(+data.timeline?.time||0,0,timeline.duration);timeline.loop=!!data.timeline?.loop;timeline.cameraEnabled=data.timeline?.cameraEnabled!==false;
    timeline.fps=clamp(Math.round(+data.timeline?.fps||24),1,120);timeline.interpolation=data.timeline?.interpolation||null;
    if(data.camera.view)setCamera({position:new THREE.Vector3().fromArray(data.camera.view.position),target:new THREE.Vector3().fromArray(data.camera.view.target),fov:data.camera.view.fov,quaternion:data.camera.view.quaternion?new THREE.Quaternion().fromArray(data.camera.view.quaternion):null});
    for(const r of newObjects){r.root.visible=r.options?.visibility!==false;const a=r.options?.attach;if(a){const parent=newObjects.find(x=>x.id===a.parent),anchor=a.part&&parent?.character?.joints[a.part]||parent?.root;if(!anchor)throw new Error('Missing attachment parent.');anchor.add(r.root);}}
    syncGroupIds();purgeEmptyGroups();applyGlobalMaterialOverrides(objects,studioSettings,{textures,imageAssets});updateLight();syncSettingsUI();
    $('#preview-audio').checked=!!data.audio?.preview;$('#record-audio').checked=data.audio?.includeVideo!==false;syncAudioUI();
    history.length=0;future.length=0;viewOverride=false;setSceneName(data.sceneName);selectObject(newObjects.find(r=>r.character)||newObjects[0]||null);updatePath();refreshAll();syncFov();cameraWorkspace.restore(data.editor);switchCameraMode(data.editor?.cameraMode);Object.assign(timelineView,{pixelsPerSecond:null,autoScroll:true},data.editor?.timeline);if(data.editor?.timelineUI&&Number.isFinite(data.editor.timelineUI.height)){timelineUI.height=Math.max(0,Math.round(data.editor.timelineUI.height));timelineUI.collapsed=!!data.editor.timelineUI.collapsed;applyTimelinePanel(false);}$('#timeline-auto-scroll').checked=timelineView.autoScroll!==false;state.autoKey=!!data.editor?.autoKey;state.onion=data.editor?.onion!==false;$('#auto-key').classList.toggle('active',state.autoKey);$('#onion-skin').checked=state.onion;const chosen=newObjects[data.editor?.selection];if(chosen)selectObject(chosen,data.editor?.scope||'root',data.editor?.joint||'head');if(chosen?.character&&Array.isArray(data.editor?.parts))state.parts=data.editor.parts.filter(p=>JOINTS[p]);refreshTimeline();$('#timeline-scroll').scrollLeft=data.editor?.timeline?.scrollLeft||0;disposeSceneRoots(oldObjects.map(r=>r.root),newObjects.map(r=>r.root));for(const r of oldObjects){r.mixer?.stopAllAction();r.mixer?.uncacheRoot(r.root);}knownSkinTextures.clear();
  }
  // ── Object material, light, appearance and group controls (v4.4) ──────────
  let materialEditBefore=null;
  const firstStandardMaterial=root=>{let found=null;root?.traverse(o=>{if(found||!o.isMesh)return;for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m?.isMeshStandardMaterial){found=m;break;}});return found;};
  function materialSpecOf(r){
    const spec={...(r.options?.material||{})},m=firstStandardMaterial(r.root);
    const value=(k,fallback)=>spec[k]!==undefined?spec[k]:fallback;
    return {spec,m,
      opacity:value('opacity',m?.opacity??1),
      smooth:spec.roughness!=null?1-spec.roughness:(m?1-(m.roughness??1):0),
      shiny:value('specularIntensity',m?.specularIntensity??1),
      glowOn:spec.emissive!=null||(m?.emissive?.getHex()||0)!==0,
      glowColor:spec.emissive||'#'+(m?.emissive?.getHexString()||'000000'),
      glowPower:value('emissiveIntensity',m?.emissiveIntensity??1),
      texture:spec.texture||'',
      wireframe:!!value('wireframe',m?.wireframe)};
  }
  function liveMaterialEdit(r,next){
    const clean=normalizeMaterialSpec(next);
    delete r.options.material;
    if(Object.keys(clean).length)r.options.material=clean;
    applySpecToRoot(r.root,clean,{textures,imageAssets});markDirty();
  }
  function beginMaterialEdit(){const r=selected;if(r&&!materialEditBefore)materialEditBefore=clone(r.options?.material||null);}
  function commitMaterialEdit(r,label){
    const after=clone(r.options?.material||null),before=materialEditBefore;materialEditBefore=null;
    if(JSON.stringify(before)===JSON.stringify(after))return;
    const restore=spec=>{delete r.options.material;if(spec&&specHasContent(spec)){r.options.material=clone(spec);applySpecToRoot(r.root,spec,{textures,imageAssets});}else restoreOriginalMaterials(r.root);};
    pushHistory(label,()=>restore(before),()=>restore(after));
    applyGlobalMaterialOverrides(objects,studioSettings,{textures,imageAssets});
    refreshInspector();
  }
  function syncMaterialControls(){
    const r=selected,section=$('#material-controls');if(!section)return;
    section.hidden=!r||state.multi.length>1;
    if(!r)return;
    const s=materialSpecOf(r);
    $('#mat-opacity').value=s.opacity;$('#mat-opacity-value').textContent=Math.round(s.opacity*100)+'%';
    $('#mat-glow').checked=s.glowOn;$('#mat-glow-controls').hidden=!s.glowOn;
    $('#mat-glow-color').value=/^#[\da-f]{6}$/.test(s.glowColor)?s.glowColor:'#ffffff';
    $('#mat-glow-power').value=s.glowPower;$('#mat-glow-power-value').textContent=(+s.glowPower).toFixed(1);
    $('#mat-smoothness').value=s.smooth;$('#mat-smoothness-value').textContent=Math.round(s.smooth*100)+'%';
    $('#mat-shininess').value=s.shiny;$('#mat-shininess-value').textContent=Math.round(s.shiny*100)+'%';
    $('#mat-texture').value=s.texture;$('#mat-texture').disabled=!!r.character;
    $('#mat-wireframe').checked=s.wireframe;
    $('#mat-note').textContent=r.character?'Bob keeps his skin texture — tint and armor live in Appearance. Meshes and props accept catalog texture names or image assets ("asset:id").':'Texture accepts a catalog texture name or an image asset ("asset:id"). Clear it to return to the original.';
  }
  function syncObjectLightUI(){
    const r=selected,section=$('#light-controls');if(!section)return;
    const has=!!r&&(!!r.lightRig||!!r.options?.light);
    section.hidden=!has;
    if(!has)return;
    const c=r.options.light||{};
    $('#light-enabled').checked=!!c.enabled;
    $('#light-color').value=/^#[\da-f]{6}$/.test(c.color||'')?c.color:'#ffbd64';
    $('#light-intensity').value=c.intensity??8;$('#light-intensity-value').textContent=Math.round((c.intensity??8)*10)/10;
    $('#light-range').value=c.range??9;$('#light-range-value').textContent=Math.round(c.range??9);
    $('#light-flicker').value=c.flicker??0;$('#light-flicker-value').textContent=Math.round((c.flicker??0)*100)+'%';
    $('#light-spot-controls').hidden=c.kind!=='spot';
    $('#light-angle').value=c.angle??38;$('#light-angle-value').textContent=Math.round(c.angle??38)+'°';
    $('#light-soft').value=c.soft??.35;$('#light-soft-value').textContent=Math.round((c.soft??.35)*100)+'%';
    $('#light-note').textContent=!r.lightRig?(r.type==='particles'?'Dynamic particle lights are capped at '+MAX_EMITTER_LIGHTS+' — this emitter stays unlit so the scene stays fast.':''):'Light guides hide themselves in playback and exported video.';
  }
  function syncGroupUI(){
    const multi=state.multi.length>1,r=selected,g=groupOf(r);
    const show=multi||!!g;
    $('#group-actions').hidden=!show;
    if(!show)return;
    $('#group-create').hidden=!multi;
    $('#group-ungroup').hidden=!g&&!state.multi.some(x=>x.groupId);
    $('#group-rename').hidden=!g;$('#group-select-members').hidden=!g;
    $('#group-note').textContent=multi?(state.multi.length+' objects selected · Group makes this a persistent named group in the Outliner; every member keeps its identity, materials and animation.'):('Grouped · the group transforms as one unit and every member keeps its own animation track. Ungroup separates them again.');
  }
  function lightEdit(r,cfg,label){
    if(!r?.lightRig)return;
    const before=clone(r.options.light);
    applyRecordLight(r,cfg);
    pushHistory(label,()=>applyRecordLight(r,before),()=>applyRecordLight(r,cfg));
    refreshInspector();markDirty();
  }
  for(const[id,key,fmt]of [['light-color','color',null],['light-intensity','intensity',v=>Math.round(v*10)/10],['light-range','range',v=>Math.round(v)],['light-flicker','flicker',v=>Math.round(v*100)+'%'],['light-angle','angle',v=>Math.round(v)+'°'],['light-soft','soft',v=>Math.round(v*100)+'%']]){
    const el=$('#'+id);if(!el)continue;
    // Color stays a string; every other field is numeric.
    const read=()=>key==='color'?el.value.trim():+el.value;
    el.addEventListener('input',()=>{const r=selected;if(!r?.lightRig)return;const c={...r.options.light,[key]:read()};applyRecordLight(r,c);fmt&&($('#'+id+'-value').textContent=fmt(+el.value));});
    el.addEventListener('change',()=>{const r=selected;if(!r?.lightRig)return;lightEdit(r,{...r.options.light,[key]:read()},'light setting');});
  }
  $('#light-enabled').onchange=e=>{const r=selected;if(!r?.lightRig)return;lightEdit(r,{...r.options.light,enabled:e.target.checked},'light toggle');};
  // Material sliders: live preview while dragging, one undo entry per gesture.
  for(const[id,build]of [['mat-opacity',v=>({opacity:v})],['mat-glow-power',v=>({emissiveIntensity:v})],['mat-smoothness',v=>({roughness:1-clamp(v,0,1)})],['mat-shininess',v=>({specularIntensity:v})]]){
    const el=$('#'+id);if(!el)continue;
    el.addEventListener('pointerdown',beginMaterialEdit);el.addEventListener('focus',beginMaterialEdit);
    el.addEventListener('input',()=>{const r=selected;if(!r)return;
      const s=materialSpecOf(r);const next={...s.spec,...build(+el.value)};
      if(id==='mat-opacity')$('#mat-opacity-value').textContent=Math.round(+el.value*100)+'%';
      if(id==='mat-glow-power')$('#mat-glow-power-value').textContent=(+el.value).toFixed(1);
      if(id==='mat-smoothness')$('#mat-smoothness-value').textContent=Math.round(+el.value*100)+'%';
      if(id==='mat-shininess')$('#mat-shininess-value').textContent=Math.round(+el.value*100)+'%';
      liveMaterialEdit(r,next);});
    el.addEventListener('change',()=>{const r=selected;if(!r)return;commitMaterialEdit(r,id==='mat-smoothness'?'set smoothness':id==='mat-shininess'?'set shininess':id==='mat-opacity'?'set opacity':'glow strength');});
  }
  $('#mat-glow-color').addEventListener('input',()=>{const r=selected;if(!r)return;beginMaterialEdit();const s=materialSpecOf(r);liveMaterialEdit(r,{...s.spec,emissive:$('#mat-glow-color').value,emissiveIntensity:s.glowPower||1});});
  $('#mat-glow-color').addEventListener('change',()=>{const r=selected;if(!r)return;commitMaterialEdit(r,'glow color');});
  $('#mat-glow').onchange=e=>{const r=selected;if(!r)return;beginMaterialEdit();const s=materialSpecOf(r);
    if(e.target.checked)liveMaterialEdit(r,{...s.spec,emissive:s.glowOn?s.glowColor:'#ffffff',emissiveIntensity:s.glowPower||1});
    else{const spec={...s.spec};delete spec.emissive;delete spec.emissiveIntensity;liveMaterialEdit(r,spec);}
    commitMaterialEdit(r,e.target.checked?'enable glow':'disable glow');};
  $('#mat-texture').addEventListener('change',e=>{const r=selected;if(!r)return;beginMaterialEdit();const s=materialSpecOf(r);const v=e.target.value.trim();const spec={...s.spec};if(v)spec.texture=v;else delete spec.texture;liveMaterialEdit(r,spec);commitMaterialEdit(r,v?'set texture':'reset texture');
    if(v&&resolveSpecTexture({texture:v},textures,imageAssets).texture===null)toast('Texture "'+v+'" was not found — the object keeps its previous texture.');});
  $('#mat-wireframe').onchange=e=>{const r=selected;if(!r)return;beginMaterialEdit();const s=materialSpecOf(r);liveMaterialEdit(r,{...s.spec,wireframe:e.target.checked});commitMaterialEdit(r,'wireframe');};
  $('#material-reset').onclick=()=>{const r=selected;if(!r)return;
    const before=clone(r.options?.material||null),had=!!before;
    delete r.options.material;restoreOriginalMaterials(r.root);
    pushHistory('reset material',()=>{if(had){r.options.material=before;applySpecToRoot(r.root,before,{textures,imageAssets});}},{});
    applyGlobalMaterialOverrides(objects,studioSettings,{textures,imageAssets});refreshInspector();toast('Material reset to its original appearance.');};
  { // texture suggestions for per-object material editing
    const dl=$('#mat-texture-list');
    for(const n of Object.keys(textures).slice(0,1200)){const o=document.createElement('option');o.value=n;dl.append(o);}
    for(const a of imageAssets){const o=document.createElement('option');o.value='asset:'+a.id;o.textContent=a.name+' (image asset)';dl.append(o);}
  }
  $('#edit-mesh').onclick=()=>{
    const r=selected;if(r?.type!=='mesh')return;
    const parts=extractMeshParts(r.root);
    if(!parts.length){toast('This mesh uses geometry the workshop cannot round-trip (custom faces). Rebuild it or import its parts as primitives.');return;}
    // Opened from a saved asset: the workshop offers "Update asset" (overwrite)
    // and "Save as asset" (keep both) — the choice is the user's.
    openMeshEditor({parts,name:r.options?.meshAssetName||r.name,assetId:r.options?.meshAsset||null});
    toast('Editing the saved mesh — Update asset overwrites it, Save as asset keeps both versions.');
  };
  $('#group-create').onclick=createGroupFromSelection;
  $('#group-ungroup').onclick=ungroupSelection;
  $('#group-rename').onclick=()=>{const g=groupOf(selected);if(g){const n=prompt('Rename group:',g.name);if(n)renameGroup(g,n);}};
  $('#group-select-members').onclick=()=>{const g=groupOf(selected);if(g)selectGroupMembers(g);};
  $('#multi-clear').onclick=()=>{clearMulti();toast('Selection cleared.');};
  // Character appearance: tint select + customize dialog entry point
  {
    const sel=$('#bob-tint');sel.replaceChildren();
    for(const[id,t]of Object.entries(SKIN_TINTS)){const o=document.createElement('option');o.value=id;o.textContent=t.label;sel.append(o);}
    sel.onchange=()=>{
      const r=selected;if(!r?.character)return;
      const before=clone(r.options.appearance||null);
      const app=sel.value==='default'?undefined:{tint:sel.value};
      if(app){r.options.appearance=app;applyAppearance(r.character,app);}else{delete r.options.appearance;applyAppearance(r.character,null);}
      const after=clone(r.options.appearance||null);
      const restore=appearance=>{if(appearance){r.options.appearance=clone(appearance);applyAppearance(r.character,appearance);}else{delete r.options.appearance;applyAppearance(r.character,null);}};
      pushHistory('skin tint',()=>restore(before),()=>restore(after));
      refreshInspector();markDirty();
    };
  }

  // ── Studio settings dialog (modular) ─────────────────────────────────────
  function commitSettings(before,label){
    const after=clone(studioSettings);
    const applySet=s=>{Object.assign(studioSettings.material,clone(s.material));Object.assign(studioSettings.sky,clone(s.sky));
      applyGlobalMaterialOverrides(objects,studioSettings,{textures,imageAssets});updateLight();syncSettingsUI();};
    pushHistory(label,()=>applySet(before),()=>applySet(after));
    applySet(after);markDirty();
  }
  function syncSettingsUI(){
    const m=studioSettings.material,sky=studioSettings.sky;
    const on=$('#settings-texture-on');if(!on)return;
    on.checked=!!m.texture;$('#settings-texture').disabled=!m.texture;$('#settings-texture').value=m.texture||'';
    $('#settings-smoothness-on').checked=m.smoothness!=null;$('#settings-smoothness').disabled=m.smoothness==null;
    $('#settings-smoothness').value=m.smoothness??.5;$('#settings-smoothness-value').textContent=Math.round((m.smoothness??.5)*100)+'%';
    $('#settings-shininess-on').checked=m.shininess!=null;$('#settings-shininess').disabled=m.shininess==null;
    $('#settings-shininess').value=m.shininess??1;$('#settings-shininess-value').textContent=Math.round((m.shininess??1)*100)+'%';
    $('#settings-sky-enabled').checked=sky.enabled;$('#settings-sky-color').disabled=!sky.enabled;$('#settings-sky-color').value=sky.color;$('#settings-sky-reset').disabled=!sky.enabled;
    const sum=globalOverrideSummary(objects,studioSettings);
    const active=m.texture||m.smoothness!=null||m.shininess!=null;
    $('#settings-material-note').textContent=active?('Overrides active for '+sum.eligible+' eligible object'+(sum.eligible===1?'':'s')+'. '+sum.excluded+' keep their own look'+(sum.excludedTypes.length?' ('+sum.excludedTypes.join(', ')+')':'')+' — disabling an override restores every original.'):'No overrides active — every object uses its own material settings.';
  }
  $('#open-settings').onclick=()=>{setPlaying(false);syncSettingsUI();$('#settings-dialog').showModal();};
  $('#settings-texture-on').onchange=e=>{const before=clone(studioSettings);
    studioSettings.material.texture=e.target.checked?($('#settings-texture').value.trim()||'grass'):'';
    commitSettings(before,'global texture override');};
  $('#settings-texture').addEventListener('change',e=>{if(!studioSettings.material.texture)return;const before=clone(studioSettings);
    studioSettings.material.texture=e.target.value.trim()||'grass';commitSettings(before,'global texture override');});
  $('#settings-smoothness-on').onchange=e=>{const before=clone(studioSettings);
    studioSettings.material.smoothness=e.target.checked?(+$('#settings-smoothness').value||.5):null;commitSettings(before,'global smoothness override');};
  $('#settings-smoothness').addEventListener('input',e=>{$('#settings-smoothness-value').textContent=Math.round(e.target.value*100)+'%';if(studioSettings.material.smoothness!=null){studioSettings.material.smoothness=+e.target.value;applyGlobalMaterialOverrides(objects,studioSettings,{textures,imageAssets});}});
  $('#settings-smoothness').addEventListener('change',()=>{if(studioSettings.material.smoothness!=null)commitSettings(clone(studioSettings),'global smoothness override');});
  $('#settings-shininess-on').onchange=e=>{const before=clone(studioSettings);
    studioSettings.material.shininess=e.target.checked?(+$('#settings-shininess').value||1):null;commitSettings(before,'global shininess override');};
  $('#settings-shininess').addEventListener('input',e=>{$('#settings-shininess-value').textContent=Math.round(e.target.value*100)+'%';if(studioSettings.material.shininess!=null){studioSettings.material.shininess=+e.target.value;applyGlobalMaterialOverrides(objects,studioSettings,{textures,imageAssets});}});
  $('#settings-shininess').addEventListener('change',()=>{if(studioSettings.material.shininess!=null)commitSettings(clone(studioSettings),'global shininess override');});
  $('#settings-material-reset').onclick=()=>{const before=clone(studioSettings);
    studioSettings.material={texture:'',smoothness:null,shininess:null};commitSettings(before,'reset global material overrides');toast('Global material overrides cleared — original materials restored.');};
  $('#settings-sky-enabled').onchange=e=>{const before=clone(studioSettings);
    studioSettings.sky.enabled=e.target.checked;commitSettings(before,'custom sky color');
    toast(e.target.checked?'Custom sky color enabled — it also drives fog and water reflections.':'Custom sky disabled — the Light tab sky color is back.');};
  $('#settings-sky-color').addEventListener('input',e=>{if(!studioSettings.sky.enabled)return;studioSettings.sky.color=e.target.value;updateLight();});
  $('#settings-sky-color').addEventListener('change',()=>{if(studioSettings.sky.enabled)commitSettings(clone(studioSettings),'sky color');});
  $('#settings-sky-reset').onclick=()=>{const before=clone(studioSettings);
    studioSettings.sky={enabled:false,color:'#c5d6d3'};commitSettings(before,'reset sky');toast('Sky reset to the original default.');};
  { // texture suggestions for the global override
    const dl=$('#settings-texture-list');
    for(const n of Object.keys(textures).slice(0,1200)){const o=document.createElement('option');o.value=n;dl.append(o);}
  }

  // ── Bob customization dialog ─────────────────────────────────────────────
  let bobDialogMode='add',bobPendingSkin=null;
  function bobArmorFromDialog(){const out={};for(const s of ARMOR_SLOTS){const v=$('#bob-armor-'+s)?.value;out[s]=v||null;}return out;}
  function bobDialogAppearance(){const tint=$('#bob-tints button.active')?.dataset.tint;const app={};if(tint&&tint!=='default')app.tint=tint;
    const armor=bobArmorFromDialog();if(ARMOR_SLOTS.some(s=>armor[s]))app.armor=armor;return app;}
  function openBobDialog(mode){
    bobDialogMode=mode;bobPendingSkin=null;
    $('#bob-dialog-title').textContent=mode==='add'?'Customize a new Bob.':'Customize '+(selected?.name||'Bob')+'.';
    $('#bob-apply').hidden=mode!=='add';$('#bob-default').hidden=mode!=='add';$('#bob-apply-selection').hidden=mode==='add';
    const host=$('#bob-tints');host.replaceChildren();
    for(const[id,t]of Object.entries(SKIN_TINTS)){
      const b=document.createElement('button');b.dataset.tint=id;
      b.innerHTML=`<i style="background:#${t.color.toString(16).padStart(6,'0')}"></i>${t.label}`;
      b.classList.toggle('active',id==='default');
      b.onclick=()=>{$$('#bob-tints button').forEach(x=>x.classList.toggle('active',x===b));updateBobSummary();};
      host.append(b);
    }
    for(const s of ARMOR_SLOTS){const sel=$('#bob-armor-'+s);sel.replaceChildren();
      const none=document.createElement('option');none.value='';none.textContent='None';sel.append(none);
      for(const[id,set]of Object.entries(ARMOR_SETS)){const o=document.createElement('option');o.value=id;o.textContent=set.label;sel.append(o);}
      sel.onchange=updateBobSummary;
    }
    $('#bob-skin-clear').hidden=true;
    updateBobSummary();
    $('#bob-dialog').showModal();
  }
  function updateBobSummary(){
    const app=bobDialogAppearance();
    const parts=[];
    const tint=$('#bob-tints button.active')?.dataset.tint;
    if(tint&&tint!=='default')parts.push(SKIN_TINTS[tint].label+' tint');
    const armor=bobArmorFromDialog(),worn=ARMOR_SLOTS.filter(s=>armor[s]);
    if(worn.length)parts.push(worn.map(s=>ARMOR_SETS[armor[s]].label+' '+s).join(', '));
    if(bobPendingSkin)parts.push('custom skin PNG');
    $('#bob-summary').textContent=parts.length?'This Bob will wear: '+parts.join(' · ')+'.':'No changes — Bob keeps his exact default look.';
  }
  $('#bob-skin-btn').onclick=()=>$('#bob-skin-file').click();
  $('#bob-skin-file').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{
      if(file.size>4e6)throw new Error('Use a PNG under 4 MB.');
      const data=await readDataURL(file);
      const img=await new THREE.TextureLoader().loadAsync(data);
      if(img.image.width!==64||img.image.height!==64)throw new Error('Use a standard 64 × 64 character skin PNG.');
      bobPendingSkin=data;$('#bob-skin-clear').hidden=false;updateBobSummary();
    }catch(err){toast(err.message);}
  };
  $('#bob-skin-clear').onclick=()=>{bobPendingSkin=null;$('#bob-skin-clear').hidden=true;updateBobSummary();};
  $('#bob-apply').onclick=()=>{
    const n=objects.filter(o=>o.character).length+1;
    const appearance=bobDialogAppearance(),skin=bobPendingSkin;
    const r=addBob(spawnPosition(),'Bob '+String(n).padStart(2,'0'),{appearance,skin});
    added(r);$('#bob-dialog').close();touchClosePanels();showInspector('object');
    toast(r.name+' added'+((appearance.tint||Object.keys(appearance.armor||{}).length||skin)?' with a customized appearance':' with the default look')+'.');
  };
  $('#bob-default').onclick=()=>{
    const n=objects.filter(o=>o.character).length+1;
    const r=addBob(spawnPosition(),'Bob '+String(n).padStart(2,'0'),null);
    added(r);$('#bob-dialog').close();touchClosePanels();showInspector('object');
  };
  $('#bob-apply-selection').onclick=()=>{
    const r=selected;if(!r?.character){toast('Select a Bob first.');return;}
    const appearance=bobDialogAppearance(),skin=bobPendingSkin;
    const norm=normalizeAppearance({...appearance,skin:skin||undefined});
    const before={app:clone(r.options.appearance||null),skin:r.character.skinData||null,map:r.character.material.map};
    if(norm){r.options.appearance=norm;applyAppearance(r.character,norm);}
    else{delete r.options.appearance;applyAppearance(r.character,null);}
    const done=async()=>{
      if(skin){const tex=pixelTexture(await new THREE.TextureLoader().loadAsync(skin));r.character.material.map=tex;r.character.skinData=skin;r.character.material.needsUpdate=true;}
      const after={app:clone(r.options.appearance||null),skin:r.character.skinData||null};
      pushHistory('customize '+(r.name||'Bob'),
        ()=>{const b=before;if(b.app){r.options.appearance=b.app;applyAppearance(r.character,b.app);}else{delete r.options.appearance;applyAppearance(r.character,null);}wearArmor(r.character,b.skin?r.character.armor:null);r.character.material.map=b.map;r.character.skinData=b.skin;r.character.material.needsUpdate=true;refreshInspector();},
        ()=>{const a=after;if(a.app){r.options.appearance=a.app;applyAppearance(r.character,a.app);}else{delete r.options.appearance;applyAppearance(r.character,null);}r.character.material.map=null;r.character.skinData=a.skin;r.character.material.needsUpdate=true;refreshInspector();});
      refreshInspector();markDirty();
    };
    Promise.resolve(done()).catch(err=>toast(err.message));
    $('#bob-dialog').close();
    toast((r.name||'Bob')+' updated. Every Bob keeps its own appearance.');
  };
  $('#customize-bob').onclick=()=>{if(selected?.character)openBobDialog('edit');};

  // ── Mobs documentation dialog ────────────────────────────────────────────
  function mobGlyph(){return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" rx="8" fill="#202a2d"/><text x="24" y="31" font-size="20" text-anchor="middle">📄</text></svg>');}
  function lightIcon(kind){const c=kind==='spot'?'🔦':'💡';return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" rx="8" fill="#2c3a33"/><text x="24" y="33" font-size="24" text-anchor="middle">'+c+'</text></svg>');}
  function showMobDetail(m){
    $('#mob-detail-name').textContent=m.name;
    $('#mob-detail-status').textContent='Status: no animatable rig available in any legitimate public source.';
    $('#mob-detail-variations').textContent='Official variations: '+m.variations.join(', ')+'.';
    $('#mob-detail-reason').textContent=m.reason;
    $('#mob-dialog').showModal();
  }

  // ── Custom Mesh Editor (isolated workshop) ───────────────────────────────
  let meshEditor=null;
  let meshAssetsCache=[];
  function loadMeshAssetsCache(force=false){
    if(!force&&Date.now()-loadMeshAssetsCache.at<2000)return Promise.resolve();
    loadMeshAssetsCache.at=Date.now();
    return listMeshAssets().then(list=>{meshAssetsCache=list;}).catch(()=>{meshAssetsCache=[];});
  }
  function refreshMeshAssetsCache(){loadMeshAssetsCache(true).then(()=>{if(state.category==='meshes')refreshLibrary();});}
  function openMeshEditor({parts=null,name='Custom mesh',assetId=null}={}){
    if(recording){toast('Stop the video export before opening the workshop.');return;}
    setPlaying(false);touchClosePanels();
    $('#mesh-editor-dialog').showModal();
    meshEditor=createMeshEditor({host:$('#mesh-editor-host'),textures,imageAssets,assetId,initialName:name,initialParts:parts,
      onFinished(result){meshEditor?.dispose();meshEditor=null;$('#mesh-editor-dialog').close();finishMeshFromEditor(result);},
      onCancelled(){meshEditor?.dispose();meshEditor=null;$('#mesh-editor-dialog').close();}});
  }
  function finishMeshFromEditor({name,parts,assetId}){
    try{
      const root=buildMeshParts(parts);root.name=name;
      const r=register(root,'mesh',name,{options:{parts:clone(parts),...(assetId?{meshAsset:assetId,meshAssetName:name}:{})}});
      r.root.position.copy(spawnPosition());
      added(r);showInspector('object');
      loadMeshAssetsCache(true);
      toast('"'+name+'" joined the scene as one selectable object ('+parts.length+' part'+(parts.length===1?'':'s')+').');
    }catch(err){toast('Could not add the mesh: '+err.message);}
  }
  function addMeshAssetToScene(asset){
    if(!asset?.parts?.length){toast('That mesh asset is empty.');return;}
    try{
      const root=buildMeshParts(structuredClone(asset.parts));root.name=asset.name;
      const r=register(root,'mesh',asset.name,{options:{parts:clone(asset.parts),meshAsset:asset.id,meshAssetName:asset.name}});
      r.root.position.copy(spawnPosition());
      added(r);touchClosePanels();showInspector('object');
      toast('Placed saved mesh "'+asset.name+'" as one object.');
    }catch(err){toast('Could not build "'+asset.name+'": '+err.message);}
  }
  $('#open-mesh-editor').onclick=()=>openMeshEditor();
  $('#new-custom-mesh').onclick=()=>openMeshEditor();
  $('#mesh-editor-dialog').addEventListener('close',()=>{meshEditor?.dispose();meshEditor=null;});

  $('#save-project').onclick=()=>{try{if(loadingProject||importBusy)throw new Error('Wait for the project or model to finish loading before saving.');applyPendingEdits();const data=fullProjectData();migrateProject(data);const file=new Blob([JSON.stringify(data)],{type:'application/json'});if(file.size>MAX_PROJECT_BYTES)throw new Error('Project exceeds the 180 MB portable-file limit. Remove unused media or use smaller assets before downloading.');download(file,safeName(projectManager?.project.name||sceneName)+'.bloxd.json');markSaved('Project downloaded');toast('Project downloaded. Keep the JSON file to continue later.');}catch(e){toast('Could not save: '+e.message);}};
  $('#open-project').onclick=()=>$('#project-file').click();$('#project-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(projectDirty&&!confirm('Discard unsaved changes and load this project?'))return;if(file.size>MAX_PROJECT_BYTES)throw new Error('Project is too large (180 MB portable-file limit).');await loadProject(JSON.parse(await file.text()));}catch(err){toast('Could not open project: '+err.message);}finally{e.target.value='';}};

  $('#save-project-as').onclick=()=>{const name=prompt('Name the downloaded project copy:',(projectManager?.project.name||sceneName)+' copy');if(!name?.trim())return;if(projectManager)projectManager.project.name=name.trim().slice(0,100);else setSceneName(name.trim());$('#save-project').click();};
  async function saveRecovery(){
    if(loadingProject||projectManager?.busy||filmWorkspace?.busy||recoveryBusy||importBusy||gizmo.dragging||recording||timeline.playing||!projectDirty||recoveredRevision===projectRevision)return false;
    recoveryBusy=true;const revision=projectRevision;
    try{const data=fullProjectData();await recoveryStore('write',data);recoveredRevision=revision;$('#restore-recovery').disabled=false;$('#recovery-status').textContent='Recovery saved '+new Date().toLocaleTimeString()+' · JSON download is your portable save';return true;}
    catch(e){$('#recovery-status').textContent='Autosave failed: '+e.message+' · Download a project JSON.';return false;}finally{recoveryBusy=false;}
  }
  setInterval(saveRecovery,15000);
  recoveryStore('read').then(r=>{if(r){$('#restore-recovery').disabled=false;$('#recovery-status').textContent='Recovery available · '+new Date(r.savedAt).toLocaleString();}}).catch(()=>{$('#recovery-status').textContent='Browser recovery unavailable · use Save project';});
  $('#restore-recovery').onclick=async()=>{try{if(projectDirty&&!confirm('Discard unsaved changes and restore the autosave?'))return;const r=await recoveryStore('read');if(!r)throw new Error('No autosave is available in this browser.');await loadProject(r.project);markDirty();toast('Autosave restored. Save a JSON copy to keep it.');}catch(e){toast('Could not restore autosave: '+e.message);}};
  addEventListener('beforeunload',e=>{if(projectDirty){e.preventDefault();e.returnValue='';}});
  // Conservative dirty tracking also covers controls that do not produce undo entries.
  document.addEventListener('input',e=>{if(!e.target.closest('#filmmaking')&&!e.target.matches('#project-file,#asset-search')&&!e.target.closest('#shortcuts-dialog,#code-dialog,#prompt-dialog,#bbmodel-dialog'))markDirty();});
  document.addEventListener('change',e=>{if(!e.target.closest('#filmmaking')&&!e.target.matches('#project-file')&&!e.target.closest('#shortcuts-dialog,#bbmodel-dialog'))markDirty();});
  canvas.addEventListener('pointerup',()=>{if(orbitDragging)markDirty();});
  orbit.addEventListener('end',markDirty);cameraWorkspace.orbit.addEventListener('end',markDirty);

  function syncAudioUI(){
    const a=soundtrack.state;$('#audio-source').value=a.source;$('#audio-source option[value=import]').disabled=!soundtrack.decoded;
    $('#sound-volume').value=a.volume;$('#sound-volume-value').textContent=Math.round(a.volume*100)+'%';$('#audio-offset').value=a.offset;$('#audio-loop').checked=a.loop;
    $('#audio-file-name').textContent=a.name||'MP3, WAV or OGG · up to 15 MB';$('#import-audio-options').hidden=a.source!=='import';$('#audio-duration').textContent=timeline.duration.toFixed(1)+' s clip';
  }
  function audioChanged(){soundtrack.stopPreview();soundtrack.invalidate();syncAudioUI();if(timeline.playing&&$('#preview-audio').checked)soundtrack.preview(timeline.time,timeline.duration).catch(e=>toast(e.message));}
  $('#audio-source').onchange=e=>{soundtrack.state.source=e.target.value;audioChanged();};
  $('#sound-volume').oninput=e=>{soundtrack.state.volume=+e.target.value;audioChanged();};
  $('#audio-offset').onchange=e=>{soundtrack.state.offset=clamp(+e.target.value||0,0,MAX_DURATION);audioChanged();};
  $('#audio-loop').onchange=e=>{soundtrack.state.loop=e.target.checked;audioChanged();};
  $('#preview-audio').onchange=e=>{if(!e.target.checked)soundtrack.stopPreview();else if(timeline.playing)soundtrack.preview(timeline.time,timeline.duration).catch(e=>toast(e.message));};
  $('#load-audio').onclick=()=>$('#audio-file').click();
  $('#audio-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const duration=await soundtrack.loadFile(file);syncAudioUI();toast('Audio imported: '+duration.toFixed(1)+' seconds. Stored locally in your project.');}catch(err){toast('Could not decode audio: '+err.message);}e.target.value='';};
  $('#preview-sound').onclick=()=>soundtrack.preview(0,timeline.duration).catch(e=>toast(e.message));$('#stop-sound').onclick=()=>soundtrack.stopPreview();
  $('#export-mp3').onclick=async()=>{
    const button=$('#export-mp3');if(button.disabled)return;button.disabled=true;setPlaying(false);
    try{const duration=timeline.duration,blob=await soundtrack.mp3(duration,p=>{$('#record-state').textContent='Encoding real MP3 audio… '+Math.round(p*100)+'%';});download(blob,'Maple-clearing-soundtrack.mp3');$('#record-state').textContent='MP3 saved: '+duration.toFixed(1)+' seconds of audio. Use Record video for the moving picture.';toast('MP3 soundtrack downloaded — audio only.');}
    catch(e){toast('Could not export MP3: '+e.message);$('#record-state').textContent=e.message;}finally{button.disabled=false;}
  };

  function cleanRender(){
    const visible=helpers.visible,markerStates=objects.filter(r=>r.character).map(r=>[r.character.markers,r.character.markers.visible]);
    helpers.visible=false;markerStates.forEach(([m])=>m.visible=false);setLightVisualsHidden(true);renderer.render(scene,camera);helpers.visible=visible;markerStates.forEach(([m,v])=>m.visible=v);setLightVisualsHidden(false);
  }
  const thumbnailEditor=initThumbnailEditor({canvas:$('#thumb-canvas'),dialog:$('#thumbnail-editor')});
  function captureStill(){
    try{cleanRender();const capture=canvas.toDataURL('image/png');$('#export-dialog').close();thumbnailEditor.open(capture).catch(e=>toast('Could not open captured frame: '+e.message));}catch(e){toast('Capture failed: '+e.message);}
  }
  let videoResult=null;
  const videoClips=[];let clipSeq=0;let clipPreviewGuard=null;
  function videoBusy(busy){
    for(const id of ['rec','shot','export-mp3','export-bbmodel','video-format','video-size','video-fps','record-audio','audio-source','load-audio','sound-volume','audio-offset','audio-loop','preview-sound','import-clips','assemble-video','clip-fit','assemble-audio']){const el=$('#'+id);if(el)el.disabled=busy;}
    $('#video-progress').hidden=!busy;$('#record-overlay').hidden=true;
  }
  function videoProgress(info){
    const total=info.total||0,fraction=total?info.frame/total:info.time/info.duration;
    $('#video-progress-bar').value=info.phase==='finalize'?1:fraction;
    $('#video-progress-label').textContent=info.phase==='finalize'?'Finishing the video file…':info.method==='frames'?'Rendering frame '+info.frame+' / '+total+' · '+Math.round(fraction*100)+'%':'Capturing '+info.time.toFixed(1)+' / '+info.duration.toFixed(1)+' s';
  }
  function stopRecording(){if(recording){recording.controller.abort();$('#video-progress-label').textContent='Cancelling and restoring the editor…';}}
  function retainVideo(result){
    const preview=$('#video-preview');preview.pause();preview.removeAttribute('src');preview.load();
    if(videoResult?.url)URL.revokeObjectURL(videoResult.url);
    const filename=safeName(sceneName)+'-animation.'+result.format,url=URL.createObjectURL(result.blob);videoResult={...result,filename,url};
    preview.poster=result.poster||'';preview.src=url;$('#video-ready').hidden=false;
    const link=$('#video-download');link.href=url;link.download=filename;$('#video-download-label').textContent='Download '+result.format.toUpperCase();
    $('#video-filename').textContent=filename;$('#video-info').textContent=result.width+' × '+result.height+' · '+result.fps+(result.method==='frames'?' fps · ':' fps target · ')+result.duration.toFixed(2)+' s · '+(result.blob.size/1048576).toFixed(2)+' MB';
    $('#video-download-note').textContent=(result.hasAudio?'Sound included. ':'Silent video. ')+(result.method==='frames'?'Frame-by-frame export. ':'Real-time compatibility capture. ')+'Click Download; you can download again without rendering again.';
    $('#record-state').textContent='Video ready. Click the Download button above to save it. No automatic download was attempted.';toast('Video ready — click Download to save it.');
  }
  $('#video-download').addEventListener('click',()=>{$('#video-download-note').textContent='Download requested. If nothing appears, your preview/browser may block downloads: use the live app in its own tab or open the downloaded editor in Chrome / Edge. The clip stays available here.';});
  $('#video-preview').addEventListener('error',()=>{if(videoResult)$('#video-download-note').textContent='This browser/preview could not play the file. Try Download, or render WebM / open the editor in a full browser. The finished clip is still retained.';});
  // ── Video clip montage: import MP4/WebM/MOV files, trim each one (the cut),
  //    reorder them, and render the kept pieces back-to-back into a single new
  //    video. Clips live for this tab session only (object URLs — they never
  //    bloat a saved project) and reuse the existing render/progress/download
  //    machinery. Assembly needs the frame-accurate encoder because every
  //    output frame is sourced by seeking a <video> element. ──
  function clipElement(clip){
    if(!clip.el){
      const el=document.createElement('video');
      el.muted=true;el.playsInline=true;el.preload='auto';el.src=clip.url;
      clip.el=el;
    }
    const el=clip.el;
    return new Promise((resolve,reject)=>{
      const fail=()=>reject(new Error(clip.name+': this browser cannot decode that video file'));
      const ready=()=>{
        if(Number.isFinite(el.duration)&&el.duration>0){
          if(!Number.isFinite(clip.duration)||clip.duration<=0){
            clip.duration=el.duration;clip.width=el.videoWidth;clip.height=el.videoHeight;
          }
          const t=sanitizeTrim(clip);clip.inPoint=t.inPoint;clip.outPoint=t.outPoint;
          resolve(el);return;
        }
        // Some WebM/MOV streams report duration=Infinity until a probe seek.
        const probe=()=>{
          el.removeEventListener('timeupdate',probe);
          if(Number.isFinite(el.duration)&&el.duration>0){clip.duration=el.duration;el.currentTime=0;resolve(el);}
          else fail();
        };
        el.addEventListener('timeupdate',probe);
        setTimeout(()=>{el.removeEventListener('timeupdate',probe);fail();},10000);
        try{el.currentTime=1e7;}catch(e){fail();}
      };
      if(el.readyState>=1){ready();return;}
      el.addEventListener('loadedmetadata',ready,{once:true});
      el.addEventListener('error',fail,{once:true});
      setTimeout(()=>{
        if(el.readyState<1){el.removeEventListener('loadedmetadata',ready);el.removeEventListener('error',fail);fail();}
      },20000);
    });
  }
  async function importClips(files){
    let added=0;
    for(const file of [...files]){
      if(videoClips.length>=24){toast('24 clips is plenty — remove one before importing more.');break;}
      if(!/^video\//i.test(file.type||'')&&!/\.(mp4|webm|mov|m4v|mkv|avi)$/i.test(file.name)){toast(file.name+': pick a video file (MP4, WebM, MOV…).');continue;}
      if(file.size>400*1024*1024){toast(file.name+': video clips must stay under 400 MB.');continue;}
      const clip={id:'clip'+(++clipSeq),name:(file.name.replace(/\.[^.]+$/,'').slice(0,60))||'Clip',file,url:URL.createObjectURL(file),duration:0,width:0,height:0,inPoint:0,outPoint:0,el:null};
      try{await clipElement(clip);videoClips.push(clip);added++;}
      catch(e){URL.revokeObjectURL(clip.url);toast(e.message+' — it was skipped.');}
    }
    if(added){
      renderClipList();
      toast(added+' video clip'+(added>1?'s':'')+' imported — trim Start/End, reorder, then Render assembly.');
    }
  }
  function updateClipTotal(){
    const tl=buildTimeline(videoClips);
    $('#clip-total').textContent=videoClips.length?videoClips.length+' clip'+(videoClips.length>1?'s':'')+' · '+tl.duration.toFixed(1)+'s assembled':'';
  }
  function renderClipList(){
    const host=$('#clip-list');
    host.hidden=!videoClips.length;host.replaceChildren();
    videoClips.forEach((clip,i)=>{
      const row=document.createElement('div');row.className='clip-row';
      const idx=document.createElement('span');idx.className='clip-index';idx.textContent=i+1;row.append(idx);
      const play=document.createElement('button');play.className='clip-play';play.textContent='▶';play.title='Preview the trimmed piece';
      play.onclick=()=>previewClip(clip);row.append(play);
      const name=document.createElement('span');name.className='clip-name';name.textContent=clip.name+(clip.width?' · '+clip.width+'×'+clip.height:'');name.title=clip.name;row.append(name);
      const mk=(text,cls,val)=>{
        const l=document.createElement('label');l.textContent=text;
        const inp=document.createElement('input');inp.type='number';inp.min='0';inp.step='0.1';inp.max=String(Math.max(.1,clip.duration));inp.value=val.toFixed(1);inp.className=cls;
        l.append(inp);row.append(l);return inp;
      };
      const inI=mk('Start','clip-in',clip.inPoint),outI=mk('End','clip-out',clip.outPoint);
      const len=document.createElement('span');len.className='clip-len';row.append(len);
      const sync=()=>{
        const t=sanitizeTrim({...clip,inPoint:+inI.value,outPoint:+outI.value});
        clip.inPoint=t.inPoint;clip.outPoint=t.outPoint;
        inI.value=t.inPoint.toFixed(1);outI.value=t.outPoint.toFixed(1);
        len.textContent=(clip.outPoint-clip.inPoint).toFixed(1)+'s';
        row.classList.toggle('clip-bad',clip.outPoint-clip.inPoint<=.0005);
        updateClipTotal();
      };
      inI.onchange=sync;outI.onchange=sync;sync();
      const up=document.createElement('button');up.className='clip-move';up.textContent='▲';up.title='Move earlier';up.disabled=i===0;
      up.onclick=()=>{if(recording)return;[videoClips[i-1],videoClips[i]]=[videoClips[i],videoClips[i-1]];renderClipList();};
      const down=document.createElement('button');down.className='clip-move';down.textContent='▼';down.title='Move later';down.disabled=i===videoClips.length-1;
      down.onclick=()=>{if(recording)return;[videoClips[i+1],videoClips[i]]=[videoClips[i],videoClips[i+1]];renderClipList();};
      const del=document.createElement('button');del.className='clip-del';del.textContent='✕';del.title='Remove clip';
      del.onclick=()=>{
        if(recording)return;
        videoClips.splice(i,1);URL.revokeObjectURL(clip.url);
        if(clip.el){try{clip.el.pause();}catch(e){}clip.el.removeAttribute('src');}
        renderClipList();
      };
      row.append(up,down,del);host.append(row);
    });
    updateClipTotal();
  }
  function previewClip(clip){
    const pv=$('#clip-preview');
    if(clipPreviewGuard)pv.removeEventListener('timeupdate',clipPreviewGuard);
    clipPreviewGuard=()=>{if(pv.currentTime>=clip.outPoint-.02)pv.pause();};
    pv.addEventListener('timeupdate',clipPreviewGuard);
    pv.hidden=false;pv.dataset.clipId=clip.id;
    if(pv.getAttribute('src')!==clip.url)pv.src=clip.url;
    const start=()=>{try{pv.currentTime=clip.inPoint;}catch(e){}pv.play().catch(()=>{});};
    if(pv.readyState>=1)start();else pv.addEventListener('loadedmetadata',start,{once:true});
  }
  // Decode each clip's audio once per render (kept in a throwaway map so big
  // files never stay resident), copy the kept [in→out) slice into a single
  // timeline-aligned buffer, and hand it to the encoder's audio track.
  async function assembleAudioBuffer(clips,timeline,signal){
    const ctx=soundtrack.context(),rate=ctx.sampleRate,total=Math.ceil(timeline.duration*rate);
    if(total<=0)return {buffer:null,failed:0};
    const out=ctx.createBuffer(1,total,rate),dst=out.getChannelData(0),cache=new Map();
    let decodedAny=false,failed=0;
    for(const entry of timeline.entries){
      if(signal?.aborted)throw new DOMException('Video export cancelled.','AbortError');
      const clip=entry.clip;
      if(!cache.has(clip.id)){
        try{cache.set(clip.id,await ctx.decodeAudioData(await clip.file.arrayBuffer()));}
        catch(e){cache.set(clip.id,null);}
      }
      const src=cache.get(clip.id);
      if(!src){failed++;continue;}
      decodedAny=true;
      const offset=Math.min(src.duration,entry.inPoint),len=Math.min(entry.outPoint,src.duration)-offset;
      if(len<=0)continue;
      const startSample=Math.max(0,Math.round(entry.start*rate)),count=Math.min(Math.ceil(len*rate),total-startSample);
      if(count<=0)continue;
      // decodeAudioData already resampled the source to the context rate; mix
      // its channels down to the mono track the encoder expects.
      const from=Math.floor(offset*src.sampleRate),gain=1/src.numberOfChannels;
      for(let sc=0;sc<src.numberOfChannels;sc++){
        const s=src.getChannelData(sc).subarray(from,from+count);
        for(let k=0;k<s.length;k++)dst[startSample+k]+=s[k]*gain;
      }
    }
    cache.clear();
    return {buffer:decodedAny?out:null,failed};
  }
  function seekVideo(el,time,signal){
    return new Promise((resolve,reject)=>{
      if(signal?.aborted){reject(new DOMException('Video export cancelled.','AbortError'));return;}
      let done=false,timer=0;
      const finish=err=>{
        if(done)return;done=true;clearTimeout(timer);
        signal?.removeEventListener('abort',cancel);
        el.removeEventListener('seeked',onSeeked);
        if(err)reject(err);else resolve();
      };
      const cancel=()=>finish(new DOMException('Video export cancelled.','AbortError'));
      const onSeeked=()=>finish(null);
      if(Number.isFinite(el.duration))time=Math.max(0,Math.min(time,el.duration-.04));
      if(Math.abs(el.currentTime-time)<.001){resolve();return;}
      signal?.addEventListener('abort',cancel,{once:true});
      el.addEventListener('seeked',onSeeked,{once:true});
      timer=setTimeout(()=>finish(new Error('Seeking inside a clip timed out — the file may be damaged or unsupported.')),20000);
      try{el.currentTime=time;}catch(e){finish(e);}
    });
  }
  async function renderAssembly(){
    if(recording){toast('Finish or cancel the current video render first.');return;}
    if(importBusy){toast('Wait for the model import to finish before exporting.');return;}
    if(!videoClips.length){toast('Import at least one video clip first.');return;}
    const clips=videoClips.slice(),timeline=buildTimeline(clips);
    if(!timeline.duration){toast('Every clip is trimmed to zero length — widen a Start/End range first.');return;}
    if(timeline.duration>MAX_ASSEMBLY_SECONDS){
      toast('The assembly is '+Math.round(timeline.duration)+'s long — trim it under '+MAX_ASSEMBLY_SECONDS+'s ('+(MAX_ASSEMBLY_SECONDS/60)+' min) first.');
      return;
    }
    finishInputEdit();setPlaying(false);soundtrack.stopPreview();
    $('#video-preview').pause();$('#clip-preview').pause();
    const [width,height]=$('#video-size').value.split('x').map(Number),fps=+$('#video-fps').value,withAudio=$('#assemble-audio').checked;
    const controller=new AbortController(),signal=controller.signal;
    recording={controller,width,height};videoBusy(true);
    $('#video-progress-bar').value=0;
    $('#video-progress-label').textContent='Preparing your clips…';
    $('#video-progress-note').textContent='Every kept piece is decoded frame by frame, so assemblies can take a while.';
    $('#record-state').textContent='Assembling '+timeline.entries.length+' clip piece'+(timeline.entries.length>1?'s':'')+' into one video…';
    $('#video-ready').hidden=true;
    let poster='',els=[];
    try{
      if(withAudio)soundtrack.context().resume().catch(()=>{});
      const config=await chooseVideoConfig({format:$('#video-format').value,width,height,fps,withAudio,signal});
      if(config.method!=='frames')throw new Error('Clip assembly needs this browser\'s frame-accurate encoder (a current Chrome or Edge). You can still render the animation timeline here.');
      $('#video-progress-note').textContent=config.notice||'Clips are seeked and copied frame by frame for exact cuts.';
      els=await Promise.all(clips.map(c=>clipElement(c)));
      let audioBuffer=null,note='';
      if(withAudio&&config.audioCodec){
        const audio=await assembleAudioBuffer(clips,timeline,signal);
        audioBuffer=audio.buffer;
        if(audio.failed)note+=' '+audio.failed+' clip'+(audio.failed>1?'s had':' has')+' no decodable sound — those sections stay silent.';
        if(!audioBuffer&&withAudio)note+=' No clip audio could be decoded, so the assembly is silent.';
      }
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d'),mode=$('#clip-fit').value;
      const drawFrame=async t=>{
        const hit=timelineAt(timeline,t);
        if(!hit)return;
        const el=els[hit.entry.index];
        await seekVideo(el,Math.min(hit.local,Math.max(0,el.duration-.04)),signal);
        ctx.fillStyle='#0c1113';ctx.fillRect(0,0,width,height);
        const r=fitRect(el.videoWidth||width,el.videoHeight||height,width,height,mode);
        ctx.drawImage(el,r.sx,r.sy,r.sw,r.sh,r.dx,r.dy,r.dw,r.dh);
        if(!poster)poster=canvas.toDataURL('image/jpeg',.85);
      };
      const result=await renderVideoFrames({canvas,duration:timeline.duration,config,drawFrame,signal,onProgress:videoProgress,audioBuffer,title:sceneName+' · clip assembly'});
      retainVideo({...result,poster});
      if(note)$('#video-download-note').textContent+=note;
      $('#record-state').textContent='Clip assembly finished ('+timeline.duration.toFixed(1)+'s from '+timeline.entries.length+' pieces). Download it from Video ready.';
    }catch(e){
      const cancelled=signal.aborted||e.name==='AbortError';
      $('#record-state').textContent=cancelled?'Assembly cancelled. No new file was created.':'Could not assemble the video: '+e.message;
      $('#video-ready').hidden=!videoResult;
      if(videoResult)$('#video-download-note').textContent='Your previous finished clip is still available to download.';
      toast(cancelled?'Clip assembly cancelled.':'Clip assembly failed — see the message in Export.');
    }finally{
      recording=null;videoBusy(false);
      for(const el of els){try{el.pause();}catch(e){}}
    }
  }
  async function startRecording(){
    if(recording)return;if(importBusy){toast('Wait for the model import to finish before exporting.');return;}
    finishInputEdit();setPlaying(false);applyPendingEdits();soundtrack.stopPreview();$('#video-preview').pause();
    const [width,height]=$('#video-size').value.split('x').map(Number),fps=+$('#video-fps').value,duration=timeline.duration,withAudio=$('#record-audio').checked&&soundtrack.state.source!=='silent';
    const controller=new AbortController(),saved={time:timeline.time,viewOverride,view:{position:camera.position.toArray(),target:orbit.target.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov},ratio:renderer.getPixelRatio(),orbitEnabled:orbit.enabled,gizmoEnabled:gizmo.enabled,actors:objects.map(r=>({r,state:actorSnapshot(r),manual:r.character?.manual,live:r.character?.live,preset:r.character?.preset,speed:r.character?.speed,mixerTime:r.mixer?.time,actionPaused:r.action?.paused}))};
    recording={controller,width,height};videoBusy(true);$('#video-progress-bar').value=0;$('#video-progress-label').textContent='Checking video encoders…';$('#video-progress-note').textContent='The scene is temporarily locked while frames are rendered.';$('#record-state').textContent='Preparing a video of the complete timeline…';$('#video-ready').hidden=true;
    let poster='';
    try{
      if(withAudio)soundtrack.context().resume().catch(()=>{});
      const config=await chooseVideoConfig({format:$('#video-format').value,width,height,fps,withAudio,signal:controller.signal});
      $('#video-progress-note').textContent=config.notice||(config.format.toUpperCase()+' · exact timeline frame timestamps · all processing stays in your browser.');
      renderer.setPixelRatio(1);renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();orbit.enabled=false;gizmo.enabled=false;viewOverride=false;
      const drawFrame=time=>{if(renderer.getContext().isContextLost())throw new Error('The 3D graphics context was lost. Save your project, reload, and try a lower resolution / smaller scene.');applyAtTime(time,true);setWaterTime(time);for(const r of objects)if(r.mixer&&r.animPlaying)r.mixer.setTime(time);cleanRender();if(!poster)poster=canvas.toDataURL('image/jpeg',.85);};
      const opts={canvas,duration,config,drawFrame,signal:controller.signal,onProgress:videoProgress,title:sceneName};
      const result=config.method==='frames'?await renderVideoFrames({...opts,audioBuffer:withAudio?soundtrack.audioBuffer(duration):null}):await renderRealtimeVideo({...opts,audioFactory:withAudio?()=>soundtrack.recordingStream(duration,false):null});
      retainVideo({...result,poster});
    }catch(e){
      const cancelled=controller.signal.aborted||e.name==='AbortError';$('#record-state').textContent=cancelled?'Export cancelled. No new file was created.':'Could not render video: '+e.message;
      $('#video-ready').hidden=!videoResult;if(videoResult)$('#video-download-note').textContent='Your previous finished clip is still available to download.';toast(cancelled?'Video export cancelled.':'Video export failed. See the message in Export.');
    }finally{
      // Export is sampling, not editing. Restore the user's actual frame/view,
      // live-preset flags and embedded model animation after success or cancel.
      for(const a of saved.actors){if(a.r.mixer){if(a.r.action)a.r.action.paused=false;a.r.mixer.setTime(a.mixerTime||0);if(a.r.action)a.r.action.paused=a.actionPaused;}applyActorState(a.r,a.state);a.r.draft=a.state.draft?clone(a.state.draft):null;if(a.r.character){a.r.character.manual=a.manual;a.r.character.live=a.live;a.r.character.preset=a.preset;a.r.character.speed=a.speed;}}
      timeline.time=saved.time;timeline.playing=false;viewOverride=saved.viewOverride;recording=null;renderer.setPixelRatio(saved.ratio);
      setCamera({position:new THREE.Vector3(...saved.view.position),target:new THREE.Vector3(...saved.view.target),quaternion:new THREE.Quaternion().fromArray(saved.view.quaternion),fov:saved.view.fov});orbit.enabled=saved.orbitEnabled;gizmo.enabled=saved.gizmoEnabled;
      resize();updateTimeUI();refreshInspector();syncFov();videoBusy(false);cleanRender();
      if(videoResult&&$('#export-dialog').open)requestAnimationFrame(()=>{if($('#export-dialog').open)$('#video-ready').scrollIntoView({block:'nearest'});});
    }
  }
  $('#sandbox-note').hidden=window.self===window.top;
  $('#open-export').onclick=()=>{if(recording){toast('Finish or cancel the current video export.');return;}setPlaying(false);syncAudioUI();const fps=$('#video-fps');if(timeline.fps&&![...fps.options].some(o=>+o.value===timeline.fps)){const opt=document.createElement('option');opt.value=String(timeline.fps);opt.textContent=String(timeline.fps)+' · project';fps.appendChild(opt);}if(timeline.fps)fps.value=String(timeline.fps);$('#export-dialog').showModal();};$('#shot').onclick=captureStill;$('#rec').onclick=startRecording;$('#stop-record').onclick=stopRecording;$('#cancel-video').onclick=stopRecording;
  $('#import-clips').onclick=()=>{if(recording){toast('Finish or cancel the current video render first.');return;}$('#clip-file').click();};
  $('#clip-file').onchange=e=>{const files=e.target.files;if(files&&files.length)importClips(files);e.target.value='';};
  $('#assemble-video').onclick=renderAssembly;
  $('#export-dialog').addEventListener('cancel',e=>{if(recording){e.preventDefault();stopRecording();}});
  $('#export-dialog').addEventListener('close',()=>{$('#video-preview').pause();$('#clip-preview').pause();if(recording)stopRecording();});
  // ── Blockbench export: a read-only pass over the current scene (lib/bbmodel-*.js) ──
  const bbmodel=initBBModelDialog({
    blocked:()=>recording?'Finish or cancel the current video export first.':loadingProject||importBusy?'Wait for the current import to finish.':null,
    prepare:()=>{finishInputEdit();setPlaying(false);},toast,download,
    scene:()=>{
      const names=new Map(),zoneBlocks=zone.from&&zone.to?normalizeRegion(zone.from,zone.to):null;
      for(const a of imageAssets)if(a.tex?.image)names.set(a.tex.image,a.name);
      for(const [id,e] of customBlockTex)if(e.tex?.image)names.set(e.tex.image,blockDefs[id].label+' · custom');
      for(const r of objects){const im=r.character?.material.map?.image;if(im&&im!==textures.bob?.image&&!names.has(im))names.set(im,r.name+' skin');}
      if(textures.bob?.image)names.set(textures.bob.image,'Bob skin');
      return {name:sceneName,world:world.map,placements:world.placements,objects:objects.slice(),groups,names,selection:state.multi.length?state.multi.slice():selected?[selected]:[],
        zone:zoneBlocks?{region:zoneBlocks}:null,notes:skyboxTex||studioSettings.sky.enabled?['The sky is a backdrop, not geometry, so it is not part of the model.']:[]};
    }
  });
  $('#export-bbmodel').onclick=()=>{$('#export-dialog').close();bbmodel.open();};
  $('#help-btn').onclick=()=>$('#help-dialog').showModal();$('#credits-btn').onclick=()=>$('#help-dialog').showModal();
  $$('.dialog-close').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  $$('dialog').forEach(d=>d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}}));
  function toggleClean(){state.clean=!state.clean;document.body.classList.toggle('clean',state.clean);helpers.visible=!state.clean;for(const r of objects){const m=r.character?.markers;if(!m)continue;if(state.clean){m.userData.previousVisible=m.visible;m.visible=false;}else m.visible=!!m.userData.previousVisible;}resize();}
  $('#clean-view').onclick=toggleClean;$('#clean-return').onclick=toggleClean;
  // ═══════════════ Keyframe multi-selection, clipboard and Space keying ═══════════════
  function trackFor(type){if(type==='camera')return{keys:camTrack.keys,owner:null};return selected?{keys:keysOf(selected),owner:selected}:null;}
  function activeSelectionKeys(){
    const sel=state.keySel;if(!sel?.type||!sel.times.length)return[];
    if(sel.type==='pose'&&sel.owner!==(selected?.id||null))return[];
    const t=trackFor(sel.type);return t?selectedKeys(sel,t.keys):[];
  }
  // The primary (last clicked) key also counts as a one-key selection.
  function ensureKeySel(){
    if(activeSelectionKeys().length)return true;const k=state.selectedKey;if(!k)return false;
    const t=trackFor(k.type),key=t?.keys[k.index];if(!key||(k.type==='pose'&&k.owner!==selected?.id))return false;
    state.keySel=selectOnly(k.type,k.type==='camera'?null:selected.id,key.time);return true;
  }
  function commitTrack(type,owner,before,after,label,selBefore,selAfter){
    const apply=(keys,sel)=>{state.keySel=clone(sel);const t=trackFor(type),k=sel.times[0];replaceKeys(type,owner,keys);state.selectedKey=k===undefined?null:{type,index:(type==='camera'?camTrack.keys:keysOf(owner)).findIndex(o=>Math.abs(o.time-k)<=KEY_EPS),owner:owner?.id};applyAtTime(timeline.time,true,true);updatePath();refreshTimeline();refreshCameraKeys();};
    apply(after,selAfter);
    pushHistory(label,()=>apply(before,selBefore),()=>apply(after,selAfter));
  }
  function copySelectedKeys(){
    if(!ensureKeySel())return false;const sel=state.keySel,t=trackFor(sel.type);
    keyClipboard=copyKeys(sel,t.keys,{character:!!t.owner?.character,source:t.owner?.name||'Camera'});
    refreshTimeline();toast('Copied '+keyClipboard.keys.length+' '+sel.type+' key'+(keyClipboard.keys.length===1?'':'s')+'. Move the playhead and press Ctrl+V to paste.');return true;
  }
  function pasteKeyClip(clip,at,label){
    if(clip.type==='pose'){
      const r=selected;if(!r){toast('Select the player or object to paste the keys onto.');return false;}
      if(!!r.character!==!!clip.character){toast(clip.character?'These are character pose keys. Select a character to paste them.':'These are object transform keys. Select a block, item or model to paste them.');return false;}
    }
    finishInputEdit();setPlaying(false);const t=trackFor(clip.type),before=clone(t.keys),start=round2(clamp(at,0,MAX_DURATION));
    if(start+clip.span>timeline.duration+KEY_EPS)extendTimeline(start+clip.span);
    const result=pasteKeys(before,clip,start,{maxTime:timeline.duration});
    if(!result.times.length){toast('No keys fit inside the animation duration limit.');return false;}
    const selBefore=clone(state.keySel),selAfter={type:clip.type,owner:clip.type==='camera'?null:t.owner.id,times:result.times,anchor:result.times[0]};
    commitTrack(clip.type,t.owner,before,result.keys,label+' '+result.times.length+' keys',selBefore,selAfter);
    toast((label==='paste'?'Pasted ':'Duplicated ')+result.times.length+' key'+(result.times.length===1?'':'s')+' at '+start.toFixed(2)+' s'+(result.dropped?' · '+result.dropped+' beyond duration limit skipped':'')+' · Undo available.');return true;
  }
  function pasteClipboardKeys(at=timeline.time){if(!keyClipboard){toast('Nothing copied yet. Select keys and press Ctrl+C.');return false;}return pasteKeyClip(keyClipboard,at,'paste');}
  function duplicateSelectedKeys(){
    if(!ensureKeySel())return false;const sel=state.keySel,t=trackFor(sel.type),clip=copyKeys(sel,t.keys,{character:!!t.owner?.character});
    return pasteKeyClip(clip,duplicateStart(sel,timeline.time,Math.max(1/(timeline.fps||24),.1)),'duplicate');
  }
  function deleteSelectedKeys(){
    if(!ensureKeySel())return false;const sel=state.keySel,t=trackFor(sel.type),before=clone(t.keys),after=deleteKeys(before,sel),n=before.length-after.length;
    commitTrack(sel.type,t.owner,before,after,'delete '+n+' keys',clone(sel),emptySelection());state.selectedKey=null;refreshTimeline();toast('Deleted '+n+' key'+(n===1?'':'s')+'. Undo restores them.');return true;
  }
  function selectAllKeysInTrack(){
    const type=state.keySel.type||(state.selectedKey?.type)||(state.inspector==='camera'||!selected?'camera':'pose'),t=trackFor(type);
    if(!t||!t.keys.length){toast('No keys in this track yet.');return false;}
    state.keySel=selectAllKeys(type,type==='camera'?null:t.owner.id,t.keys);state.selectedKey={type,index:0,owner:t.owner?.id};refreshTimeline();
    toast('Selected all '+t.keys.length+' '+type+' keys.');return true;
  }
  function clearKeySelection(){const had=activeSelectionKeys().length||state.selectedKey;state.keySel=emptySelection();state.selectedKey=null;refreshTimeline();return!!had;}
  function setSelectionEase(ease){
    if(!ensureKeySel())return;const sel=state.keySel,t=trackFor(sel.type),before=clone(t.keys),after=clone(t.keys);
    for(const k of selectedKeys(sel,after)){if(ease)k.ease=ease;else delete k.ease;}
    commitTrack(sel.type,t.owner,before,after,'ease '+sel.times.length+' keys',clone(sel),clone(sel));
  }
  // Shift+drag on the track area draws a time box; Ctrl/Cmd adds to the current selection.
  function startKeyBox(e,area){
    const lanes=[['camera',$('#cam-track')],['pose',$('#pose-track')]],hitLane=lanes.find(([,el])=>{const r=el.getBoundingClientRect();return e.clientY>=r.top-4&&e.clientY<=r.bottom+4;})||lanes[selected?1:0];
    const [type,lane]=hitLane,t=trackFor(type);if(!t){toast('Select an object to box-select its keys.');return;}
    const rect=area.getBoundingClientRect(),laneRect=lane.getBoundingClientRect(),box=document.createElement('div');box.className='key-box';area.append(box);area.setPointerCapture(e.pointerId);
    const x0=e.clientX,additive=e.ctrlKey||e.metaKey;
    const draw=x=>{const a=clamp(Math.min(x0,x),rect.left,rect.right),b=clamp(Math.max(x0,x),rect.left,rect.right);Object.assign(box.style,{left:(a-rect.left)+'px',width:(b-a)+'px',top:(laneRect.top-rect.top-3)+'px',height:(laneRect.height+6)+'px'});};draw(x0);
    const move=ev=>draw(ev.clientX);
    const up=ev=>{area.removeEventListener('pointermove',move);area.removeEventListener('pointerup',up);box.remove();
      const toTime=x=>clamp((x-rect.left)/rect.width,0,1)*timeline.duration;
      if(Math.abs(ev.clientX-x0)<3){if(!additive)clearKeySelection();return;}
      state.keySel=rectSelect(state.keySel,type,type==='camera'?null:t.owner.id,t.keys,toTime(x0),toTime(ev.clientX),additive);
      const first=state.keySel.times[0];state.selectedKey=first===undefined?null:{type,index:t.keys.findIndex(k=>Math.abs(k.time-first)<=KEY_EPS),owner:t.owner?.id};refreshTimeline();
      if(state.keySel.times.length)toast(state.keySel.times.length+' '+type+' key'+(state.keySel.times.length===1?'':'s')+' selected.');};
    area.addEventListener('pointermove',move);area.addEventListener('pointerup',up);
  }
  const keyNum=v=>JSON.stringify(v,(k,x)=>typeof x==='number'?Math.round(x*1e5)/1e5:x);
  function sameKeyData(a,b){const strip=k=>{const{time,ease,...rest}=k;return rest;};return keyNum(strip(a))===keyNum(strip(b));}
  function flashKey(time){requestAnimationFrame(()=>{for(const m of $$('#pose-track .key-marker'))if(Math.abs(+m.dataset.time-time)<=KEY_EPS){m.classList.remove('key-flash');void m.offsetWidth;m.classList.add('key-flash');}});}
  // Space (configurable): key the selected character, parts or object at the playhead.
  function keyframeSelection(){
    const r=selected;if(!r){toast('Select a character, body part or object to key it.');return;}
    if(recording)return;setPlaying(false);finishInputEdit();
    const t=timeline.time,existing=keysOf(r).find(k=>Math.abs(k.time-t)<=KEY_EPS);
    if(existing&&!r.draft&&sameKeyData(existing,keyFromState(poseState(r),t,!!r.character))){toast('Key at '+t.toFixed(2)+' s is already up to date. Nothing was duplicated.');state.keySel=selectOnly('pose',r.id,existing.time);refreshTimeline();flashKey(existing.time);return;}
    const n0=keysOf(r).length;addPoseKey();const made=keysOf(r).find(k=>Math.abs(k.time-t)<=KEY_EPS);if(!made)return;state.keySel=selectOnly('pose',r.id,made.time);refreshTimeline();flashKey(made.time);
    const what=r.character?(state.scope==='part'?selectedParts().map(id=>JOINTS[id]).join(', '):state.scope==='held'?'held item':'pose'):'transform';
    toast((existing?'Updated ':'Added ')+(r.character?'key ('+what+')':'transform key')+' for '+r.name+' at '+t.toFixed(2)+' s · Undo available.');
  }

  // ═══════════════ Navigation (fly) mode: WASD + mouse look on the existing camera ═══════════════
  function navHint(){const L=id=>shortcuts.label(id);return 'Fly: '+[L('nav.forward'),L('nav.left'),L('nav.back'),L('nav.right')].join(' ')+' <b>·</b> Up '+L('nav.up')+' <b>·</b> Down '+L('nav.down')+' <b>·</b> Faster '+L('nav.fast')+' <b>·</b> Drag to look <b>·</b> '+L('nav.toggle')+' / Esc exits';}
  function lookAngles(){const camera=viewCamera(),orbit=viewOrbit();return anglesFromDirection(orbit.target.clone().sub(camera.position).toArray());}
  function lookDistance(){const camera=viewCamera(),orbit=viewOrbit();return clamp(camera.position.distanceTo(orbit.target),2,60);}
  function setLook(yaw,pitch,dist=lookDistance()){const camera=viewCamera(),orbit=viewOrbit();orbit.target.copy(camera.position).add(new THREE.Vector3(...directionFromAngles(yaw,pitch)).multiplyScalar(dist));camera.lookAt(orbit.target);}
  function lookBy(dx,dy){if((timeline.playing&&cameraWorkspace.mode!=='scene')||recording)return;markDirty();viewOverride=true;const a=lookAngles(),n=applyLook(a.yaw,a.pitch,dx,nav.invert?-dy:dy,FLY_DEFAULTS.sensitivity*nav.sensitivity);setLook(n.yaw,n.pitch);}
  function dollyNav(deltaY){const camera=viewCamera(),orbit=viewOrbit();if((timeline.playing&&cameraWorkspace.mode!=='scene')||recording)return;markDirty();viewOverride=true;const a=lookAngles(),step=-Math.sign(deltaY)*Math.min(4,Math.abs(deltaY)*.01)*nav.speed/6,d=new THREE.Vector3(...directionFromAngles(a.yaw,a.pitch)).multiplyScalar(step);camera.position.add(d);orbit.target.add(d);camera.lookAt(orbit.target);}
  function releaseNavKeys(){nav.velocity=[0,0,0];nav.held.clear();nav.keys?.clear();nav.look=null;}
  function setNavMode(on){
    on=!!on;if(on===nav.active)return;if(on&&recording)return;
    nav.active=on;releaseNavKeys();nav.velocity=[0,0,0];nav.keys=new Map();gizmo.enabled=!on&&!timeline.playing;if(on)gizmo.axis=null;
    if(on){canvas.tabIndex=0;canvas.focus({preventScroll:true});setPlaying(false);viewOverride=true;if(['build','erase','terrain','zone'].includes(state.mode))setMode('select');orbit.enabled=false;cameraWorkspace.orbit.enabled=false;const a=lookAngles();setLook(a.yaw,a.pitch);}
    else orbit.enabled=cameraWorkspace.mode==='first-person'&&!timeline.playing;
    cameraWorkspace.orbit.enabled=cameraWorkspace.mode==='scene'&&!on;
    $('#nav-mode').classList.toggle('active',on);$('#nav-mode').setAttribute('aria-pressed',String(on));document.body.classList.toggle('nav-mode',on);
    setMode(state.mode);toast(on?'Navigation mode: '+navHint().replace(/<b>·<\/b>/g,'·'):'Navigation mode off. Drag orbits again.');
  }
  function updateNav(dt){
    if(!nav.active||(timeline.playing&&cameraWorkspace.mode!=='scene')||recording||shortcutBlocked())return;
    const camera=viewCamera(),orbit=viewOrbit();
    const target=moveVector(nav.held,lookAngles().yaw,lookAngles().pitch,{speed:nav.speed});
    if(target.every(v=>v===0)){nav.velocity=[0,0,0];return;}
    const a=lookAngles();nav.velocity=smoothVelocity(nav.velocity,moveVector(nav.held,a.yaw,a.pitch,{speed:nav.speed}),dt);
    if(nav.velocity.every(v=>v===0))return;viewOverride=true;
    const d=new THREE.Vector3(...nav.velocity).multiplyScalar(dt);camera.position.add(d);orbit.target.add(d);
    camera.position.clampScalar(-1500,1500);camera.lookAt(orbit.target);cameraWorkspace.update();markDirty();
  }
  // OrbitControls keeps the camera above its target by default. Camera keys and fly mode
  // may look upward, so the limit relaxes to the current view and ratchets back while orbiting.
  const ORBIT_MAX_POLAR=orbit.maxPolarAngle;let orbitDragging=false;
  orbit.addEventListener('start',()=>{orbitDragging=true;});orbit.addEventListener('end',()=>{orbitDragging=false;});
  function relaxPolar(){const camera=viewCamera(),orbit=viewOrbit();
    const off=camera.position.clone().sub(orbit.target),polar=Math.acos(clamp(off.y/(off.length()||1),-1,1));
    orbit.maxPolarAngle=orbitDragging?Math.max(ORBIT_MAX_POLAR,Math.min(orbit.maxPolarAngle,polar+1e-6)):Math.max(ORBIT_MAX_POLAR,Math.min(Math.PI-.01,polar+1e-6));
  }
  $('#nav-mode').onclick=()=>setNavMode(!nav.active);
  addEventListener('blur',releaseNavKeys);document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseNavKeys();});
  document.addEventListener('focusin',e=>{if(e.target!==canvas)releaseNavKeys();});
  addEventListener('keyup',e=>{if(!nav.keys)return;nav.keys.delete(keyName(e));nav.held=new Set([...nav.keys.values()].flat());});

  // ═══════════════ Floating body-part diagram ═══════════════
  let partPanelRig=null;
  function buildPartDiagram(adapter){
    const svg=$('#part-diagram');svg.setAttribute('viewBox',adapter.view.join(' '));svg.replaceChildren();const NS='http://www.w3.org/2000/svg';
    for(const p of adapter.parts){
      const g=document.createElementNS(NS,'g');g.setAttribute('class','part-node');g.dataset.part=p.id;g.setAttribute('role','button');g.setAttribute('tabindex','0');g.setAttribute('aria-label',p.label);
      const r=document.createElementNS(NS,'rect');const[x,y,w,h]=p.rect;r.setAttribute('x',x);r.setAttribute('y',y);r.setAttribute('width',w);r.setAttribute('height',h);r.setAttribute('rx',1.5);
      const t=document.createElementNS(NS,'text');t.setAttribute('x',x+w/2);t.setAttribute('y',y+h/2+1.6);t.textContent=p.short;
      const title=document.createElementNS(NS,'title');title.textContent=p.label;g.append(r,t,title);svg.append(g);
    }
    partPanelRig=adapter.id;
  }
  function refreshPartPanel(){
    const panel=$('#part-panel'),c=selected?.character,wasHidden=panel.hidden;panel.hidden=!c;if(!c)return;if(wasHidden)requestAnimationFrame(fitPartPanel);
    const adapter=rigAdapter(c);if(partPanelRig!==adapter.id)buildPartDiagram(adapter);
    $('#part-panel-name').textContent=selected.name;const parts=state.scope==='part'?selectedParts():[];
    for(const g of $$('#part-diagram .part-node')){const id=g.dataset.part;g.classList.toggle('selected',parts.includes(id));g.classList.toggle('primary',parts.length>1&&id===state.joint);g.classList.toggle('detached',!!c.detached?.[id]);g.setAttribute('aria-pressed',String(parts.includes(id)));}
    const allDetached=parts.length&&parts.every(id=>c.detached?.[id]);
    $('#parts-detach').textContent=allDetached?'Reattach':'Detach';$('#parts-detach').disabled=!parts.length;$('#parts-reset').disabled=!parts.length;$('#parts-none').disabled=!parts.length;
    $('#part-panel-status').textContent=parts.length?(parts.length===1?JOINTS[parts[0]]:parts.length+' parts')+' selected'+(Object.keys(c.detached||{}).length?' · '+Object.keys(c.detached).length+' detached':'')+' · W / E / R move, rotate, scale':'Whole player · click a part · Ctrl/Shift+click adds';
  }
  function pickPart(id,additive=false){
    const r=selected;if(!r?.character||!r.character.joints[id])return;
    let parts=state.scope==='part'?selectedParts().slice():[];
    if(additive){parts=parts.includes(id)?parts.filter(p=>p!==id):[...parts,id];if(!parts.length){setScope('root');return;}}
    else parts=[id];
    setScope('part',parts.includes(id)?id:parts[0],parts);if(state.mode==='select')setMode('rotate');showInspector('object');
  }
  function selectAllParts(){const r=selected;if(!r?.character){toast('Select a character first.');return;}const ids=rigAdapter(r.character).parts.map(p=>p.id);setScope('part',state.scope==='part'?state.joint:ids[0],ids);if(state.mode==='select')setMode('rotate');}
  $('#part-diagram').addEventListener('click',e=>{const g=e.target.closest('[data-part]');if(g)pickPart(g.dataset.part,e.ctrlKey||e.metaKey||e.shiftKey);});
  $('#part-diagram').addEventListener('keydown',e=>{const g=e.target.closest('[data-part]');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();pickPart(g.dataset.part,e.ctrlKey||e.metaKey||e.shiftKey);}});
  $('#parts-all').onclick=selectAllParts;$('#parts-none').onclick=()=>{if(selected?.character)setScope('root');};
  $('#parts-detach').onclick=()=>toggleDetachSelected();
  $('#parts-reset').onclick=()=>{
    const r=selected,c=r?.character;if(!c||state.scope!=='part')return;finishInputEdit();prepEdit();ensurePoseExtras(c.pose);applyPose(c,c.pose);const before=actorSnapshot(r);
    for(const id of selectedParts()){c.pose.move[id]=[0,0,0];c.pose.scale[id]=[1,1,1];}applyPose(c,c.pose);recordActorChange(r,before,'reset part move/scale');setMode(state.mode);refreshInspector();
  };
  $('#part-panel-collapse').onclick=()=>{const p=$('#part-panel'),c=p.classList.toggle('collapsed');$('#part-panel-collapse').textContent=c?'+':'–';$('#part-panel-collapse').setAttribute('aria-expanded',String(!c));try{localStorage.setItem('studioPartPanel',JSON.stringify({...partPanelPos(),collapsed:c}));}catch(e){}};
  // Visible viewport area: on desktop the library/inspector float over the canvas.
  function openViewRect(){
    const vp=viewport.getBoundingClientRect();let left=vp.left,right=vp.right;
    for(const sel of ['.library','.inspector']){const el=$(sel);if(!el||getComputedStyle(el).display==='none'||getComputedStyle(el).visibility==='hidden')continue;const r=el.getBoundingClientRect();if(r.width<2||r.bottom<vp.top+80||r.top>vp.bottom-80)continue;if(r.left<=vp.left+4&&r.right>left&&r.right<vp.left+vp.width/2)left=r.right;if(r.right>=vp.right-4&&r.left<right&&r.left>vp.left+vp.width/2)right=r.left;}
    return{vp,left,right};
  }
  function fitPartPanel(){
    const panel=$('#part-panel');if(panel.hidden)return;const {vp,left,right}=openViewRect(),w=panel.offsetWidth,h=panel.offsetHeight;
    const user=panel.dataset.placed==='1';let x=user?parseFloat(panel.style.left):right-vp.left-w-14,y=user?parseFloat(panel.style.top):110;
    x=clamp(x,left-vp.left+6,Math.max(left-vp.left+6,right-vp.left-w-6));y=clamp(y,6,Math.max(6,vp.height-Math.min(h,60)-6));
    panel.style.left=x+'px';panel.style.top=y+'px';panel.style.right='auto';
  }
  addEventListener('resize',()=>requestAnimationFrame(fitPartPanel));
  for(const sel of ['.library','.inspector'])$(sel)?.addEventListener('transitionend',e=>{if(e.target===e.currentTarget)fitPartPanel();});
  new MutationObserver(()=>requestAnimationFrame(fitPartPanel)).observe(document.body,{attributes:true,attributeFilter:['class']});
  function partPanelPos(){const p=$('#part-panel');return p.dataset.placed==='1'?{left:p.style.left||'',top:p.style.top||''}:{};}
  {
    const panel=$('#part-panel'),head=panel.querySelector('.part-panel-head');
    try{const saved=JSON.parse(localStorage.getItem('studioPartPanel')||'null');if(saved){if(saved.left&&saved.top){panel.style.left=saved.left;panel.style.top=saved.top;panel.style.right='auto';panel.dataset.placed='1';}if(saved.collapsed){panel.classList.add('collapsed');$('#part-panel-collapse').textContent='+';}}}catch(e){}
    head.addEventListener('pointerdown',e=>{
      if(e.target.closest('button'))return;e.preventDefault();const {vp,left,right}=openViewRect(),start=panel.getBoundingClientRect(),dx=e.clientX-start.left,dy=e.clientY-start.top;head.setPointerCapture(e.pointerId);
      const move=ev=>{const x=clamp(ev.clientX-vp.left-dx,left-vp.left,Math.max(left-vp.left,right-vp.left-start.width)),y=clamp(ev.clientY-vp.top-dy,0,vp.height-40);panel.style.left=x+'px';panel.style.top=y+'px';panel.style.right='auto';panel.dataset.placed='1';};
      const up=()=>{head.removeEventListener('pointermove',move);try{localStorage.setItem('studioPartPanel',JSON.stringify({...partPanelPos(),collapsed:panel.classList.contains('collapsed')}));}catch(err){}};
      head.addEventListener('pointermove',move);head.addEventListener('pointerup',up,{once:true});
    });
  }
  // Wireframe outlines on the selected parts in the viewport.
  const partBoxes=[];
  function updatePartHighlights(){
    const c=selected?.character,ids=c&&state.scope==='part'&&!timeline.playing&&!state.clean?selectedParts():[];
    while(partBoxes.length<ids.length){const b=new THREE.BoxHelper(new THREE.Object3D(),0x9fe3ff);b.material.transparent=true;b.material.opacity=.75;b.material.depthTest=false;b.renderOrder=999;partHighlights.add(b);partBoxes.push(b);}
    partBoxes.forEach((b,i)=>{const id=ids[i],mesh=id&&c.joints[id].children.find(o=>o.userData.part===id);b.visible=!!mesh;if(mesh)b.setFromObject(mesh);});
  }
  // Detach / reattach: the joint is re-parented (never rebuilt) and every key of that
  // part is re-expressed in the new parent space, so the animation keeps its look.
  function jointDepth(c,id){let d=0;for(let p=c.joints[id].userData.restParent;p&&p!==c.root;p=p.userData?.restParent||p.parent)d++;return d;}
  function detachSnapshot(r){const c=r.character;return{keys:clone(c.keys),pose:copyPose(c.pose),display:copyPose(c.displayPose),detached:clone(c.detached||{})};}
  function restoreDetachSnapshot(r,snap){const c=r.character;for(const id of Object.keys(JOINTS))setDetached(c,id,snap.detached[id]||null);c.keys=clone(snap.keys);c.pose=copyPose(snap.pose);applyPose(c,snap.display);if(selected===r){setMode(state.mode);refreshInspector();}refreshTimeline();}
  function setPartsDetached(r,ids,flag){
    const c=r?.character;if(!c)return false;if(r.draft){toast('Apply or revert the pending edit first, then detach or reattach.');return false;}
    setPlaying(false);const before=detachSnapshot(r),changed=[];
    const order=ids.filter(id=>c.joints[id]&&!!c.detached?.[id]!==flag).sort((a,b)=>flag?jointDepth(c,a)-jointDepth(c,b):jointDepth(c,b)-jointDepth(c,a));
    for(const id of order){
      const j=c.joints[id],parent=j.userData.restParent,current=copyPose(c.displayPose);
      const base=flag?new THREE.Vector3().setFromMatrixPosition(jointRootMatrix(c,id,current)).toArray().map(v=>+v.toFixed(5)):j.userData.rest;
      const convert=p=>{const M=jointRootMatrix(c,id,p),P=new THREE.Matrix4();if(!flag)P.copy(c.root.matrixWorld).invert().multiply(parent.matrixWorld);return rebasePose(p,id,M,P,base);};
      const keys=c.keys.map(k=>({...k,pose:convert(k.pose)})),pose=convert(c.pose),display=convert(current);
      setDetached(c,id,flag?base:null);c.keys=keys;c.pose=pose;applyPose(c,display);changed.push(id);
    }
    if(!changed.length){toast(flag?'Those parts are already detached.':'Those parts are already attached.');return false;}
    const after=detachSnapshot(r);pushHistory((flag?'detach ':'reattach ')+changed.length+' part'+(changed.length===1?'':'s'),()=>restoreDetachSnapshot(r,before),()=>restoreDetachSnapshot(r,after));
    if(selected===r){setMode(state.mode);refreshInspector();}refreshTimeline();
    toast((flag?'Detached ':'Reattached ')+changed.map(id=>JOINTS[id]).join(', ')+(flag?'. It no longer follows its parent joint; move, rotate, scale and key it freely.':'. It follows its parent joint again.')+' Undo available.');return true;
  }
  function toggleDetachSelected(){
    const r=selected,c=r?.character;if(!c||state.scope!=='part'){toast('Select one or more body parts first (Parts panel).');return;}
    const ids=selectedParts();setPartsDetached(r,ids,!ids.every(id=>c.detached?.[id]));
  }

  // ═══════════════ Drag-to-fill block placement ═══════════════
  function fillNormal(hit){if(hit.object===floor||!hit.face)return[0,1,0];return hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize().toArray();}
  function startFill(e){
    const dig=state.mode==='erase',hit=sceneHit(e);if(!hit||!editableHit(hit,dig))return false;
    if(recordForHit(hit)?.type==='block')return false; // individual editable blocks keep their single-click behaviour
    const anchor=cellFromHit(hit,dig);let plane=resolvePlane(state.fill.plane,fillNormal(hit));if(dig)plane={axis:plane.axis,sign:-plane.sign};
    fillDrag={anchor,plane,dig,end:anchor.slice(),box:null,through:hit.point.getComponent(plane.axis)};hover.visible=false;updateFill(e);return true;
  }
  function updateFill(e){
    if(!fillDrag)return;aim(e);const {anchor,plane}=fillDrag,n=new THREE.Vector3();n.setComponent(plane.axis,1);
    // The drag plane passes through the clicked point, so a click without movement maps back to the anchor cell.
    const point=ray.ray.intersectPlane(new THREE.Plane(n,-fillDrag.through),new THREE.Vector3());
    if(point){const end=[Math.floor(point.x),Math.floor(point.y),Math.floor(point.z)].map((v,i)=>clamp(v,anchor[i]-200,anchor[i]+200));end[plane.axis]=anchor[plane.axis];fillDrag.end=end;}
    const box=fillBox(anchor,fillDrag.end,plane,{layers:state.fill.layers,raise:state.fill.raise});fillDrag.box=box;
    fillPreview.scale.set(box.size[0]+.04,box.size[1]+.04,box.size[2]+.04);fillPreview.position.set(box.min[0]+box.size[0]/2,box.min[1]+box.size[1]/2,box.min[2]+box.size[2]/2);
    const color=fillDrag.dig?0xf5a179:box.trimmed?0xffd36b:0xd6f29e;fillPreview.material.color.setHex(color);fillPreview.children[0].material.color.setHex(color);fillPreview.visible=true;
    const label=$('#fill-label'),vp=viewport.getBoundingClientRect();label.hidden=false;label.textContent=(fillDrag.dig?'Remove · ':'')+describeBox(box);label.classList.toggle('warn',box.trimmed);
    label.style.left=clamp(e.clientX-vp.left+16,4,vp.width-220)+'px';label.style.top=clamp(e.clientY-vp.top-40,4,vp.height-40)+'px'; // above the cursor, clear of the dock
  }
  function cancelFill(silent=false){const had=!!fillDrag;fillDrag=null;fillPreview.visible=false;$('#fill-label').hidden=true;if(had&&!silent)toast('Fill canceled. Nothing was changed.');return had;}
  function finishFill(e,down){
    const drag=fillDrag;if(!drag)return null;updateFill(e);const box=drag.box;cancelFill(true);
    const moved=down&&Math.hypot(down.x-e.clientX,down.y-e.clientY)>5;
    if(!moved)return'click'; // a plain click keeps single-block placement
    commitFill(box,drag.dig);return'done';
  }
  function commitFill(box,dig=false){
    if(box.min.some(n=>n<-260)||box.max.some(n=>n>260)){toast('Fills must stay within 260 blocks of the scene centre so the project can be saved and reopened.');return 0;}
    const next=dig?null:state.block,occupied=new Set(objects.filter(r=>r.type==='block').map(r=>[0,1,2].map(i=>Math.floor(r.root.position.getComponent(i))).join(','))),changes=[];
    for(const c of boxCells(box)){if(!dig&&occupied.has(c.join(',')))continue;const old=world.get(...c)||null;if(old===next||(dig&&!old))continue;changes.push([c,old]);}
    if(!changes.length){toast(dig?'No blocks to remove in that area.':'That area is already filled with '+blockDefs[next].label+'.');return 0;}
    for(const [c] of changes)world.set(...c,next);world.rebuild();
    pushHistory((dig?'remove ':'fill ')+changes.length+' blocks',()=>{for(const [c,old] of changes)world.set(...c,old);world.rebuild();},()=>{for(const [c] of changes)world.set(...c,next);world.rebuild();});
    toast((dig?'Removed ':'Placed ')+changes.length.toLocaleString('en-US')+' '+(dig?'':blockDefs[next].label+' ')+'block'+(changes.length===1?'':'s')+' · '+box.size.join(' × ')+(box.trimmed?' · trimmed to the '+FILL_MAX_BLOCKS.toLocaleString('en-US')+'-block limit':'')+' · one Undo step');
    return changes.length;
  }
  function syncFillUI(){$('#fill-plane').value=state.fill.plane;$('#fill-layers').value=state.fill.layers;$('#fill-raise').value=state.fill.raise;}
  function toggleFill(on=!state.fill.on){
    state.fill.on=!!on;if(state.fill.on&&!['build','erase'].includes(state.mode)){state.category='blocks';setMode('build');refreshLibrary();}else setMode(state.mode);
    toast(state.fill.on?'Drag-fill on: drag a rectangle over a face. Click still places one block.':'Drag-fill off. Click places single blocks.');
  }
  $('#fill-blocks').onclick=()=>{setPlaying(false);touchClosePanels();toggleFill();};
  $('#fill-plane').onchange=e=>{state.fill.plane=e.target.value;};
  $('#fill-layers').onchange=e=>{state.fill.layers=clamp(Math.round(+e.target.value)||1,1,32);syncFillUI();};
  $('#fill-raise').onchange=e=>{state.fill.raise=clamp(Math.round(+e.target.value)||0,-32,32);syncFillUI();};

  // ═══════════════ Shortcut manager wiring ═══════════════
  function activeContexts(){return[ghostState?'placing':null,nav.active?'navigation':null,'editor','global'].filter(Boolean);}
  function cancelChain(){
    if(fillDrag){cancelFill();pointerDown=null;return true;}
    if(ghostState){cancelGhost();toast('Placement canceled.');return true;}
    if(state.pathMode){setPathMode(false);toast('Walk path canceled.');return true;}
    if(state.chainMode){setChainMode(false);toast('Chain cleared.');return true;}
    if(nav.active){setNavMode(false);return true;}
    if(activeSelectionKeys().length>1){clearKeySelection();toast('Key selection cleared.');return true;}
    if(state.multi.length){clearMulti();toast('Multi-selection cleared.');return true;}
    if(document.body.classList.contains('panel-library')||document.body.classList.contains('panel-inspector')||document.body.classList.contains('panel-timeline')){closePanels();return true;}
    setMode('select');return true;
  }
  const ACTIONS={
    'nav.toggle':()=>setNavMode(!nav.active),
    'camera.focus':()=>focusObject(selected),'camera.focusAnimation':()=>focusAnimationCamera(),'camera.key':()=>addCameraKey(),'view.clean':()=>toggleClean(),
    'anim.key':()=>keyframeSelection(),'anim.play':()=>setPlaying(!timeline.playing),'anim.start':()=>seek(0),'anim.end':()=>seek(timeline.duration),
    'edit.undo':()=>undo(),'edit.redo':()=>redo(),'edit.save':()=>$('#save-project').click(),
    'edit.copy':()=>copySelectedKeys(),'edit.paste':()=>keyClipboard?pasteClipboardKeys():false,
    'edit.duplicate':()=>{if(ensureKeySel()&&activeSelectionKeys().length)duplicateSelectedKeys();else duplicateSelected();},
    'edit.selectAll':()=>selectAllKeysInTrack(),
    'edit.selectAllObjects':()=>selectAllSceneObjects(),
    'edit.delete':()=>{if(activeSelectionKeys().length>1)deleteSelectedKeys();else if(state.selectedKey)deleteKey(state.selectedKey.type,state.selectedKey.index);else deleteObject();},
    'edit.cancel':()=>cancelChain(),
    'edit.confirm':()=>{if(state.pathMode){bakePath();return true;}if(state.chainMode&&state.chainQueue.length){bakeSequence();return true;}return false;},
    'edit.search':()=>{document.body.classList.add('panel-library');syncDock();$('#asset-search').focus();},
    'tool.select':()=>setMode('select'),'tool.move':()=>setMode('translate'),'tool.rotate':()=>setMode('rotate'),'tool.scale':()=>setMode('scale'),
    'tool.build':()=>{state.category='blocks';setMode('build');refreshLibrary();},'tool.erase':()=>{state.category='blocks';setMode('erase');refreshLibrary();},
    'tool.fill':()=>toggleFill(),
    'tool.terrain':()=>{state.category='blocks';setMode(state.mode==='terrain'?'build':'terrain');refreshLibrary();},
    'tool.zone':()=>{state.category='blocks';setMode(state.mode==='zone'?'build':'zone');refreshLibrary();},
    'parts.all':()=>selectAllParts(),'parts.detach':()=>toggleDetachSelected(),
    'place.rotate':()=>rotateGhost(),
  };
  // Actions that never call preventDefault when they decline (so native copy/paste keeps working).
  const SOFT_ACTIONS=new Set(['edit.copy','edit.paste','edit.confirm']);
  function shortcutBlocked(){return renderSuspended||isTypingTarget(document.activeElement)||$$('dialog').some(d=>d.open);}
  addEventListener('keydown',e=>{
    if(e.isComposing||shortcutBlocked())return;
    // A focused toolbar button would also "click" on Space keyup; the shortcut owns Space instead.
    if(keyName(e)==='Space'&&document.activeElement?.tagName==='BUTTON'&&(nav.active||shortcuts.match(e,activeContexts())))document.activeElement.blur();
    if(nav.active&&document.activeElement===canvas&&(!timeline.playing||cameraWorkspace.mode==='scene')){
      // Ctrl/Alt chords (Ctrl+Z, Ctrl+S …) stay shortcuts unless a fly key itself is bound to that modifier.
      const k=keyName(e),chord=(e.ctrlKey||e.metaKey||e.altKey)&&!isModifierName(k);
      const holds=chord?[]:shortcuts.holdActionsFor(e,'navigation');
      if(holds.length){e.preventDefault();if(!e.repeat){nav.keys.set(k,holds);nav.held=new Set([...nav.keys.values()].flat());}return;}
    }
    if(nav.active&&document.activeElement!==canvas&&shortcuts.holdActionsFor(e,'navigation').length)return;
    const id=shortcuts.match(e,activeContexts());if(!id||!ACTIONS[id])return;
    if(e.repeat&&!['edit.undo','edit.redo','anim.start','anim.end'].includes(id)){e.preventDefault();return;}
    const handled=ACTIONS[id]();
    if(handled===false&&SOFT_ACTIONS.has(id))return;
    e.preventDefault();
  });
  function refreshShortcutHints(){
    const set=(el,id)=>{if(!el)return;const base=(el.dataset.baseTitle??=el.title.replace(/\s*\([^()]*\)\s*$/,''));const b=shortcuts.get(id)[0];el.title=b?base+' ('+comboLabel(b)+')':base;};
    for(const [mode,id] of [['select','tool.select'],['translate','tool.move'],['rotate','tool.rotate'],['scale','tool.scale']])set($(`[data-mode="${mode}"]`),id);
    set($('#undo'),'edit.undo');set($('#redo'),'edit.redo');set($('#focus'),'camera.focus');set($('#clean-view'),'view.clean');set($('#play'),'anim.play');set($('#nav-mode'),'nav.toggle');
    set($('#place-blocks'),'tool.build');set($('#erase-blocks'),'tool.erase');set($('#fill-blocks'),'tool.fill');set($('#key-camera'),'camera.key');set($('#parts-all'),'parts.all');
    const space=shortcuts.get('anim.key').includes('Space')?'Space adds a key':shortcuts.get('anim.play').includes('Space')?'Space plays':'';
    $('#timeline-shortcut-hint').innerHTML='Drag keys to retime <b>·</b> Ctrl/Shift+click multi-select <b>·</b> Shift+drag box-select'+(space?' <b>·</b> '+space:'');
    if(nav.active)$('#viewport-hint').innerHTML=navHint();
  }
  // Settings dialog: change / remove / add bindings with conflict detection.
  let recordingShortcut=null,pendingConflict=null;
  function shortcutStatus(text,error=false){const el=$('#shortcut-status');el.textContent=text;el.classList.toggle('error',error);}
  function renderShortcutList(){
    const host=$('#shortcut-list');host.replaceChildren();const groups=[...new Set(SHORTCUT_ACTIONS.map(a=>a.group))];
    for(const group of groups){
      const section=document.createElement('section');section.className='shortcut-group';const h=document.createElement('h3');h.textContent=group;section.append(h);
      for(const a of SHORTCUT_ACTIONS.filter(x=>x.group===group)){
        const row=document.createElement('div');row.className='shortcut-row'+(recordingShortcut?.id===a.id?' recording':'');row.dataset.action=a.id;
        const label=document.createElement('span');label.className='shortcut-label';label.textContent=a.label;const ctx=document.createElement('small');ctx.textContent=CONTEXT_LABELS[a.context]+(a.hold?' · hold':'');label.append(ctx);
        const keys=document.createElement('span');keys.className='shortcut-keys';
        for(const combo of shortcuts.get(a.id)){
          const chip=document.createElement('span');chip.className='shortcut-chip';
          const change=document.createElement('button');change.className='chip-key';change.textContent=recordingShortcut?.id===a.id&&recordingShortcut.previous===combo?'Press keys…':comboLabel(combo);change.title='Change '+comboLabel(combo);change.onclick=()=>startShortcutRecord(a.id,combo);
          const remove=document.createElement('button');remove.className='chip-remove';remove.textContent='×';remove.title='Remove '+comboLabel(combo);remove.setAttribute('aria-label','Remove '+comboLabel(combo)+' from '+a.label);remove.onclick=()=>{shortcuts.unbind(a.id,combo);shortcutStatus('Removed '+comboLabel(combo)+' from “'+a.label+'”.');};
          chip.append(change,remove);keys.append(chip);
        }
        if(!shortcuts.get(a.id).length&&!(recordingShortcut?.id===a.id)){const none=document.createElement('i');none.className='shortcut-none';none.textContent='Unassigned';keys.append(none);}
        const add=document.createElement('button');add.className='chip-add';add.textContent=recordingShortcut?.id===a.id&&!recordingShortcut.previous?'Press keys…':'+';add.title='Add a shortcut for '+a.label;add.onclick=()=>startShortcutRecord(a.id,null);keys.append(add);
        const reset=document.createElement('button');reset.className='chip-reset';reset.textContent='↺';reset.title='Restore the default for '+a.label;reset.onclick=()=>{shortcuts.resetAction(a.id);shortcutStatus('“'+a.label+'” restored to its default.');};
        row.append(label,keys,reset);section.append(row);
      }
      host.append(section);
    }
    const space=shortcuts.get('anim.key').includes('Space')?'anim.key':shortcuts.get('anim.play').includes('Space')?'anim.play':'';$('#space-action').value=space;
  }
  function startShortcutRecord(id,previous){pendingConflict=null;$('#shortcut-conflict').hidden=true;recordingShortcut={id,previous};const a=shortcuts.byId.get(id);shortcutStatus('Press the new shortcut for “'+a.label+'”'+(a.hold?' (single key; modifiers are allowed on their own)':'')+'. Esc cancels.');renderShortcutList();$(`#shortcut-list .shortcut-row[data-action="${id}"]`)?.querySelector('.chip-add')?.focus();}
  function tryBind(id,combo,previous,replace=false){
    const result=shortcuts.bind(id,combo,{replace,previous});const a=shortcuts.byId.get(id);
    if(result.ok){recordingShortcut=null;pendingConflict=null;$('#shortcut-conflict').hidden=true;shortcutStatus(comboLabel(combo)+' now runs “'+a.label+'”'+(result.conflicts.length?' (removed from '+result.conflicts.map(c=>'“'+c.label+'”').join(', ')+')':'')+'.'+(a.hold&&combo==='Ctrl'?' Note: browsers close the tab on Ctrl+W, so avoid flying forward while holding Ctrl.':''));renderShortcutList();return;}
    if(result.error){shortcutStatus(result.error,true);return;}
    pendingConflict={id,combo,previous};$('#shortcut-conflict-text').textContent=comboLabel(combo)+' is already used by '+result.conflicts.map(c=>'“'+c.label+'” ('+CONTEXT_LABELS[c.context]+')').join(', ')+'. Replace it?';$('#shortcut-conflict').hidden=false;$('#shortcut-replace').focus();
  }
  $('#shortcut-replace').onclick=()=>{const p=pendingConflict;if(p)tryBind(p.id,p.combo,p.previous,true);};
  $('#shortcut-cancel').onclick=()=>{pendingConflict=null;recordingShortcut=null;$('#shortcut-conflict').hidden=true;shortcutStatus('Change canceled. Nothing was modified.');renderShortcutList();};
  document.addEventListener('keydown',e=>{
    if(!recordingShortcut||!$('#shortcuts-dialog').open)return;e.preventDefault();e.stopPropagation();
    const a=shortcuts.byId.get(recordingShortcut.id),key=keyName(e);
    if(key==='Escape'&&!e.ctrlKey&&!e.altKey&&!e.shiftKey){recordingShortcut=null;shortcutStatus('Recording canceled.');renderShortcutList();return;}
    if(isModifierName(key)&&!a.hold)return; // wait for the main key
    tryBind(a.id,a.hold?key:comboFromEvent(e),recordingShortcut.previous);
  },true);
  $('#shortcuts-dialog').addEventListener('cancel',e=>{if(recordingShortcut||pendingConflict){e.preventDefault();recordingShortcut=null;pendingConflict=null;$('#shortcut-conflict').hidden=true;shortcutStatus('Recording canceled.');renderShortcutList();}});
  $('#shortcuts-dialog').addEventListener('close',()=>{recordingShortcut=null;pendingConflict=null;$('#shortcut-conflict').hidden=true;});
  $('#space-action').onchange=e=>{const choice=e.target.value;shortcuts.unbind('anim.key','Space');shortcuts.unbind('anim.play','Space');if(choice){const r=shortcuts.bind(choice,'Space',{replace:true});shortcutStatus('Space now runs “'+shortcuts.byId.get(choice).label+'”'+(r.conflicts.length?' (removed from '+r.conflicts.map(c=>'“'+c.label+'”').join(', ')+')':'')+'.');}else shortcutStatus('Space does nothing while editing (it still flies up in navigation mode).');};
  function saveFly(){try{localStorage.setItem('studioFlyV1',JSON.stringify({speed:nav.speed,sensitivity:nav.sensitivity,invert:nav.invert}));}catch(e){}}
  function syncFlyUI(){$('#fly-speed').value=nav.speed;$('#fly-speed-value').textContent=nav.speed;$('#fly-sensitivity').value=nav.sensitivity;$('#fly-sensitivity-value').textContent=nav.sensitivity.toFixed(1)+'×';$('#fly-invert').checked=nav.invert;}
  $('#fly-speed').oninput=e=>{nav.speed=clamp(+e.target.value||6,1,30);syncFlyUI();saveFly();};
  $('#fly-sensitivity').oninput=e=>{nav.sensitivity=clamp(+e.target.value||1,.5,3);syncFlyUI();saveFly();};
  $('#fly-invert').onchange=e=>{nav.invert=e.target.checked;saveFly();};
  $('#shortcuts-reset').onclick=()=>{shortcuts.resetAll();shortcutStatus('All shortcuts restored to their defaults.');};
  function openShortcuts(){$('#project-menu').hidden=true;recordingShortcut=null;shortcutStatus('');syncFlyUI();renderShortcutList();$('#shortcuts-dialog').showModal();}
  $('#open-shortcuts').onclick=openShortcuts;$('#help-shortcuts').onclick=()=>{$('#help-dialog').close();openShortcuts();};
  const changelog=initChangelog();
  $('#open-changelog').onclick=()=>{projectMenu.hidden=true;changelog.open();};
  $('#help-changelog').onclick=()=>{$('#help-dialog').close();changelog.open();};
  shortcuts.onChange(()=>{refreshShortcutHints();if($('#shortcuts-dialog').open)renderShortcutList();});
  refreshShortcutHints();syncFillUI();

  function resize(){
    const width=viewport.clientWidth,height=viewport.clientHeight;if(!width||!height)return;
    if(!recording&&!renderSuspended){renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();cameraWorkspace.editor.aspect=width/height;cameraWorkspace.editor.updateProjectionMatrix();}
    $('#viewport-size').textContent=`${canvas.width} × ${canvas.height}`;
  }
  new ResizeObserver(()=>{const bar=$('.viewport-toolbar');$('.viewport-label').style.top=(bar.offsetTop+bar.offsetHeight+9)+'px';}).observe($('.viewport-toolbar'));
  new ResizeObserver(resize).observe(viewport);addEventListener('resize',resize);resize();
  // Tiny asset thumbnail is sampled from our recreated skin, not the reference screenshot.
  {const c=document.createElement('canvas');c.width=c.height=8;c.getContext('2d').drawImage(textures.bob.image,8,8,8,8,0,0,8,8);skinThumb=c.toDataURL();}
  updateLight();syncLightUI();syncAudioUI();selectObject(bob);showInspector('object');refreshAll();syncFov();historyUI();
  const clock=new THREE.Clock();let timeSinceStart=0,waterClock=0;
  function animate(){
    requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.25);frames++;if(renderSuspended||loadingProject||recording||(!timeline.playing&&($('#code-dialog').open||$('#prompt-dialog').open)))return;timeSinceStart+=dt;waterClock=timeline.playing?timeline.time:waterClock+dt;setWaterTime(waterClock);if(!timeline.playing)updateAssetAnimations(timeSinceStart);
    if(timeline.playing){
      const now=performance.now();timeline.time+=Math.max(0,(now-playbackLast)/1000);playbackLast=now;
      if(timeline.time>=timeline.duration){
        if(timeline.loop){timeline.time%=timeline.duration;if($('#preview-audio').checked&&!recording)soundtrack.preview(timeline.time,timeline.duration).catch(()=>{});}
        else{timeline.time=timeline.duration;applyAtTime(timeline.time);setPlaying(false);}
      }
      applyAtTime(timeline.time);updateTimeUI();
    }else{
      for(const r of objects){const c=r.character;if(c&&c.live)applyPose(c,presetPose(c.preset,timeSinceStart*c.speed,true));}
      for(const r of objects)if(r.emitter)r.emitter.update(timeSinceStart);
      {const now=performance.now();updateNav(Math.min(.5,(now-(nav.last||now))/1000));nav.last=now;}relaxPolar();
      // A sampled camera pose (including roll) is authoritative until navigation
      // starts. Idle OrbitControls.update() would erase that orientation and
      // introduce tiny position drift after a seek or video export.
      if(orbit.enabled&&!gizmo.dragging&&!nav.active&&viewOverride)orbit.update();
    }
    for(const r of objects){if(r.mixer&&r.animPlaying)r.mixer.update(dt);if(r.character?.markers.visible)applyPose(r.character,r.character.displayPose);}
    updateOnion();updatePartHighlights();
    if(selected){
      ring.visible=!!selected.character;ring.position.set(selected.root.position.x,world.heightAt(selected.root.position.x,selected.root.position.z)+.013,selected.root.position.z);ring.scale.setScalar(selected.root.scale.x);
      selectionBox.visible=!selected.character&&!timeline.playing;if(selectionBox.visible)selectionBox.setFromObject(selected.root);
    }else{ring.visible=selectionBox.visible=false;}
    if(cameraWorkspace.mode==='scene'){if(timeline.playing&&nav.active)updateNav(dt);if(cameraWorkspace.orbit.enabled&&!gizmo.dragging)cameraWorkspace.orbit.update();}
    cameraWorkspace.update();
    updateLightsAtTime(timeline.playing?timeline.time:timeSinceStart);
    setLightVisualsHidden(timeline.playing||!!recording||state.clean);
    renderer.render(scene,viewCamera());
  }
  animate();
  $('#loader').classList.add('gone');setTimeout(()=>$('#loader').remove(),500);
  // ── Dock: small round buttons open the studio menus as drawers ──
  function syncDock(){$$('.dock-btn[data-panel]').forEach(b=>{const on=document.body.classList.contains(PANEL_CLASS[b.dataset.panel]);b.classList.toggle('active',on&&(b.dataset.panel!=='inspector'||!b.dataset.tab||b.dataset.tab===state.inspector));});}
  function closePanels(){document.body.classList.remove('panel-library','panel-inspector','panel-timeline');syncDock();}
  // In phone mode panels are full-screen: whenever the canvas is needed (painting,
  // sculpting, ghost placement), the panel steps away so the scene owns the screen.
  function touchClosePanels(){if(document.body.dataset.device==='touch')closePanels();}
  $$('.panel-close').forEach(b=>b.onclick=()=>{closePanels();resize();});
  $$('.dock-btn[data-panel]').forEach(b=>b.onclick=()=>{
    const cls=PANEL_CLASS[b.dataset.panel],was=document.body.classList.contains(cls);
    closePanels();
    if(!was){document.body.classList.add(cls);if(b.dataset.panel==='inspector')showInspector(b.dataset.tab||state.inspector);}
    syncDock();resize();
  });
  const projectMenu=$('#project-menu');
  $('#open-project-menu').onclick=e=>{e.stopPropagation();projectMenu.hidden=!projectMenu.hidden;};
  projectMenu.addEventListener('click',()=>{projectMenu.hidden=true;});
  addEventListener('pointerdown',e=>{if(!projectMenu.hidden&&!e.target.closest('#project-menu,#open-project-menu'))projectMenu.hidden=true;},true);
  // ── Device gate: adapt menus, sizes and gestures to computer or phone ──
  const deviceDialog=$('#device-dialog');
  function applyDevice(dev,remember){
    document.body.dataset.device=dev;
    try{if(remember)localStorage.setItem('studioDevice',dev);else localStorage.removeItem('studioDevice');}catch(e){}
    $('#device-switch').innerHTML=icon(dev==='touch'?'phone':'desktop');
    $('#viewport-hint').innerHTML=dev==='touch'?'One finger orbits <b>·</b> Pinch to zoom <b>·</b> Two fingers pan <b>·</b> Tap to select':'Drag to orbit <b>·</b> Scroll to zoom <b>·</b> Click to select';
  }
  function openDeviceDialog(){
    const coarse=matchMedia('(pointer:coarse)').matches;
    $('#choose-touch').classList.toggle('suggested',coarse);$('#choose-desktop').classList.toggle('suggested',!coarse);
    deviceDialog.showModal();
  }
  for(const [id,dev] of [['choose-desktop','desktop'],['choose-touch','touch']])$('#'+id).onclick=()=>{applyDevice(dev,$('#device-remember').checked);deviceDialog.close();toast(dev==='touch'?'Interface adapted to touch: big buttons and full-screen menus.':'Interface adapted to computer: shortcuts and compact menus.');};
  $('#device-switch').onclick=()=>openDeviceDialog();
  try{if(localStorage.getItem('studioOnion')==='0'){state.onion=false;$('#onion-skin').checked=false;}}catch(e){}
  // Phone: keep the focused field in view above the virtual keyboard — the panel
  // owning the screen is the whole point, so the field must never hide behind it.
  document.addEventListener('focusin',e=>{
    if(document.body.dataset.device!=='touch')return;
    const t=e.target;if(!t.matches||!t.matches('input,select,textarea'))return;
    const fix=()=>{try{t.scrollIntoView({block:'center',behavior:'smooth'});}catch(err){}};
    setTimeout(fix,80);setTimeout(fix,400);
  });
  let savedDevice=null;try{savedDevice=localStorage.getItem('studioDevice');}catch(e){}
  // savedDevice is already remembered; never remove it (the app would forget the
  // user's choice on every visit), only fall back to the choice dialog.
  if(savedDevice)applyDevice(savedDevice,true);else openDeviceDialog();
  // Public debug API is also used by the real-browser regression suite.
  window.STUDIO={fullProjectData,THREE,interpolateRotation,scene,camera,cameraWorkspace,switchCameraMode,editAnimationCamera,renderer,orbit,gizmo,world,objects,camTrack,timeline,light,state,blockDefs,toolNames,
    video:{start:startRecording,cancel:stopRecording,get result(){return videoResult;},get busy(){return!!recording;}},
    get selected(){return selected;},get frames(){return frames;},get ready(){return frames>2;},get recording(){return!!recording;},catalog,itemDefs,getBlockPrototype,
    select:selectObject,setMode,setScope,selectedTarget,selectTerrainBlock,addProp,sceneHit,soundtrack,seek,setPlaying,updateLight,addPoseKey,addCameraKey,projectData,loadProject,parseModel,voxelise,equip,applyPose,neutralPose,presetPose,
    get projectDirty(){return projectDirty;},saveRecovery,markDirty,timelineView,zoomTimeline,serializeRecord,handleFiles,undo,redo,frameScene,focusObject,refreshAll,editBlock,cellFromHit,history,cleanRender,actorSnapshot,restoreActor,makeTool,toolTextureName,setToolLighting,applyObjectKey,applyPendingEdits,revertEdit,keysOf,poseState,generateSceneCode:()=>codeBridge.generateSceneCode(),
    zone:{get from(){return zone.from;},get to(){return zone.to;},get cells(){return zone.cells;},get plan(){return zone.plan;},get config(){return zoneCfg;},select:zoneSelect,clear:zoneClear,refresh:zoneRefreshUI},
    cinematicBuild,MAX_ZONE_BLOCKS,bbmodel,exportBBModel,placeSchematic,
    shortcuts,keyframeSelection,rigAdapter,
    nav:{get active(){return nav.active;},set:setNavMode,lookBy,dolly:dollyNav,update:updateNav,release:releaseNavKeys,angles:lookAngles,state:nav,get maxPolar(){return orbit.maxPolarAngle;}},
    keys:{get selection(){return state.keySel;},set selection(v){state.keySel=v;refreshTimeline();},get clipboard(){return keyClipboard;},active:activeSelectionKeys,copy:copySelectedKeys,paste:pasteClipboardKeys,duplicate:duplicateSelectedKeys,remove:deleteSelectedKeys,selectAll:selectAllKeysInTrack,clear:clearKeySelection,ease:setSelectionEase},
    parts:{pick:pickPart,all:selectAllParts,get selected(){return selectedParts();},detach:setPartsDetached,toggleDetach:toggleDetachSelected,proxy:partProxy},
    multi:{get selected(){return state.multi.slice();},get proxy(){return multiProxy;},toggle:toggleMultiMember,clear:clearMulti,selectAll:selectAllSceneObjects,apply:()=>updateMultiMembers(),record:recordGroupChange},
    groups:{get list(){return groups.map(g=>({...g}));},create:createGroupFromSelection,ungroup:ungroupSelection,rename:(g,name)=>renameGroup(groups.find(x=>x.id===g?.id)||g,name),select:(g)=>selectGroupMembers(groups.find(x=>x.id===g?.id)||g),members:groupMembers,of:groupOf},
    settings:{get data(){return clone(studioSettings);},sync:syncSettingsUI,applyOverrides:()=>applyGlobalMaterialOverrides(objects,studioSettings,{textures,imageAssets})},
    lights:{attach:attachManagedLight,apply:applyRecordLight,normalize:normalizeLightConfig,get emitterLights(){return emitterLightCount();},get presets(){return clone(LIGHT_PRESETS);}},
    materials:{apply:(root,spec)=>applySpecToRoot(root,spec,{textures,imageAssets}),restore:restoreOriginalMaterials,normalize:normalizeMaterialSpec},
    appearance:{apply:applyAppearance,normalize:normalizeAppearance,summary:appearanceSummary},
    mobs:{get audit(){return MOB_AUDIT;}},
    bob:{openDialog:openBobDialog,add:addBob},
    meshEditor:{open:openMeshEditor,finish:finishMeshFromEditor,assets:()=>meshAssetsCache.slice(),refresh:refreshMeshAssetsCache,addAsset:addMeshAssetToScene,extract:extractMeshParts},
    fill:{state:state.fill,toggle:toggleFill,commit:commitFill,box:fillBox,resolvePlane,cancel:cancelFill,get drag(){return fillDrag;},preview:fillPreview}};
  const codeCatalog={blocks:Object.entries(blockDefs).filter(([id,d])=>d.available).map(([id,d])=>({id,label:d.label,root:d.root,solid:d.solid,surfaceHeight:d.surfaceHeight})),blockAliases:catalog.blockAliases,tools:toolNames.slice(),inventoryTools:catalog.itemOrder.filter(n=>itemDefs[n].available&&itemDefs[n].kind==='item'),sourceModels:catalog.sourceModels.map(m=>m.asset),lights:clone(LIGHTS),textures:Object.keys(textures)};
  const codeBridge={catalog:codeCatalog,snapshot:captureAIScene,apply:applyAIPlan,
    generateSceneCode:()=>generateSceneCode({snapshot:captureAIScene(),catalog:codeCatalog,cameraKeys:clone(camTrack.keys),cameraSmooth:camTrack.smooth,sunKeys:clone(light.keys||[]),timelineState:{duration:timeline.duration,fps:timeline.fps,loop:timeline.loop,cameraEnabled:timeline.cameraEnabled},editorVersion:'5.0.0'}),
    onSourceChange:()=>markDirty(),
    sceneFileName:()=>safeName(sceneName).replace(/\s+/g,'-').toLowerCase()||'bloxd-scene',
    prepare:()=>{if(recording){toast('Stop recording first.');return false;}finishInputEdit();setPlaying(false);return true;}};
  window.STUDIO.code=initCodeStudio(codeBridge);
  projectManager=new SceneProject({
    capture:projectData,load:loadScene,rename:setSceneName,changed:markDirty,
    script:()=>$('#code-source').value,setScript:source=>{window.STUDIO.code.setSource?.(source);},
    prepare:()=>{finishInputEdit();setPlaying(false);applyPendingEdits();soundtrack.stopPreview();},
    blocked:()=>!!recording||importBusy||!!filmWorkspace?.busy
  });
  projectManager.active.script=$('#code-source').value;
  const sceneRenderer=new FilmSceneRenderer(renderer,{baseBlockMaps:id=>customBlockTex.get(id)?.orig||null});
  filmWorkspace=initFilmWorkspace({project:projectManager,sceneRenderer,bridge:{
    prepare:()=>{finishInputEdit();setPlaying(false);applyPendingEdits();soundtrack.stopPreview();setNavMode(false);},
    suspend:()=>{if(!renderSuspended)suspendedRatio=renderer.getPixelRatio();renderSuspended=true;},
    resume:()=>{renderSuspended=false;renderer.setPixelRatio(suspendedRatio||Math.min(devicePixelRatio,1.75));suspendedRatio=null;updateLight();resize();},
    changed:markDirty,toast,
    timing:async(duration,fps)=>{timeline.duration=duration;timeline.fps=fps;timeline.time=Math.min(timeline.time,duration);refreshAll();markDirty();}
  }});
  window.STUDIO.filmmaking=filmWorkspace;
  const prompts=initPromptBuilder(codeBridge.catalog);
  initTours({prompts,code:window.STUDIO.code,syncDock,resize});
  // Plan compiler shared with the Code Editor (no separate UI): exposed for catalog regression checks.
  window.STUDIO.ai={compile:(plan,mode='edit')=>compilePlan(plan,captureAIScene(),codeBridge.catalog,mode),context:()=>makeSceneContext(captureAIScene(),codeBridge.catalog)};
}
main().catch(e=>{console.error(e);$('#load-message').textContent='Could not start the 3D editor: '+e.message+'. Please try a WebGL-capable browser.';});
