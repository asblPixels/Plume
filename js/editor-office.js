/* Éléments Office conservés (graphiques, SmartArt, zones de texte, formes) : boîte d’information et suppression. Méthode ajoutée à Ed par editor.js. */
'use strict';
const EdOffice = {
  async islandInfo(isl) {
    const names = { chart: 'Graphique', smartart: 'SmartArt', textbox: 'Zone de texte', float: 'Image flottante', image: 'Image', ole: 'Objet incorporé', shape: 'Forme', math: 'Équation' };
    const name = names[isl.dataset.kind] || 'Élément Office';
    const r = await dialog({
      title: name, body: `<p style="line-height:1.5">Cet élément vient du document Word d’origine. Plume l’affiche en aperçu et le <b>réenregistre à l’identique</b> dans le fichier .docx : il restera modifiable dans Word.</p><p style="color:var(--ui-fg-2)">Vous pouvez le déplacer en coupant/collant le paragraphe qui le contient, ou le supprimer.</p>`,
      buttons: [{ label: 'Supprimer l’élément', value: 'del' }, { label: 'Fermer', primary: true, value: null }]
    });
    if (r === 'del') { isl.remove(); this.changed(false); }
  },
};
