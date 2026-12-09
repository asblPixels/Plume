# Plume PDF — API d'extension

`PdfEd` est l'objet global de l'éditeur de PDF intégré (noyau : `js/pdf-editor.js`, annotations : `js/pdf-annots.js`, export : `js/pdf-export.js`, styles : `css/pdf-editor.css`). Les modules (pages, formulaires, outils, OCR…) s'y branchent **sans modifier le noyau** : ils s'enregistrent dans les onglets du ruban, ajoutent des commandes, des outils, des panneaux, et se greffent sur l'enregistrement.

Un module est un simple fichier `js/pdf-xxx.js`, chargé dans `index.html` **après** `pdf-export.js`. Il s'écrit dans une fonction anonyme et n'utilise que `PdfEd` (et `el`, `icon`, `dialog`, `toast`, `$`, `$$` de Plume).

## Conventions

* **Unités** : points PDF (1 pt = 1/72 pouce). **Origine** : coin haut-gauche de la page **non tournée** (zone visible = CropBox, y vers le bas). La rotation `/Rotate` est gérée par le noyau : un module ne manipule jamais d'angle de page.
* **Pages** : numérotées à partir de 0 (`index`). Chaque page porte aussi un `id` **stable** (chaîne) : les annotations s'y rattachent (`annot.page = id`), pas à l'index. Réordonner, insérer ou supprimer des pages ne casse donc rien (voir `exec`).
* **Historique** : tout ce qui modifie l'état doit passer par `PdfEd.history.commit(libellé)` (annotations) ou `PdfEd.exec(libellé, fn)` (structure du PDF). Ctrl+Z / Ctrl+Y fonctionnent ensuite partout.
* **Confidentialité** : l'éditeur n'écrit rien sur l'appareil (pas d'IndexedDB, pas de copie de secours). Un module ne doit pas persister de données de document ; un réglage utilisateur n'est stocké que sur demande explicite (case à cocher), comme la signature.

## État : `PdfEd.state`

| Champ | Contenu |
|---|---|
| `open` | un PDF est ouvert |
| `name` | nom du fichier (`xxx.pdf`) |
| `bytes` | `Uint8Array` du PDF courant (**sans** les annotations de Plume, qui ne sont incrustées qu'à l'enregistrement) |
| `pages` | `[{ index, w, h, rotate, id, view:[x0,y0,x1,y1], pdf (page pdf.js), el, layers, … }]` — `w`,`h` en pt, page non tournée |
| `cur` | index de la page courante |
| `zoom` | 1 = 100 % (taille réelle à l'écran) |
| `zoomMode` | `'width'`, `'page'` ou `'free'` |
| `dirty` | modifications non enregistrées |
| `selection` | ids des annotations sélectionnées |
| `tool` | id de l'outil actif |
| `tab` | id de l'onglet actif du ruban |
| `handle`, `path` | poignée de fichier (navigateur) / chemin (Electron) du fichier ouvert |

Fonctions utiles : `PdfEd.scale()` (px CSS par point), `PdfEd.clientToPage(page, clientX, clientY)` → `{x,y}` en pt, `PdfEd.pageAt(clientX, clientY)` → page, `PdfEd.goToPage(i)`, `PdfEd.setZoom(n | 'width' | 'page', ancre?)`, `PdfEd.getTextItems(i)` (éléments de texte en pt : `{k,str,x,base,w,h,a,fontName}`), `PdfEd.itemRect(item, a?, b?)`, `PdfEd.busy(true/false, message)`, `PdfEd.hint(html, 'warn'?)` (bandeau d'information sous le ruban), `PdfEd.refreshThumbs()`.

## Ruban : onglets, commandes, outils

Onglets prédéfinis : `home` (Accueil), `annot` (Annoter), `pages`, `forms` (Formulaires), `tools` (Outils). Les trois derniers sont vides : ils attendent vos modules.

```js
PdfEd.registerTab({ id: 'sign', label: 'Signature', order: 25 });   // facultatif : nouvel onglet

PdfEd.registerCommand({
  id: 'pages.rotate',            // unique
  label: 'Pivoter',              // infobulle + libellé (short? : libellé court)
  icon: 'pe-rotate',             // nom d'icône (window.ICONS) ; voir ci-dessous
  tab: 'pages', group: 'Organiser',
  order: 10,                     // tri dans l'onglet (défaut : ordre d'enregistrement)
  kbd: 'Ctrl+Maj+R',             // affiché dans l'infobulle (le raccourci reste à votre charge)
  enabled: () => PdfEd.state.pages.length > 0,   // facultatif
  active: () => false,           // facultatif : bouton « enfoncé »
  menu: () => [{ label: 'Page courante', run: fn }, '-', { label: 'Toutes', run: fn2 }],   // facultatif : menu déroulant
  run: async () => { … }
});

PdfEd.registerTool({
  id: 'mytool', label: 'Mon outil', icon: 'pe-pen', tab: 'annot', group: 'Dessin',
  cursor: 'crosshair',
  draw: true,                    // true : les pointeurs dessinent (couche de texte inerte, tactile sans défilement)
  hover: false,                  // true : onPointerMove est aussi appelé sans bouton enfoncé
  annotType: 'rect',             // facultatif : le panneau de propriétés affiche les réglages de ce type d'annotation
  props: [ { key:'radius', label:'Taille', type:'range', min:1, max:30, step:1 } ],  // réglages propres (valeurs : PdfEd.toolValues[id])
  activate() {}, deactivate() {},
  onPointerDown(e, ctx) { return true; },   // true/'capture' : le geste est à vous ; false : laisser faire le navigateur (sélection de texte)
  onPointerMove(e, ctx) {},
  onPointerUp(e, ctx) {},
  onDblClick(e, ctx) { return true; },      // facultatif
  onKey(e) {}                               // facultatif : touche pressée pendant que l'outil est actif
});
```

`ctx = { p, pt, e, ed, state, hover }` : `p` = page (objet de `state.pages`), `pt` = `{x,y}` en pt de page, `state` = objet libre conservé pendant le geste. Souris, doigt et stylet passent tous par les *pointer events*.

Aperçu temporaire pendant un geste : `PdfEd.setDraft(page, annotation | nœudSVG | null)` ; `PdfEd.svg(tag, attrs)` crée un élément SVG.

Un outil est activé par `PdfEd.setTool(id)` (retour à `'select'` par Échap).

**Icônes** : `window.ICONS` (Lucide) + celles de l'éditeur (`pe-cursor pe-pen pe-eraser pe-rect pe-ellipse pe-line pe-arrow pe-polygon pe-cloud pe-curve pe-note pe-stamp pe-sign pe-check pe-cross pe-circle pe-dot pe-squiggly pe-redact pe-whiteout pe-front pe-back pe-rotate pe-al-* pe-sliders pe-fitw pe-fitp pe-word pe-link pe-copy2 pe-edit-text`). Pour en ajouter : `Object.assign(window.ICONS, { 'mon-icone': '<path d="…"/>' })` (viewBox 24×24, trait).

## Panneaux latéraux

```js
PdfEd.registerPanel({
  id: 'outline', title: 'Signets', icon: 'list',
  render(container) { container.append(el('p', {}, ['…'])); },
  update(container) {}   // facultatif : appelé par PdfEd.refreshPanel() (sinon render est rappelé)
});
PdfEd.showPanel('outline');   // ou null pour fermer
```

Le panneau « Propriétés » (`props`) est celui du noyau : il affiche les réglages de l'annotation sélectionnée ou de l'outil actif.

## Modifier la structure du PDF : `PdfEd.exec`

```js
await PdfEd.exec('Supprimer la page 3', async (doc, { ids }) => {
  doc.removePage(2);                       // doc = PDFDocument pdf-lib (global PDFLib)
  return { map: [0, 1, 3, 4] };            // facultatif : pour chaque page du NOUVEAU document, l'index de l'ancienne page (ou null si nouvelle)
});
```

`exec` charge `state.bytes` dans pdf-lib, appelle votre fonction, enregistre le résultat, **crée un instantané d'historique**, recharge le rendu pdf.js (pages et miniatures) et **conserve les annotations** : elles suivent leur page grâce à `map`. Sans `map`, les pages sont considérées inchangées (identité) ; les annotations des pages qui n'existent plus sont supprimées. Indiquez toujours `map` quand vous insérez, supprimez, dupliquez ou réordonnez des pages. Une exception levée dans `fn` annule tout (rien n'est modifié).

Exemples de `map` : insertion en tête → `[null, 0, 1, …]` ; échange des pages 0 et 1 → `[1, 0, 2, …]` ; duplication de la page 0 → `[0, 0, 1, …]` (la copie reçoit un nouvel id, les annotations restent sur l'originale).

## Annotations : `PdfEd.annots`

Chaque annotation est un objet JSON `{ id, type, page (id de page), x, y, w, h, rot, opacity, …propriétés du type }`. Dans `annots.raw()`, l'ordre du tableau est l'ordre d'empilement (dernier = dessus). Les clés commençant par `_` sont temporaires (jamais sauvegardées dans l'historique).

| Méthode | Rôle |
|---|---|
| `annots.add(a, {select?, commit?})` | crée (`a.page` : index **ou** id) ; `commit:'Libellé'` crée l'instantané d'historique |
| `annots.update(ids, patch \| fn(a), {commit?, coalesce?})` | modifie ; `coalesce:'clé'` fusionne les appels rapprochés dans l'historique |
| `annots.remove(ids, {commit?})` | supprime |
| `annots.get(id)`, `annots.all()`, `annots.forPage(i)`, `annots.raw()` | lecture |
| `annots.order(ids, 'front'\|'back'\|'up'\|'down')` | ordre d'empilement |
| `PdfEd.select(ids)`, `PdfEd.clearSelection()` | sélection |
| `PdfEd.history.commit(label, {coalesce?})` | à appeler **après** vos modifications directes |

Types intégrés : `text textedit hilite underline strike squiggly pen marker rect ellipse cloud line arrow polygon curve image note stamp mark link redact whiteout`. Les images/signatures référencent une ressource binaire : `PdfEd.addAsset(bytes, mime, w, h)` → id (champ `asset`), `PdfEd.addImageFile(file, pageIndex, pt?)`.

### Ajouter un type d'annotation

```js
PdfEd.registerAnnotType('watermark', {
  kind: 'box',                         // 'box' (x,y,w,h,rot) | 'pts' (pts:[[x,y],…]) | 'rects' (rects:[{x,y,w,h}])
  label: 'Filigrane',
  defaults: { text: 'COPIE', opacity: .3 },
  props: [ { key:'text', label:'Texte', type:'text' }, { key:'opacity', label:'Opacité', type:'range', min:.1, max:1, step:.05, pct:true } ],
  draw(a) { /* → nœud SVG en coordonnées de page (PdfEd.svg('g', …)) ; ajoutez un élément de classe 'hit-f' (zone pleine) ou 'hit-s' (trait) pour la sélection */ },
  export(a, ctx) { /* ctx = { doc, page (PDFPage), view, fonts, helpers } : dessinez avec pdf-lib ; y PDF = view[3] - y ; x PDF = view[0] + x */ }
});
```

Champs de `props` : `type` = `color` (+ `nullable`), `range` (`min max step unit pct`), `number`, `select` (`options:[[valeur, libellé]]`), `text`, `textarea`, `check`, `toggles` (`items:[[clé, icône, libellé]]`), `seg` (`options:[[valeur, icône, libellé]]`), `pagenum`.

Le dessin d'aperçu et l'export sont deux implémentations séparées : gardez la même mise en page (voir `PdfEd.geom` pour les chemins et `PdfEd.textLayout(a, mesure)` pour le texte, partagés avec l'export).

## Enregistrement : `PdfEd.onExport`

```js
const off = PdfEd.onExport(async (doc, ctx) => {     // doc = PDFDocument pdf-lib
  doc.setKeywords(['traité']);                        // ex. métadonnées, aplatissement de formulaire, pied de page…
}, { when: 'after' });                                // 'before' : avant l'incrustation des annotations
```

`PdfEd.buildBytes()` → `Uint8Array` du PDF final (exports, tests) ; `PdfEd.save(asNew?)`, `PdfEd.print()`, `PdfEd.requestClose()`.
Le masquage définitif est appliqué avant tout export (`PdfEd.applyRedactions()`).

L'export fonctionne dans le navigateur (File System Access, sinon téléchargement), Electron (`window.plumeDesktop.saveDialog` / `writeFile`) et mobile Capacitor (`Native.save`, via `downloadBlob`).

## Rendu et accès à pdf.js

* `PdfEd.getPdfJsDoc()` — document pdf.js courant.
* `await PdfEd.renderPageToCanvas(i, scale, { unrotated?, background? })` — `scale` = pixels par point ; `unrotated:true` ignore `/Rotate` (repère des annotations). Idéal pour l'OCR, le rasterisage, l'échantillonnage de couleur.
* `PdfEd.ensureLibs()` — charge `pdf-lib` et `fontkit` (déjà fait à l'ouverture d'un PDF).

## Événements : `PdfEd.on(nom, fn)` / `PdfEd.off`

| Événement | Données |
|---|---|
| `open` / `close` | `{name}` / — |
| `pageschange` | `state.pages` (après ouverture, `exec`, annuler/rétablir structurel) |
| `page` | index de la page courante |
| `pageactive` / `pagerelease` | page devenue affichée / libérée : ajoutez vos calques dans `page.layers.ui` (HTML, en pt) ou `page.layers.ann` (SVG, en pt) |
| `render` | page dont le canvas vient d'être (re)peint |
| `selection` | ids sélectionnés |
| `zoom` | niveau de zoom |
| `tool` | id de l'outil |
| `annots` | liste des annotations (après chaque changement) |
| `history` | un instantané a été créé / restauré |
| `thumbs` | miniatures reconstruites (`page.thumbEl` pour y brancher glisser-déposer, menus…) |
| `save` | `{name}` |

## Historique d'un état propre au module

```js
PdfEd.history.addProvider('moduleX', () => ({ …etat }), v => { /* restaure l'état v */ });
```
L'état renvoyé par `get()` doit être sérialisable en JSON ; il est conservé dans chaque instantané.

## Divers

* `PdfEd.toast(html, ms?)`, `PdfEd.dialog({title, body, buttons, width})` — ce sont `toast()` et `dialog()` de Plume.
* `PdfEd.open(fichier, {handle?, path?})` — ouvre un `File`, `Uint8Array` ou `{bytes,name}`. `App.openFile` propose le choix « Modifier le PDF » / « Convertir en document texte » (option `{pdfMode:'edit'|'convert'}` pour l'éviter).
* Raccourcis du noyau : Ctrl+S (Maj : Enregistrer sous), Ctrl+P, Ctrl+F, Ctrl+Z/Y, Ctrl+molette (zoom), Suppr, flèches (1 pt, Maj 10 pt), Ctrl+C/X/V/D, Échap. Les raccourcis du traitement de texte de Plume sont neutralisés tant que l'éditeur est ouvert.

## Limites connues du noyau

* **Modification du texte existant** : le texte d'origine est *recouvert* (rectangle de la couleur du fond) puis réécrit avec la police standard (Helvetica/Times/Courier) ou une police de Plume la plus proche ; il reste présent dans le fichier sous le nouveau texte. Pour le supprimer pour de bon : **masquage définitif**.
* **Masquage définitif** : les pages touchées sont converties en image (≈ 200 dpi) ; le texte hors zone est remis en texte invisible. Un élément de texte qui touche une zone est retiré en entier.
* Les annotations déjà présentes dans un PDF (surlignages d'autres logiciels…) sont affichées mais pas modifiables. Les PDF protégés par mot de passe ne sont pas modifiables.
