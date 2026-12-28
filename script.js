// VAN EI TOT KIP — level 1 t/m 5: één doorlopende game.

// 1. Het spelvlak schalen naar het scherm.

const ONTWERP_BREEDTE = 2000;
const ONTWERP_HOOGTE = 1125;
const spel = document.querySelector("#spel");

// De uitlegknop wordt bij scène-wissels tijdelijk uitgeschakeld/verborgen.
// Daardoor kan de browser zijn focus verliezen. Een vast focuspunt op het
// spel voorkomt dat de volgende toetsaanslag aan de browserbediening toekomt.
function focusSpel() {
  spel.focus({ preventScroll: true });
}

function schaalSpel() {
  const schaalBreedte = window.innerWidth / ONTWERP_BREEDTE;
  const schaalHoogte = window.innerHeight / ONTWERP_HOOGTE;
  const schaal = Math.min(schaalBreedte, schaalHoogte, 1);
  spel.style.setProperty("--schaal", schaal);
}

// Zet de muis- of aanraakpositie om naar de oorspronkelijke 2000 × 1125 px.
// Hierdoor blijven de sleepbewegingen kloppen, ook als het spel verkleind is.
function naarSpelPunt(clientX, clientY) {
  const rechthoek = spel.getBoundingClientRect();
  return {
    x: (clientX - rechthoek.left) * ONTWERP_BREEDTE / rechthoek.width,
    y: (clientY - rechthoek.top) * ONTWERP_HOOGTE / rechthoek.height
  };
}

function wijsPositieToe(element, x, y) {
  element.style.left = x + "px";
  element.style.top = y + "px";
}

// 2. Het logische raster en de vier puzzelvormen.

// Het beeld blijft de originele PNG. De getallen hieronder beschrijven
// alleen de negen bruikbare vakjes in rijen en kolommen, vanaf nul.
let bord = new Set([
  "0,0", "1,0",
  "0,1", "1,1", "2,1",
  "0,2", "1,2", "2,2",
                "2,3"
]);

let raster = document.querySelector("#raster");

// Binnenranden van de vakjes, gemeten in de raster-PNG.
let kolomX = [7, 130, 254];
let rijY = [7, 126, 250, 373];
let rijHoogte = [112, 116, 116, 116];
let vakBreedte = 116;
let vakStap = 123.5;

// De vorm is een lijst van relatieve coördinaten (kolom, rij).
// Bijvoorbeeld: het deksel vult vier vakjes in een blok van 2 bij 2.
let vormen = {
  "deksel": [[0, 0], [1, 0], [0, 1], [1, 1]],
  "glas-water": [[0, 0], [0, 1]],
  "keukenhanddoek": [[0, 0], [1, 0]],
  "kroonkurk": [[0, 0]]
};

function maakStukken(vormen) {
  return Object.entries(vormen).map(([id, vorm]) => {
  const element = document.getElementById(id);
  return {
    id,
    element,
    vorm,
    breedte: element.offsetWidth,
    hoogte: element.offsetHeight,
    begin: { x: element.offsetLeft, y: element.offsetTop },
    kolommen: Math.max(...vorm.map(vak => vak[0])) + 1,
    rijen: Math.max(...vorm.map(vak => vak[1])) + 1,
    plaats: null // Nog niet in het raster.
  };
  });
}

let stukken = maakStukken(vormen);
let level = 1;
spel.dataset.level = "1";

function vakSleutel(kolom, rij) {
  return kolom + "," + rij;
}

// Voor de kandidaatpositie mogen we ook indices buiten het raster berekenen.
// De visuele feedback gebruikt echter uitsluitend bestaande vakjes.
function asPositie(waarden, index) {
  if (index < 0) return waarden[0] + index * vakStap;
  if (index >= waarden.length) {
    return waarden[waarden.length - 1] + (index - waarden.length + 1) * vakStap;
  }
  return waarden[index];
}

function vakRechthoek(kolom, rij) {
  return {
    x: raster.offsetLeft + asPositie(kolomX, kolom),
    y: raster.offsetTop + asPositie(rijY, rij),
    breedte: vakBreedte,
    hoogte: rijHoogte[rij] ?? 116
  };
}

function vakjesVan(stuk, kolom, rij) {
  return stuk.vorm.map(([dx, dy]) => ({ kolom: kolom + dx, rij: rij + dy }));
}

// Bepaal de positie waarbij de originele PNG centraal in zijn vakjes staat.
// Omdat geen enkel stuk wordt gedraaid, blijven de afmetingen gelijk.
function klikPositie(stuk, kolom, rij) {
  const eerste = vakRechthoek(kolom, rij);
  const laatste = vakRechthoek(kolom + stuk.kolommen - 1, rij + stuk.rijen - 1);
  return {
    x: (eerste.x + laatste.x + laatste.breedte - stuk.breedte) / 2,
    y: (eerste.y + laatste.y + laatste.hoogte - stuk.hoogte) / 2
  };
}

// Zoek per sleepbeweging het dichtstbijzijnde logische vakje.
function dichtstbijzijndePlaats(stuk, positie) {
  const basis = klikPositie(stuk, 0, 0);
  return {
    kolom: Math.round((positie.x - basis.x) / vakStap),
    rij: Math.round((positie.y - basis.y) / vakStap)
  };
}

// Sla de bezette rastervakjes op. Het gesleepte stuk telt niet mee,
// zodat het zijn eigen oude vakjes opnieuw kan gebruiken.
function bezetteVakjes(behalveStuk = null) {
  const bezet = new Set();
  for (const stuk of stukken) {
    if (stuk === behalveStuk || stuk.plaats === null) continue;
    for (const vak of vakjesVan(stuk, stuk.plaats.kolom, stuk.plaats.rij)) {
      bezet.add(vakSleutel(vak.kolom, vak.rij));
    }
  }
  return bezet;
}

// Controleer de hele vorm, geen rechthoek met transparante marges.
function geldigePlaats(stuk, kolom, rij) {
  const bezet = bezetteVakjes(stuk);
  return vakjesVan(stuk, kolom, rij).every(vak => {
    const sleutel = vakSleutel(vak.kolom, vak.rij);
    return bord.has(sleutel) && !bezet.has(sleutel);
  });
}

// De kandidaatvorm kan volledig binnen het raster liggen, bezet zijn,
// of één of meer vakjes buiten de werkelijke onregelmatige vorm hebben.
// Gebruik de logische cellen, niet de rechthoek rond de raster-PNG.
function beoordeel(stuk, positie) {
  const plaats = dichtstbijzijndePlaats(stuk, positie);
  const vakjes = vakjesVan(stuk, plaats.kolom, plaats.rij);
  const binnen = vakjes.every(vak => bord.has(vakSleutel(vak.kolom, vak.rij)));
  const geldig = binnen && geldigePlaats(stuk, plaats.kolom, plaats.rij);
  return {
    soort: !binnen ? "buiten" : geldig ? "geldig" : "bezet",
    plaats,
    vakjes,
    geldig
  };
}

// 3. De tijdelijke groene of rode aanduidingen.

const rasterFeedback = document.querySelector("#raster-feedback");
const spelStatus = document.querySelector("#spel-status");
let feedbackTimer = null;

function wisFeedback() {
  clearTimeout(feedbackTimer);
  feedbackTimer = null;
  rasterFeedback.replaceChildren();
}

function kleurVakjes(vakjes, geldig) {
  rasterFeedback.replaceChildren();

  for (const vak of vakjes) {
    // Dezelfde onregelmatige vorm wordt gebruikt voor controle EN weergave.
    // Een ontbrekend vakje wordt nooit getekend, ook niet bij een rode indicatie.
    if (!bord.has(vakSleutel(vak.kolom, vak.rij))) continue;
    const rechthoek = vakRechthoek(vak.kolom, vak.rij);
    const element = document.createElement("div");
    element.className = "feedback-vak" + (geldig ? " geldig" : "");
    wijsPositieToe(element, rechthoek.x, rechthoek.y);
    element.style.width = rechthoek.breedte + "px";
    element.style.height = rechthoek.hoogte + "px";
    rasterFeedback.append(element);
  }
}

function toonFeedback(beoordeling) {
  // Buiten het raster kleuren alleen de bestaande vakjes die deels
  // geraakt worden rood. Bij een volledig afwezig vakje verschijnt niets.
  // Een bezette kandidaat is rood; een volledig vrije kandidaat is groen.
  kleurVakjes(beoordeling.vakjes, beoordeling.geldig);
}

// 4. De Pointer Events voor muis, pen en touchscreen.

let sleep = null;
function pakVast(event, stuk) {
  // Slechts één voorwerp tegelijk; negeer de rechtermuisknop.
  if (spel.dataset.fase !== "puzzel" || opgelost || sleep !== null || event.button !== 0 || !event.isPrimary) return;
  event.preventDefault();
  focusSpel();

  // Lees de WERKELIJKE positie, ook midden in de zweef- of demoanimatie.
  const beeld = stuk.element.getBoundingClientRect();
  const zichtbaar = naarSpelPunt(beeld.left, beeld.top);
  const punt = naarSpelPunt(event.clientX, event.clientY);

  wisFeedback();

  sleep = {
    stuk,
    pointerId: event.pointerId,
    verschilX: punt.x - zichtbaar.x,
    verschilY: punt.y - zichtbaar.y
  };

  stuk.element.classList.add("wordt-gesleept");
  wijsPositieToe(stuk.element, zichtbaar.x, zichtbaar.y);

  // Pointer capture zorgt dat slepen blijft werken buiten het voorwerp.
  stuk.element.setPointerCapture(event.pointerId);
  toonFeedback(beoordeel(stuk, zichtbaar));
}

function beweeg(event) {
  if (sleep === null || event.pointerId !== sleep.pointerId) return null;
  const punt = naarSpelPunt(event.clientX, event.clientY);
  const positie = {
    x: punt.x - sleep.verschilX,
    y: punt.y - sleep.verschilY
  };
  wijsPositieToe(sleep.stuk.element, positie.x, positie.y);
  const beoordeling = beoordeel(sleep.stuk, positie);
  toonFeedback(beoordeling);
  return beoordeling;
}

function herstelPositie(stuk) {
  const positie = stuk.plaats === null
    ? stuk.begin
    : klikPositie(stuk, stuk.plaats.kolom, stuk.plaats.rij);

  wijsPositieToe(stuk.element, positie.x, positie.y);
  stuk.element.classList.toggle("geplaatst", stuk.plaats !== null);
}

function stopSlepen(beoordeling = null) {
  if (sleep === null) return;
  const { stuk, pointerId } = sleep;

  // Alleen een echte loslating verandert de bezetting: een vrije positie
  // klikt vast, een buitenliggend stuk wordt vrijgegeven en een bezette
  // positie (of geannuleerde sleepbeweging) behoudt de vorige plaats.
  if (beoordeling?.soort === "buiten") {
    stuk.plaats = null;
  } else if (beoordeling?.soort === "geldig") {
    stuk.plaats = beoordeling.plaats;
  }

  sleep = null;
  stuk.element.classList.remove("wordt-gesleept");
  herstelPositie(stuk);
  wisFeedback();

  if (stuk.element.hasPointerCapture(pointerId)) {
    stuk.element.releasePointerCapture(pointerId);
  }

  controleerVoltooiing();
}

function laatLos(event) {
  if (sleep === null || event.pointerId !== sleep.pointerId) return;
  const beoordeling = beweeg(event);
  stopSlepen(beoordeling);
}

function annuleer(event) {
  if (sleep === null || event.pointerId !== sleep.pointerId) return;
  stopSlepen();
}

const verbondenStukken = new WeakMap();
function verbindStukken() {
for (const stuk of stukken) {
  const alVerbonden = verbondenStukken.has(stuk.element);
  verbondenStukken.set(stuk.element, stuk);
  if (alVerbonden) continue;
  stuk.element.addEventListener("pointerdown", event => pakVast(event, verbondenStukken.get(stuk.element)));
  stuk.element.addEventListener("pointermove", beweeg);
  stuk.element.addEventListener("pointerup", laatLos);
  stuk.element.addEventListener("pointercancel", annuleer);
  stuk.element.addEventListener("lostpointercapture", annuleer);
}
}
verbindStukken();

// 5. Bepaal wanneer ALLE vakjes gevuld zijn, niet een vaste oplossing.

let opgelost = false;
spel.dataset.opgelost = "false";

function controleerVoltooiing() {
  const bezet = bezetteVakjes();
  const klaar = stukken.every(stuk => stuk.plaats !== null)
    && bezet.size === bord.size
    && [...bord].every(vak => bezet.has(vak));

  // Alleen bij een nieuwe volledige puzzel geven we één keer succesfeedback.
  if (klaar && !opgelost) {
    const alleVakjes = [...bord].map(sleutel => {
      const [kolom, rij] = sleutel.split(",").map(Number);
      return { kolom, rij };
    });
    kleurVakjes(alleVakjes, true);
    feedbackTimer = setTimeout(wisFeedback, 850);
    spelStatus.textContent = "Puzzel volledig ingevuld.";
  } else if (!klaar) {
    spelStatus.textContent = "";
  }

  const nieuwOpgelost = klaar && !opgelost;
  opgelost = klaar;
  spel.dataset.opgelost = String(klaar);

  // Eén signaal, onafhankelijk van welke geldige combinatie de speler koos.
  if (nieuwOpgelost) spel.dispatchEvent(new CustomEvent("puzzel-opgelost"));
  return klaar;
}

// 6. De automatische onthulling van de opgeloste situatie.

let resultaat = document.querySelector("#resultaat");
let achtergrond = document.querySelector("#achtergrond");
spel.dataset.fase = "puzzel";

// De CSS-duur van vervagen en verschijnen komt overeen met deze tijden.
const WACHT_GROEN_MS = 450;
const VERDWIJN_MS = 300;
const VERSCHIJN_MS = 500;

function onthulResultaat() {
  // Vermijd herhaalde overgangen, ook als het event nogmaals verstuurd wordt.
  if (spel.dataset.fase !== "puzzel") return;

  spel.dataset.fase = "overgang";
  spel.classList.add("puzzel-vergrendeld");
  // Muziek wisselt alleen op de echte voltooiing van level 3.
  window.spelMuziek?.puzzelOpgelost(level);

  const minderBeweging = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tijdGroen = minderBeweging ? 150 : WACHT_GROEN_MS;
  const tijdVerdwijnen = minderBeweging ? 0 : VERDWIJN_MS;
  const tijdVerschijnen = minderBeweging ? 0 : VERSCHIJN_MS;

  function beginOvergang() {
    // De laatste geldige plaatsing is nog even groen zichtbaar.
    setTimeout(() => {
      wisFeedback();
      spel.classList.add("puzzel-verdwijnt");

      setTimeout(() => {
        // De puzzel verdwijnt uit de bediening en uit de schermlezer.
        raster.setAttribute("aria-hidden", "true");
        achtergrond.setAttribute("aria-hidden", "true");
        for (const stuk of stukken) stuk.element.setAttribute("aria-hidden", "true");

        resultaat.setAttribute("aria-hidden", "false");
        spel.classList.add("toon-resultaat");

        setTimeout(() => {
          spel.dataset.fase = "resultaat";
          spelStatus.textContent = ["", "Puzzel volledig ingevuld. De pan is nu afgedekt.", "Puzzel volledig ingevuld. De wasmachine draait.", "Puzzel volledig ingevuld. Het waterlek wordt aangepakt.", "Puzzel volledig ingevuld. Het huurcontract is klaar.", "Puzzel volledig ingevuld. Het budget is klaar."][level];
          // Dit signaal start het gesprek nadat het resultaat volledig zichtbaar is.
          spel.dispatchEvent(new CustomEvent("resultaat-zichtbaar"));
        }, tijdVerschijnen);
      }, tijdVerdwijnen);
    }, tijdGroen);
  }

  function resultaatNietGeladen() {
    // Laat bij een ontbrekend bestand de opgeloste puzzel zichtbaar staan.
    spel.dataset.fase = "resultaat-niet-geladen";
    spelStatus.textContent = "De resultaatillustratie kon niet worden geladen.";
    console.error("Controleer of het originele resultaatbestand aanwezig is.");
  }

  // Het resultaat staat al in de HTML en laadt vooraf. Wacht indien nodig
  // tot het beeld beschikbaar is, zodat er geen leeg scherm verschijnt.
  if (resultaat.complete) {
    if (resultaat.naturalWidth > 0) beginOvergang();
    else resultaatNietGeladen();
  } else {
    resultaat.addEventListener("load", beginOvergang, { once: true });
    resultaat.addEventListener("error", resultaatNietGeladen, { once: true });
  }
}

spel.addEventListener("puzzel-opgelost", onthulResultaat);

// 7. Het gesprek met het ei. De tekst staat al in de originele PNG's.

const uitleg = document.querySelector("#uitleg");
const uitlegWolkje = document.querySelector("#uitleg-wolkje");
const uitlegVolgende = document.querySelector("#uitleg-volgende");
let uitlegSchermen = [
  document.querySelector("#uitleg-01"),
  document.querySelector("#uitleg-02"),
  document.querySelector("#uitleg-03"),
  document.querySelector("#uitleg-04")
];
const eindscherm = document.querySelector("#eindscherm");
const transformatie = document.querySelector("#transformatie");
const transVoor = document.querySelector("#transformatie-voor");
const transLijnen = document.querySelector("#transformatie-lijnen");
const transEi = document.querySelector("#transformatie-ei");
const transNa = document.querySelector("#transformatie-na");
const transKuiken = document.querySelector("#transformatie-kuiken");
const transVolgende = document.querySelector("#transformatie-volgende");

// Hoe lang de opgeloste pan eerst zichtbaar blijft voordat het ei verschijnt.
const WACHT_OP_EI_MS = 1000;
const WHOOSH_MS = 320;

let uitlegIndex = -1;
let uitlegBezig = false;
let uitlegVerzoek = 0;
let gesprekGepland = false;

function toonUitleg(index) {
  if (uitlegBezig || index < 0 || index >= uitlegSchermen.length) return;
  uitlegBezig = true;
  const verzoek = ++uitlegVerzoek;
  focusSpel();
  uitlegVolgende.disabled = true;

  const volgende = uitlegSchermen[index];

  function wisselScherm() {
    if (!uitlegBezig || verzoek !== uitlegVerzoek) return;
    // De nieuwe PNG wordt pas zichtbaar wanneer deze geladen is.
    // Zo ontstaat er nooit een leeg scherm tussen twee uitlegpagina's.
    for (let i = 0; i < uitlegSchermen.length; i++) {
      uitlegSchermen[i].hidden = i !== index;
    }

    uitlegIndex = index;
    uitleg.hidden = false;
    if (level === 3) transformatie.hidden = true;
    resultaat.setAttribute("aria-hidden", "true");
    if (spel.dataset.fase !== "uitleg") window.spelMuziek?.uitleg();
    spel.dataset.fase = "uitleg";
    spel.dataset.uitlegPagina = String(index + 1);
    uitlegVolgende.setAttribute("aria-label", index === uitlegSchermen.length - 1
      ? (level === 5 ? "Naar het eindscherm" : "Naar level " + (level + 1))
      : "Volgend uitlegscherm");
    spelStatus.textContent = "Uitleg " + (index + 1) + " van " + uitlegSchermen.length + ".";
    uitlegBezig = false;
    uitlegVolgende.disabled = false;
    focusVerder();
  }

  function uitlegNietGeladen() {
    if (!uitlegBezig || verzoek !== uitlegVerzoek) return;
    // Laat bij een ontbrekend bestand de vorige scène zichtbaar staan.
    uitlegBezig = false;
    uitlegVolgende.disabled = uitlegIndex < 0;
    if (spel.dataset.fase === "transformatie-klaar") transVolgende.disabled = false;
    spelStatus.textContent = "Het volgende uitlegscherm kon niet worden geladen.";
    console.error("Controleer of de originele uitleg-PNG's aanwezig zijn.");
    focusVerder();
  }

  if (volgende.complete) {
    if (volgende.naturalWidth > 0) wisselScherm();
    else uitlegNietGeladen();
  } else {
    volgende.addEventListener("load", wisselScherm, { once: true });
    volgende.addEventListener("error", uitlegNietGeladen, { once: true });
  }
}

function startGesprek() {
  if (gesprekGepland || spel.dataset.fase !== "resultaat") return;
  gesprekGepland = true;
  // Alleen het EERSTE uitlegscherm verschijnt automatisch.
  setTimeout(() => {
    if (spel.dataset.fase === "resultaat") {
      if (level === 3) startTransformatie();
      else toonUitleg(0);
    }
  }, WACHT_OP_EI_MS);
}

spel.addEventListener("resultaat-zichtbaar", startGesprek);

// 8. Elke nieuwe scène gebruikt zijn eigen gemeten raster en vier PNG's.
// Level 1 blijft ongewijzigd; dezelfde engine werkt voor level 2 t/m 5.
const volgendeLevels = {
  1: {
    titel: "Brandende pan", bord: [...bord], kolomX, rijY, rijHoogte,
    vakBreedte, vakStap, vormen, paginas: 4
  },
  2: {
    titel: "De wasmachine",
    bord: [
               "1,0", "2,0",
      "0,1", "1,1", "2,1", "3,1", "4,1",
      "0,2", "1,2", "2,2",
                    "2,3",
                    "2,4"
    ],
    kolomX: [7, 130, 253, 377, 500],
    rijY: [7, 131, 254, 378, 501],
    rijHoogte: [116, 116, 116, 116, 116],
    vakBreedte: 116,
    vormen: {
      "chauffage": [[0,0], [1,0], [0,1], [1,1], [0,2], [1,2]],
      "strijkijzer": [[0,0], [0,1]],
      "wasmiddel": [[0,0], [0,1]],
      "waslabel": [[0,0], [1,0]]
    },
    paginas: 2
  },
  3: {
    titel: "Waterlek",
    // 03_raster.png: vijf kolommen, vier rijen, 12 vakjes.
    bord: [
               "1,0", "2,0", "3,0",
      "0,1", "1,1", "2,1", "3,1", "4,1",
                    "2,2", "3,2", "4,2",
                    "2,3"
    ],
    // De binnenranden verschillen maximaal één pixel per rij/kolom.
    // 115 px blijft overal veilig binnen de witte rand.
    kolomX: [7, 130, 253, 377, 500],
    rijY: [7, 130, 254, 377],
    rijHoogte: [116, 116, 115, 116],
    vakBreedte: 115,
    vormen: {
      "moersleutel": [[0,0], [1,0], [2,0]],
      "emmer": [[0,0], [1,0], [0,1], [1,1]],
      "dweil": [[0,0], [0,1], [0,2]],
      "plakband": [[0,0], [1,0]]
    },
    paginas: 3
  },
  4: {
    titel: "Huurcontract",
    bord: ["4,0", "1,1", "2,1", "3,1", "4,1", "1,2", "2,2", "3,2", "4,2", "1,3", "2,3", "3,3", "4,3", "0,4", "1,4", "2,4", "3,4", "4,4", "0,5", "1,5"],
    kolomX: [8, 131, 254, 378, 501],
    rijY: [8, 131, 254, 378, 501, 623],
    rijHoogte: [113, 113, 113, 113, 113, 113],
    vakBreedte: 113,
    vakStap: 123.5,
    vormen: {
      "huurcontract": [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
      "balpen": [[0, 0], [0, 1], [0, 2]],
      "sleutel": [[1, 0], [0, 1], [1, 1], [0, 2], [1, 2]],
      "bankkaart-4": [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]]
    },
    paginas: 3
  },
  5: {
    titel: "Budget",
    bord: ["2,0", "3,0", "0,1", "1,1", "2,1", "3,1", "0,2", "1,2", "2,2", "1,3", "1,4", "1,5", "2,3", "2,4", "2,5"],
    kolomX: [8, 132, 256, 378],
    rijY: [8, 132, 256, 378, 500, 624],
    rijHoogte: [112, 112, 112, 112, 112, 112],
    vakBreedte: 112,
    vakStap: 123.077,
    vormen: {
      "budgetplanner": [[0, 0], [1, 0], [0, 1], [1, 1]],
      "bankkaart-5": [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]],
      "winkelmand": [[0, 0], [1, 0], [0, 1], [1, 1]],
      "spaarpot": [[0, 0]]
    },
    paginas: 3
  }
};

function activeerLevel(nummer) {
  const configuratie = volgendeLevels[nummer];
  // Maak de oude puzzel echt leeg vóór het verbergen. Zo zijn ook bij
  // RETRY de oorspronkelijke posities en afmetingen opnieuw beschikbaar.
  for (const stuk of stukken) {
    stuk.plaats = null;
    herstelPositie(stuk);
  }
  for (const element of [achtergrond, raster, resultaat, ...stukken.map(stuk => stuk.element)]) {
    element.hidden = true;
  }
  for (const element of uitlegSchermen) element.hidden = true;
  uitleg.hidden = true;
  transformatie.hidden = true;
  spel.classList.remove("puzzel-vergrendeld");
  spel.classList.remove("puzzel-verdwijnt");
  spel.classList.remove("toon-resultaat");

  level = nummer;
  spel.dataset.level = String(level);
  spel.setAttribute("aria-label", "Van Ei tot Kip — Level " + level + ": " + configuratie.titel);
  const achtervoegsel = level === 1 ? "" : "-" + level;
  achtergrond = document.querySelector("#achtergrond" + achtervoegsel);
  raster = document.querySelector("#raster" + achtervoegsel);
  resultaat = document.querySelector("#resultaat" + achtervoegsel);
  bord = new Set(configuratie.bord);
  kolomX = configuratie.kolomX;
  rijY = configuratie.rijY;
  rijHoogte = configuratie.rijHoogte;
  vakBreedte = configuratie.vakBreedte;
  vakStap = configuratie.vakStap ?? 123.5;
  vormen = configuratie.vormen;
  for (const element of [achtergrond, raster, resultaat, ...Object.keys(vormen).map(id => document.getElementById(id))]) {
    element.hidden = false;
    element.setAttribute("aria-hidden", element === resultaat ? "true" : "false");
  }
  stukken = maakStukken(vormen);
  verbindStukken();
  opgelost = false;
  spel.dataset.opgelost = "false";
  spel.dataset.uitlegPagina = "";
  wisFeedback();

  uitlegSchermen = Array.from({length: configuratie.paginas}, (_, i) =>
    document.querySelector("#uitleg-" + (level === 1 ? "" : level + "-") + "0" + (i + 1)));
  uitleg.setAttribute("aria-label", level >= 3 ? "Gesprek met het kuiken" : "Gesprek met het ei");
  uitlegIndex = -1;
  uitlegBezig = false;
  uitlegVerzoek++;
  gesprekGepland = false;
}

// 9. Transformatie: originele beelden, geen extra illustraties.
// Eerst de volledige resultaat-PNG; dan rustig ei, wiebel/puls en draaiende
// lijnen, daarna korte pop van het kuiken. Pas na de pop verschijnt het pijltje.
const EI_RUST_MS = 350;
const EI_ANIMATIE_MS = 3100;
const KUIKEN_POP_MS = 480;

function startTransformatie() {
  if (level !== 3 || spel.dataset.fase !== "resultaat") return;
  const beelden = [transVoor, transEi, transLijnen, transNa, transKuiken];
  let klaar = 0;
  let fout = false;
  function geladen() {
    if (fout || ++klaar !== beelden.length) return;
    if (spel.dataset.fase !== "resultaat") return;
    spel.dataset.fase = "transformatie";
    window.spelMuziek?.transformatie();
    transformatie.hidden = false;
    resultaat.setAttribute("aria-hidden", "true");
    transVoor.hidden = false;
    transEi.hidden = false;
    transLijnen.hidden = true;
    transKuiken.hidden = true;
    transNa.hidden = true;
    transVolgende.hidden = true;
    transVolgende.disabled = true;
    spelStatus.textContent = "Het ei komt uit.";
    focusSpel();
    const minder = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function toonKuiken() {
      transEi.hidden = true;
      transLijnen.hidden = true;
      transformatie.classList.remove("ei-beweegt");
      transKuiken.hidden = false;
      transformatie.classList.add("kuiken-pop");
      setTimeout(() => {
        transformatie.classList.remove("kuiken-pop");
        transVoor.hidden = true;
        transNa.hidden = false;
        transVolgende.hidden = false;
        transVolgende.disabled = false;
        spel.dataset.fase = "transformatie-klaar";
        spelStatus.textContent = "Piep! Het kuiken is klaar. Ga zelf verder naar de uitleg.";
        focusVerder();
      }, minder ? 0 : KUIKEN_POP_MS);
    }

    setTimeout(() => {
      if (!minder) {
        transLijnen.hidden = false;
        transformatie.classList.add("ei-beweegt");
      }
      setTimeout(toonKuiken, minder ? 0 : EI_ANIMATIE_MS);
    }, minder ? 0 : EI_RUST_MS);
  }
  function nietGeladen() {
    fout = true;
    spelStatus.textContent = "Een transformatiebeeld kon niet worden geladen.";
    console.error("Controleer de vijf originele transformatie-PNG's.");
  }
  for (const beeld of beelden) {
    if (beeld.complete) {
      if (beeld.naturalWidth > 0) geladen();
      else nietGeladen();
    } else {
      beeld.addEventListener("load", geladen, {once: true});
      beeld.addEventListener("error", nietGeladen, {once: true});
    }
  }
}

// Dezelfde zwarte whoosh naar de volgende scène.
function gaNaarVolgendLevel() {
  if (spel.dataset.fase !== "uitleg") return;
  spel.dataset.fase = "whoosh";
  focusSpel();
  uitlegVolgende.disabled = true;

  const minderBeweging = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tijd = minderBeweging ? 0 : WHOOSH_MS;
  const volgendLevel = level + 1;
  const speelbaar = volgendLevel <= 5;
  window.spelMuziek?.whoosh(!speelbaar, minderBeweging);
  spel.classList.add("whoosh-bedekken");

  setTimeout(() => {
    uitleg.hidden = true;
    if (speelbaar) {
      activeerLevel(volgendLevel);
    } else {
      eindscherm.hidden = false;
    }
    spel.classList.remove("whoosh-bedekken");
    spel.classList.add("whoosh-openen");

    setTimeout(() => {
      spel.classList.remove("whoosh-openen");
      spel.dataset.fase = speelbaar ? "puzzel" : "eindscherm";
      if (speelbaar) window.spelMuziek?.volgendLevel();
      else window.spelMuziek?.eindScherm();
      spelStatus.textContent = speelbaar ? "Level " + level + ": " + volgendeLevels[level].titel + "." : "Alle vijf levels voltooid. Eindscherm.";
      if (speelbaar) focusSpel();
      else spel.setAttribute("aria-label", "Van Ei tot Kip — Eindscherm");
      spel.dispatchEvent(new CustomEvent(speelbaar ? "level-" + volgendLevel + "-bereikt" : "eindscherm-bereikt"));
    }, tijd);
  }, tijd);
}

// 10. Eén gedeeld vervolgpad voor muis en toetsenbord in alle scènes.
function gaVerder() {
  if (uitlegBezig) return;
  if (spel.dataset.fase === "transformatie-klaar") {
    // De transformatie blijft zichtbaar als de eerste uitleg nog laadt.
    transVolgende.disabled = true;
    focusSpel();
    toonUitleg(0);
    // toonUitleg toont de uitleg pas wanneer de PNG beschikbaar is.
    // De transformatie wordt pas verborgen wanneer de uitleg verschijnt.
    return;
  }
  if (spel.dataset.fase !== "uitleg") return;
  if (uitlegIndex < uitlegSchermen.length - 1) toonUitleg(uitlegIndex + 1);
  else gaNaarVolgendLevel();
}

uitlegVolgende.addEventListener("click", gaVerder);
transVolgende.addEventListener("click", gaVerder);
uitlegWolkje.addEventListener("click", () => { if (level === 1) gaVerder(); });

function isVerderToets(event) {
  return event.key === " " || event.key === "Spacebar" || event.key === "Space" ||
    event.code === "Space" || event.key === "ArrowRight" ||
    event.key === "Right" || event.code === "ArrowRight";
}
function magVerder() {
  return spel.dataset.fase === "uitleg" || spel.dataset.fase === "transformatie-klaar";
}

// Focus op de echte zichtbare vervolgknop, niet een verborgen element.
// Dit werkt ook voor Safari wanneer de vorige knop net is uitgeschakeld.
function focusVerder() {
  const doel = spel.dataset.fase === "transformatie-klaar" ? transVolgende : uitlegVolgende;
  if (magVerder() && !doel.disabled && !doel.hidden) {
    doel.focus({ preventScroll: true });
    if (document.activeElement && document.activeElement !== doel) focusSpel();
  } else focusSpel();
  werkToetsDiagnoseBij();
}

// Debug alleen op verzoek (#toetsdebug). Geen netwerkverkeer, opslag of
// registratie van andere toetsen. Normaal blijft de vormgeving onveranderd.
const toetsDebug = document.querySelector("#toetsdebug");
const diagnoseAan = window.location?.hash === "#toetsdebug" ||
  /(?:^|[?&])toetsdebug=1(?:&|$)/.test(window.location?.search || "");
let ontvangenToetsen = 0;
let laatsteToets = "Nog geen spatie/rechterpijl ontvangen.";
function werkToetsDiagnoseBij() {
  if (!diagnoseAan || !toetsDebug) return;
  toetsDebug.textContent = "Level " + spel.dataset.level +
    " | fase: " + spel.dataset.fase +
    " | pagina: " + (spel.dataset.uitlegPagina || "–") +
    "\nDocumentfocus: " + (document.hasFocus() ? "ja" : "nee") +
    " | actief: " + (document.activeElement?.id || document.activeElement?.tagName || "–") +
    " | keydowns: " + ontvangenToetsen +
    "\n" + laatsteToets;
}

// Een echte NIEUWE keydown heeft repeat === false. Herhaling bij een
// ingedrukte toets heeft repeat === true. Houd daarom geen blijvende Set
// meer bij: een gemiste keyup kan anders alle volgende toetsaanslagen blokkeren.
window.addEventListener("keydown", event => {
  if (!isVerderToets(event) || event.ctrlKey || event.altKey || event.metaKey) return;
  ontvangenToetsen++;
  laatsteToets = "keydown " + (event.code || event.key) + " | repeat: " + !!event.repeat +
    " | fase bij ontvangst: " + spel.dataset.fase;
  if (!magVerder()) {
    werkToetsDiagnoseBij();
    return;
  }
  // Onderdruk de native Space-click/scroll zodat één druk één actie doet.
  event.preventDefault();
  if (!event.repeat && !uitlegBezig) gaVerder();
  werkToetsDiagnoseBij();
}, true);

window.addEventListener("keyup", event => {
  if (!isVerderToets(event) || event.ctrlKey || event.altKey || event.metaKey) return;
  // Geen vervolgactie op keyup. Ook bij de whoosh wordt een eventuele
  // native knopklik onderdrukt. In de puzzel laten we de toets ongemoeid.
  if (magVerder() || spel.dataset.fase === "whoosh") event.preventDefault();
  laatsteToets += " | keyup ontvangen";
  werkToetsDiagnoseBij();
}, true);

// Na terugkeer naar de browser of een klik binnen het spel: focus herstellen.
// De keydown blijft één enkele capture-listener op window.
window.addEventListener("focus", () => { if (magVerder()) focusVerder(); werkToetsDiagnoseBij(); });
spel.addEventListener("pointerdown", () => { if (magVerder()) focusVerder(); }, true);
if (diagnoseAan && toetsDebug) {
  toetsDebug.hidden = false;
  setInterval(werkToetsDiagnoseBij, 250);
}

// 11. Start, einde en credits. De transparante klikzones staan in index.html.
// Geen PDF-viewer of externe scripts nodig: het PDF-ontwerp en de originele
// linkrechthoeken zijn samen op dezelfde schaal opgenomen.
const startscherm = document.querySelector("#startscherm");
const startKnop = document.querySelector("#menu-start");
const startCreditsKnop = document.querySelector("#menu-credits");
const retryKnop = document.querySelector("#menu-retry");
const eindCreditsKnop = document.querySelector("#eind-credits");
const creditsOverlay = document.querySelector("#credits-overlay");
const creditsSluiten = document.querySelector("#credits-sluiten");
const creditsVolgende = document.querySelector("#credits-volgende");
const creditsPaginas = Array.from({length: 6}, (_, i) =>
  document.querySelector("#credits-pagina-" + (i + 1)));
let creditsIndex = 0;
let creditsHerkomst = null;

function toonCreditsPagina(index) {
  creditsIndex = (index + creditsPaginas.length) % creditsPaginas.length;
  creditsPaginas.forEach((pagina, i) => { pagina.hidden = i !== creditsIndex; });
  creditsOverlay.setAttribute("aria-label", "Credits, pagina " + (creditsIndex + 1) + " van " + creditsPaginas.length);
  creditsVolgende.setAttribute("aria-label", creditsIndex === creditsPaginas.length - 1
    ? "Terug naar de eerste creditspagina" : "Volgende creditspagina");
}

function openCredits(herkomst, fase) {
  if (spel.dataset.fase !== fase || !creditsOverlay.hidden) return;
  creditsHerkomst = herkomst;
  const menu = fase === "startscherm" ? startscherm : eindscherm;
  menu.inert = true;
  creditsOverlay.hidden = false;
  window.spelMuziek?.credits(true);
  toonCreditsPagina(0);
  creditsSluiten.focus({preventScroll: true});
}

function sluitCredits() {
  if (creditsOverlay.hidden) return;
  creditsOverlay.hidden = true;
  window.spelMuziek?.credits(false);
  startscherm.inert = false;
  eindscherm.inert = false;
  if (creditsHerkomst) creditsHerkomst.focus({preventScroll: true});
  creditsHerkomst = null;
}

function beginSpel() {
  if (spel.dataset.fase !== "startscherm" || !creditsOverlay.hidden) return;
  spel.dataset.fase = "start-overgang";
  focusSpel();
  if (window.spelMuziek) window.spelMuziek.beginSpel(openLevel1);
  else openLevel1();
}
function openLevel1() {
  startscherm.hidden = true;
  spel.dataset.fase = "puzzel";
  spel.setAttribute("aria-label", "Van Ei tot Kip — Level 1: Brandende pan");
  // De level-1-elementen stonden achter het beeld om hun natuurlijke
  // afmetingen vooraf te meten; de fasecontrole blokkeert slepen tot START.
  for (const element of [achtergrond, raster, ...stukken.map(stuk => stuk.element)])
    element.setAttribute("aria-hidden", "false");
  spelStatus.textContent = "Level 1: Brandende pan.";
  focusSpel();
}
function retrySpel() {
  if (spel.dataset.fase !== "eindscherm" || !creditsOverlay.hidden) return;
  // Reset binnen dezelfde pagina: de menu-track speelt gewoon verder.
  activeerLevel(1);
  eindscherm.hidden = true;
  startscherm.hidden = false;
  spel.dataset.fase = "startscherm";
  spel.setAttribute("aria-label", "Van Ei tot Kip — Startscherm");
  for (const element of [achtergrond, raster, ...stukken.map(stuk => stuk.element)])
    element.setAttribute("aria-hidden", "true");
  spelStatus.textContent = "Startscherm. Kies START om het spel te beginnen.";
  focusSpel();
}
startKnop.addEventListener("click", beginSpel);
startCreditsKnop.addEventListener("click", () => openCredits(startCreditsKnop, "startscherm"));
eindCreditsKnop.addEventListener("click", () => openCredits(eindCreditsKnop, "eindscherm"));
retryKnop.addEventListener("click", retrySpel);
creditsSluiten.addEventListener("click", sluitCredits);
creditsVolgende.addEventListener("click", () => {
  if (!creditsOverlay.hidden) toonCreditsPagina(creditsIndex + 1);
});
creditsOverlay.addEventListener("keydown", event => {
  if (creditsOverlay.hidden) return;
  if (event.key === "Escape") {
    event.preventDefault();
    sluitCredits();
  } else if (event.key === "ArrowRight" && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault();
    if (!event.repeat) {
      toonCreditsPagina(creditsIndex + 1);
      creditsVolgende.focus({preventScroll: true});
    }
  } else if (event.key === "Tab") {
    // De focus blijft in dit modale venster, inclusief alle bronlinks.
    const doelen = [creditsSluiten, ...creditsPaginas[creditsIndex].querySelectorAll("a[href]"), creditsVolgende];
    const index = doelen.indexOf(document.activeElement);
    const volgend = index < 0 ? (event.shiftKey ? doelen.length - 1 : 0) :
      (index + (event.shiftKey ? -1 : 1) + doelen.length) % doelen.length;
    event.preventDefault();
    doelen[volgend].focus({preventScroll: true});
  }
});

startscherm.hidden = false;
eindscherm.hidden = true;
creditsOverlay.hidden = true;
creditsPaginas.forEach(pagina => { pagina.hidden = true; });
spel.dataset.fase = "startscherm";
for (const element of [achtergrond, raster, ...stukken.map(stuk => stuk.element)])
  element.setAttribute("aria-hidden", "true");
spelStatus.textContent = "Startscherm. Kies START om het spel te beginnen.";

// 12. De herhalende voorwerphints staan volledig in CSS.
// De klassen geplaatst en wordt-gesleept bepalen wanneer die stopt of herstart.

// Een vensterverandering tijdens een sleepbeweging annuleert die poging.
// De eerder geldige positie blijft behouden.
schaalSpel();
focusSpel();
window.addEventListener("resize", () => {
  if (sleep !== null) stopSlepen();
  schaalSpel();
});
window.addEventListener("blur", () => {
  werkToetsDiagnoseBij();
  if (sleep !== null) stopSlepen();
});
