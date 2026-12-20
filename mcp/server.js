#!/usr/bin/env node
'use strict';
// Serveur MCP local de Plume (stdio). Refuse de démarrer sans dossier de lecture ET d'écriture.
// Usage : node mcp/server.js --read-root DOSSIER --write-root DOSSIER
const fs = require('fs'), path = require('path');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { z } = require('zod');
const { dossierReel } = require('./confinement');
const { SORTIE } = require('./catalogue');
const { appeler, dossierPlume } = require('./canal-client');

function lireOptions(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i++) {
    const m = /^--(read-root|write-root)(?:=(.*))?$/.exec(argv[i]);
    if (!m) throw new Error('option inconnue : ' + argv[i]);
    const valeur = m[2] !== undefined ? m[2] : argv[++i];
    if (!valeur) throw new Error(`${m[1]} : dossier attendu`);
    const cle = m[1] === 'read-root' ? 'lecture' : 'ecriture';
    if (options[cle]) throw new Error(`--${m[1]} donné deux fois`);
    options[cle] = valeur;
  }
  if (!options.lecture || !options.ecriture) throw new Error('--read-root et --write-root sont obligatoires');
  options.lecture = dossierReel(options.lecture);
  options.ecriture = dossierReel(options.ecriture);
  return options;
}

function creerServeur({ lecture, ecriture, plume = dossierPlume() }) {
  const commandes = JSON.parse(fs.readFileSync(SORTIE, 'utf8')).commandes;
  const serveur = new McpServer({ name: 'plume', version: '10.1.0' });
  serveur.registerTool('list_commands', {
    description: 'Liste les commandes de Plume (identifiant et libellé). Filtre facultatif sur le texte.',
    inputSchema: { query: z.string().optional() }
  }, async ({ query }) => {
    const q = (query || '').toLocaleLowerCase('fr');
    const liste = commandes.filter(c => !q || c.id.toLocaleLowerCase('fr').includes(q) || c.libelle.toLocaleLowerCase('fr').includes(q));
    return { content: [{ type: 'text', text: JSON.stringify(liste, null, 2) }] };
  });
  serveur.registerTool('run_command', {
    description: 'Lance une commande de Plume ouverte (liste blanche du canal : wordCount, about).',
    inputSchema: { id: z.string() }
  }, async ({ id }) => {
    try { return { content: [{ type: 'text', text: JSON.stringify(await appeler(plume, 'run', { id })) }] }; }
    catch (e) { return { content: [{ type: 'text', text: e.message }], isError: true }; }
  });
  serveur.registerTool('agent_folders', {
    description: 'Dossiers où l’agent peut lire et écrire.',
    inputSchema: {}
  }, async () => ({ content: [{ type: 'text', text: JSON.stringify({ read_folder: lecture, write_folder: ecriture }, null, 2) }] }));
  return serveur;
}

if (require.main === module) {
  let options;
  try { options = lireOptions(process.argv.slice(2)); }
  catch (e) { console.error('plume-mcp : ' + e.message); process.exit(2); }
  creerServeur(options).connect(new StdioServerTransport());
}
module.exports = { creerServeur, lireOptions };
