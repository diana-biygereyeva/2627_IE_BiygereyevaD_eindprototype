// Regressietest: de tweede track moet AL bij START stil afspelen.
// De level-3-overgang mag nooit opnieuw play() hoeven te vragen (Safari).
const assert = require('node:assert/strict');
const {maakMuziekRegeling, MUZIEK_BESTAND} = require('../music.js');
let tijd=0, volgende=0, gebaar=false, auxPlays=0;
const timers=new Map();
const klok={
  nu:()=>tijd,
  later(fn,ms){const id=++volgende;timers.set(id,{fn,at:tijd+ms});return id;},
  stop(id){timers.delete(id);}
};
function maakAudio({alleenGebaar=false}={}){
  let src='';
  return {
    volume:1,muted:false,paused:true,loop:false,currentTime:0,currentSrc:'',duration:100,readyState:4,
    get src(){return src;}, set src(waarde){src=waarde;this.currentSrc=waarde;this.currentTime=0;this.paused=true;},
    load(){this.currentSrc=src;this.currentTime=0;},
    play(){
      if(alleenGebaar){auxPlays++;if(!gebaar)return Promise.reject(new Error('Safari: play() buiten gebaar geweigerd'));}
      this.paused=false;return Promise.resolve();
    },
    pause(){this.paused=true;}
  };
}
const hoofd=maakAudio();
const vervolg=maakAudio({alleenGebaar:true});
const icoon={};
const knop={addEventListener(){},setAttribute(){}};
async function vooruit(ms){
  const eind=tijd+ms;
  for(;;){
    const [id, timer]=[...timers.entries()].sort((a,b)=>a[1].at-b[1].at)[0]||[];
    if(!timer||timer.at>eind)break;
    tijd=timer.at;timers.delete(id);timer.fn();await Promise.resolve();await Promise.resolve();
  }
  tijd=eind;await Promise.resolve();await Promise.resolve();
}
(async()=>{
  const m=maakMuziekRegeling({audio:hoofd,audioVervolg:vervolg,knop,icoon,klok});
  m.activeer(); await vooruit(1500);
  gebaar=true;
  let start=0;
  m.beginSpel(()=>start++);
  gebaar=false;
  await vooruit(1500);
  assert.equal(start,1);
  assert.equal(auxPlays,1,'029 moet EXACT 1x worden gestart, bij START');
  assert.equal(vervolg.paused,false);
  assert.equal(vervolg.volume,0,'029 moet vóór de level-3-oplossing onhoorbaar zijn');
  assert.equal(hoofd.src,MUZIEK_BESTAND.puzzel);
  assert.equal(m.status().track,'puzzel');
  m.puzzelOpgelost(1);m.uitleg();await vooruit(700);
  assert.equal(vervolg.volume,0);
  assert.equal(hoofd.volume,.45);
  // GEEN gebruikersgebaar: Safari zou een nieuwe play() weigeren.
  m.puzzelOpgelost(2);
  assert.equal(hoofd.src,MUZIEK_BESTAND.puzzel,"level 2 mag 029 niet starten");
  assert.equal(vervolg.volume,0);
  m.puzzelOpgelost(3);
  assert.equal(auxPlays,1,'029 mag bij oplossen GEEN tweede play() vragen');
  assert.equal(hoofd.paused,true);
  assert.equal(vervolg.currentTime,0,'029 begint bij eerste noot');
  await vooruit(300);
  assert.equal(vervolg.volume,.45);
  assert.equal(hoofd.volume,0);
  assert.equal(m.status().track,'vervolg');
  assert(m.status().geladen.endsWith('omori-029-extended-v2.m4a'));
  m.transformatie();await vooruit(400);assert.equal(vervolg.volume,.12);
  m.uitleg();await vooruit(700);assert.equal(vervolg.volume,.45);
  m.puzzelOpgelost(3);assert.equal(auxPlays,1);
  m.whoosh(false);await vooruit(250);assert.equal(vervolg.volume,0);
  m.volgendLevel();await vooruit(700);assert.equal(vervolg.volume,.45);
  console.log('OK — 029 wordt alvast stil gestart bij START. Op level-3-oplossing schakelt muziek zonder nieuwe play(), ook zonder Safari-gesture.');
})().catch(err=>{console.error(err);process.exitCode=1;});
