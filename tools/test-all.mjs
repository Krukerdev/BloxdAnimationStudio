// All maintained regression suites, sequentially: software WebGL tests should
// not compete for GPU/CPU. A local server (npm start) is required for browsers.
// Usage: npm run test:all [-- pure|legacy|extended|film|offline ...]
import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');process.chdir(root);
const groups={
 pure:['code-studio-unit','v41-unit','project-format','features-v5-unit','anim-clips-smoke','armor-smoke','bloxdschem-smoke','cinematic-build-smoke','fx-smoke','prefabs-smoke','render-dist-smoke','terrain-brush-smoke','terrain-gen-smoke','video-editor-smoke','voxelforge-codec-smoke','script-v5-unit','filmmaking-unit','bbmodel-unit'],
 legacy:['studio','refinements','keyframe-fix','code-studio-browser','workspace-upgrade-browser','video-motion','catalog','workflow-browser','v41-features-browser','studio-upgrade-browser','timeline-density-browser','features-v5-browser'],
 extended:['bbmodel-browser','browser-smoke','camera-object-browser','changelog-browser','final-integration-browser','multi-object-browser','scene-to-code-browser','timeline-panel-browser'],
 film:['script-v5-browser','filmmaking-browser','film-rendering-browser','film-editing-browser'],
 offline:['offline-v2','offline-and-demo']
};
const chosen=process.argv.slice(2);if(!chosen.length)chosen.push(...Object.keys(groups));
if(chosen.some(g=>!groups[g]))throw Error('Choose: '+Object.keys(groups).join(', '));
const out='tests/results';fs.mkdirSync(out,{recursive:true});
const report={started:new Date().toISOString(),version:JSON.parse(fs.readFileSync('package.json')).version,groups:chosen,results:[],notApplicable:[{file:'tests/gemini.mjs',reason:'Historical external Gemini UI test; that UI was already removed before this branch. No keys or external AI requests are used by the current app.'}]};
const filename=out+'/all-tests-'+chosen.join('-')+'.json';
function record(name,run){
 const log=out+'/'+name+'-runner.log',fd=fs.openSync(log,'w'),start=performance.now();let result;
 try{result=run(fd);}catch(error){result={status:1,error};fs.writeSync(fd,String(error.stack||error));}finally{fs.closeSync(fd);}
 const pass=result.status===0,entry={name,pass,seconds:+((performance.now()-start)/1000).toFixed(2),log};if(result.error)entry.error=String(result.error);report.results.push(entry);
 console.log((pass?'PASS ':'FAIL ')+name+' ('+entry.seconds+'s)');if(!pass)console.log(fs.readFileSync(log,'utf8').split('\n').slice(-24).join('\n'));
 fs.writeFileSync(filename,JSON.stringify(report,null,2));return pass;
}
function run(name,args,timeout=1200000){return record(name,fd=>spawnSync(process.execPath,args,{env:process.env,stdio:['ignore',fd,fd],timeout}));}
run('reference-check',['tools/script/reference.mjs','--check']);run('schema-check',['tools/script/schema.mjs','--check']);run('script-reference',['tests/script-reference.mjs']);
for(const group of chosen){
 if(group==='offline'&&!run('standalone-build',['build.mjs']))continue;
 for(const name of groups[group]){
  let file='tests/'+name+'.mjs';
  if(group==='pure'){
   const bundled='node_modules/.test-all-'+name+'.mjs';
   try{await build({entryPoints:[file],bundle:true,platform:'node',format:'esm',alias:{three:path.join(root,'vendor/three.module.js')},outfile:bundled,logLevel:'silent'});file=bundled;}
   catch(e){record(name,()=>{throw e;});continue;}
  }
  run(name,[file]);
 }
}
report.finished=new Date().toISOString();report.passed=report.results.every(r=>r.pass);fs.writeFileSync(filename,JSON.stringify(report,null,2));console.log(report.results.filter(r=>r.pass).length+'/'+report.results.length+' suites passed; '+filename);process.exitCode=report.passed?0:1;
