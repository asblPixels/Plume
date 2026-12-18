'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js/vba.js'), 'utf8');
const { planTextMacro } = vm.runInNewContext(source + '\nVbaProject;');
const macro = body => 'Sub Exemple()\n' + body + '\nEnd Sub';
test('une macro de rédaction produit du texte et des paragraphes', () => {
  assert.equal(planTextMacro(macro('Selection.TypeText Text:="Bonjour"\nSelection.TypeParagraph\nCall Selection.TypeText("Pixel\'s")'), 'exemple'), "Bonjour\nPixel's");
});
test('variables String, concaténation, guillemets VBA et commentaires', () => {
  const script = macro('Dim nom As String\nnom = "Pixel\'s" \' commentaire\nSelection.TypeText Text:=nom & vbCrLf & "Il dit ""oui"""');
  assert.equal(planTextMacro(script, 'Exemple'), "Pixel's\nIl dit \"oui\"");
});
test('les chaînes restent du texte brut, jamais du code ou du HTML', () => {
  assert.equal(planTextMacro(macro('Selection.TypeText "<img src=x onerror=alert(1)>"'), 'Exemple'), '<img src=x onerror=alert(1)>');
});
test('tout appel, accès externe ou contrôle de flux est refusé avant mutation', () => {
  for (const bad of [
    'Shell "cmd.exe"', 'CreateObject("WScript.Shell")', 'Open "secret" For Input As #1',
    'ActiveDocument.Save', 'Application.Run "Autre"', 'Selection.Delete',
    'For i = 1 To 100', 'If True Then', 'On Error Resume Next',
    'Selection.TypeText "ok": Shell "cmd.exe"', 'Selection.TypeText Text:=Chr(65)',
    'Selection.TypeText Text:="ok" & x', 'Selection.TypeText Text:="ok" &',
    'Selection.TypeText Text:="ok" _', 'GoTo Fin', 'MsgBox "x"'
  ]) {
    assert.throws(() => planTextMacro(macro('Selection.TypeText "avant"\n' + bad), 'Exemple'), /non prise en charge/, bad);
  }
});
test('aucune macro événementielle, paramétrée, conditionnelle, ambiguë ou excessive', () => {
  for (const [body, proc] of [
    ['Sub AutoOpen()\nSelection.TypeText "x"\nEnd Sub', 'AutoOpen'],
    ['Sub Document_Open()\nSelection.TypeText "x"\nEnd Sub','Document_Open'],
    ['Sub Exemple(x As String)\nSelection.TypeText "x"\nEnd Sub','Exemple'],
    ['#If VBA7 Then\n' + macro('Selection.TypeText "x"') + '\n#End If','Exemple'],
    [macro('Selection.TypeText "x"') + '\n' + macro('Selection.TypeText "y"'),'Exemple'],
    [macro('Selection.TypeText "' + 'x'.repeat(16385) + '"'),'Exemple'],
    [macro('Selection.TypeParagraph\n'.repeat(1001)),'Exemple'],
    [macro('Selection.TypeText ""'),'Exemple']
  ]) assert.throws(() => planTextMacro(body, proc), /non prise en charge/);
});
test('interface : aperçu, confirmation explicite, document inchangé et insertion en texte', () => {
  const app = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  const dialog = app.slice(app.indexOf('async showMacros()'), app.indexOf('macroBar() {', app.indexOf('async showMacros()')));
  assert.match(dialog,/preview\.value = planned/);
  assert.match(dialog,/onClick: \(\) => planned !== null/);
  assert.match(dialog,/this\.docId !== docId \|\| Ed\.source\?\.zip !== zip/);
  assert.match(dialog,/open === 'run'/);
  assert.match(dialog,/Ed\.insertPlainText\(planned\)/);
  assert.doesNotMatch(dialog,/eval\(|new Function/);
});
test('nouvelles traductions : mêmes clés dans les trois langues', () => {
  const tables = ['nl','en','de'].map(c => JSON.parse(fs.readFileSync(path.join(root, 'lang', c + '.json'), 'utf8')));
  for (const t of tables) for (const label of ['Choisir une macro','Insérer le résultat de la macro','Macro non prise en charge par Plume.']) assert.ok(t[label]);
  for (const t of tables.slice(1)) assert.deepEqual(Object.keys(t).sort(), Object.keys(tables[0]).sort());
});

test('flux du dialogue : appliquer seulement après aperçu explicite, jamais sur annulation ou code refusé', async () => {
  const appText = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
  const start = appText.indexOf('async showMacros()');
  const method = appText.slice(start, appText.indexOf('macroBar() {', start)).trim().replace(/,$/, '');
  async function simulate(body, action) {
    const inserted = [];
    const el = (tag, attrs = {}, children = []) => ({
      tag, attrs, value: attrs.value || '', nodes: [].concat(children).filter(Boolean),
      append(...xs) { this.nodes.push(...xs); }, prepend(...xs) { this.nodes.unshift(...xs); }
    });
    const selection = { commonAncestorContainer: { isConnected: true } };
    const zip = { file: () => [{ async: async () => new Uint8Array() }] };
    const Ed = { source: { zip }, lastRange: { cloneRange: () => selection }, insertPlainText: t => inserted.push(t) };
    const project = { readSources: () => [{ name: 'Module1', source: macro(body), procedures: ['Exemple'] }], planTextMacro };
    let app;
    const context = {
      Ed, VbaProject: project, LegacyDoc: { readCfb: () => ({ PROJECT: new TextEncoder().encode('Module=Module1\n') }) },
      el, TextDecoder, window: {}, toast() {}, console, dialog: async ({body, buttons}) => {
        const run = buttons.find(x => x.value === 'run');
        assert.equal(run.primary, undefined);
        assert.equal(run.onClick(), false, 'pas de résultat sans sélection');
        const select = body.nodes.find(x => x.tag === 'select');
        select.value = '1';
        select.attrs.onchange();
        if (action === 'cancel') return false;
        if (action === 'switch') app.docId = 'nouveau';
        return run.onClick() ? 'run' : false;
      }
    };
    app = vm.runInNewContext('({' + method + '})', context);
    app.docId = 'initial'; app.hasMacros = () => true;
    await app.showMacros();
    return inserted;
  }
  assert.deepEqual(await simulate('Selection.TypeText "Bonjour"', 'apply'), ['Bonjour']);
  assert.deepEqual(await simulate('Selection.TypeText "Bonjour"', 'cancel'), []);
  assert.deepEqual(await simulate('Selection.TypeText "Bonjour"', 'switch'), []);
  assert.deepEqual(await simulate('Selection.TypeText "Bonjour"\nShell "cmd.exe"', 'apply'), []);
});
