// Optionele echte browsertest van het lokale HTML-bestand.
// Op Mac: npm install --no-save playwright; npx playwright install webkit
// node tests/browser.test.cjs webkit
// Of: npx playwright install chromium; node tests/browser.test.cjs chromium
const { strict: assert } = require("node:assert");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const pw = require("playwright");

const naam = process.argv[2] || "webkit";
if (!["webkit","chromium","firefox"].includes(naam)) throw Error("Kies webkit, chromium of firefox.");
const configs = [
  { raster:[276,143], x:[7,130,254], y:[7,126,250,373], w:116,h:[112,116,116,116],
    stukken:[["deksel",2,2,0,0],["glas-water",1,2,2,1],["keukenhanddoek",2,1,0,2],["kroonkurk",1,1,2,3]] },
  { raster:[192,108],x:[7,130,253,377,500],y:[7,131,254,378,501],w:116,h:[116,116,116,116,116],
    stukken:[["chauffage",2,3,1,0],["strijkijzer",1,2,0,1],["wasmiddel",1,2,2,3],["waslabel",2,1,3,1]] },
  { raster:[192,232],x:[7,130,253,377,500],y:[7,130,254,377],w:115,h:[116,116,115,116],
    stukken:[["moersleutel",3,1,1,0],["emmer",2,2,3,1],["dweil",1,3,2,1],["plakband",2,1,0,1]] },
  { raster:[219, 24],x:[8, 131, 254, 378, 501],y:[8, 131, 254, 378, 501, 623],w:113,h:[113, 113, 113, 113, 113, 113],
    stukken:[["huurcontract", 3, 2, 1, 1], ["balpen", 1, 3, 4, 0], ["sleutel", 2, 3, 0, 3], ["bankkaart-4", 3, 2, 2, 3]] },
  { raster:[218, 74],x:[8, 132, 256, 378],y:[8, 132, 256, 378, 500, 624],w:112,h:[112, 112, 112, 112, 112, 112],
    stukken:[["budgetplanner", 2, 2, 2, 0], ["bankkaart-5", 2, 3, 1, 3], ["winkelmand", 2, 2, 0, 1], ["spaarpot", 1, 1, 2, 2]] }
];
const track022="omori-022-extended-v2.m4a";
const track029="omori-029-extended-v2.m4a";
const url=pathToFileURL(path.resolve(__dirname,"../index.html")).href;
async function fase(page,letter) {
  await page.locator('#spel[data-fase="'+letter+'"]').waitFor({state:"visible",timeout:15000});
}
async function uitleg(page,n) {
  await page.locator('#spel[data-fase="uitleg"][data-uitleg-pagina="'+n+'"]').waitFor({state:"visible",timeout:15000});
  assert.equal(await page.locator(".uitleg-scherm:visible").count(),1);
  assert(["uitleg-volgende","spel"].includes(await page.evaluate(()=>document.activeElement.id)));
  await muziekVolume(page,.45);
  const level=await page.locator("#spel").getAttribute("data-level");
  await muziekTrack(page,Number(level)<=2?track022:track029);
}
async function oplossen(page,i){
  const c=configs[i], rect=await page.locator("#spel").boundingBox(), schaal=rect.width/2000;
  for(const [id,nx,ny,col,row] of c.stukken){
    const el=page.locator("#"+id);
    let b=await el.boundingBox();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
    b=await el.boundingBox();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
    const x=c.raster[0]+(c.x[col]+c.x[col+nx-1]+c.w)/2;
    const y=c.raster[1]+(c.y[row]+c.y[row+ny-1]+c.h[row+ny-1])/2;
    await page.mouse.down();
    await page.mouse.move(rect.x+x*schaal,rect.y+y*schaal,{steps:10});
    assert(await el.evaluate(e=>e.classList.contains("wordt-gesleept")));
    await page.mouse.up();
    assert(await el.evaluate(e=>e.classList.contains("geplaatst")),id+" niet vastgeklikt");
  }
  assert.equal(await page.locator("#spel").getAttribute("data-opgelost"),"true");
}
// De regressie ook met echte muisbewegingen, op elk level en schermformaat.
const terugScenarios = [
  ["kroonkurk", 0, 0, "deksel"],
  ["strijkijzer", 1, 0, "chauffage"],
  ["plakband", 1, 0, "moersleutel"],
  ["balpen", 1, 1, "huurcontract"],
  ["spaarpot", 2, 0, "budgetplanner"]
];
async function testTerugplaatsen(page,i){
  const c=configs[i], [id,kolom,rij,blokId]=terugScenarios[i];
  const a=c.stukken.find(x=>x[0]===id), b=c.stukken.find(x=>x[0]===blokId);
  const el=page.locator("#"+id), blok=page.locator("#"+blokId);
  const rect=await page.locator("#spel").boundingBox(), schaal=rect.width/2000;
  const xy=async e=>e.evaluate(n=>[n.offsetLeft,n.offsetTop]);
  const start=await xy(el);
  const bezet=()=>page.evaluate(()=>[...bezetteVakjes()].sort());
  function middelpunt(stuk,col=stuk[3],row=stuk[4]){
    const [,nx,ny]=stuk;
    return [
      c.raster[0]+(c.x[col]+c.x[col+nx-1]+c.w)/2,
      c.raster[1]+(c.y[row]+c.y[row+ny-1]+c.h[row+ny-1])/2
    ];
  }
  async function sleepNaar(e,[x,y]){
    let box=await e.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    box=await e.boundingBox();
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.mouse.down();
    await page.mouse.move(rect.x+x*schaal,rect.y+y*schaal,{steps:10});
    assert(await e.evaluate(n=>n.classList.contains("wordt-gesleept")));
    await page.mouse.up();
    assert(!(await e.evaluate(n=>n.classList.contains("wordt-gesleept"))));
  }
  async function controleerBegin(){
    assert.deepEqual(await xy(el),start);
    assert(!(await el.evaluate(n=>n.classList.contains("geplaatst"))));
    assert.deepEqual(await bezet(),[]);
  }
  await sleepNaar(el,[1500,300]);await controleerBegin();
  await sleepNaar(el,middelpunt(a,kolom,rij));
  assert(await el.evaluate(n=>n.classList.contains("geplaatst")));
  await sleepNaar(el,[1500,300]);await controleerBegin();
  await sleepNaar(el,middelpunt(a));
  assert(await el.evaluate(n=>n.classList.contains("geplaatst")));
  await sleepNaar(el,[1450,700]);await controleerBegin();
  await sleepNaar(blok,middelpunt(b));
  await sleepNaar(el,middelpunt(a));
  const vorige=await xy(el), gevuld=await bezet();
  assert(await el.evaluate(n=>n.classList.contains("geplaatst")));
  await sleepNaar(el,middelpunt(a,kolom,rij));
  assert.deepEqual(await xy(el),vorige);
  assert.deepEqual(await bezet(),gevuld);
  // Geef de twee stukken vrij, zodat de bestaande volledige puzzeltest volgt.
  await sleepNaar(el,[1500,300]);
  await sleepNaar(blok,[1450,700]);
  await controleerBegin();
}
// Controleer echte audio in de browser, met kleine tolerantie voor timers.
async function muziekVolume(page,volume){
  await page.waitForFunction(v=>Math.abs(window.spelMuziek.status().volume-v)<.008,volume,{timeout:5000});
}
async function muziekTrack(page,bestand){
  await page.waitForFunction(naam=>{
    const s=window.spelMuziek.status();
    return decodeURIComponent(s.geladen).endsWith(naam)&&s.afspelen;
  },bestand,{timeout:10000});
  const status=await page.evaluate(()=>window.spelMuziek.status());
  assert(decodeURIComponent(status.geladen).endsWith(bestand));
  assert.equal(status.laatsteAfspeelfout,null);
  assert.equal(status.mediafout,null);
  if(bestand===track022) assert(Math.abs(status.duur-916.096871)<.1);
  if(bestand===track029) assert(Math.abs(status.duur-935.114014)<.1);
}
// Spring dicht bij het einde en wacht op een echte native herhaling.
// Niet zelf play() aanroepen: de browser moet vanzelf terugkeren naar nul.
async function controleerMuziekLoop(page,volume){
  const track=await page.evaluate(()=>window.spelMuziek.status().track);
  const audio=page.locator(track==="vervolg"?"#achtergrondmuziek-vervolg":"#achtergrondmuziek");
  const voor=await audio.evaluate(a=>({src:a.currentSrc,loop:a.loop}));
  assert(voor.loop);
  await audio.evaluate(async a=>{
    await new Promise(resolve=>{
      a.addEventListener("seeked",resolve,{once:true});
      a.currentTime=a.duration-1;
    });
  });
  await page.waitForFunction(selector=>{const a=document.querySelector(selector);return a.currentTime<3&&!a.paused;},track==="vervolg"?"#achtergrondmuziek-vervolg":"#achtergrondmuziek",{timeout:10000});
  assert.equal(await audio.evaluate(a=>a.currentSrc),voor.src);
  await muziekVolume(page,volume);
}
async function controleerMuziekKnop(page){
  const button=page.locator("#muziek-knop"), b=await button.boundingBox(), s=await page.locator("#spel").boundingBox(), scale=s.width/2000;
  assert(Math.abs(b.width-88*scale)<1&&Math.abs(b.height-88*scale)<1);
  assert(Math.abs(s.x+s.width-(b.x+b.width)-43*scale)<1);
  assert(Math.abs(s.y+s.height-(b.y+b.height)-43*scale)<1);
  assert.equal(await page.locator("audio").count(),2);
}
async function controleerCredits(page,bron){
  const overlay=page.locator("#credits-overlay");
  const achtergrond=page.locator(bron==="start"?"#startscherm":"#eindscherm");
  await page.locator(bron==="start"?"#menu-credits":"#eind-credits").click();
  assert(await overlay.isVisible());
  await muziekTrack(page,"Beautiful Dreams.m4a");await muziekVolume(page,.20);
  assert(await achtergrond.isVisible());
  assert.equal(await overlay.evaluate(e=>getComputedStyle(e).backgroundColor),"rgba(0, 0, 0, 0.5)");
  assert(await achtergrond.evaluate(e=>e.inert));
  const paneel=await page.locator("#credits-paneel").boundingBox(), spel=await page.locator("#spel").boundingBox();
  assert(Math.abs(paneel.x+paneel.width/2-spel.x-spel.width/2)<1);
  assert(Math.abs(paneel.y+paneel.height/2-spel.y-spel.height/2)<1);
  for(let n=1;n<=6;n++){
    const pagina=page.locator("#credits-pagina-"+n);
    assert(await pagina.isVisible());
    assert.equal(await page.locator(".credits-pagina:visible").count(),1);
    // Inspect the actual hyperlinks and their hit zones without a network request.
    assert.equal(await pagina.locator("a[href]").evaluateAll(els=>els.every(e=>e.href.startsWith("https://")&&e.target==="_blank")),true);
    if(n===6){
      const links=pagina.locator('a[href*="youtube.com"]');
      assert.equal(await links.count(),6);
      for(const link of await links.all()){
        await link.evaluate(e=>e.addEventListener("click",event=>{event.preventDefault();e.dataset.getest="ja";},{once:true}));
        await link.click();
        assert.equal(await link.getAttribute("data-getest"),"ja");
      }
    }
    if(n===1){
      const link=pagina.locator("a[href]").first();
      // A click is intercepted, but must reach the original HTML anchor.
      await link.evaluate(e=>e.addEventListener("click",event=>{event.preventDefault();e.dataset.getest="ja";},{once:true}));
      await link.click();
      assert.equal(await link.getAttribute("data-getest"),"ja");
    }
    await page.locator("#credits-volgende").click();
  }
  assert(await page.locator("#credits-pagina-1").isVisible());
  await page.locator("#credits-sluiten").click();
  assert(!(await overlay.isVisible()));
  assert(await achtergrond.isVisible());
  assert(!(await achtergrond.evaluate(e=>e.inert)));
  await muziekVolume(page,.35);
}
async function vervolg(page,methode,trans=false){
  if(methode==="klik") await page.locator(trans?"#transformatie-volgende":"#uitleg-volgende").click();
  else await page.keyboard.press(methode==="spatie"?"Space":"ArrowRight");
}
async function nav2(page,eerst,laatst){
  await uitleg(page,1);
  if(eerst==="spatie"){
    await page.locator("#uitleg-volgende").focus(); // test toetsen op de echte knop
    await page.keyboard.down("Space");
    await uitleg(page,2);
    await page.keyboard.down("Space"); // key-repeat mag nooit de overgang starten
    assert.equal(await page.locator("#spel").getAttribute("data-uitleg-pagina"),"2");
    await page.keyboard.up("Space");
  } else {
    await vervolg(page,eerst);
    await uitleg(page,2);
  }
  await vervolg(page,laatst);
  await fase(page,"puzzel");
  assert.equal(await page.locator("#spel").getAttribute("data-level"),"3");
}
(async()=>{
  const browser=await pw[naam].launch();
  try{
    for(const [i,[width,height,eerst,laatst]] of [[1280,720,"spatie","rechts"],[1600,900,"rechts","klik"],[390,844,"klik","spatie"]].entries()){
      // Echte animatie in de eerste ronde; daarna snelle reduced-motion variant.
      const page=await browser.newPage({viewport:{width,height},reducedMotion:i===0?"no-preference":"reduce"});
      const fouten=[];page.on("pageerror",err=>fouten.push(err.message));
      await page.goto(url,{waitUntil:"load"});
      await fase(page,"startscherm");
      await controleerMuziekKnop(page);
      await controleerCredits(page,"start");
      await controleerMuziekLoop(page,.35);
      // Bewaak daadwerkelijk bronwissels; één speler en geen load-events
      // tijdens uitleg, reguliere whoosh of mute/ontmute.
      assert.equal(await page.evaluate(()=>window.spelMuziek.status().bronWissels),0);
      await page.locator("#muziek-knop").click();
      assert(await page.locator("#achtergrondmuziek").evaluate(e=>e.muted));
      assert((await page.locator("#muziek-icoon").getAttribute("src")).endsWith("music off.webp"));
      await page.locator("#menu-start").click();
      await fase(page,"puzzel");
      await muziekTrack(page,track022);
      await muziekVolume(page,.45);
      await controleerMuziekLoop(page,.45);
      assert(await page.locator("#achtergrondmuziek").evaluate(e=>e.muted));
      await page.locator("#muziek-knop").click();
      assert(!(await page.locator("#achtergrondmuziek").evaluate(e=>e.muted)));
      await page.locator("#muziek-knop").click();
      assert(await page.locator("#achtergrondmuziek").evaluate(e=>e.muted));
      assert.equal(await page.locator("img").evaluateAll(els=>els.filter(e=>!e.complete||!e.naturalWidth).length),0);
      await page.keyboard.press("Space");await fase(page,"puzzel");
      await testTerugplaatsen(page,0);
      await oplossen(page,0);await uitleg(page,1);await muziekVolume(page,.45);
      await vervolg(page,"klik");await uitleg(page,2);await muziekVolume(page,.45);
      await vervolg(page,"spatie");await uitleg(page,3);await muziekVolume(page,.45);
      await vervolg(page,"rechts");await uitleg(page,4);await muziekVolume(page,.45);
      await vervolg(page,"klik");await fase(page,"puzzel");
      assert.equal(await page.locator("#spel").getAttribute("data-level"),"2");
      await muziekVolume(page,.45);
      await muziekTrack(page,track022);
      await testTerugplaatsen(page,1);
      assert.equal(await page.evaluate(()=>window.spelMuziek.status().bronWissels),1);
      await muziekTrack(page,track022);
      await oplossen(page,1);
      // De oplossing van level 2 mag 029 nog NIET starten.
      const naLevel2=await page.evaluate(()=>window.spelMuziek.status());
      assert.equal(naLevel2.track,"puzzel");
      assert.equal(naLevel2.bronWissels,1);
      await muziekTrack(page,track022);await muziekVolume(page,.45);
      assert(await page.locator("#achtergrondmuziek").evaluate(e=>e.muted));
      await uitleg(page,1);
      await controleerMuziekLoop(page,.45);
      await nav2(page,eerst,laatst);
      await muziekTrack(page,track022);
      await testTerugplaatsen(page,2);
      await oplossen(page,2);
      // Meteen bij het laatste geldige stukje van level 3: 022 -> 029.
      const direct=await page.evaluate(()=>window.spelMuziek.status());
      assert.equal(direct.track,"vervolg");
      assert.equal(direct.bronWissels,2);
      assert(direct.level3Gewisseld);
      await muziekTrack(page,track029);
      await fase(page,"resultaat");
      if(i===0){
        await fase(page,"transformatie");
        assert(await page.locator("#transformatie-ei").isVisible());
        await page.locator("#transformatie.ei-beweegt").waitFor();
        assert(await page.locator("#transformatie-lijnen").isVisible());
        assert(!(await page.locator("#transformatie-volgende").isVisible()));
        await page.keyboard.press("Space");
        await page.locator("#transformatie.kuiken-pop").waitFor();
      }
      await fase(page,"transformatie-klaar");
      await muziekVolume(page,.12);
      await muziekTrack(page,track029);
      assert(await page.locator("#transformatie-kuiken").isVisible());
      assert(await page.locator("#transformatie-volgende").isVisible());
      assert(!(await page.locator("#transformatie-ei").isVisible()));
      await vervolg(page,eerst,true);await uitleg(page,1);await muziekVolume(page,.45);
      await vervolg(page,"rechts");await uitleg(page,2);
      await vervolg(page,"spatie");await uitleg(page,3);
      await vervolg(page,laatst);
      await fase(page,"puzzel");
      assert.equal(await page.locator("#spel").getAttribute("data-level"),"4");
      for(const level of [4,5]){
        await page.keyboard.press("Space"); await page.keyboard.press("ArrowRight");
        await fase(page,"puzzel");
        await muziekTrack(page,track029);
        await testTerugplaatsen(page,level-1);
        await oplossen(page,level-1); await uitleg(page,1);
        for(let j=0;j<3;j++){
          await vervolg(page,["klik","spatie","rechts"][(i+j)%3]);
          if(j<2)await uitleg(page,j+2);
        }
        await fase(page,level===4?"puzzel":"eindscherm");
      }
      assert(await page.locator("#eindscherm").isVisible());
      await muziekTrack(page,"Beautiful Dreams.m4a");await muziekVolume(page,.35);
      await controleerMuziekLoop(page,.35);
      assert.equal(await page.evaluate(()=>window.spelMuziek.status().bronWissels),3);
      assert(await page.locator("#achtergrondmuziek").evaluate(e=>e.muted));
      await controleerCredits(page,"eind");
      const eindTijd=await page.locator("#achtergrondmuziek").evaluate(e=>e.currentTime);
      await page.locator("#menu-retry").click();
      await fase(page,"startscherm");
      assert(await page.locator("#achtergrondmuziek").evaluate(e=>e.muted));
      assert.equal(await page.evaluate(()=>window.spelMuziek.status().bronWissels),3);
      assert(await page.locator("#achtergrondmuziek").evaluate((e,t)=>e.currentTime>=t||e.currentTime<1,eindTijd));
      await page.locator("#menu-start").click();
      await fase(page,"puzzel");
      assert.equal(await page.locator("#spel").getAttribute("data-level"),"1");
      await muziekTrack(page,track022);
      assert.equal(await page.locator(".voorwerp.geplaatst:visible").count(),0);
      assert.deepEqual(fouten,[]);
      console.log("OK —",naam,width+"×"+height,"volledige game, echte muis, "+eerst+"/"+laatst+" op level 2, transformatie en vijf levels.");
      await page.close();
    }
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
