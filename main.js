// App de computador: abre o mesmo site publicado no GitHub Pages numa janela própria.
// Os dados ficam no Firebase, então é preciso internet.
const { app, BrowserWindow, shell } = require('electron');

const SITE_URL = 'https://juliosv-hub.github.io/associacao-taichi-yoga-kungfu/';

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        title: 'Associação Taichi - Yoga - Kung Fu',
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
    });
    win.setMenuBarVisibility(false);
    // Links para outros sites abrem no navegador padrão, não dentro do app.
    win.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith('https://')) shell.openExternal(url);
        return { action: 'deny' };
    });
    win.webContents.on('will-navigate', (e, url) => {
        if (!url.startsWith(SITE_URL)) { e.preventDefault(); if (url.startsWith('https://')) shell.openExternal(url); }
    });
    win.loadURL(SITE_URL);
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
