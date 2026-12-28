// Uitvoerbare logische test van de echte script.js, zonder extra bibliotheken.
// Optioneel in Visual Studio Code: node tests/puzzel.test.cjs
// De browser-API's worden hier nagebootst; controleer de animaties ook visueel.

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const code = fs.readFileSync(path.join(__dirname, "../script.js"), "utf8");

const startposities = {
  raster: [276, 143, 377, 496],
  deksel: [309, 723, 223, 223],
  "glas-water": [155, 733, 108, 186],
  keukenhanddoek: [250, 581, 212, 105],
  kroonkurk: [577, 711, 112, 120],
  "raster-2": [192, 108, 623, 624],
  chauffage: [100, 603, 185, 355],
  strijkijzer: [330, 780, 122, 229],
  wasmiddel: [700, 657, 116, 201],
  waslabel: [476, 836, 207, 111],
  "raster-3": [192, 232, 622, 500],
  moersleutel: [177, 940, 328, 82],
  emmer: [190, 698, 209, 202],
  dweil: [657, 684, 123, 340],
  plakband: [455, 788, 211, 112],
  "raster-4": [219, 24, 622, 745],
  "huurcontract": [216, 807, 358, 233],
  "balpen": [99, 537, 76, 332],
  "sleutel": [122, 150, 193, 339],
  "bankkaart-4": [504, 675, 342, 217],
  "raster-5": [218, 74, 501, 745],
  "budgetplanner": [624, 628, 223, 231],
  "bankkaart-5": [64, 519, 216, 342],
  "winkelmand": [459, 854, 244, 185],
  "spaarpot": [276, 869, 128, 128],
};

function omgeving(breedte = 1280, hoogte = 720, opties = {}) {
  let schaal = 1;
  let timers = new Map();
  let volgendeTimer = 1;
  let klok = 0;
  let focus = null;
  const captureEvents = new Set();

  function element(id, basis = [0, 0, 0, 0]) {
    const classes = new Set();
    const events = {};
    let className = "";
    const attributen = {};
    return {
      id, focus() { focus = this; }, hidden: true, textContent: "", children: [], dataset: {}, capture: null,
      style: { setProperty(naam, waarde) { if (naam === "--schaal") schaal = waarde; } },
      animatieX: 0, animatieY: 0,
      get offsetLeft() { return this.style.left === undefined ? basis[0] : parseFloat(this.style.left); },
      get offsetTop() { return this.style.top === undefined ? basis[1] : parseFloat(this.style.top); },
      get offsetWidth() { return basis[2]; },
      get offsetHeight() { return basis[3]; },
      set className(v) { className = v; classes.clear(); v.split(" ").filter(Boolean).forEach(c => classes.add(c)); },
      get className() { return className; },
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        contains(c) { return classes.has(c); },
        toggle(c, waarde) { if (waarde ?? !classes.has(c)) classes.add(c); else classes.delete(c); }
      },
      setAttribute(naam, waarde) { attributen[naam] = String(waarde); },
      getAttribute(naam) { return attributen[naam]; },
      addEventListener(naam, fn, eenmalig = {}) { (events[naam] ??= []).push({fn, once: eenmalig.once}); },
      dispatchEvent(event) {
        const handlers = [...(events[event.type] ?? [])];
        for (const handler of handlers) {
          if (handler.once) events[event.type] = events[event.type].filter(h => h !== handler);
          handler.fn(event);
        }
      },
      setPointerCapture(pointerId) { this.capture = pointerId; },
      hasPointerCapture(pointerId) { return this.capture === pointerId; },
      releasePointerCapture(pointerId) {
        this.capture = null;
        this.dispatchEvent({ type: "lostpointercapture", pointerId });
      },
      querySelectorAll(selector) { return selector === "a[href]" ? this.children : []; },
      append(child) { this.children.push(child); },
      replaceChildren() { this.children = []; },
      getBoundingClientRect() {
        const left = (venster.innerWidth - 2000 * schaal) / 2;
        const top = (venster.innerHeight - 1125 * schaal) / 2;
        if (id === "spel") return { left, top, width: 2000 * schaal, height: 1125 * schaal };
        const gesleept = classes.has("wordt-gesleept");
        return {
          left: left + (this.offsetLeft + (gesleept ? 0 : this.animatieX)) * schaal,
          top: top + (this.offsetTop + (gesleept ? 0 : this.animatieY)) * schaal,
          width: this.offsetWidth * schaal, height: this.offsetHeight * schaal
        };
      }
    };
  }

  const elementen = Object.fromEntries(Object.entries(startposities).map(([id, basis]) => [id, element(id, basis)]));
  for (const id of ["spel", "spel-status", "raster-feedback", "achtergrond", "resultaat",
    "uitleg", "uitleg-wolkje", "uitleg-volgende", "eindscherm", "startscherm", "menu-start", "menu-credits", "menu-retry", "eind-credits", "credits-overlay", "credits-sluiten", "credits-volgende", "credits-pagina-1", "credits-pagina-2", "credits-pagina-3", "credits-pagina-4", "credits-pagina-5", "credits-pagina-6", "achtergrond-4", "resultaat-4", "achtergrond-5", "resultaat-5", "achtergrond-2", "resultaat-2", "achtergrond-3", "resultaat-3", "transformatie", "transformatie-voor", "transformatie-ei", "transformatie-lijnen", "transformatie-na", "transformatie-kuiken", "transformatie-volgende", "whoosh"]) elementen[id] = element(id);
  const uitlegSchermen = Array.from({length: 4}, (_, i) => {
    const id = "uitleg-0" + (i + 1);
    const el = elementen[id] = element(id);
    el.complete = true;
    el.naturalWidth = 2000;
    return el;
  });
  const uitleg = elementen.uitleg;
  const knop = elementen["uitleg-volgende"];
  knop.disabled = true;
  knop.hidden = false;
  const wolkje = elementen["uitleg-wolkje"];
  const level2 = elementen["achtergrond-2"];
  const level3 = elementen["achtergrond-3"];
  const level4 = elementen["achtergrond-4"];
  const extraUitleg = {};
  for (const l of [4,5]) {
    const r=elementen["resultaat-"+l]; r.complete=true; r.naturalWidth=2000; r.setAttribute("aria-hidden","true");
    extraUitleg[l]=Array.from({length:3},(_,i)=>{const id="uitleg-"+l+"-0"+(i+1); const el=elementen[id]=element(id); el.complete=true; el.naturalWidth=2000; return el;});
  }
  const resultaat3 = elementen["resultaat-3"];
  resultaat3.complete = true;
  resultaat3.naturalWidth = 2000;
  resultaat3.setAttribute("aria-hidden", "true");
  for (const id of ["transformatie-voor","transformatie-ei","transformatie-lijnen","transformatie-na","transformatie-kuiken"]) {
    elementen[id].complete = true;
    elementen[id].naturalWidth = 1469;
  }
  const uitleg3 = Array.from({length: 3}, (_, i) => {
    const el = elementen["uitleg-3-0" + (i + 1)] = element("uitleg-3-0" + (i + 1));
    el.complete = true;
    el.naturalWidth = 2000;
    return el;
  });
  const resultaat2 = elementen["resultaat-2"];
  resultaat2.complete = true;
  resultaat2.naturalWidth = 2000;
  resultaat2.setAttribute("aria-hidden", "true");
  const uitleg2 = Array.from({length: 2}, (_, i) => {
    const el = elementen["uitleg-2-0" + (i + 1)] = element("uitleg-2-0" + (i + 1));
    el.complete = true;
    el.naturalWidth = 2000;
    return el;
  });
  const resultaat = elementen.resultaat;
  resultaat.complete = !opties.laden;
  resultaat.naturalWidth = opties.fout || opties.laden ? 0 : 2000;
  resultaat.setAttribute("aria-hidden", "true");
  const vensterEvents = {};
  let herladen=0;
  const venster = {
    innerWidth: breedte, innerHeight: hoogte,
    spelMuziek: opties.muziek,
    location: {hash:"", search:"", reload() { herladen++; }},
    addEventListener(naam, fn, capture) { (vensterEvents[naam] ??= []).push(fn); if (capture === true) captureEvents.add(naam); },
    emit(naam, event) { for (const fn of vensterEvents[naam] ?? []) fn(event); },
    matchMedia() { return { matches: !!opties.minderBeweging }; }
  };
  const ctx = vm.createContext({
    window: venster,
    document: {
      readyState: "complete",
      get activeElement() { return focus; },
      querySelector: id => elementen[id.slice(1)],
      getElementById: id => elementen[id],
      createElement: tag => element(tag)
    },
    setTimeout(fn, vertraging = 0) { const id = volgendeTimer++; timers.set(id, {fn, tijd: klok + vertraging}); return id; },
    clearTimeout(id) { timers.delete(id); },
    CustomEvent: class { constructor(type) { this.type = type; } },
    console: { error() {} }
  });
  if (opties.maakMuziek) {
    venster.spelMuziek = opties.maakMuziek({
      nu: () => klok,
      later(fn,ms){const id=volgendeTimer++;timers.set(id,{fn,tijd:klok+ms});return id;},
      stop(id){timers.delete(id);}
    });
  }
  vm.runInContext(code, ctx);
  if (!opties.startMenu) elementen["menu-start"].dispatchEvent({type:"click"});
  const stukken = vm.runInContext("stukken", ctx);
  const spel = elementen.spel;
  const feedback = elementen["raster-feedback"];
  const klikPositie = vm.runInContext("klikPositie", ctx);
  const geldigePlaats = vm.runInContext("geldigePlaats", ctx);
  const bezetteVakjes = vm.runInContext("bezetteVakjes", ctx);
  let voltooiingen = 0;
  let onthullingen = 0;
  let volgendeLevels = 0;
  spel.addEventListener("puzzel-opgelost", () => { voltooiingen++; });
  spel.addEventListener("resultaat-zichtbaar", () => { onthullingen++; });
  spel.addEventListener("level-2-bereikt", () => { volgendeLevels++; });

  function tijdVooruit(ms) {
    const einde = klok + ms;
    while (true) {
      const eerst = [...timers.entries()].sort((a,b) => a[1].tijd-b[1].tijd)[0];
      if (!eerst || eerst[1].tijd > einde) break;
      klok = eerst[1].tijd;
      timers.delete(eerst[0]);
      eerst[1].fn();
    }
    klok = einde;
  }

  async function tijdVooruitAsync(ms) {
    // De echte muziekcontroller gebruikt promises van audio.play().
    const flush=async()=>{await Promise.resolve();await Promise.resolve();};
    await flush();
    const einde=klok+ms;
    while(true){
      const eerst=[...timers.entries()].sort((a,b)=>a[1].tijd-b[1].tijd)[0];
      if(!eerst||eerst[1].tijd>einde)break;
      klok=eerst[1].tijd;timers.delete(eerst[0]);eerst[1].fn();await flush();
    }
    klok=einde;await flush();
  }

  function puntEvent(type, x, y, extra = {}) {
    const rect = spel.getBoundingClientRect();
    return {
      type, clientX: rect.left + x * schaal, clientY: rect.top + y * schaal,
      button: 0, pointerId: 7, isPrimary: true, pointerType: "mouse",
      preventDefault() {}, ...extra
    };
  }

  function stuur(stuk, type, positie, extra) {
    stuk.element.dispatchEvent(puntEvent(type, positie.x, positie.y, extra));
  }

  function midden(stuk, positie) {
    return { x: positie.x + stuk.breedte / 2, y: positie.y + stuk.hoogte / 2 };
  }

  function pak(stuk, extra) {
    stuur(stuk, "pointerdown", midden(stuk, {
      x: stuk.element.offsetLeft + stuk.element.animatieX,
      y: stuk.element.offsetTop + stuk.element.animatieY
    }), extra);
  }

  function sleepNaar(stuk, positie, extra) {
    pak(stuk, extra);
    stuur(stuk, "pointermove", midden(stuk, positie), extra);
    assert(stuk.element.classList.contains("wordt-gesleept"));
    stuur(stuk, "pointerup", midden(stuk, positie), extra);
    assert(!stuk.element.classList.contains("wordt-gesleept"));
    assert.equal(stuk.element.capture, null);
  }

  return { get stukken() { return vm.runInContext("stukken", ctx); }, spel, feedback, resultaat, resultaat2, uitleg,
    get uitlegSchermen() { return extraUitleg[spel.dataset.level] || (spel.dataset.level === "3" ? uitleg3 : spel.dataset.level === "2" ? uitleg2 : uitlegSchermen); },
    knop, wolkje, level2, level3, level4, resultaat3, elementen, captureEvents, get focus() { return focus; }, venster, pak, stuur, midden, sleepNaar,
    klikPositie, geldigePlaats, bezetteVakjes, tijdVooruit, tijdVooruitAsync,
    get aantalVoltooiingen() { return voltooiingen; },
    get aantalOnthullingen() { return onthullingen; },
    get aantalVolgendeLevels() { return volgendeLevels; },
    get aantalHerladen() { return herladen; }
  };
}

// Zoek alle oplossingen onafhankelijk van de sleepcode.
const bord = new Set(["0,0","1,0","0,1","1,1","2,1","0,2","1,2","2,2","2,3"]);
const vormen = [
  [[0,0],[1,0],[0,1],[1,1]], [[0,0],[0,1]], [[0,0],[1,0]], [[0,0]]
];
const oplossingen = [];
function zoek(index, vrij, plaatsen) {
  if (index === vormen.length) {
    if (!vrij.size) oplossingen.push(plaatsen);
    return;
  }
  for (const vak of vrij) {
    const [kolom, rij] = vak.split(",").map(Number);
    const nodig = vormen[index].map(([x,y]) => (kolom+x)+","+(rij+y));
    if (nodig.every(v => vrij.has(v))) {
      zoek(index+1, new Set([...vrij].filter(v => !nodig.includes(v))), [...plaatsen, { kolom, rij }]);
    }
  }
}
zoek(0, bord, []);
assert.equal(oplossingen.length, 5);

// Test alle vijf oplossingen via nagebootste Pointer Events en drie schermformaten.
for (const [bre, hoo] of [[2000,1125], [1280,720], [390,844]]) {
  for (const oplossing of oplossingen) {
    const o = omgeving(bre, hoo);
    for (let i=0; i<oplossing.length; i++) {
      const stuk = o.stukken[i], {kolom, rij} = oplossing[i];
      o.sleepNaar(stuk, o.klikPositie(stuk, kolom, rij), {pointerType: hoo > bre ? "touch" : "mouse"});
      assert.equal(stuk.plaats.kolom, kolom);
      assert.equal(stuk.plaats.rij, rij);
    }
    assert.equal(o.bezetteVakjes().size, 9);
    assert.equal(o.spel.dataset.opgelost, "true");
    assert.equal(o.aantalVoltooiingen, 1);
    assert.equal(o.feedback.children.length, 9);
    // Het spel is na het laatste stuk meteen vergrendeld.
    const cap = o.stukken[3];
    assert.equal(o.spel.dataset.fase, "overgang");
    assert(o.spel.classList.contains("puzzel-vergrendeld"));
    o.pak(cap);
    assert(!cap.element.classList.contains("wordt-gesleept"));
    assert.equal(cap.element.capture, null);
    assert.equal(cap.plaats.kolom, oplossing[3].kolom);
    assert.equal(cap.plaats.rij, oplossing[3].rij);

    // Groene feedback, dan vervagen, dan het resultaat zichtbaar.
    o.tijdVooruit(449);
    assert.equal(o.feedback.children.length, 9);
    assert(!o.spel.classList.contains("puzzel-verdwijnt"));
    assert.equal(o.resultaat.getAttribute("aria-hidden"), "true");
    o.tijdVooruit(1);
    assert(o.spel.classList.contains("puzzel-verdwijnt"));
    assert.equal(o.feedback.children.length, 0);
    o.tijdVooruit(299);
    assert(!o.spel.classList.contains("toon-resultaat"));
    o.tijdVooruit(1);
    assert(o.spel.classList.contains("toon-resultaat"));
    assert.equal(o.resultaat.getAttribute("aria-hidden"), "false");
    assert.equal(o.stukken[0].element.getAttribute("aria-hidden"), "true");
    o.tijdVooruit(500);
    assert.equal(o.spel.dataset.fase, "resultaat");
    assert.equal(o.aantalOnthullingen, 1);
    o.spel.dispatchEvent({type:"puzzel-opgelost"});
    o.tijdVooruit(2000);
    assert.equal(o.aantalOnthullingen, 1);
    assert.equal(o.spel.dataset.fase, "uitleg");
    assert.equal(o.spel.dataset.uitlegPagina, "1");
  }
}
console.log("OK — vijf oplossingen, drie schermformaten en automatische onthulling zonder dubbele overgang.");

function vulVolledig(o) {
  for (let i=0; i<oplossingen[0].length; i++) {
    const stuk = o.stukken[i], {kolom, rij} = oplossingen[0][i];
    o.sleepNaar(stuk, o.klikPositie(stuk, kolom, rij));
    if (i<3) assert.equal(o.spel.dataset.fase, "puzzel");
  }
}

// Wacht op het beeld indien de verbinding trager is, en verberg niets
// indien het originele resultaatbestand ontbreekt.
const laden = omgeving(1280,720,{laden:true});
vulVolledig(laden);
laden.tijdVooruit(2000);
assert(!laden.spel.classList.contains("puzzel-verdwijnt"));
assert(!laden.spel.classList.contains("toon-resultaat"));
laden.resultaat.complete = true;
laden.resultaat.naturalWidth = 2000;
laden.resultaat.dispatchEvent({type:"load"});
laden.tijdVooruit(1250);
assert.equal(laden.spel.dataset.fase, "resultaat");
assert.equal(laden.aantalOnthullingen, 1);
const fout = omgeving(1280,720,{fout:true});
vulVolledig(fout);
fout.tijdVooruit(2000);
assert.equal(fout.spel.dataset.fase, "resultaat-niet-geladen");
assert(!fout.spel.classList.contains("puzzel-verdwijnt"));
assert(!fout.spel.classList.contains("toon-resultaat"));
const minder = omgeving(1280,720,{minderBeweging:true});
vulVolledig(minder);
minder.tijdVooruit(150);
assert.equal(minder.spel.dataset.fase, "resultaat");
assert.equal(minder.aantalOnthullingen, 1);
console.log("OK — wachten op de illustratie, ontbrekend bestand en voorkeur voor minder beweging.");

// Het gesprek moet op alle schermformaten exact één pagina per actie tonen.
function controleerPagina(t, pagina) {
  assert.equal(t.spel.dataset.fase, "uitleg");
  assert.equal(t.spel.dataset.uitlegPagina, String(pagina));
  assert.equal(t.uitleg.hidden, false);
  assert.equal(t.knop.disabled, false);
  assert.equal(t.uitlegSchermen.filter(el => !el.hidden).length, 1);
  assert.equal(t.uitlegSchermen[pagina - 1].hidden, false);
}

function toets(t, type, key, extra = {}) {
  let tegengehouden = false;
  t.venster.emit(type, {key, repeat:false, preventDefault() { tegengehouden = true; }, ...extra});
  return tegengehouden;
}

for (const [bre, hoo] of [[2000,1125],[1280,720],[390,844]]) {
  const t = omgeving(bre, hoo);
  toets(t,"keydown","ArrowRight");
  toets(t,"keyup","ArrowRight");
  assert.equal(t.spel.dataset.fase, "puzzel");
  assert(t.uitleg.hidden);
  vulVolledig(t);
  t.tijdVooruit(1250);
  assert.equal(t.spel.dataset.fase, "resultaat");
  assert(t.uitleg.hidden);
  t.tijdVooruit(999);
  assert(t.uitleg.hidden);
  t.tijdVooruit(1);
  controleerPagina(t, 1);
  // Wachten laat geen extra uitlegpagina automatisch verschijnen.
  t.tijdVooruit(20000);
  controleerPagina(t, 1);
  t.spel.dispatchEvent({type:"click"});
  controleerPagina(t, 1);
  t.knop.dispatchEvent({type:"click"});
  controleerPagina(t, 2);
  t.wolkje.dispatchEvent({type:"click"});
  controleerPagina(t, 3);
  assert(toets(t,"keydown"," ",{code:"Space"}));
  controleerPagina(t, 4);
  assert(toets(t,"keydown"," ",{code:"Space",repeat:true}));
  assert(toets(t,"keyup"," ",{code:"Space"}));
  controleerPagina(t, 4);
  assert.equal(t.knop.getAttribute("aria-label"), "Naar level 2");
  assert(toets(t,"keydown","ArrowRight"));
  assert.equal(t.spel.dataset.fase, "whoosh");
  assert(t.spel.classList.contains("whoosh-bedekken"));
  assert(t.level2.hidden);
  t.knop.dispatchEvent({type:"click"});
  t.tijdVooruit(319);
  assert(t.level2.hidden);
  t.tijdVooruit(1);
  assert(t.uitleg.hidden);
  assert.equal(t.level2.hidden, false);
  assert(t.spel.classList.contains("whoosh-openen"));
  t.tijdVooruit(320);
  assert.equal(t.spel.dataset.fase, "puzzel");
  assert.equal(t.spel.dataset.level, "2");
  assert.equal(t.spel.dataset.opgelost, "false");
  assert.equal(t.aantalVolgendeLevels, 1);
  assert(!t.spel.classList.contains("whoosh-bedekken"));
  assert(!t.spel.classList.contains("whoosh-openen"));
  toets(t,"keydown","ArrowRight");
  t.tijdVooruit(10000);
  assert.equal(t.aantalVolgendeLevels, 1);
}
console.log("OK — automatisch uitleg 1, vier pagina's, pijltje, tekstwolk, spatie/rechterpijl en whoosh.");

// Ook de eerste of een latere uitleg-PNG mag nog aan het laden zijn.
const traagGesprek = omgeving();
traagGesprek.uitlegSchermen[0].complete = false;
traagGesprek.uitlegSchermen[0].naturalWidth = 0;
vulVolledig(traagGesprek);
traagGesprek.tijdVooruit(3000);
assert(traagGesprek.uitleg.hidden);
assert.equal(traagGesprek.spel.dataset.fase, "resultaat");
traagGesprek.uitlegSchermen[0].complete = true;
traagGesprek.uitlegSchermen[0].naturalWidth = 2000;
traagGesprek.uitlegSchermen[0].dispatchEvent({type:"load"});
controleerPagina(traagGesprek, 1);
traagGesprek.uitlegSchermen[1].complete = false;
traagGesprek.uitlegSchermen[1].naturalWidth = 0;
traagGesprek.knop.dispatchEvent({type:"click"});
assert.equal(traagGesprek.spel.dataset.uitlegPagina, "1");
assert(!traagGesprek.uitlegSchermen[0].hidden);
assert(traagGesprek.knop.disabled);
traagGesprek.knop.dispatchEvent({type:"click"});
assert.equal(traagGesprek.spel.dataset.uitlegPagina, "1");
traagGesprek.uitlegSchermen[1].dispatchEvent({type:"error"});
controleerPagina(traagGesprek, 1);
traagGesprek.uitlegSchermen[1].complete = true;
traagGesprek.uitlegSchermen[1].naturalWidth = 2000;
traagGesprek.knop.dispatchEvent({type:"click"});
controleerPagina(traagGesprek, 2);
console.log("OK — bij traag laden/ontbrekende pagina blijft de vorige scène zichtbaar.");

// Ongeldige plaatsingen en feedback.
const o = omgeving();
const [deksel, glas, doek, cap] = o.stukken;
o.sleepNaar(deksel, o.klikPositie(deksel, 0, 0));
o.pak(cap);
o.stuur(cap, "pointermove", o.midden(cap, o.klikPositie(cap, 1, 0)));
assert.equal(o.feedback.children.length, 1);
assert(!o.feedback.children[0].classList.contains("geldig"));
o.stuur(cap, "pointerup", o.midden(cap, o.klikPositie(cap, 1, 0)));
assert.equal(cap.plaats, null);
assert.equal(cap.element.offsetLeft, cap.begin.x);
o.pak(cap);
o.stuur(cap, "pointermove", o.midden(cap, o.klikPositie(cap, 2, 1)));
assert(o.feedback.children[0].classList.contains("geldig"));
o.stuur(cap, "pointerup", o.midden(cap, o.klikPositie(cap, 2, 1)));
assert.equal(cap.plaats.kolom, 2);
assert.equal(cap.plaats.rij, 1);
o.sleepNaar(cap, o.klikPositie(cap, 2, 0)); // ontbrekend vakje = buiten
assert.equal(cap.plaats, null);
assert.equal(cap.element.offsetLeft, cap.begin.x);
assert.equal(cap.element.offsetTop, cap.begin.y);
assert(!o.bezetteVakjes().has("2,1"));
o.sleepNaar(cap, o.klikPositie(cap, 2, 2)); // nieuwe geldige positie
assert.equal(cap.plaats.rij, 2);
assert.equal(o.bezetteVakjes().has("2,1"), false);
o.pak(cap);
o.stuur(cap, "pointermove", o.midden(cap, {x: 1500,y: 900}));
assert.equal(o.feedback.children.length, 0);
o.stuur(cap, "pointerup", o.midden(cap, {x: 1500,y: 900}));
assert.equal(cap.plaats, null);
assert.equal(cap.element.offsetLeft, cap.begin.x);
assert.equal(cap.element.offsetTop, cap.begin.y);
assert.equal(o.feedback.children.length, 0);
assert.equal(o.geldigePlaats(glas, 2, 2), true);
o.sleepNaar(cap, o.klikPositie(cap, 2, 2)); // opnieuw plaatsen voor de annuleertest
assert.equal(o.geldigePlaats(doek, 2, 1), false);
console.log("OK — groen/rood, overlap, ontbrekend vakje, buiten raster en terugkeer.");

// Annuleren tijdens slepen of resize: vorige geldige positie behouden.
o.pak(cap);
o.stuur(cap, "pointermove", o.midden(cap, {x: 1000,y: 700}));
o.stuur(cap, "pointercancel", {x: 1000,y: 700});
assert.equal(cap.plaats.rij, 2);
assert.equal(cap.element.offsetTop, o.klikPositie(cap, 2, 2).y);
o.pak(cap);
o.venster.innerWidth = 1000;
o.venster.emit("resize");
assert.equal(cap.plaats.rij, 2);
assert(!cap.element.classList.contains("wordt-gesleept"));
o.pak(cap);
o.stuur(cap, "lostpointercapture", {x: 1000,y: 700});
assert(!cap.element.classList.contains("wordt-gesleept"));
console.log("OK — pointercancel, verlies van capture en vensterverkleining.");

// Alle kandidaatposities: uitsluitend de kruising met de echte rastervorm
// mag gekleurd worden. De validity van het hele stuk bepaalt rood of groen.
const xVakken = [283, 406, 530];
const yVakken = [150, 269, 393, 516];
const hVakken = [112, 116, 116, 116];

function getekendeVakjes(omgeving) {
  return omgeving.feedback.children.map(element => {
    const kolom = xVakken.indexOf(parseFloat(element.style.left));
    const rij = yVakken.indexOf(parseFloat(element.style.top));
    const sleutel = kolom + "," + rij;
    assert(bord.has(sleutel), "Getekend buiten de negen rastervakjes: " + sleutel);
    assert.equal(parseFloat(element.style.width), 116);
    assert.equal(parseFloat(element.style.height), hVakken[rij]);
    return sleutel;
  }).sort();
}

let positiesGetest = 0;
for (let index = 0; index < vormen.length; index++) {
  const t = omgeving(1280,720);
  const stuk = t.stukken[index];
  t.pak(stuk);
  for (let rij = -2; rij <= 5; rij++) {
    for (let kolom = -2; kolom <= 4; kolom++) {
      const kandidaat = vormen[index].map(([x,y]) => (kolom+x)+","+(rij+y));
      const doorsnede = kandidaat.filter(vak => bord.has(vak)).sort();
      const heelStukGeldig = doorsnede.length === kandidaat.length;
      t.stuur(stuk, "pointermove", t.midden(stuk, t.klikPositie(stuk, kolom, rij)));
      assert.deepEqual(getekendeVakjes(t), doorsnede);
      for (const element of t.feedback.children) {
        assert.equal(element.classList.contains("geldig"), heelStukGeldig);
      }
      positiesGetest++;
    }
  }
  t.stuur(stuk, "pointercancel", {x: 0,y: 0});
}
assert.equal(positiesGetest, 224);
console.log("OK — 224 kandidaatposities: uitsluitend bestaande rastervakjes gekleurd.");

// De situatie uit het screenshot: deksel één kolom te ver naar links.
const b = omgeving();
const lid = b.stukken[0];
b.pak(lid);
b.stuur(lid, "pointermove", b.midden(lid, b.klikPositie(lid, -1, 1)));
assert.deepEqual(getekendeVakjes(b), ["0,1", "0,2"]);
assert(b.feedback.children.every(el => !el.classList.contains("geldig")));
b.stuur(lid, "pointerup", b.midden(lid, b.klikPositie(lid, -1, 1)));
assert.equal(lid.plaats, null);
assert.equal(lid.element.offsetLeft, lid.begin.x);

// Bij een bewuste teruglegging op de beginplek: geen feedback buiten het raster.
const c = omgeving();
const kurk = c.stukken[3];
c.sleepNaar(kurk, c.klikPositie(kurk, 2, 1));
c.pak(kurk);
c.stuur(kurk, "pointermove", c.midden(kurk, kurk.begin));
assert.equal(c.feedback.children.length, 0);
c.stuur(kurk, "pointerup", c.midden(kurk, kurk.begin));
assert.equal(kurk.plaats, null);
console.log("OK — screenshot-situatie en terugleggen zonder feedback buiten raster.");

// CSS-hint: herhalend, buiten het raster en alleen zolang de kurk los ligt.
const css = fs.readFileSync(path.join(__dirname, "../style.css"), "utf8");
assert.match(css, /#kroonkurk:not\(\.geplaatst\):not\(\.wordt-gesleept\)\s*\{[^}]*animation:\s*kroonkurk-demo[^;]*infinite/);
const hint = css.split("@keyframes kroonkurk-demo {")[1].split("/* De feedback")[0];
const yWaarden = [...hint.matchAll(/translate\(\s*(?:-?\d+(?:px)?),\s*(-?\d+)(?:px)?\)/g)].map(m => Number(m[1]));
assert(yWaarden.length > 0);
assert.equal(Math.min(...yWaarden), -55);
const d = omgeving();
const kroonkurk = d.stukken[3];
const rasterOnderkant = startposities.raster[1] + startposities.raster[3];
assert(kroonkurk.begin.y + Math.min(...yWaarden) - rasterOnderkant >= 17);
assert.equal(kroonkurk.plaats, null);
kroonkurk.element.animatieX = -42;
kroonkurk.element.animatieY = -55;
d.pak(kroonkurk);
assert(Math.abs(kroonkurk.element.offsetLeft - (kroonkurk.begin.x - 42)) < 0.00001);
assert(Math.abs(kroonkurk.element.offsetTop - (kroonkurk.begin.y - 55)) < 0.00001);
assert.equal(kroonkurk.plaats, null);
assert.equal(d.feedback.children.length, 0);
d.stuur(kroonkurk, "pointercancel", {x: 0,y: 0});
assert.equal(kroonkurk.element.offsetTop, kroonkurk.begin.y);
console.log("OK — veilige animatieafstand, herhaling en oppakken tijdens de hint.");

// Level 2: los het nieuwe raster onafhankelijk op; beide verticale stukken
// zijn uitwisselbaar en alle 12 vakjes worden gevuld zonder rotatie.
const bord2 = new Set(["1,0","2,0","0,1","1,1","2,1","3,1","4,1","0,2","1,2","2,2","2,3","2,4"]);
const vormen2 = [
  [[0,0],[1,0],[0,1],[1,1],[0,2],[1,2]],
  [[0,0],[0,1]], [[0,0],[0,1]], [[0,0],[1,0]]
];
const oplossingen2 = [];
function zoek2(i, vrij, plaatsen) {
  if (i === vormen2.length) {
    if (!vrij.size) oplossingen2.push(plaatsen);
    return;
  }
  for (const vak of vrij) {
    const [kolom, rij] = vak.split(",").map(Number);
    const nodig = vormen2[i].map(([x,y]) => (kolom+x)+","+(rij+y));
    if (nodig.every(v => vrij.has(v))) zoek2(i+1, new Set([...vrij].filter(v => !nodig.includes(v))), [...plaatsen,{kolom,rij}]);
  }
}
zoek2(0, bord2, []);
assert.equal(oplossingen2.length, 2);

function openLevel2(t) {
  vulVolledig(t);
  t.tijdVooruit(2250);
  for (let i=0;i<4;i++) t.knop.dispatchEvent({type:"click"});
  t.tijdVooruit(640);
  assert.equal(t.spel.dataset.level, "2");
  assert.equal(t.spel.dataset.fase, "puzzel");
  assert.equal(t.stukken.length, 4);
}

for (const [bre,hoo] of [[2000,1125],[1280,720],[390,844]]) {
  for (const oplossing of oplossingen2) {
    const t = omgeving(bre,hoo);
    openLevel2(t);
    const [radiator, ijzer, middel, label] = t.stukken;
    // De feedback blijft beperkt tot 1 bestaande vakje, rood omdat het andere ontbreekt.
    t.pak(label);
    t.stuur(label,"pointermove",t.midden(label,t.klikPositie(label,0,0)));
    assert.equal(t.feedback.children.length, 1);
    assert(!t.feedback.children[0].classList.contains("geldig"));
    t.stuur(label,"pointerup",t.midden(label,t.klikPositie(label,0,0)));
    assert.equal(label.plaats,null);
    // Verplaats een geldig stuk, zet het terug naar zijn beginpositie.
    t.sleepNaar(ijzer,t.klikPositie(ijzer,0,1));
    assert.equal(ijzer.plaats.kolom,0);
    t.sleepNaar(ijzer,t.klikPositie(ijzer,2,3));
    assert.equal(ijzer.plaats.rij,3);
    t.sleepNaar(ijzer,ijzer.begin);
    assert.equal(ijzer.plaats,null);

    for (let i=0;i<oplossing.length;i++) {
      const stuk=t.stukken[i], {kolom,rij}=oplossing[i];
      t.sleepNaar(stuk,t.klikPositie(stuk,kolom,rij),{pointerType: hoo>bre?"touch":"mouse"});
    }
    assert.equal(t.bezetteVakjes().size,12);
    assert.equal(t.feedback.children.length,12);
    assert.equal(t.spel.dataset.opgelost,"true");
    assert.equal(t.aantalVoltooiingen,2);
    t.tijdVooruit(1250);
    assert.equal(t.spel.dataset.fase,"resultaat");
    assert.equal(t.resultaat2.getAttribute("aria-hidden"),"false");
    assert.equal(t.resultaat.hidden,true);
    t.tijdVooruit(1000);
    controleerPagina(t,1);
    t.tijdVooruit(20000);
    controleerPagina(t,1);
    t.wolkje.dispatchEvent({type:"click"});
    controleerPagina(t,1);
    t.knop.dispatchEvent({type:"click"});
    controleerPagina(t,2);
    assert.equal(t.knop.getAttribute("aria-label"),"Naar level 3");
    t.knop.dispatchEvent({type:"click"});
    assert.equal(t.spel.dataset.fase,"whoosh");
    t.tijdVooruit(640);
    assert.equal(t.spel.dataset.fase,"puzzel");
    assert.equal(t.spel.dataset.level,"3");
    assert.equal(t.level3.hidden,false);
  }
}
console.log("OK — level 2: twee volledige oplossingen op drie schermformaten; feedback, opnieuw verplaatsen, resultaat, twee handmatige uitlegpagina's en overgang naar level 3.");
// Test alle kandidaatposities op basis van de gemeten binnenranden.
const x2=[199,322,445,569,692], y2=[115,239,362,486,609];
let kandidaten2=0;
for(let i=0;i<4;i++){
  const t=omgeving();openLevel2(t);
  const stuk=t.stukken[i];t.pak(stuk);
  for(let rij=-3;rij<=6;rij++)for(let kolom=-3;kolom<=6;kolom++){
    t.stuur(stuk,"pointermove",t.midden(stuk,t.klikPositie(stuk,kolom,rij)));
    const verwacht=vormen2[i].map(([dx,dy])=>(kolom+dx)+","+(rij+dy)).filter(v=>bord2.has(v)).sort();
    const werkelijk=t.feedback.children.map(el=>{
      assert.equal(parseFloat(el.style.width),116);
      assert.equal(parseFloat(el.style.height),116);
      return x2.indexOf(parseFloat(el.style.left))+","+y2.indexOf(parseFloat(el.style.top));
    }).sort();
    assert.deepEqual(werkelijk,verwacht);
    for(const el of t.feedback.children) assert.equal(el.classList.contains("geldig"),verwacht.length===vormen2[i].length);
    kandidaten2++;
  }
  t.stuur(stuk,"pointercancel",{x:0,y:0});
}
console.log("OK — "+kandidaten2+" kandidaatposities voor level 2: kleuren alleen binnen bestaande cellen.");

// Regressie van het gemelde probleem: beide toetsen en de echte knop
// geven precies één pagina, ook als de knop op Mac focus zou hebben.
function druk(t,key,code=key) {
  const verwerkt = toets(t,"keydown",key,{code});
  toets(t,"keyup",key,{code});
  return verwerkt;
}
function vulMet(t,oplossing) {
  for (let i=0;i<oplossing.length;i++){
    const {kolom,rij}=oplossing[i];
    t.sleepNaar(t.stukken[i],t.klikPositie(t.stukken[i],kolom,rij));
  }
}
function vervolg(t,manier,trans=false) {
  if(manier==="klik") t.elementen[trans?"transformatie-volgende":"uitleg-volgende"].dispatchEvent({type:"click"});
  else if(manier==="spatie") assert(druk(t," ","Space"));
  else assert(druk(t,"ArrowRight"));
}
for (const manier of ["klik","spatie","rechts"]) {
  const t=omgeving();
  openLevel2(t);
  assert(t.captureEvents.has("keydown") && t.captureEvents.has("keyup"));
  assert.equal(t.focus,t.spel);
  assert.equal(druk(t,"ArrowRight"),false);
  assert.equal(druk(t," ","Space"),false);
  vulMet(t,oplossingen2[0]);
  t.tijdVooruit(2250);
  controleerPagina(t,1);
  assert.equal(t.focus,t.knop);
  // Safari's historische Spacebar spelling wordt ook geaccepteerd.
  if(manier==="spatie"){
    t.knop.focus();
    assert(toets(t,"keydown","Spacebar",{code:"Space"}));
    controleerPagina(t,2);
    assert(toets(t,"keydown"," ",{code:"Space",repeat:true}));
    controleerPagina(t,2);
    assert(toets(t,"keyup"," ",{code:"Space"}));
  } else vervolg(t,manier);
  controleerPagina(t,2);
  assert.equal(t.focus,t.knop);
  // Laat de laatste toets pas los nadat de whoosh begonnen is.
  if(manier==="rechts"){
    assert(toets(t,"keydown","ArrowRight",{code:"ArrowRight"}));
    assert.equal(t.spel.dataset.fase,"whoosh");
    assert(toets(t,"keyup","ArrowRight",{code:"ArrowRight"}));
  } else vervolg(t,manier);
  assert.equal(t.spel.dataset.fase,"whoosh");
  t.tijdVooruit(640);
  assert.equal(t.spel.dataset.level,"3");
  assert.equal(t.spel.dataset.fase,"puzzel");
  assert.equal(t.focus,t.spel);
}
console.log("OK — level 2: muisklik, spatie en rechterpijl voeren afzonderlijk de twee pagina’s en levelovergang uit; focus, herhaling en keyup gecontroleerd.");

// Een toets begonnen tijdens de puzzel mag geen uitleg overslaan.
const vast=omgeving();openLevel2(vast);
assert.equal(toets(vast,"keydown"," ",{code:"Space"}),false);
vulMet(vast,oplossingen2[0]);vast.tijdVooruit(2250);
controleerPagina(vast,1);
assert(toets(vast,"keydown"," ",{code:"Space",repeat:true}));
controleerPagina(vast,1);
// Geen keyup ontvangen; de volgende echte druk (repeat:false) mag toch verder.
assert(druk(vast," ","Space"));
controleerPagina(vast,2);

const bord3 = new Set(["1,0","2,0","3,0","0,1","1,1","2,1","3,1","4,1","2,2","3,2","4,2","2,3"]);
const vormen3 = [
  [[0,0],[1,0],[2,0]],
  [[0,0],[1,0],[0,1],[1,1]],
  [[0,0],[0,1],[0,2]],
  [[0,0],[1,0]]
];
const oplossingen3=[];
function zoek3(i,vrij,plaatsen) {
  if(i===vormen3.length){
    if(!vrij.size)oplossingen3.push(plaatsen);
    return;
  }
  for(const vak of vrij){
    const [kolom,rij]=vak.split(",").map(Number);
    const nodig=vormen3[i].map(([dx,dy])=>(kolom+dx)+","+(rij+dy));
    if(nodig.every(v=>vrij.has(v)))zoek3(i+1,new Set([...vrij].filter(v=>!nodig.includes(v))),[...plaatsen,{kolom,rij}]);
  }
}
zoek3(0,bord3,[]);
assert.equal(oplossingen3.length,1);
function openLevel3(t) {
  openLevel2(t);
  vulMet(t,oplossingen2[0]);
  t.tijdVooruit(2250);
  vervolg(t,"spatie");
  vervolg(t,"rechts");
  t.tijdVooruit(640);
  assert.equal(t.spel.dataset.level,"3");
  assert.equal(t.spel.dataset.fase,"puzzel");
}
const manieren=["klik","spatie","rechts"];
for(const [i,[bre,hoo]] of [[2000,1125],[1280,720],[390,844]].entries()){
  const t=omgeving(bre,hoo);openLevel3(t);
  const el=t.elementen;
  const [sleutel,emmer,dweil,plakband]=t.stukken;
  // Ontbrekende vakjes: rood alleen waar een cel bestaat.
  t.pak(sleutel);t.stuur(sleutel,"pointermove",t.midden(sleutel,t.klikPositie(sleutel,0,0)));
  assert.equal(t.feedback.children.length,2);
  assert(t.feedback.children.every(x=>!x.classList.contains("geldig")));
  t.stuur(sleutel,"pointerup",t.midden(sleutel,t.klikPositie(sleutel,0,0)));
  assert.equal(sleutel.plaats,null);
  // Verplaatsen en terugzetten: een onjuiste combinatie is niet geblokkeerd.
  t.sleepNaar(plakband,t.klikPositie(plakband,1,0));
  t.sleepNaar(plakband,t.klikPositie(plakband,2,2));
  assert.equal(plakband.plaats.rij,2);
  t.sleepNaar(plakband,plakband.begin);assert.equal(plakband.plaats,null);
  vulMet(t,oplossingen3[0]);
  assert.equal(t.bezetteVakjes().size,12);
  assert.equal(t.feedback.children.length,12);
  assert.equal(t.spel.dataset.opgelost,"true");
  assert.equal(t.aantalVoltooiingen,3);
  assert(el.transformatie.hidden);
  t.tijdVooruit(1250);
  assert.equal(t.spel.dataset.fase,"resultaat");
  assert.equal(t.resultaat3.getAttribute("aria-hidden"),"false");
  assert(el.transformatie.hidden);
  t.tijdVooruit(999);
  assert(el.transformatie.hidden);
  t.tijdVooruit(1);
  assert.equal(t.spel.dataset.fase,"transformatie");
  assert(!el.transformatie.hidden && !el["transformatie-ei"].hidden);
  assert(el["transformatie-lijnen"].hidden && el["transformatie-kuiken"].hidden && el["transformatie-volgende"].hidden);
  assert(!druk(t,"ArrowRight"));
  t.tijdVooruit(350);
  assert(el.transformatie.classList.contains("ei-beweegt"));
  assert(!el["transformatie-lijnen"].hidden);
  t.tijdVooruit(3100);
  assert(el["transformatie-ei"].hidden && el["transformatie-lijnen"].hidden);
  assert(!el["transformatie-kuiken"].hidden);
  assert(el.transformatie.classList.contains("kuiken-pop"));
  assert(el["transformatie-volgende"].hidden);
  assert(!druk(t," ","Space"));
  t.tijdVooruit(480);
  assert.equal(t.spel.dataset.fase,"transformatie-klaar");
  assert(!el["transformatie-na"].hidden && !el["transformatie-volgende"].hidden);
  assert(!el["transformatie-volgende"].disabled);
  assert(el["transformatie-voor"].hidden);
  assert(!el.transformatie.classList.contains("kuiken-pop"));
  t.tijdVooruit(30000);
  assert.equal(t.spel.dataset.fase,"transformatie-klaar");
  vervolg(t,manieren[i],true);
  controleerPagina(t,1);assert(el.transformatie.hidden);
  vervolg(t,manieren[(i+1)%3]);controleerPagina(t,2);
  vervolg(t,manieren[(i+2)%3]);controleerPagina(t,3);
  assert.equal(t.knop.getAttribute("aria-label"),"Naar level 4");
  vervolg(t,manieren[i]);
  assert.equal(t.spel.dataset.fase,"whoosh");
  t.tijdVooruit(640);
  assert.equal(t.spel.dataset.fase,"puzzel");
  assert.equal(t.spel.dataset.level,"4");
  assert(!t.level4.hidden);
}
console.log("OK — level 3: eigen oplossing, verplaatsing, resultaat, volledige transformatie met handmatige vervolgactie, drie uitleg-PNG's en whoosh naar level 4 op drie schermformaten.");

// Tekenen van alle kandidaatposities: uitsluitend de daadwerkelijke vakjes.
const x3=[199,322,445,569,692], y3=[239,362,486,609],h3=[116,116,115,116];
let kandidaten3=0;
for(let i=0;i<4;i++){
  const t=omgeving();openLevel3(t);
  const stuk=t.stukken[i];t.pak(stuk);
  for(let rij=-3;rij<=6;rij++)for(let kolom=-3;kolom<=6;kolom++){
    t.stuur(stuk,"pointermove",t.midden(stuk,t.klikPositie(stuk,kolom,rij)));
    const verwacht=vormen3[i].map(([dx,dy])=>(kolom+dx)+","+(rij+dy)).filter(v=>bord3.has(v)).sort();
    const werkelijk=t.feedback.children.map(el=>{
      const r=y3.indexOf(parseFloat(el.style.top));
      assert.equal(parseFloat(el.style.width),115);
      assert.equal(parseFloat(el.style.height),h3[r]);
      return x3.indexOf(parseFloat(el.style.left))+","+r;
    }).sort();
    assert.deepEqual(werkelijk,verwacht);
    for(const el of t.feedback.children) assert.equal(el.classList.contains("geldig"),verwacht.length===vormen3[i].length);
    kandidaten3++;
  }
  t.stuur(stuk,"pointercancel",{x:0,y:0});
}
console.log("OK — "+kandidaten3+" kandidaatposities voor level 3: feedback alleen binnen bestaande cellen.");

// Een traag geladen transformatie houdt het resultaat zichtbaar;
// een trage eerste uitleg houdt het kuiken zichtbaar.
const traag=omgeving();openLevel3(traag);
traag.elementen["transformatie-ei"].complete=false;
traag.elementen["transformatie-ei"].naturalWidth=0;
vulMet(traag,oplossingen3[0]);
traag.tijdVooruit(10000);
assert.equal(traag.spel.dataset.fase,"resultaat");
traag.elementen["transformatie-ei"].complete=true;
traag.elementen["transformatie-ei"].naturalWidth=211;
traag.elementen["transformatie-ei"].dispatchEvent({type:"load"});
traag.tijdVooruit(3930);
assert.equal(traag.spel.dataset.fase,"transformatie-klaar");
const derde=traag.uitlegSchermen[0];derde.complete=false;derde.naturalWidth=0;
vervolg(traag,"spatie",true);
assert.equal(traag.spel.dataset.fase,"transformatie-klaar");
assert(!traag.elementen.transformatie.hidden);
derde.dispatchEvent({type:"error"});
assert(!traag.elementen["transformatie-volgende"].disabled);
derde.complete=true;derde.naturalWidth=2000;
vervolg(traag,"rechts",true);
controleerPagina(traag,1);
console.log("OK — trage/ontbrekende transformatie- en uitlegbeelden geven geen lege scène.");
// Regressie van de gereproduceerde fout: zelfs zonder keyup voor beide
// toetsen (bijvoorbeeld door focusverlies) werken nieuwe keydowns in level 2.
const herstel=omgeving();openLevel2(herstel);
toets(herstel,"keydown"," ",{code:"Space"});
toets(herstel,"keydown","ArrowRight",{code:"ArrowRight"});
vulMet(herstel,oplossingen2[0]);herstel.tijdVooruit(2250);
controleerPagina(herstel,1);
assert(toets(herstel,"keydown"," ",{code:"Space",repeat:false}));
controleerPagina(herstel,2);
assert(toets(herstel,"keydown"," ",{code:"Space",repeat:true}));
controleerPagina(herstel,2);
assert(toets(herstel,"keydown","ArrowRight",{code:"ArrowRight",repeat:false}));
assert.equal(herstel.spel.dataset.fase,"whoosh");
herstel.tijdVooruit(640);
assert.equal(herstel.spel.dataset.level,"3");
console.log("OK — verloren keyup van SPATIE én RECHTS blokkeert geen nieuwe toetsdruk; herhaling nog steeds geblokkeerd.");

// Onafhankelijk gemeten rasters: level 4 heeft een L-vormige sleutel met
// een leeg vak linksboven. De zoekmethode loopt ook over lege ankerposities.
const nieuweRasters = {
  4: { bord:["4,0","1,1","2,1","3,1","4,1","1,2","2,2","3,2","4,2","1,3","2,3","3,3","4,3","0,4","1,4","2,4","3,4","4,4","0,5","1,5"],
    vormen:[[[0,0],[1,0],[2,0],[0,1],[1,1],[2,1]],[[0,0],[0,1],[0,2]],[[1,0],[0,1],[1,1],[0,2],[1,2]],[[0,0],[1,0],[2,0],[0,1],[1,1],[2,1]]],
    x:[227,350,473,597,720],y:[32,155,278,402,525,647],w:113,h:113 },
  5: { bord:["2,0","3,0","0,1","1,1","2,1","3,1","0,2","1,2","2,2","1,3","2,3","1,4","2,4","1,5","2,5"],
    vormen:[[[0,0],[1,0],[0,1],[1,1]],[[0,0],[1,0],[0,1],[1,1],[0,2],[1,2]],[[0,0],[1,0],[0,1],[1,1]],[[0,0]]],
    x:[226,350,474,596],y:[82,206,330,452,574,698],w:112,h:112 }
};
function alleOplossingen(c) {
  const uit=[];
  function zoek(i,vrij,plaatsen) {
    if(i===c.vormen.length){if(!vrij.size)uit.push(plaatsen);return;}
    for(let rij=0;rij<c.y.length;rij++)for(let kolom=0;kolom<c.x.length;kolom++){
      const nodig=c.vormen[i].map(([dx,dy])=>(kolom+dx)+","+(rij+dy));
      if(nodig.every(v=>vrij.has(v)))zoek(i+1,new Set([...vrij].filter(v=>!nodig.includes(v))),[...plaatsen,{kolom,rij}]);
    }
  }
  zoek(0,new Set(c.bord),[]);
  return uit;
}
function openLevel4(t){
  openLevel3(t);vulMet(t,oplossingen3[0]);t.tijdVooruit(6180);
  assert.equal(t.spel.dataset.fase,"transformatie-klaar");
  vervolg(t,"spatie",true);
  controleerPagina(t,1);
  vervolg(t,"rechts");vervolg(t,"klik");vervolg(t,"spatie");t.tijdVooruit(640);
  assert.equal(t.spel.dataset.level,"4");
  assert.equal(t.spel.dataset.fase,"puzzel");
}
const nieuweOplossingen={4:alleOplossingen(nieuweRasters[4]),5:alleOplossingen(nieuweRasters[5])};
assert.equal(nieuweOplossingen[4].length,2);
assert.equal(nieuweOplossingen[5].length,2);
function openLevel5(t){
  openLevel4(t);vulMet(t,nieuweOplossingen[4][0]);t.tijdVooruit(2250);
  controleerPagina(t,1);
  vervolg(t,"klik");vervolg(t,"spatie");vervolg(t,"rechts");t.tijdVooruit(640);
  assert.equal(t.spel.dataset.level,"5");assert.equal(t.spel.dataset.fase,"puzzel");
}
for(const level of [4,5]){
  const c=nieuweRasters[level];
  const open=level===4?openLevel4:openLevel5;
  for(const [j,[bre,hoo]] of [[2000,1125],[1280,720],[390,844]].entries()){
    for(const oplossing of nieuweOplossingen[level]){
      const t=omgeving(bre,hoo);open(t);
      assert.equal(druk(t," ","Space"),false);assert.equal(druk(t,"ArrowRight"),false);
      // Correct vastklikken, overlap afwijzen, terug naar de beginpositie.
      const a=t.stukken[0], b=t.stukken[level===4?3:2], pos=oplossing[0];
      t.sleepNaar(a,t.klikPositie(a,pos.kolom,pos.rij));
      assert(a.plaats);
      t.sleepNaar(b,t.klikPositie(b,pos.kolom,pos.rij));assert.equal(b.plaats,null);
      t.sleepNaar(a,a.begin);assert.equal(a.plaats,null);
      vulMet(t,oplossing);
      assert.equal(t.bezetteVakjes().size,c.bord.length);
      assert.equal(t.feedback.children.length,c.bord.length);
      assert.equal(t.spel.dataset.opgelost,"true");
      assert.equal(t.aantalVoltooiingen,level);
      t.tijdVooruit(1250);assert.equal(t.spel.dataset.fase,"resultaat");
      assert.equal(t.elementen["resultaat-"+level].getAttribute("aria-hidden"),"false");
      t.tijdVooruit(1000);controleerPagina(t,1);
      t.tijdVooruit(10000);controleerPagina(t,1);
      for(let i=0;i<3;i++){
        vervolg(t,manieren[(j+i)%3]);
        if(i<2)controleerPagina(t,i+2);
      }
      assert.equal(t.spel.dataset.fase,"whoosh");
      assert(t.spel.classList.contains("whoosh-bedekken"));
      t.tijdVooruit(640);
      assert.equal(t.spel.dataset.fase,level===4?"puzzel":"eindscherm");
      assert.equal(t.spel.dataset.level,level===4?"5":"5");
      if(level===5)assert(!t.elementen.eindscherm.hidden);
    }
  }
  let kandidaten=0;
  for(let i=0;i<4;i++){
    const t=omgeving();open(t);const stuk=t.stukken[i];t.pak(stuk);
    for(let rij=-3;rij<=8;rij++)for(let kolom=-3;kolom<=7;kolom++){
      t.stuur(stuk,"pointermove",t.midden(stuk,t.klikPositie(stuk,kolom,rij)));
      const verwacht=c.vormen[i].map(([dx,dy])=>(kolom+dx)+","+(rij+dy)).filter(v=>c.bord.includes(v)).sort();
      const werkelijk=t.feedback.children.map(el=>{
        assert.equal(parseFloat(el.style.width),c.w);
        assert.equal(parseFloat(el.style.height),c.h);
        return c.x.indexOf(parseFloat(el.style.left))+","+c.y.indexOf(parseFloat(el.style.top));
      }).sort();
      assert.deepEqual(werkelijk,verwacht);
      for(const el of t.feedback.children)assert.equal(el.classList.contains("geldig"),verwacht.length===c.vormen[i].length);
      kandidaten++;
    }
    t.stuur(stuk,"pointercancel",{x:0,y:0});
  }
  console.log("OK — level "+level+": "+nieuweOplossingen[level].length+" volledige oplossingen, "+c.bord.length+" vakjes, drie vensterformaten, "+kandidaten+" feedbackposities, resultaat, drie handmatige uitlegpagina's en whoosh.");
}

// Regressie: willekeurig BUITEN loslaten is nu iets anders dan een
// BEZETTE plaats binnen het raster. Controleer alle twintig voorwerpen,
// alle vijf rastervormen en meerdere vensterformaten met echte spelcode.
const terugplaatsLevels = [
  { open() {}, bord, vormen, oplossing: oplossingen[0] },
  { open:openLevel2, bord:bord2, vormen:vormen2, oplossing:oplossingen2[0] },
  { open:openLevel3, bord:bord3, vormen:vormen3, oplossing:oplossingen3[0] },
  { open:openLevel4, bord:new Set(nieuweRasters[4].bord), vormen:nieuweRasters[4].vormen, oplossing:nieuweOplossingen[4][0] },
  { open:openLevel5, bord:new Set(nieuweRasters[5].bord), vormen:nieuweRasters[5].vormen, oplossing:nieuweOplossingen[5][0] }
];
function sleutels(vorm, plaats) {
  return vorm.map(([x,y]) => (plaats.kolom+x)+","+(plaats.rij+y));
}
function plaatsLijst(c, index) {
  const uit=[];
  for(let rij=0;rij<6;rij++)for(let kolom=0;kolom<5;kolom++){
    const p={kolom,rij};
    if(sleutels(c.vormen[index],p).every(v=>c.bord.has(v)))uit.push(p);
  }
  return uit;
}
function zelfdePlaats(a,b){return a.kolom===b.kolom && a.rij===b.rij;}
function assertPlaats(t,stuk,p){
  assert(stuk.plaats);
  assert(zelfdePlaats(stuk.plaats,p));
  assert(stuk.element.classList.contains("geplaatst"));
  const xy=t.klikPositie(stuk,p.kolom,p.rij);
  assert.equal(stuk.element.offsetLeft,xy.x);
  assert.equal(stuk.element.offsetTop,xy.y);
}
function assertBegin(t,stuk){
  assert.equal(stuk.plaats,null);
  assert(!stuk.element.classList.contains("geplaatst"));
  assert.equal(stuk.element.offsetLeft,stuk.begin.x);
  assert.equal(stuk.element.offsetTop,stuk.begin.y);
  assert.equal(stuk.element.capture,null);
  assert.equal(t.spel.dataset.opgelost,"false");
}
let terugplaatsTests=0;
for(const [index,c] of terugplaatsLevels.entries()){
  const level=index+1;
  for(const [breedte,hoogte] of [[2000,1125],[1280,720],[390,844]]){
    const t=omgeving(breedte,hoogte);c.open(t);
    const extra={pointerType:hoogte>breedte?"touch":"mouse"};
    function sleepPlaats(stuk,p){
      t.sleepNaar(stuk,t.klikPositie(stuk,p.kolom,p.rij),extra);
    }
    for(const [i,stuk] of t.stukken.entries()){
      const p=c.oplossing[i], vrij=plaatsLijst(c,i);
      // Ook nooit geplaatste stukken keren vanaf een willekeurige plek terug.
      t.sleepNaar(stuk,{x:1500,y:650},extra);assertBegin(t,stuk);
      assert.equal(t.bezetteVakjes().size,0);
      // Elke zijde: herhaald vastklikken, willekeurig uitnemen, vrijmaken.
      for(const buiten of [{x:1500,y:300},{x:0,y:900},{x:1000,y:50}]){
        sleepPlaats(stuk,p);assertPlaats(t,stuk,p);
        assert.equal(t.bezetteVakjes().size,c.vormen[i].length);
        t.sleepNaar(stuk,buiten,extra);assertBegin(t,stuk);
        for(const v of sleutels(c.vormen[i],p))assert(!t.bezetteVakjes().has(v));
        assert(t.geldigePlaats(stuk,p.kolom,p.rij));
        terugplaatsTests++;
      }
      // Een ontbrekend vakje BINNEN de omhullende rasterrechthoek
      // telt ook als buiten, onafhankelijk van de rasterafbeelding.
      const maxX=Math.max(...[...c.bord].map(v=>Number(v.split(",")[0])));
      const maxY=Math.max(...[...c.bord].map(v=>Number(v.split(",")[1])));
      let gat;
      for(let rij=0;rij<=maxY&&!gat;rij++)for(let kolom=0;kolom<=maxX;kolom++){
        if(sleutels(c.vormen[i],{kolom,rij}).some(v=>!c.bord.has(v))){
          gat={kolom,rij};break;
        }
      }
      assert(gat);
      sleepPlaats(stuk,p);assertPlaats(t,stuk,p);
      t.pak(stuk,extra);
      const doel=t.midden(stuk,t.klikPositie(stuk,gat.kolom,gat.rij));
      t.stuur(stuk,"pointermove",doel,extra);
      const doorsnede=sleutels(c.vormen[i],gat).filter(v=>c.bord.has(v));
      assert.equal(t.feedback.children.length,doorsnede.length);
      assert(t.feedback.children.every(el=>!el.classList.contains("geldig")));
      t.stuur(stuk,"pointerup",doel,extra);
      assertBegin(t,stuk);assert.equal(t.bezetteVakjes().size,0);
      // Als een stuk meerdere vrije posities heeft, kan het ook rechtstreeks
      // worden verschoven zonder de startpositie te gebruiken.
      sleepPlaats(stuk,p);
      const anders=vrij.find(v=>!zelfdePlaats(v,p));
      if(anders){sleepPlaats(stuk,anders);assertPlaats(t,stuk,anders);}
      t.sleepNaar(stuk,{x:1600,y:500},extra);assertBegin(t,stuk);
    }

    // Zoek onafhankelijk een normaal geldige alternatieve plaats die in de
    // gekozen oplossing bezet wordt door een ander stuk. Na een mislukte
    // verschuiving moet het oorspronkelijke stuk op zijn plek blijven.
    let scenario;
    for(let i=0;i<4&&!scenario;i++){
      const eigen=c.oplossing[i];
      for(const anders of plaatsLijst(c,i)){
        if(zelfdePlaats(anders,eigen))continue;
        const kandidaat=sleutels(c.vormen[i],anders);
        const j=c.oplossing.findIndex((p,j)=>j!==i && sleutels(c.vormen[j],p).some(v=>kandidaat.includes(v)));
        if(j>=0){scenario={i,j,eigen,anders};break;}
      }
    }
    assert(scenario,"Geen overlapscenario voor level "+level);
    const {i,j,eigen,anders}=scenario;
    const a=t.stukken[i], b=t.stukken[j];
    sleepPlaats(a,anders);assertPlaats(t,a,anders);
    t.sleepNaar(a,{x:1450,y:700},extra);assertBegin(t,a);
    assert.equal(t.bezetteVakjes().size,0);
    sleepPlaats(b,c.oplossing[j]);assertPlaats(t,b,c.oplossing[j]);
    sleepPlaats(a,eigen);assertPlaats(t,a,eigen);
    const voor=[...t.bezetteVakjes()].sort();
    t.pak(a,extra);
    const doel=t.midden(a,t.klikPositie(a,anders.kolom,anders.rij));
    t.stuur(a,"pointermove",doel,extra);
    assert.equal(t.feedback.children.length,c.vormen[i].length);
    assert(t.feedback.children.every(el=>!el.classList.contains("geldig")));
    t.stuur(a,"pointerup",doel,extra);
    assertPlaats(t,a,eigen);assertPlaats(t,b,c.oplossing[j]);
    assert.deepEqual([...t.bezetteVakjes()].sort(),voor);
    // Controleer ook een geannuleerde sleepbeweging: dit is geen loslating.
    t.pak(a,extra);
    t.stuur(a,"pointermove",t.midden(a,{x:1450,y:700}),extra);
    t.stuur(a,"pointercancel",{x:0,y:0},extra);
    assertPlaats(t,a,eigen);
    assert.deepEqual([...t.bezetteVakjes()].sort(),voor);
    // Vul de resterende posities in en controleer de automatische onthulling.
    for(let k=0;k<4;k++)if(k!==i&&k!==j)sleepPlaats(t.stukken[k],c.oplossing[k]);
    assert.equal(t.bezetteVakjes().size,c.bord.size);
    assert.equal(t.spel.dataset.opgelost,"true");
    assert.equal(t.aantalVoltooiingen,level);
    t.tijdVooruit(1250);
    assert.equal(t.spel.dataset.fase,"resultaat");
    const id=level===1?"resultaat":"resultaat-"+level;
    assert.equal(t.elementen[id].getAttribute("aria-hidden"),"false");
  }
  console.log("OK — terugplaatsen level "+level+": alle vier stukken, drie schermformaten, willekeurig buiten, ontbrekende vakjes, opnieuw plaatsen, overlap, annuleren en resultaat.");
}
assert.equal(terugplaatsTests,180);
console.log("OK — 180 herhaalde willekeurige buiten-loslatingen (20 voorwerpen × 3 schermformaten × 3 locaties), met nul achtergebleven bezette vakjes.");

// Menu's en credits: begin bij het echte startscherm, laat alles doorlopen
// en test het eindscherm. Elke heropening begint opnieuw op pagina 1.
function klik(t,id){t.elementen[id].dispatchEvent({type:"click"});}
function creditPagina(t,n){
  assert.equal(t.elementen["credits-overlay"].hidden,false);
  for(let i=1;i<=6;i++)assert.equal(t.elementen["credits-pagina-"+i].hidden,i!==n);
}
function creditToets(t,key,extra={}){
  t.elementen["credits-overlay"].dispatchEvent({type:"keydown",key,repeat:false,preventDefault(){},...extra});
}
for(const [breedte,hoogte] of [[2000,1125],[1280,720],[390,844]]){
  const t=omgeving(breedte,hoogte,{startMenu:true});
  assert.equal(t.spel.dataset.fase,"startscherm");
  assert(!t.elementen.startscherm.hidden);
  assert(t.elementen.eindscherm.hidden);
  assert(t.elementen["credits-overlay"].hidden);
  assert.equal(t.bezetteVakjes().size,0);
  // Voorwerpen kunnen ondanks de vooraf geladen illustraties niet worden versleept.
  t.pak(t.stukken[0]);assert.equal(t.stukken[0].element.capture,null);
  klik(t,"menu-credits");creditPagina(t,1);
  assert.equal(t.elementen.startscherm.inert,true);
  assert(!t.elementen.startscherm.hidden);
  assert.equal(t.focus,t.elementen["credits-sluiten"]);
  klik(t,"menu-start");assert.equal(t.spel.dataset.fase,"startscherm");
  for(let i=2;i<=6;i++){klik(t,"credits-volgende");creditPagina(t,i);}
  klik(t,"credits-volgende");creditPagina(t,1);
  creditToets(t,"ArrowRight");creditPagina(t,2);
  creditToets(t,"ArrowRight",{repeat:true});creditPagina(t,2);
  creditToets(t,"Escape");
  assert(t.elementen["credits-overlay"].hidden);
  assert.equal(t.focus,t.elementen["menu-credits"]);
  assert(!t.elementen.startscherm.hidden);
  assert.equal(t.elementen.startscherm.inert,false);
  klik(t,"menu-credits");creditPagina(t,1);
  klik(t,"credits-sluiten");assert(t.elementen["credits-overlay"].hidden);
  klik(t,"menu-start");
  assert.equal(t.spel.dataset.fase,"puzzel");
  assert(t.elementen.startscherm.hidden);
  assert.equal(t.spel.dataset.level,"1");
  // Doorloop level 1 t/m 5 via de bestaande gamefuncties.
  vulVolledig(t);t.tijdVooruit(2250);
  for(let i=0;i<4;i++)vervolg(t,"klik");
  t.tijdVooruit(640);assert.equal(t.spel.dataset.level,"2");
  vulMet(t,oplossingen2[0]);t.tijdVooruit(2250);
  vervolg(t,"spatie");vervolg(t,"rechts");t.tijdVooruit(640);
  assert.equal(t.spel.dataset.level,"3");
  vulMet(t,oplossingen3[0]);t.tijdVooruit(6180);
  assert.equal(t.spel.dataset.fase,"transformatie-klaar");
  vervolg(t,"klik",true);
  vervolg(t,"spatie");vervolg(t,"rechts");vervolg(t,"klik");
  t.tijdVooruit(640);assert.equal(t.spel.dataset.level,"4");
  vulMet(t,nieuweOplossingen[4][0]);t.tijdVooruit(2250);
  vervolg(t,"spatie");vervolg(t,"rechts");vervolg(t,"klik");
  t.tijdVooruit(640);assert.equal(t.spel.dataset.level,"5");
  vulMet(t,nieuweOplossingen[5][0]);t.tijdVooruit(2250);
  vervolg(t,"spatie");vervolg(t,"rechts");vervolg(t,"klik");
  t.tijdVooruit(640);
  assert.equal(t.spel.dataset.fase,"eindscherm");
  assert(!t.elementen.eindscherm.hidden);assert(t.elementen.startscherm.hidden);
  assert.equal(t.aantalVoltooiingen,5);
  klik(t,"eind-credits");creditPagina(t,1);
  assert(!t.elementen.eindscherm.hidden);
  assert.equal(t.elementen.eindscherm.inert,true);
  klik(t,"menu-retry");assert.equal(t.aantalHerladen,0);
  for(let i=2;i<=6;i++){klik(t,"credits-volgende");creditPagina(t,i);}
  klik(t,"credits-sluiten");assert(t.elementen["credits-overlay"].hidden);
  assert.equal(t.focus,t.elementen["eind-credits"]);
  assert(!t.elementen.eindscherm.hidden);
  klik(t,"menu-retry");assert.equal(t.aantalHerladen,0);
  assert.equal(t.spel.dataset.fase,"startscherm");
  assert(t.elementen.eindscherm.hidden);
  klik(t,"menu-start");
  assert.equal(t.spel.dataset.fase,"puzzel");
  assert.equal(t.spel.dataset.level,"1");
  // Werkelijk opnieuw spelen in dezelfde pagina (dus geen herladen).
  for(const l of [1,2,3,4,5]){
    assert.equal(t.bezetteVakjes().size,0);
    for(const stuk of t.stukken) {
      assert.equal(stuk.plaats,null);
      assert.equal(stuk.element.offsetLeft,startposities[stuk.id][0]);
      assert.equal(stuk.element.offsetTop,startposities[stuk.id][1]);
    }
    if(l===1) vulVolledig(t);
    else vulMet(t,l===2?oplossingen2[0]:l===3?oplossingen3[0]:nieuweOplossingen[l][0]);
    t.tijdVooruit(l===3?6180:2250);
    if(l===3)vervolg(t,"klik",true);
    for(let i=0;i<({1:4,2:2,3:3,4:3,5:3}[l]);i++)vervolg(t,"klik");
    t.tijdVooruit(640);
  }
  assert.equal(t.spel.dataset.fase,"eindscherm");
  assert.equal(t.aantalVoltooiingen,10);
  assert.equal(t.aantalHerladen,0);
  console.log("OK —",breedte+"×"+hoogte,"START, zes creditspagina's, X, focus, alle vijf levels, eind-CREDITS, RETRY en lege nieuwe puzzel.");
}

// De echte script.js moet de audio-controller alleen bij fasewissels aanroepen.
{
  const log=[];
  const muziek={
    beginSpel(fn){log.push("start");fn();},
    puzzelOpgelost(n){log.push("opgelost-"+n);},
    credits(open){log.push(open?"credits-open":"credits-dicht");},
    uitleg(){log.push("uitleg");},
    transformatie(){log.push("transformatie");},
    whoosh(laatste){log.push(laatste?"whoosh-einde":"whoosh");},
    volgendLevel(){log.push("puzzel");},
    eindScherm(){log.push("einde");}
  };
  const t=omgeving(1280,720,{startMenu:true,muziek});
  klik(t,"menu-credits");klik(t,"credits-sluiten");klik(t,"menu-start");
  for(const l of [1,2,3,4,5]){
    if(l===1)vulVolledig(t);
    else if(l===2){
      // Geen muziekwissel bij een gedeeltelijk gevulde puzzel, wél exact
      // bij de laatste geldige plaatsing en vóór de resultaatanimatie.
      vulMet(t,oplossingen2[0].slice(0,3));
      assert(!log.includes("opgelost-2"));
      const {kolom,rij}=oplossingen2[0][3];
      t.sleepNaar(t.stukken[3],t.klikPositie(t.stukken[3],kolom,rij));
      assert.equal(log.at(-1),"opgelost-2");
      assert.equal(t.spel.dataset.fase,"overgang");
    }else vulMet(t,l===3?oplossingen3[0]:nieuweOplossingen[l][0]);
    t.tijdVooruit(l===3?6180:2250);
    if(l===3)vervolg(t,"klik",true);
    for(let i=0;i<({1:4,2:2,3:3,4:3,5:3}[l]);i++)vervolg(t,"klik");
    t.tijdVooruit(640);
  }
  klik(t,"eind-credits");klik(t,"credits-sluiten");klik(t,"menu-retry");
  assert.deepEqual(log,["credits-open","credits-dicht","start",
    "opgelost-1","uitleg","whoosh","puzzel","opgelost-2","uitleg","whoosh","puzzel","opgelost-3","transformatie","uitleg","whoosh","puzzel",
    "opgelost-4","uitleg","whoosh","puzzel","opgelost-5","uitleg","whoosh-einde","einde","credits-open","credits-dicht"]);
  console.log("OK — muziekhooks: vijf levels, uitleg eenmalig per level, transformatie, whoosh, eindscherm, credits en RETRY zonder nieuwe track.");
}


// Volledige integratie: echte script.js én echte music.js delen de klok.
// Native media is nog steeds een double, maar alle spelhooks en trackkeuzes
// worden werkelijk samen uitgevoerd, zonder nagebootste muziekhooks.
(async()=>{
  const {maakMuziekRegeling,MUZIEK_BESTAND:b}=require("../music.js");
  const bronnen=[],knopEvents={};
  let bron="";
  const audio={
    volume:1,muted:false,paused:true,loop:false,currentTime:0,currentSrc:"",
    get src(){return bron;},
    set src(n){assert(this.paused);assert.equal(this.volume,0);bron=n;bronnen.push(n);this.currentTime=0;},
    load(){this.currentSrc=bron;this.paused=true;},
    play(){this.currentSrc=bron;this.paused=false;return Promise.resolve();},
    pause(){this.paused=true;}
  };
  const t=omgeving(1280,720,{startMenu:true,maakMuziek:klok=>maakMuziekRegeling({
    audio,klok,knop:{setAttribute(){},addEventListener(n,fn){knopEvents[n]=fn;}},icoon:{}
  })});
  const m=t.venster.spelMuziek, wacht=t.tijdVooruitAsync;
  m.activeer();await wacht(1500);
  assert.equal(audio.currentSrc,b.menu);assert.equal(audio.volume,.35);
  klik(t,"menu-start");await wacht(1500);
  assert.equal(t.spel.dataset.fase,"puzzel");
  for(const l of [1,2,3,4,5]){
    assert.equal(t.spel.dataset.level,String(l));
    assert.equal(audio.currentSrc,l<=3?b.puzzel:b.vervolg);
    assert.equal(audio.volume,.45);
    if(l===1)vulVolledig(t);
    else if(l===2){
      knopEvents.click();assert(audio.muted);
      vulMet(t,oplossingen2[0].slice(0,3));
      await wacht(1000);
      assert.equal(audio.currentSrc,b.puzzel);
      assert.equal(m.status().bronWissels,1);
      const {kolom,rij}=oplossingen2[0][3];
      t.sleepNaar(t.stukken[3],t.klikPositie(t.stukken[3],kolom,rij));
      // Synchronisch: nog vóór een klok-tick of het resultaatbeeld.
      assert.equal(t.spel.dataset.fase,"overgang");
      assert.equal(audio.currentSrc,b.puzzel,"022 moet blijven spelen na oplossen level 2");
      assert.equal(m.status().bronWissels,1);
      assert(audio.muted);
    }else if(l===3){
      vulMet(t,oplossingen3[0]);
      // Pas de laatste geldige plaatsing van level 3 wisselt naar 029.
      assert.equal(t.spel.dataset.fase,"overgang");
      assert.equal(audio.currentSrc,b.vervolg);
      assert.equal(m.status().bronWissels,2);
    }else vulMet(t,nieuweOplossingen[l][0]);
    await wacht(l===3?6180:2250);
    assert.equal(audio.currentSrc,l<=2?b.puzzel:b.vervolg);
    if(l===3){
      assert.equal(t.spel.dataset.fase,"transformatie-klaar");
      assert.equal(audio.volume,.12);
      vervolg(t,"klik",true);await wacht(700);
    }
    assert.equal(audio.volume,.45);
    if(l===2){
      knopEvents.click();assert(!audio.muted);
      assert.equal(audio.currentSrc,b.puzzel);
    }
    for(let i=0;i<({1:4,2:2,3:3,4:3,5:3}[l]);i++){
      vervolg(t,["klik","spatie","rechts"][i%3]);
      if(t.spel.dataset.fase==="uitleg"){
        assert.equal(audio.volume,.45);
        assert.equal(audio.currentSrc,l<=2?b.puzzel:b.vervolg);
      }
    }
    await wacht(640+(l===5?900:700));
  }
  assert.equal(t.spel.dataset.fase,"eindscherm");
  assert.equal(audio.currentSrc,b.menu);assert.equal(audio.volume,.35);
  assert.deepEqual(bronnen,[b.menu,b.puzzel,b.vervolg,b.menu]);
  assert.equal(m.status().bronWissels,3);
  assert(audio.loop);
  console.log("OK — muziekintegratie met echte script.js + music.js: vijf levels, 029 synchroon na level 3, transformatie, uitleg, mute en eindscherm.");
})().catch(err=>{console.error(err);process.exitCode=1;});
