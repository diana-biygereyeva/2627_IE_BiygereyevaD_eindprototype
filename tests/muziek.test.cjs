// Test de echte muziekcontroller met een deterministische klok en audio-double.
// Geen beschermde muziek afspelen/decoderen voor deze logische test.
const assert = require("node:assert/strict");
const {maakMuziekRegeling, MUZIEK_VOLUME:v, MUZIEK_TIJD:t, MUZIEK_BESTAND:b} = require("../music.js");

function omgeving({blokkeer = false, opgeslagen = null, trackDuur = {}, strikteSafari = false} = {}) {
  let tijd = 0, id = 0;
  const timers = new Map(), bronnen = [];
  let geweigerd = blokkeer, pogingen = 0, src = "", herhalingen = 0;
  let gebruikerActief = false, loads = 0;
  const storage = new Map();
  if (opgeslagen !== null) storage.set("van-ei-tot-kip-muziek-uit", opgeslagen);
  const audio = {
    volume: 1, muted: false, loop: false, paused: true, currentTime: 0, currentSrc: "", readyState: 4,
    get src(){return src;},
    set src(naam){assert(this.paused,"oude track moet gepauzeerd zijn");assert.equal(this.volume,0);src=naam;bronnen.push(naam);this.currentTime=0;this.paused=true;if(!strikteSafari||naam!==b.vervolg)this.currentSrc=naam;},
    load(){loads++;this.currentSrc=src;this.currentTime=0;this.paused=true;},
    play(){
      pogingen++;
      if(geweigerd)return Promise.reject(new Error("NotAllowedError"));
      if(strikteSafari&&src===b.vervolg){
        if(!gebruikerActief)return Promise.reject(new Error("NotAllowedError: play buiten pointerup"));
        if(this.currentSrc!==src)return Promise.reject(new Error("AbortError: oude bron nog geladen"));
      }
      this.paused=false;
      return Promise.resolve();
    },
    pause(){this.paused=true;}
  };
  const handlers={}, attrs={}, icoon={};
  const knop={addEventListener(n,fn){handlers[n]=fn;},setAttribute(n,val){attrs[n]=val;}};
  const klok={
    nu:()=>tijd,
    later(fn,ms){const key=++id;timers.set(key,{fn,at:tijd+ms});return key;},
    stop(key){timers.delete(key);}
  };
  const flush=async()=>{await Promise.resolve();await Promise.resolve();};
  // De mock bootst native HTMLAudioElement.loop na: geen play(), src-wissel
  // of klik bij het bereiken van de echte trackduur.
  function verstreken(ms){
    if(audio.paused)return;
    const duur=trackDuur[audio.src]??Infinity;
    audio.currentTime+=ms/1000;
    while(audio.currentTime>=duur){
      if(!audio.loop){audio.currentTime=duur;audio.paused=true;break;}
      audio.currentTime-=duur;
      herhalingen++;
    }
  }
  async function vooruit(ms){
    await flush();
    const einde=tijd+ms;
    while(true){
      const eerst=[...timers.entries()].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!eerst||eerst[1].at>einde)break;
      assert(eerst[1].at>=tijd);
      const delta=eerst[1].at-tijd;
      verstreken(delta);
      tijd=eerst[1].at;timers.delete(eerst[0]);eerst[1].fn();await flush();
    }
    verstreken(einde-tijd);
    tijd=einde;await flush();
  }
  const m=maakMuziekRegeling({audio,knop,icoon,klok,opslag:{
    getItem:k=>storage.get(k),setItem:(k,val)=>storage.set(k,val)
  }});
  return {m,audio,bronnen,icoon,attrs,storage,vooruit,flush,
    klikMute:()=>handlers.click(),toestaan:()=>{geweigerd=false;},
    gebruikersHandeling(fn){gebruikerActief=true;try{return fn();}finally{gebruikerActief=false;}},
    get loads(){return loads;},
    get pogingen(){return pogingen;},get herhalingen(){return herhalingen;},get aantalTimers(){return timers.size;}
  };
}
function bijna(x,y,tolerantie=.012){assert(Math.abs(x-y)<=tolerantie,`${x} ≈ ${y}`);}

(async()=>{
  const e=omgeving();
  const {m,audio,vooruit}=e;
  assert.equal(audio.loop,true);
  assert.equal(v.puzzel,.45);assert.equal(v.uitleg,.45);
  assert.equal(audio.src,b.menu);
  assert.equal(audio.volume,0);
  m.activeer();m.activeer();
  await vooruit(750);bijna(audio.volume,v.menu/2);
  await vooruit(750);assert.equal(audio.volume,v.menu);
  m.credits(true);await vooruit(150);bijna(audio.volume,.275);
  await vooruit(150);assert.equal(audio.volume,v.credits);
  m.credits(false);await vooruit(300);assert.equal(audio.volume,v.menu);
  assert.equal(e.pogingen,1);
  let start=0;
  m.beginSpel(()=>start++);m.beginSpel(()=>start++);
  await vooruit(300);bijna(audio.volume,v.menu/2);
  assert.equal(start,0);await vooruit(300);
  assert.equal(start,1);assert.equal(audio.src,b.puzzel);assert.equal(audio.volume,0);
  await vooruit(450);bijna(audio.volume,.225);await vooruit(450);
  assert.equal(audio.volume,v.puzzel);
  assert.deepEqual(e.bronnen,[b.menu,b.puzzel]);
  // Mute laat de tijd doorlopen en onthoudt het gekozen icoon.
  const tijd=audio.currentTime;
  e.klikMute();assert(audio.muted);assert(e.icoon.src.endsWith("music off.webp"));
  await vooruit(500);assert(audio.currentTime>tijd);
  assert.equal(e.storage.get("van-ei-tot-kip-muziek-uit"),"ja");
  for(let level=1;level<=5;level++){
    let aanvang=audio.currentTime;
    assert.equal(audio.src,level<=3?b.puzzel:b.vervolg);
    const bronAantal=e.bronnen.length;
    m.puzzelOpgelost(level);
    if(level===3){
      // Start de wissel exact bij oplossen, niet bij het begin van level 3.
      m.puzzelOpgelost(3); // Een dubbel event mag niet dubbel wisselen.
      assert.equal(audio.src,b.vervolg);
      assert.equal(audio.currentSrc,b.vervolg);
      assert.equal(audio.volume,0);
      assert(audio.muted);assert(audio.loop);
      assert.equal(e.bronnen.length,bronAantal+1);
      await vooruit(t.level3In);
      assert.equal(audio.volume,.45);
      const punt=audio.currentTime;
      e.klikMute();assert(!audio.muted);assert.equal(audio.src,b.vervolg);
      await vooruit(100);assert(audio.currentTime>punt);
      e.klikMute();assert(audio.muted);
      m.puzzelOpgelost(3);assert.equal(e.aantalTimers,0);
      aanvang=audio.currentTime;
    }else{
      assert.equal(e.bronnen.length,bronAantal);
    }
    if(level===3){
      m.transformatie();await vooruit(200);bijna(audio.volume,(v.puzzel+v.transformatie)/2);
      await vooruit(200);assert.equal(audio.volume,v.transformatie);
      await vooruit(4000);assert.equal(audio.volume,v.transformatie);
    }
    // Resultaat en uitleg blijven op 45%, behalve na de transformatie.
    const afspeelpunt=audio.currentTime, aantalPogingen=e.pogingen;
    m.uitleg();
    if(level===3){
      assert.equal(audio.volume,.12);
      await vooruit(350);bijna(audio.volume,(.12+.45)/2);
      await vooruit(350);assert.equal(audio.volume,.45);
    }else{
      assert.equal(audio.volume,.45);
      assert.equal(e.aantalTimers,0);
      await vooruit(350);assert.equal(audio.volume,.45);
      await vooruit(350);assert.equal(audio.volume,.45);
    }
    // Herhaald uitleggen of navigeren mag geen fade of play() starten.
    m.uitleg();m.activeer();
    assert.equal(e.aantalTimers,0);
    assert.equal(audio.volume,.45);
    assert.equal(e.pogingen,aantalPogingen);
    assert(audio.currentTime>afspeelpunt);
    await vooruit(1000);assert.equal(audio.volume,v.uitleg);
    assert(audio.currentTime>aanvang);
    assert.equal(audio.src,level<=2?b.puzzel:b.vervolg);
    assert(audio.muted);
    if(level<5){
      m.whoosh(false);await vooruit(125);bijna(audio.volume,.225,.03);
      await vooruit(125);assert.equal(audio.volume,0);
      await vooruit(390);assert.equal(audio.volume,0);
      m.volgendLevel();await vooruit(350);bijna(audio.volume,.225);
      await vooruit(350);assert.equal(audio.volume,v.puzzel);
      assert(audio.currentTime>aanvang);assert.equal(e.bronnen.length,level<=2?2:3);
    }
  }
  // Einde: volledige fade vóór wissel, 900ms fade van menu daarna.
  m.whoosh(true);await vooruit(300);bijna(audio.volume,.225);
  await vooruit(300);assert.equal(audio.volume,0);
  await vooruit(40);m.eindScherm();await vooruit(900);
  assert.deepEqual(e.bronnen,[b.menu,b.puzzel,b.vervolg,b.menu]);assert.equal(audio.volume,v.menu);
  assert(audio.muted);const eindTijd=audio.currentTime;
  m.credits(true);await vooruit(300);assert.equal(audio.volume,v.credits);
  m.credits(false);await vooruit(300);assert.equal(audio.volume,v.menu);
  // RETRY roept geen muziekwissel aan; alleen toekomstige START doet dat.
  await vooruit(1000);assert(audio.currentTime>eindTijd);
  e.klikMute();assert(!audio.muted);assert(e.icoon.src.endsWith("music on.webp"));
  assert.equal(e.pogingen,4);assert.equal(e.bronnen.length,4);
  assert.equal(e.storage.get("van-ei-tot-kip-muziek-uit"),"nee");
  // RETRY heeft de track niet gewijzigd. Een nieuwe START begint weer met 022.
  m.beginSpel(()=>{});await vooruit(t.startUit+t.puzzelIn);
  assert.equal(audio.src,b.puzzel);assert.equal(audio.volume,.45);
  m.puzzelOpgelost(2);await vooruit(t.level3In);
  assert.equal(audio.src,b.puzzel,"022 moet blijven spelen na level 2");
  m.puzzelOpgelost(3);await vooruit(t.level3In);
  assert.equal(audio.src,b.vervolg);assert(!audio.muted);
  assert.deepEqual(e.bronnen,[b.menu,b.puzzel,b.vervolg,b.menu,b.puzzel,b.vervolg]);
  console.log("OK — vijf levels, wissel exact bij oplossing level 3, fades, geen overlap of herstarts, mute/ontmute, credits, eindmenu en RETRY.");

  // Autoplay geblokkeerd: eerste gebruikersinteractie probeert dezelfde
  // speler opnieuw. De 1,5s fade begint niet voordat play() lukt.
  const s=omgeving({blokkeer:true,opgeslagen:"ja"});
  s.m.activeer();await s.flush();await s.vooruit(3000);
  assert.equal(s.audio.volume,0);assert(s.audio.paused);assert(s.audio.muted);
  s.toestaan();s.m.activeer();s.m.activeer();await s.vooruit(750);
  bijna(s.audio.volume,.175);await s.vooruit(750);
  assert.equal(s.audio.volume,v.menu);assert.equal(s.pogingen,2);
  s.klikMute();assert(!s.audio.muted);assert.equal(s.pogingen,2);
  console.log("OK — geweigerde autoplay, herpoging op interactie, fade vanaf echte start, opgeslagen mute.");

  // Snel openen/sluiten en reduced-motion eindovergang: oude fades
  // kunnen nooit het actuele volume overschrijven.
  const r=omgeving();r.m.activeer();await r.vooruit(1500);
  r.m.credits(true);await r.vooruit(100);r.m.credits(false);await r.vooruit(300);
  assert.equal(r.audio.volume,v.menu);
  r.m.beginSpel(()=>{});await r.vooruit(1500);
  r.m.uitleg();await r.vooruit(700);
  r.m.whoosh(false,true);assert.equal(r.audio.volume,0);
  r.m.volgendLevel();await r.vooruit(700);assert.equal(r.audio.volume,v.puzzel);
  r.m.uitleg();await r.vooruit(700);
  r.m.whoosh(true,true);r.m.eindScherm();await r.vooruit(300);
  assert.equal(r.audio.src,b.puzzel);await r.vooruit(300);
  assert.equal(r.audio.src,b.menu);await r.vooruit(900);assert.equal(r.audio.volume,v.menu);
  console.log("OK — overlappende fades en reduced-motion zonder verouderde timers.");

  // Beide bronnen herhalen native meerdere keren, zonder een extra play()
  // of bronwissel. Ook tijdens uitleg en na terugkeer naar het menu.
  const l=omgeving({trackDuur:{[b.menu]:4,[b.puzzel]:3,[b.vervolg]:3.5}});
  l.m.activeer();await l.vooruit(9500);
  assert.equal(l.herhalingen,2);bijna(l.audio.currentTime,1.5);
  assert.equal(l.audio.volume,.35);assert.equal(l.pogingen,1);
  assert.deepEqual(l.bronnen,[b.menu]);assert(!l.audio.paused);
  l.m.beginSpel(()=>{});await l.vooruit(600);
  assert.equal(l.audio.src,b.puzzel);assert(l.audio.loop);
  await l.vooruit(3500);
  assert.equal(l.herhalingen,3);bijna(l.audio.currentTime,.5);
  l.m.uitleg();await l.vooruit(7000);
  assert.equal(l.audio.volume,.45);assert.equal(l.herhalingen,5);
  bijna(l.audio.currentTime,1.5);assert(!l.audio.paused);
  assert.equal(l.pogingen,2);assert.deepEqual(l.bronnen,[b.menu,b.puzzel]);
  l.m.puzzelOpgelost(2);assert.equal(l.audio.src,b.puzzel);
  l.m.puzzelOpgelost(3);
  await l.flush();
  assert.equal(l.audio.src,b.vervolg);assert(l.audio.loop);
  const herhalingenVoorVervolg=l.herhalingen;
  await l.vooruit(8500);
  assert.equal(l.herhalingen-herhalingenVoorVervolg,2);
  bijna(l.audio.currentTime,1.5);assert(!l.audio.paused);
  assert.equal(l.pogingen,3);assert.equal(l.audio.volume,.45);
  assert.deepEqual(l.bronnen,[b.menu,b.puzzel,b.vervolg]);
  l.m.whoosh(true);await l.vooruit(600);l.m.eindScherm();
  const herhalingenVoorEinde=l.herhalingen;
  await l.vooruit(9000);
  assert.equal(l.herhalingen-herhalingenVoorEinde,2);bijna(l.audio.currentTime,1);
  assert.equal(l.audio.volume,.35);assert.equal(l.pogingen,4);
  assert.deepEqual(l.bronnen,[b.menu,b.puzzel,b.vervolg,b.menu]);assert(!l.audio.paused);
  console.log("OK — native loop-simulatie: alle drie tracks herhalen, zonder extra player, play() of bronwissel.");

  // Meteen uitleg bij een nog lopende fade-in laat de bestaande fade
  // intact in plaats van de fade opnieuw te starten.
  const q=omgeving();q.m.activeer();await q.vooruit(1500);
  q.m.beginSpel(()=>{});await q.vooruit(600);
  await q.vooruit(300);q.m.uitleg();await q.vooruit(600);
  assert.equal(q.audio.volume,.45);assert.equal(q.aantalTimers,0);
  console.log("OK — identieke doelvolumes laten lopende fades intact.");

  // Streng scenario: de 029-bron wordt pas werkelijk geselecteerd met
  // load(), en play() wordt alleen tijdens de pointerup toegelaten.
  // De vorige 150ms-timer zou in deze mock NotAllowedError opleveren.
  const k=omgeving({strikteSafari:true,opgeslagen:"ja"});
  k.m.activeer();await k.vooruit(1500);
  k.m.beginSpel(()=>{});await k.vooruit(1500);
  k.m.puzzelOpgelost(1);k.m.uitleg();
  k.m.whoosh(false);await k.vooruit(640);
  k.m.volgendLevel();await k.vooruit(700);
  const laatstePunt=k.audio.currentTime;
  assert.equal(k.audio.currentSrc,b.puzzel);
  assert(laatstePunt>0);
  k.m.puzzelOpgelost(2);
  assert.equal(k.audio.src,b.puzzel,"na level 2 moet 022 blijven spelen");
  k.gebruikersHandeling(()=>k.m.puzzelOpgelost(3));
  assert.equal(k.audio.currentSrc,b.vervolg);
  assert.equal(k.audio.volume,0);
  assert(!k.audio.paused);
  assert(k.audio.muted);
  assert.equal(k.loads,2);
  await k.vooruit(300);
  const status=k.m.status();
  assert.equal(status.versie,"muziekfix-029-na-level3-v4");
  assert.equal(status.track,"vervolg");
  assert.equal(status.geladen,b.vervolg);
  assert.equal(status.bronWissels,2);
  assert.equal(status.laatsteAfspeelfout,null);
  assert(status.afspelen&&status.loop&&status.gedempt&&status.level3Gewisseld);
  assert.equal(status.volume,.45);
  k.m.puzzelOpgelost(3);k.m.uitleg();await k.vooruit(1000);
  assert.equal(k.loads,2);assert.equal(k.pogingen,3);assert(k.audio.currentTime>status.afspeeltijd);
  k.m.whoosh(false);await k.vooruit(640);k.m.volgendLevel();await k.vooruit(700);
  k.m.transformatie();await k.vooruit(400);
  assert.equal(k.audio.currentSrc,b.vervolg);assert.equal(k.audio.volume,.12);
  k.m.uitleg();await k.vooruit(700);assert.equal(k.audio.volume,.45);
  assert.equal(k.loads,2);assert.equal(k.pogingen,3);
  console.log("OK — bron expliciet geladen en play() synchroon in laatste pointerup; geen vertraagd Safari-beleid in gesimuleerd streng scenario.");
})().catch(err=>{console.error(err);process.exitCode=1;});
