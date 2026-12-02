const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
    loadDados: () => ipcRenderer.invoke('load-dados'),
    saveDados: (data) => ipcRenderer.invoke('save-dados', data)
});
