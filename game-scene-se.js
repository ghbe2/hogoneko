'use strict';
(() => {
 const rustle=new Audio('assets/audio/se/rustle.mp3'),crowd=new Audio('assets/audio/se/crowd.mp3');
 rustle.preload='auto';crowd.preload='metadata';crowd.loop=true;
 let unlocked=false,lastRustle=-Infinity,plays=0,active=false;
 function venue(s){return !titleScreenOpen&&(s.campaign.phase==='graduation'||s.campaign.phase==='result'&&s.campaign.outcome==='adopted')}
 function stop(a){a.pause();a.currentTime=0}
 function sync(s){const next=venue(s);if(!next||document.hidden){if(active)stop(crowd);active=false}else if(unlocked&&crowd.paused){active=true;crowd.play().catch(()=>{active=false})}if(titleScreenOpen||s.campaign.phase!=='field'||document.hidden)stop(rustle)}
 function rustleNow(){if(!unlocked||document.hidden||titleScreenOpen||gameState.campaign.phase!=='field'||performance.now()-lastRustle<700)return;lastRustle=performance.now();rustle.currentTime=0;rustle.play().then(()=>{plays++}).catch(()=>{})}
 for(const type of ['animationstart','animationiteration'])document.addEventListener(type,e=>{if(['encounter-rustle','encounter-rustle-strong','encounter-wait-rustle','trap-shake'].includes(e.animationName))rustleNow()});
 const prior=render;render=function(s){const result=prior(s);sync(s);return result};
 function activate(){unlocked=true;sync(gameState)}
 document.addEventListener('pointerup',activate,{capture:true,passive:true});document.addEventListener('keydown',activate,{capture:true});
 function suspend(){stop(crowd);stop(rustle);active=false}
 document.addEventListener('visibilitychange',()=>document.hidden?suspend():sync(gameState));window.addEventListener('pagehide',suspend);window.addEventListener('pageshow',()=>sync(gameState));
 window.GameSceneSe={rustle,crowd,venue,get plays(){return plays}};
})();
