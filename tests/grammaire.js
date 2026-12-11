'use strict';
// Relecture grammaticale : vraies fautes trouvées, phrases correctes laissées tranquilles.
const assert = require('node:assert/strict');
const { check } = require('../js/grammaire');
const corrige = t => { let s = t; for (const f of check(t).reverse()) s = s.slice(0, f.index) + f.fix + s.slice(f.index + f.length); return s; };
const cas = [
  ['Je vous pris de bien vouloir le le lire.', 'Je vous prie de bien vouloir le lire.'],
  ['Si il pleut, on reste. malgré que ce soit dommage.', 'S’il pleut, on reste. Bien que ce soit dommage.'],
  ['En faite sa va, comme même.', 'En fait ça va, quand même.'],
  ['Quelque soit le délai,je reste a votre disposition .', 'Quel que soit le délai, je reste à votre disposition.'],
  ['Ils ont étaient remboursés a partir du 3 mars,  jusqu’a fin mai.', 'Ils ont été remboursés à partir du 3 mars, jusqu’à fin mai.'],
  ['Pour pallier à ce retard, c’est à dire voir même plus tôt.', 'Pour pallier ce retard, c’est-à-dire voire plus tôt.'],
];
for (const [t, attendu] of cas) assert.equal(corrige(t), attendu);
const justes = ['Nous nous sommes vus.', 'Vous vous trompez.', 'Il a 3,5 kg.', 'Voir www.exemple.be.', 'Des pommes, des poires, etc. et des noix.', 'Attendez... puis revenez.', 'M. Dupont a votre dossier.', 'Si elle vient, il a dit oui.'];
for (const t of justes) assert.deepEqual(check(t), [], t + ' : ' + JSON.stringify(check(t)));
assert.ok(check('le le').every(f => f.why.length > 10), 'chaque remarque est expliquée');
console.log('OK : relecture grammaticale (' + cas.length + ' phrases fautives corrigées, ' + justes.length + ' phrases justes intactes).');
