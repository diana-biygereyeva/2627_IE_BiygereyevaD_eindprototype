// VAN EI TOT KIP — één gedeelde muziekinstelling, onafhankelijk van de puzzels.
// Volumes: 0 = stil, 1 = 100%. Tijden hieronder zijn in milliseconden.
const MUZIEK_VOLUME = Object.freeze({
  menu: 0.35,
  credits: 0.20,
  puzzel: 0.45,
  uitleg: 0.45,
  transformatie: 0.12
});
const MUZIEK_TIJD = Object.freeze({
  startIn: 1500, credits: 300, startUit: 600, puzzelIn: 900,
  uitleg: 700, whooshUit: 250, volgendIn: 700,
  level3In: 300,
  transformatie: 400, eindeUit: 600, eindeIn: 900
});
const MUZIEK_BESTAND = Object.freeze({
  menu: "assets/audio/Beautiful Dreams.m4a",
  puzzel: "assets/audio/omori-022-extended-v2.m4a",
  vervolg: "assets/audio/omori-029-extended-v2.m4a"
});

function maakMuziekRegeling({audio, audioVervolg = null, knop, icoon, klok = {
  nu: () => performance.now(), later: (fn, ms) => setTimeout(fn, ms),
  stop: id => clearTimeout(id)
}, opslag = null}) {
  const v = MUZIEK_VOLUME, t = MUZIEK_TIJD;
  const opslagSleutel = "van-ei-tot-kip-muziek-uit";
  let gedempt = false;
  try { gedempt = opslag?.getItem(opslagSleutel) === "ja"; } catch (_) {}
  let track = "menu", creditsOpen = false;
  let doel = v.menu, fadeDuur = t.startIn, fadeTimer = null;
  let afspelen = null, generatie = 0, speelt = false;
  let laatsteWhoosh = null, eindTimer = null, uitgesteldeStart = null;
  let startTimer = null, level3Gewisseld = false;
  let bronWissels = 0, laatsteAfspeelfout = null;
  // Een tweede, stille speler wordt al door START geactiveerd. Zo hoeft Safari
  // geen nieuwe play()-toestemming te geven wanneer level 3 wordt opgelost.
  // De originele hoofdspeler blijft de menu- en level-1/2/3-track verzorgen.
  let actief = audio;
  let voorbereiding = null;
  let vervolgVoorbereid = false;
  let laatsteVoorbereidfout = null;
  if (audioVervolg) {
    audioVervolg.src = MUZIEK_BESTAND.vervolg;
    audioVervolg.loop = true;
    audioVervolg.volume = 0;
    audioVervolg.muted = gedempt;
  }

  function bereidVervolgVoor() {
    if (!audioVervolg || (vervolgVoorbereid && !audioVervolg.paused) || voorbereiding) return;
    // Deze functie wordt DIRECT vanuit de START-klik aangeroepen.
    // De 029-track draait vanaf dan onhoorbaar (volume 0) in een loop.
    audioVervolg.volume = 0;
    audioVervolg.muted = gedempt;
    let poging;
    try { poging = Promise.resolve(audioVervolg.play()); }
    catch (fout) { laatsteVoorbereidfout = String(fout); return; }
    voorbereiding = poging;
    poging.then(() => {
      voorbereiding = null;
      vervolgVoorbereid = !audioVervolg.paused;
      laatsteVoorbereidfout = null;
    }, fout => {
      voorbereiding = null;
      vervolgVoorbereid = false;
      laatsteVoorbereidfout = String(fout);
    });
  }

  function toonIcoon() {
    audio.muted = gedempt; // Mute verandert nooit het afspeelpunt of de fade.
    if (audioVervolg) audioVervolg.muted = gedempt;
    icoon.src = "assets/audio/music " + (gedempt ? "off" : "on") + ".webp";
    knop.setAttribute("aria-label", gedempt ? "Muziek aanzetten" : "Muziek uitzetten");
    knop.setAttribute("aria-pressed", String(!gedempt));
  }

  function stopFade() {
    if (fadeTimer !== null) klok.stop(fadeTimer);
    fadeTimer = null;
  }

  function fadeNaar(volume, duur) {
    stopFade();
    doel = volume;
    fadeDuur = duur;
    // Als Safari autoplay weigert, begint de fade pas zodra de track speelt.
    // Een overgang naar stilte mag ook tijdens een pauze direct worden gezet.
    if (!speelt || actief.paused) {
      if (volume === 0) actief.volume = 0;
      return;
    }
    const begin = actief.volume;
    const vanaf = klok.nu();
    if (duur === 0 || begin === volume) { actief.volume = volume; return; }
    function stap() {
      const vooruitgang = Math.min(1, (klok.nu() - vanaf) / duur);
      actief.volume = begin + (volume - begin) * vooruitgang;
      if (vooruitgang < 1) fadeTimer = klok.later(stap, Math.min(16, duur - (klok.nu() - vanaf)));
      else { actief.volume = volume; fadeTimer = null; }
    }
    fadeTimer = klok.later(stap, Math.min(16, duur));
  }

  function probeerAfspelen() {
    if (afspelen !== null || (speelt && !actief.paused)) return;
    const huidig = generatie;
    let poging;
    try {
      // play() gebeurt rechtstreeks in de echte eerste gebruikersinteractie.
      poging = Promise.resolve(actief.play());
    } catch (fout) { laatsteAfspeelfout = String(fout); return; }
    afspelen = poging;
    poging.then(() => {
      if (huidig !== generatie) return;
      afspelen = null;
      speelt = !actief.paused;
      laatsteAfspeelfout = null;
      if (speelt) fadeNaar(doel, fadeDuur);
    }, fout => {
      if (huidig !== generatie) return;
      afspelen = null;
      speelt = false; // De volgende interactie mag opnieuw proberen.
      laatsteAfspeelfout = String(fout);
    });
  }

  function wisselTrack(naam, volume, duur) {
    if (track === naam) { fadeNaar(volume, duur); probeerAfspelen(); return; }
    stopFade();
    generatie++;
    afspelen = null;
    speelt = false;

    if (naam === "vervolg" && audioVervolg && !audioVervolg.paused) {
      // 029 draait al stil vanaf de START-klik. Bij oplossen level 3 hoeven
      // we dus NIET audio.src te vervangen of audio.play() opnieuw te vragen.
      audio.volume = 0;
      audio.pause();
      actief = audioVervolg;
      track = naam;
      bronWissels++;
      laatsteAfspeelfout = null;
      try { audioVervolg.currentTime = 0; } catch (_) {
        // Ook zonder seek blijft de tweede track al betrouwbaar afspelen.
      }
      audioVervolg.volume = 0;
      audioVervolg.muted = gedempt;
      doel = volume;
      fadeDuur = duur;
      speelt = !audioVervolg.paused;
      fadeNaar(volume, duur);
      return;
    }

    // Fallback voor oude tests/omgevingen waarin pre-play wordt geweigerd.
    // De oorspronkelijke ene-speler-logica blijft dan beschikbaar.
    if (actief !== audio) {
      actief.volume = 0;
      actief.pause();
      actief = audio;
    }
    audio.pause();
    audio.volume = 0;
    track = naam;
    audio.src = MUZIEK_BESTAND[naam];
    bronWissels++;
    laatsteAfspeelfout = null;
    audio.load();
    audio.loop = true;
    audio.muted = gedempt;
    doel = volume;
    fadeDuur = duur;
    probeerAfspelen();
  }

  function beginSpel(openLevel1) {
    if (startTimer !== null || uitgesteldeStart) return;
    if (eindTimer !== null) { uitgesteldeStart = openLevel1; return; }
    creditsOpen = false;
    level3Gewisseld = false;
    // Cruciaal voor Safari: voorbereiden tijdens de vertrouwde START-klik,
    // NIET bij pointerup nadat de gebruiker het laatste puzzelstuk sleept.
    bereidVervolgVoor();
    probeerAfspelen();
    fadeNaar(0, t.startUit);
    startTimer = klok.later(() => {
      startTimer = null;
      openLevel1();
      wisselTrack("puzzel", v.puzzel, t.puzzelIn);
    }, t.startUit);
  }

  function puzzelOpgelost(nummer) {
    // De echte pointerup roept dit SYNCHROON aan, zodra het laatste
    // geldige stuk van level 3 vastklikt. Geen vertraagde play() buiten die handeling:
    // Safari kan anders de nieuwe bron weigeren. Eén wissel per spelronde.
    if (Number(nummer) !== 3 || track !== "puzzel" || level3Gewisseld) return;
    level3Gewisseld = true;
    // Stop 022 na het oplossen van level 3, vóór 029 wordt geladen. Fade de nieuwe bron in 300 ms in.
    // Het resultaatbeeld en de animaties worden niet opgehouden.
    wisselTrack("vervolg", v.puzzel, t.level3In);
  }

  function toonEindMuziek() {
    eindTimer = null;
    laatsteWhoosh = null;
    wisselTrack("menu", creditsOpen ? v.credits : v.menu, t.eindeIn);
    if (uitgesteldeStart) {
      const start = uitgesteldeStart;
      uitgesteldeStart = null;
      beginSpel(start);
    }
  }

  function wisselMute() {
    gedempt = !gedempt;
    toonIcoon();
    try { opslag?.setItem(opslagSleutel, gedempt ? "ja" : "nee"); } catch (_) {}
    probeerAfspelen();
  }

  // De browser herhaalt dezelfde track zelf, ook na een bronwissel.
  // Geen extra ended-listener, play()-lus of tweede audiospeler nodig.
  audio.loop = true;
  audio.volume = 0;
  audio.src = MUZIEK_BESTAND.menu;
  toonIcoon();
  knop.addEventListener("click", wisselMute);

  return {
    activeer: probeerAfspelen,
    // Alleen-lezen diagnose voor Safari's console, geen visuele wijzigingen.
    status() {
      return {
        versie: "muziekfix-029-na-level3-v4",
        track,
        verwacht: MUZIEK_BESTAND[track],
        aangevraagd: actief.src,
        geladen: actief.currentSrc || "",
        afspeeltijd: actief.currentTime,
        duur: actief.duration,
        afspelen: !actief.paused,
        volume: actief.volume,
        gedempt: actief.muted,
        loop: actief.loop,
        vervolgVoorbereid,
        laatsteVoorbereidfout,
        bronWissels,
        level3Gewisseld,
        readyState: audio.readyState,
        mediafout: audio.error?.message || audio.error?.code || null,
        laatsteAfspeelfout
      };
    },
    beginSpel,
    puzzelOpgelost,
    credits(open) {
      creditsOpen = open;
      if (track === "menu") fadeNaar(open ? v.credits : v.menu, t.credits);
    },
    uitleg() {
      // Puzzel, resultaat en uitleg delen hetzelfde doelvolume. Laat een
      // bestaande fade of lopende track ongemoeid. Alleen na de zachte
      // transformatie (12%) is een overgang naar 45% nodig.
      if (doel !== v.uitleg) fadeNaar(v.uitleg, t.uitleg);
    },
    transformatie() { fadeNaar(v.transformatie, t.transformatie); },
    whoosh(laatste, minderBeweging = false) {
      if (laatste) {
        laatsteWhoosh = klok.nu();
        fadeNaar(0, t.eindeUit);
      } else {
        fadeNaar(0, minderBeweging ? 0 : t.whooshUit);
      }
    },
    volgendLevel() { fadeNaar(v.puzzel, t.volgendIn); },
    eindScherm() {
      // Bij reduced motion kan het eindscherm eerder verschijnen dan de
      // gevraagde audiofade. Respecteer ook dan de volledige 600 ms.
      const wacht = laatsteWhoosh === null ? 0 : Math.max(0, t.eindeUit - (klok.nu() - laatsteWhoosh));
      if (wacht > 0) eindTimer = klok.later(toonEindMuziek, wacht);
      else toonEindMuziek();
    }
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {maakMuziekRegeling, MUZIEK_VOLUME, MUZIEK_TIJD, MUZIEK_BESTAND};
}
if (typeof window !== "undefined" && typeof document !== "undefined") {
  let opslag = null;
  try { opslag = window.localStorage; } catch (_) {} // file:// kan opslag weigeren.
  const regeling = maakMuziekRegeling({
    audio: document.querySelector("#achtergrondmuziek"),
    audioVervolg: document.querySelector("#achtergrondmuziek-vervolg"),
    knop: document.querySelector("#muziek-knop"),
    icoon: document.querySelector("#muziek-icoon"),
    opslag
  });
  window.spelMuziek = regeling;
  for (const naam of ["pointerdown", "click", "keydown", "touchend"]) {
    window.addEventListener(naam, event => {
      if (event.isTrusted) regeling.activeer();
    }, true);
  }
  regeling.activeer(); // Autoplay indien toegestaan, anders eerste handeling.
}
