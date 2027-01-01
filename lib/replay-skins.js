import * as THREE from 'three';
import { pixelTexture } from './assets.js';

// Replay cosmetics contain either a URL, a data URL, or occasionally bare
// base64 PNG data. Only images are accepted; names and other cosmetic strings
// must never be passed to an ImageLoader.
export function normalizeReplaySkinURL(value){
  if(typeof value !== 'string')return null;
  const source=value.trim();
  if(!source)return null;
  if(/^https?:\/\//i.test(source)||source.startsWith('data:image/'))return source;
  // A bare base64 payload is accepted only when it looks like a substantial
  // PNG/JPEG payload, not when a player merely has a long username.
  if(source.length>128&&/^[A-Za-z0-9+/]+={0,2}$/.test(source))return 'data:image/png;base64,'+source;
  return null;
}

/**
 * Load a replay skin without allowing a bad remote image to break the import.
 * The image is copied to a local canvas and returned as a data URL as well as a
 * texture, so the existing project serializer can embed it and .bbmodel export
 * can read the same image. Any failure resolves to null (the caller keeps the
 * default Bloxd character texture).
 */
export function loadReplaySkin(value){
  const source=normalizeReplaySkinURL(value);
  if(!source||typeof document==='undefined')return Promise.resolve(null);
  return new Promise(resolve=>{
    let settled=false;
    const done=result=>{if(settled)return;settled=true;resolve(result);};
    const loader=new THREE.ImageLoader();
    loader.setCrossOrigin('anonymous');
    try{
      loader.load(source,image=>{
        try{
          // The studio rig uses the standard 64 × 64 atlas. Other image sizes
          // would crop incorrectly, so use the safe default instead.
          if(!image||image.width!==64||image.height!==64){done(null);return;}
          const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;
          const context=canvas.getContext('2d');
          if(!context){done(null);return;}
          context.clearRect(0,0,64,64);context.drawImage(image,0,0,64,64);
          const data=canvas.toDataURL('image/png');
          if(!data.startsWith('data:image/')){done(null);return;}
          const texture=new THREE.Texture(canvas);texture.needsUpdate=true;pixelTexture(texture);
          done({texture,data});
        }catch{done(null);}
      },undefined,()=>done(null));
    }catch{done(null);}
  });
}
