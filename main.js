const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const DATA_FILE = path.join(app.getPath('userData'), 'dados.json');

function loadData() {
    try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
    catch { return { alunos: [], pagamentos: [], gastos: [], comprovantes: {}, usuarios: [{ id: '1', usuario: 'admin', senha: 'admin123', tipo: 'admin' }], senhaVIP: 'VIP2024', logs: [] }; }
}

function saveData(data) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

ipcMain.handle('load-dados', () => loadData());
ipcMain.handle('save-dados', (_, data) => { saveData(data); return true; });

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        title: 'Associação Taichi - Yoga - Kung Fu',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });
    win.loadFile('index.html');
    win.setMenuBarVisibility(false);
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
