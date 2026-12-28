const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '../style.css'), 'utf8');

// Alleen de kroonkurk mag een gerichte hint naar het raster uitvoeren.
const demos = [...css.matchAll(/animation:\s*([\w-]+-demo)\b/g)].map(m => m[1]);
assert.deepEqual(demos, ['kroonkurk-demo']);
assert.match(css, /#kroonkurk:not\(\.geplaatst\):not\(\.wordt-gesleept\)\s*\{[^}]*animation:\s*kroonkurk-demo[^;]*infinite/s);
assert.doesNotMatch(css, /@keyframes\s+(?:waslabel-demo|plakband-demo)\b/);

// De donkerdere groenfeedback is exclusief voor level 5, en maakt de
// afzonderlijke vakjes zichtbaar. De generieke feedback blijft ongewijzigd.
const normaal = css.match(/\.feedback-vak\.geldig\s*\{([^}]+)\}/);
assert(normaal);
assert.match(normaal[1], /rgba\(32, 219, 93, 0\.40\)/);
const vijf = css.match(/#spel\[data-level="5"\] \.feedback-vak\.geldig\s*\{([^}]+)\}/);
assert(vijf);
assert.match(vijf[1], /background-color:\s*rgba\(5, 90, 38, 0\.78\)/);
assert.match(vijf[1], /box-shadow:\s*inset 0 0 0 4px rgba\(1, 53, 24, 0\.98\)/);
assert.doesNotMatch(css, /#spel\[data-level="[1234]"\] \.feedback-vak\.geldig/);

// De rode foutfeedback behoudt zijn oorspronkelijke styling.
assert.match(css, /\.feedback-vak\s*\{[^}]*background-color:\s*rgba\(235, 45, 54, 0\.48\)/s);
console.log('OK — alleen de kroonkurk demonstreert slepen; uitsluitend level 5 heeft contrastrijker groen.');
