/* Pont sécurisé entre la fenêtre Plume et le système (fichiers, PDF, conversion) */
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('plumeDesktop', {
  platform: process.platform,
  detectLocal: text => ipcRenderer.invoke('plume:detect-local', text),
  translateLocal: data => ipcRenderer.invoke('plume:translate-local', data),
  speech: {
    permission: () => ipcRenderer.invoke('plume:speech-permission'),
    start: language => ipcRenderer.invoke('plume:speech-start', language),
    stop: () => ipcRenderer.invoke('plume:speech-stop'),
    listen: callback => {
      const listener = (_, message) => callback(message);
      ipcRenderer.on('plume:speech-event', listener);
      return () => ipcRenderer.removeListener('plume:speech-event', listener);
    }
  },
  dictationSystem: () => ipcRenderer.invoke('plume:dictation-system'),
  qpdf: {
    available: () => ipcRenderer.invoke('plume:qpdf-available'),
    check: data => ipcRenderer.invoke('plume:qpdf-check', data)
  },
  onOpenFile: cb => ipcRenderer.on('plume:open-file', (e, f) => cb(f)),
  takeLaunchFiles: () => ipcRenderer.invoke('plume:launch-files'),
  onQuitRequested: cb => ipcRenderer.on('plume:quit-requested', () => cb()),
  quit: () => ipcRenderer.invoke('plume:quit'),
  writeFile: (path, data) => ipcRenderer.invoke('plume:write-file', { path, data }),
  saveScan: (name, data) => ipcRenderer.invoke('plume:save-scan', { name, data }),
  showInFolder: p => ipcRenderer.invoke('plume:show-in-folder', p),
  saveDialog: (name, ext, label, opts = {}) => ipcRenderer.invoke('plume:save-dialog', { name, ext, label, dossier: opts.dossier, compagnon: opts.compagnon, formats: opts.formats }),
  printToPdf: () => ipcRenderer.invoke('plume:print-pdf'),
  config: () => ipcRenderer.invoke('plume:config'),
  update: {
    state: () => ipcRenderer.invoke('plume:update-state'),
    onReady: cb => ipcRenderer.on('plume:update-ready', (e, v) => cb(v)),
    restart: () => ipcRenderer.invoke('plume:update-restart'),
    auto: v => ipcRenderer.invoke('plume:update-auto', v),
    check: () => ipcRenderer.invoke('plume:update-check')
  },
  converter: {
    available: () => ipcRenderer.invoke('plume:converter-available'),
    convert: (data, from, to) => ipcRenderer.invoke('plume:convert', { data, from, to })
  }
});
