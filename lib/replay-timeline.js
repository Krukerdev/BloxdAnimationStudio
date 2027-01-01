import { reduceReplaySamples, REPLAY_TICKS_PER_SECOND } from './bloxd-replay.js';

/** Convert replay samples to the studio's ordinary transform/pose key shape. */
export function replayTimelineKeys(samples,{optimization=0,maxTime=7200,pose=null}={}){
  const list=(Array.isArray(samples)?samples:[]).filter(sample=>sample&&Number.isFinite(sample.tick)&&sample.tick/REPLAY_TICKS_PER_SECOND<=maxTime);
  const reduced=reduceReplaySamples(list,{optimization});
  return reduced.map(sample=>({
    time:sample.tick/REPLAY_TICKS_PER_SECOND,
    position:[sample.x,sample.y,sample.z],
    rotation:[0,sample.yaw||0,0],
    scale:[1,1,1],
    ...(pose?{pose:pose(sample),held:null}:{}),
  }));
}
