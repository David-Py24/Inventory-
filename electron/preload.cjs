const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('tallyLedger', Object.freeze({
  platform: 'desktop',
}));
