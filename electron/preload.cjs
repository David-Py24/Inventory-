const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tallyLedger', Object.freeze({
  platform: 'desktop',
  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  drive: Object.freeze({
    status: (workspaceId) => ipcRenderer.invoke('drive:status', workspaceId),
    connect: (workspaceId) => ipcRenderer.invoke('drive:connect', workspaceId),
    disconnect: (workspaceId) => ipcRenderer.invoke('drive:disconnect', workspaceId),
    upload: (payload) => ipcRenderer.invoke('drive:upload', payload),
    list: (workspaceId) => ipcRenderer.invoke('drive:list', workspaceId),
    download: (payload) => ipcRenderer.invoke('drive:download', payload),
  }),
  salesNotebook: Object.freeze({
    ensureFolder: (payload) => ipcRenderer.invoke('salesNotebook:ensureFolder', payload),
    saveArtifact: (payload) => ipcRenderer.invoke('salesNotebook:saveArtifact', payload),
  }),
}));
