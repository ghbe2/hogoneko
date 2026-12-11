'use strict';
// One persistent player: rendering and cat switching must never restart music.
(() => {
 if(new URLSearchParams(location.search).get('bgm')==='off')return;
 const tracks={room:['room'],opening:['opening'],town:['town'],shop:['shop'],clinic:['clinic'],center:['center']};
 const audio=new Audio();audio.preload='metadata';audio.volume=0;
 let desired=null,current=null,unlocked=false,frame=0,serial=0,blocked=false;
 const volume=.35;
 function scene(s){
  if(titleScreenOpen||s.campaign.phase==='story')return 'opening';
  const p=s.campaign.phase;
  if(['room','intake'].includes(p))return 'room';
  if(['field','trapInspect','graduation','result'].includes(p))return null;
  if(p==='town')return 'town';
  if(['clinic','surgery'].includes(p))return 'clinic';
  if(p==='shop')return s.campaign.shopId==='clinic'?'clinic':s.campaign.shopId==='plaza'?'center':'shop';
  return null;
 }
 function fade(to,done){cancelAnimationFrame(frame);const start=performance.now(),from=audio.volume;function tick(now){const t=Math.max(0,Math.min(1,(now-start)/400));audio.volume=from+(to-from)*t;if(t<1)frame=requestAnimationFrame(tick);else if(done)done()}frame=requestAnimationFrame(tick)}
 function play(token){const promise=audio.play();if(promise)promise.then(()=>{if(token!==serial)return;if(document.hidden){audio.pause();return}blocked=false;fade(volume)}).catch(()=>{if(token===serial)blocked=true})}
 function change(){
  if(!unlocked||document.hidden)return;
  const token=++serial;
  const load=()=>{if(token!==serial)return;audio.pause();current=desired;if(!current)return;audio.src='assets/audio/bgm/'+tracks[current][0]+'.mp3';audio.loop=true;audio.volume=0;play(token)};
  if(!audio.paused)fade(0,load);else load();
 }
 function sync(s){
  const next=scene(s);
  if(next===desired)return;
  desired=next;
  if(next===null){pause();current=null;return}
  change();
 }
 const previous=render;render=function(s){const result=previous(s);sync(s);return result};
 function activate(){unlocked=true;sync(gameState);if(document.hidden)return;if(current!==desired)change();else if(current&&audio.paused)play(++serial)}
 document.addEventListener('pointerup',activate,{capture:true,passive:true});document.addEventListener('keydown',activate,{capture:true});

 function pause(){++serial;cancelAnimationFrame(frame);audio.pause();audio.volume=0}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else if(unlocked){if(current!==desired)change();else if(current)play(++serial)}});
 window.addEventListener('pagehide',pause);window.addEventListener('pageshow',()=>{if(unlocked&&!document.hidden)activate()});
 window.GameBgm={audio,scene,get state(){return {desired,current,blocked}},pause};
})();
