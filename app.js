// --- Data Store (Electron IPC no desktop, localStorage no navegador) ---
let dados = { alunos: [], pagamentos: [], gastos: [], comprovantes: {}, usuarios: [], senhaVIP: 'VIP2024', logs: [] };

const STORAGE_KEY = 'associacao-taichi-dados';
const storage = window.api || {
    loadDados: async () => {
        try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { alunos: [], pagamentos: [], gastos: [], comprovantes: {}, usuarios: [], logs: [] }; }
        catch { return { alunos: [], pagamentos: [], gastos: [], comprovantes: {}, usuarios: [], logs: [] }; }
    },
    saveDados: async (data) => { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); return true; }
};

async function loadDados() {
    dados = await storage.loadDados();
    if (!dados.alunos) dados.alunos = [];
    if (!dados.pagamentos) dados.pagamentos = [];
    if (!dados.gastos) dados.gastos = [];
    if (!dados.comprovantes) dados.comprovantes = {};
    if (!dados.usuarios) dados.usuarios = [];
    if (!dados.senhaVIP) dados.senhaVIP = 'VIP2024';
    if (!dados.logs) dados.logs = [];
    if (dados.usuarios.length === 0) {
        dados.usuarios.push({ id: '1', usuario: 'admin', senha: 'admin123', tipo: 'admin' });
        await saveDados();
    }
}

async function saveDados() {
    await storage.saveDados(dados);
}

function logActivity(action) {
    dados.logs.push({ usuario: currentUser.usuario, action, timestamp: new Date().toLocaleString('pt-BR') });
    if (dados.logs.length > 200) dados.logs = dados.logs.slice(-200);
}

// --- Auth State ---
let currentUser = null;
let currentMonth = new Date();
let mensMonth = new Date();
let filtroSport = 'todos';

// --- Login ---
document.getElementById('form-login').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await loadDados();
    const user = dados.usuarios.find(u => u.usuario === fd.get('usuario') && u.senha === fd.get('senha'));
    if (!user) { document.getElementById('login-error').style.display = 'block'; return; }
    currentUser = user;
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('app-container').style.display = 'flex';
    document.getElementById('user-label').textContent = `👤 ${user.usuario} (${user.tipo})`;
    document.getElementById('nav-admin').style.display = user.tipo === 'admin' ? '' : 'none';
    // Reset to dashboard on login
    document.querySelectorAll('.sidebar a').forEach(l => l.classList.remove('active'));
    document.querySelector('[data-page="dashboard"]').classList.add('active');
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-dashboard').classList.add('active');
    logActivity('Login'); await saveDados();
    renderDashboard();
});

document.getElementById('btn-logout').onclick = () => {
    currentUser = null;
    document.getElementById('app-container').style.display = 'none';
    document.getElementById('login-screen').style.display = 'flex';
    document.getElementById('form-login').reset();
    document.getElementById('login-error').style.display = 'none';
};

// --- Navigation ---
document.querySelectorAll('.sidebar a').forEach(link => {
    link.addEventListener('click', e => {
        e.preventDefault();
        document.querySelectorAll('.sidebar a').forEach(l => l.classList.remove('active'));
        link.classList.add('active');
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        document.getElementById('page-' + link.dataset.page).classList.add('active');
        if (link.dataset.page === 'dashboard') renderDashboard();
        if (link.dataset.page === 'alunos') renderAlunos();
        if (link.dataset.page === 'mensalidades') renderMensalidades();
        if (link.dataset.page === 'gastos') renderGastos();
        if (link.dataset.page === 'admin') renderAdmin();
    });
});

// --- Modal ---
const modalOverlay = document.getElementById('modal-overlay');
const modalContent = document.getElementById('modal-content');
function openModal(html) { modalContent.innerHTML = html; modalOverlay.classList.add('active'); }
function closeModal() { modalOverlay.classList.remove('active'); }
document.getElementById('modal-close').onclick = closeModal;
modalOverlay.addEventListener('click', e => { if (e.target === modalOverlay) closeModal(); });

// --- Admin ---
document.getElementById('btn-add-user').onclick = () => openModal(`
    <h2>Novo Usuário</h2>
    <form id="form-new-user">
        <div class="form-group"><label>Usuário</label><input name="usuario" required></div>
        <div class="form-group"><label>Senha</label><input name="senha" type="password" required></div>
        <div class="form-group"><label>Tipo</label><select name="tipo"><option value="usuario">Usuário</option><option value="admin">Admin</option></select></div>
        <button class="btn" type="submit">Criar</button>
    </form>
`);

function renderAdmin() {
    const tbody = document.querySelector('#table-users tbody');
    tbody.innerHTML = dados.usuarios.map(u => `<tr>
        <td>${u.usuario}</td><td><span class="badge ${u.tipo==='admin'?'badge-pago':'badge-pendente'}">${u.tipo}</span></td>
        <td>${u.id !== '1' ? `<button class="btn btn-sm btn-gray" onclick="deleteUser('${u.id}')">Excluir</button> <button class="btn btn-sm btn-green" onclick="resetSenha('${u.id}')">Reset Senha</button>` : '<em>conta master</em>'}</td>
    </tr>`).join('');

    document.getElementById('activity-log').innerHTML = dados.logs.slice().reverse().slice(0, 50).map(l =>
        `<div style="padding:5px 0;border-bottom:1px solid #2a2a4a;font-size:0.85em;"><strong>${l.usuario}</strong> — ${l.action} <span style="color:#666;float:right;">${l.timestamp}</span></div>`
    ).join('');
}

window.deleteUser = async id => {
    if (!confirm('Excluir este usuário?')) return;
    dados.usuarios = dados.usuarios.filter(u => u.id !== id);
    logActivity(`Excluiu usuário`);
    await saveDados();
    renderAdmin();
};

window.resetSenha = id => {
    const novaSenha = prompt('Digite a nova senha para este usuário:');
    if (!novaSenha) return;
    const user = dados.usuarios.find(u => u.id === id);
    if (user) { user.senha = novaSenha; logActivity(`Reset senha de ${user.usuario}`); saveDados(); alert('Senha alterada!'); }
};

// VIP password change
document.getElementById('form-change-vip').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    if (fd.get('senhaAtual') !== dados.senhaVIP) return alert('Senha VIP atual incorreta!');
    dados.senhaVIP = fd.get('novaSenha');
    logActivity('Alterou senha VIP');
    await saveDados();
    alert('Senha VIP alterada com sucesso!');
    e.target.reset();
});

// New user form
document.addEventListener('submit', async e => {
    if (e.target.id === 'form-new-user') {
        e.preventDefault();
        const fd = new FormData(e.target);
        if (dados.usuarios.some(u => u.usuario === fd.get('usuario'))) return alert('Usuário já existe!');
        dados.usuarios.push({ id: Date.now().toString(), usuario: fd.get('usuario'), senha: fd.get('senha'), tipo: fd.get('tipo') });
        logActivity(`Criou usuário: ${fd.get('usuario')}`);
        await saveDados();
        closeModal();
        renderAdmin();
    }
});

// --- Alunos ---
document.getElementById('btn-add-aluno').onclick = () => openModal(`
    <h2>Novo Aluno</h2>
    <form id="form-aluno">
        <div class="form-group"><label>Nome</label><input name="nome" required></div>
        <div class="form-group"><label>Telefone</label><input name="telefone"></div>
        <div class="form-group"><label>Modalidades</label>
            <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:5px;">
                <label><input type="checkbox" name="modalidades" value="Kung Fu"> Kung Fu</label>
                <label><input type="checkbox" name="modalidades" value="Taichi"> Taichi</label>
                <label><input type="checkbox" name="modalidades" value="Yoga"> Yoga</label>
                <label><input type="checkbox" name="modalidades" value="Karate"> Karate</label>
            </div>
        </div>
        <div class="form-group"><label>Plano</label><select name="plano"><option>Mensal</option><option>Trimestral</option><option>Semestral</option><option>Anual</option></select></div>
        <div class="form-group"><label>Valor (R$)</label><input name="valor" type="number" step="0.01" required></div>
        <button class="btn" type="submit">Salvar</button>
    </form>
`);

document.addEventListener('submit', async e => {
    if (e.target.id === 'form-aluno') {
        e.preventDefault();
        const fd = new FormData(e.target);
        const modalidades = fd.getAll('modalidades');
        dados.alunos.push({ id: Date.now().toString(), nome: fd.get('nome'), telefone: fd.get('telefone'), modalidades, plano: fd.get('plano'), valor: parseFloat(fd.get('valor')) });
        logActivity(`Cadastrou aluno: ${fd.get('nome')}`);
        await saveDados();
        closeModal();
        renderAlunos();
    }
    if (e.target.id === 'form-gasto') {
        e.preventDefault();
        const fd = new FormData(e.target);
        dados.gastos.push({ id: Date.now().toString(), descricao: fd.get('descricao'), valor: parseFloat(fd.get('valor')), data: fd.get('data'), categoria: fd.get('categoria') });
        logActivity(`Adicionou gasto: ${fd.get('descricao')}`);
        await saveDados();
        closeModal();
        renderGastos();
    }
    if (e.target.id === 'form-pagamento') {
        e.preventDefault();
        const fd = new FormData(e.target);
        const pag = { alunoId: fd.get('alunoId'), mes: fd.get('mes'), dataPagamento: fd.get('dataPagamento') };
        const aluno = dados.alunos.find(a => a.id === fd.get('alunoId'));
        const file = e.target.querySelector('[name=comprovante]').files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = async () => {
                const compId = 'comp_' + Date.now();
                dados.comprovantes[compId] = { data: reader.result, name: file.name, type: file.type };
                pag.comprovanteId = compId;
                dados.pagamentos.push(pag);
                logActivity(`Registrou pgto: ${aluno?.nome || ''} - ${fd.get('mes')}`);
                await saveDados();
                closeModal();
                renderMensalidades();
            };
            reader.readAsDataURL(file);
            return;
        }
        dados.pagamentos.push(pag);
        logActivity(`Registrou pgto: ${aluno?.nome || ''} - ${fd.get('mes')}`);
        await saveDados();
        closeModal();
        renderMensalidades();
    }
});

function renderAlunos() {
    const tbody = document.querySelector('#table-alunos tbody');
    tbody.innerHTML = dados.alunos.map(a => `<tr>
        <td>${a.nome}</td><td>${a.telefone || '-'}</td><td>${(a.modalidades || []).join(', ') || '-'}</td><td>${a.plano}</td><td>R$ ${a.valor.toFixed(2)}</td>
        <td><button class="btn btn-sm btn-green" onclick="editAluno('${a.id}')">Editar</button> <button class="btn btn-sm btn-gray" onclick="deleteAluno('${a.id}')">Excluir</button></td>
    </tr>`).join('');
}

window.editAluno = id => {
    const a = dados.alunos.find(x => x.id === id);
    if (!a) return;
    const mods = a.modalidades || [];
    openModal(`
        <h2>Editar Aluno</h2>
        <form id="form-edit-aluno">
            <input type="hidden" name="id" value="${a.id}">
            <div class="form-group"><label>Nome</label><input name="nome" value="${a.nome}" required></div>
            <div class="form-group"><label>Telefone</label><input name="telefone" value="${a.telefone || ''}"></div>
            <div class="form-group"><label>Modalidades</label>
                <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:5px;">
                    <label><input type="checkbox" name="modalidades" value="Kung Fu" ${mods.includes('Kung Fu')?'checked':''}> Kung Fu</label>
                    <label><input type="checkbox" name="modalidades" value="Taichi" ${mods.includes('Taichi')?'checked':''}> Taichi</label>
                    <label><input type="checkbox" name="modalidades" value="Yoga" ${mods.includes('Yoga')?'checked':''}> Yoga</label>
                    <label><input type="checkbox" name="modalidades" value="Karate" ${mods.includes('Karate')?'checked':''}> Karate</label>
                </div>
            </div>
            <div class="form-group"><label>Plano</label><select name="plano"><option ${a.plano==='Mensal'?'selected':''}>Mensal</option><option ${a.plano==='Trimestral'?'selected':''}>Trimestral</option><option ${a.plano==='Semestral'?'selected':''}>Semestral</option><option ${a.plano==='Anual'?'selected':''}>Anual</option></select></div>
            <div class="form-group"><label>Valor (R$)</label><input name="valor" type="number" step="0.01" value="${a.valor}" required></div>
            <button class="btn" type="submit">Salvar</button>
        </form>
    `);
};

window.deleteAluno = async id => {
    if (currentUser.tipo !== 'admin') return alert('Apenas administradores podem excluir alunos.');
    if (!confirm('Excluir este aluno?')) return;
    const aluno = dados.alunos.find(a => a.id === id);
    dados.alunos = dados.alunos.filter(a => a.id !== id);
    logActivity(`Excluiu aluno: ${aluno?.nome || ''}`);
    await saveDados();
    renderAlunos();
};

document.addEventListener('submit', async e => {
    if (e.target.id === 'form-edit-aluno') {
        e.preventDefault();
        const fd = new FormData(e.target);
        const id = fd.get('id');
        const aluno = dados.alunos.find(a => a.id === id);
        if (aluno) {
            aluno.nome = fd.get('nome');
            aluno.telefone = fd.get('telefone');
            aluno.modalidades = fd.getAll('modalidades');
            aluno.plano = fd.get('plano');
            aluno.valor = parseFloat(fd.get('valor'));
            logActivity(`Editou aluno: ${aluno.nome}`);
            await saveDados();
        }
        closeModal();
        renderAlunos();
    }
}, true);

// --- Mensalidades ---
function monthKey(date) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}`; }
function monthLabel(date) { return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); }

function renderMensalidades() {
    document.getElementById('month-label-mens').textContent = monthLabel(mensMonth);
    const key = monthKey(mensMonth);
    const tbody = document.querySelector('#table-mensalidades tbody');

    tbody.innerHTML = dados.alunos.map(a => {
        const pag = dados.pagamentos.find(p => p.alunoId === a.id && p.mes === key);
        const status = pag ? 'pago' : 'pendente';
        return `<tr>
            <td>${a.nome}</td>
            <td>R$ ${a.valor.toFixed(2)}</td>
            <td><span class="badge badge-${status}">${status === 'pago' ? 'Pago' : 'Pendente'}</span></td>
            <td>${pag ? pag.dataPagamento : '-'}</td>
            <td>${pag && pag.comprovanteId ? `<img class="comprovante-thumb" onclick="viewComprovante('${pag.comprovanteId}')" src="${dados.comprovantes[pag.comprovanteId]?.data || ''}">` : '-'}</td>
            <td>${!pag ? `<button class="btn btn-sm btn-green" onclick="marcarPago('${a.id}','${key}')">Registrar Pgto</button>` : `<button class="btn btn-sm btn-gray" onclick="cancelarPago('${a.id}','${key}')">Cancelar</button>`}</td>
        </tr>`;
    }).join('');
}

window.marcarPago = (alunoId, mes) => openModal(`
    <h2>Registrar Pagamento</h2>
    <form id="form-pagamento">
        <input type="hidden" name="alunoId" value="${alunoId}">
        <input type="hidden" name="mes" value="${mes}">
        <div class="form-group"><label>Data do Pagamento</label><input name="dataPagamento" type="date" required></div>
        <div class="form-group"><label>Comprovante (imagem/PDF)</label><input name="comprovante" type="file" accept="image/*,.pdf"></div>
        <button class="btn btn-green" type="submit">Confirmar</button>
    </form>
`);

window.cancelarPago = async (alunoId, mes) => {
    if (!confirm('Cancelar este pagamento?')) return;
    const aluno = dados.alunos.find(a => a.id === alunoId);
    dados.pagamentos = dados.pagamentos.filter(p => !(p.alunoId === alunoId && p.mes === mes));
    logActivity(`Cancelou pgto: ${aluno?.nome || ''} - ${mes}`);
    await saveDados();
    renderMensalidades();
};

window.viewComprovante = (key) => {
    const comp = dados.comprovantes[key];
    if (!comp) return;
    if (comp.type === 'application/pdf') {
        openModal(`<embed src="${comp.data}" width="100%" height="500px" type="application/pdf">`);
    } else {
        openModal(`<img src="${comp.data}" style="width:100%;border-radius:8px;">`);
    }
};

document.getElementById('prev-month-mens').onclick = () => { mensMonth.setMonth(mensMonth.getMonth()-1); renderMensalidades(); };
document.getElementById('next-month-mens').onclick = () => { mensMonth.setMonth(mensMonth.getMonth()+1); renderMensalidades(); };

// --- Gastos ---
document.getElementById('btn-add-gasto').onclick = () => openModal(`
    <h2>Novo Gasto</h2>
    <form id="form-gasto">
        <div class="form-group"><label>Descrição</label><input name="descricao" required></div>
        <div class="form-group"><label>Valor (R$)</label><input name="valor" type="number" step="0.01" required></div>
        <div class="form-group"><label>Data</label><input name="data" type="date" required></div>
        <div class="form-group"><label>Categoria</label><select name="categoria"><option>Aluguel</option><option>Energia</option><option>Água</option><option>Material</option><option>Manutenção</option><option>Outros</option></select></div>
        <button class="btn" type="submit">Salvar</button>
    </form>
`);

function renderGastos() {
    const tbody = document.querySelector('#table-gastos tbody');
    tbody.innerHTML = dados.gastos.map(g => `<tr>
        <td>${g.descricao}</td><td>R$ ${g.valor.toFixed(2)}</td><td>${g.data}</td><td>${g.categoria}</td>
        <td><button class="btn btn-sm btn-gray" onclick="deleteGasto('${g.id}')">Excluir</button></td>
    </tr>`).join('');
    const total = dados.gastos.reduce((s, g) => s + g.valor, 0);
    document.getElementById('total-gastos').innerHTML = `<strong>Total de Gastos: R$ ${total.toFixed(2)}</strong>`;
}

window.deleteGasto = async id => {
    if (!confirm('Excluir este gasto?')) return;
    dados.gastos = dados.gastos.filter(g => g.id !== id);
    logActivity('Excluiu gasto');
    await saveDados();
    renderGastos();
};

// --- Dashboard ---
function getAlunosFiltrados() {
    if (filtroSport === 'todos') return dados.alunos;
    return dados.alunos.filter(a => (a.modalidades || []).includes(filtroSport));
}

function renderDashboard() {
    const key = monthKey(currentMonth);
    const alunos = getAlunosFiltrados();
    const pagos = dados.pagamentos.filter(p => p.mes === key && alunos.find(a => a.id === p.alunoId)).length;
    const pendentes = alunos.length - pagos;
    const receita = dados.pagamentos.filter(p => p.mes === key && alunos.find(a => a.id === p.alunoId)).reduce((s, p) => {
        const al = alunos.find(a => a.id === p.alunoId);
        return s + (al ? al.valor : 0);
    }, 0);
    const totalGastos = dados.gastos.filter(g => g.data && g.data.startsWith(key)).reduce((s, g) => s + g.valor, 0);

    document.getElementById('stats').innerHTML = `
        <div class="stat-card"><div class="number">${alunos.length}</div><div class="label">Alunos</div></div>
        <div class="stat-card"><div class="number" style="color:#27ae60">${pagos}</div><div class="label">Pagos</div></div>
        <div class="stat-card"><div class="number">${pendentes}</div><div class="label">Pendentes</div></div>
        <div class="stat-card"><div class="number" style="color:#27ae60">R$ ${receita.toFixed(2)}</div><div class="label">Receita</div></div>
        <div class="stat-card"><div class="number" style="color:#f39c12">R$ ${totalGastos.toFixed(2)}</div><div class="label">Gastos</div></div>
    `;

    document.getElementById('current-month-label').textContent = monthLabel(currentMonth);
    document.getElementById('dashboard-grid').innerHTML = alunos.map(a => {
        const pag = dados.pagamentos.find(p => p.alunoId === a.id && p.mes === key);
        const status = pag ? 'pago' : 'pendente';
        return `<div class="grid-card ${status}"><div class="name">${a.nome}</div><div class="status">${status === 'pago' ? '✅ Pago' : '❌ Pendente'}</div></div>`;
    }).join('');
    renderChart();
}

// --- Filter buttons ---
document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        filtroSport = btn.dataset.sport;
        renderDashboard();
    });
});

// --- Chart ---
let chartInstance = null;
function renderChart() {
    const ctx = document.getElementById('chart-receita-gastos');
    if (!ctx) return;
    const labels = [];
    const receitas = [];
    const despesas = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = monthKey(d);
        labels.push(d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }));
        const rec = dados.pagamentos.filter(p => p.mes === key).reduce((s, p) => {
            const al = dados.alunos.find(a => a.id === p.alunoId);
            return s + (al ? al.valor : 0);
        }, 0);
        const gas = dados.gastos.filter(g => g.data && g.data.startsWith(key)).reduce((s, g) => s + g.valor, 0);
        receitas.push(rec);
        despesas.push(gas);
    }
    if (chartInstance) chartInstance.destroy();
    chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                { label: 'Receita', data: receitas, backgroundColor: '#27ae60' },
                { label: 'Despesas', data: despesas, backgroundColor: '#e94560' }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: { color: '#ccc' } } },
            scales: {
                x: { ticks: { color: '#888' }, grid: { color: '#2a2a4a' } },
                y: { ticks: { color: '#888', callback: v => 'R$' + v }, grid: { color: '#2a2a4a' } }
            }
        }
    });
}

document.getElementById('prev-month').onclick = () => { currentMonth.setMonth(currentMonth.getMonth()-1); renderDashboard(); };
document.getElementById('next-month').onclick = () => { currentMonth.setMonth(currentMonth.getMonth()+1); renderDashboard(); };

// --- CSV Import ---
function parseCSV(text) { return text.trim().split('\n').slice(1).map(line => line.split(/[,;]/).map(c => c.trim())); }
function parseTSV(text) { return text.trim().split('\n').map(line => line.split('\t').map(c => c.trim())); }
function nomeExiste(nome) { return dados.alunos.some(a => a.nome.toLowerCase().trim() === nome.toLowerCase().trim()); }
function showImportLog(msg) { document.getElementById('import-log').innerHTML = `<div style="padding:10px;background:#16213e;border-radius:8px;">${msg}</div>`; }

function importarAlunos(rows) {
    let importados = 0, duplicados = 0;
    rows.forEach(([nome, telefone, modalidades, plano, valor]) => {
        if (!nome) return;
        if (nomeExiste(nome)) { duplicados++; return; }
        const mods = modalidades ? modalidades.split('/').map(m => m.trim()).filter(Boolean) : [];
        dados.alunos.push({ id: Date.now().toString() + Math.random(), nome, telefone: telefone || '', modalidades: mods, plano: plano || 'Mensal', valor: parseFloat(valor) || 0 });
        importados++;
    });
    return { importados, duplicados };
}

document.getElementById('btn-import-sheets').onclick = async () => {
    const text = document.getElementById('sheets-paste').value;
    if (!text.trim()) return alert('Cole os dados do Google Sheets primeiro');
    let rows = parseTSV(text);
    if (rows.length > 0 && rows[0][0].toLowerCase().includes('nome')) rows.shift();
    const { importados, duplicados } = importarAlunos(rows);
    logActivity(`Importou ${importados} alunos via Sheets`);
    await saveDados();
    showImportLog(`✅ <strong>${importados}</strong> alunos importados. ${duplicados > 0 ? `⚠️ <strong>${duplicados}</strong> ignorados (nome duplicado).` : ''}`);
    document.getElementById('sheets-paste').value = '';
};

document.getElementById('btn-import-alunos').onclick = () => {
    const file = document.getElementById('csv-alunos').files[0];
    if (!file) return alert('Selecione um arquivo CSV');
    const reader = new FileReader();
    reader.onload = async () => {
        const rows = parseCSV(reader.result);
        const { importados, duplicados } = importarAlunos(rows);
        logActivity(`Importou ${importados} alunos via CSV`);
        await saveDados();
        showImportLog(`✅ <strong>${importados}</strong> alunos importados. ${duplicados > 0 ? `⚠️ <strong>${duplicados}</strong> ignorados (nome duplicado).` : ''}`);
    };
    reader.readAsText(file);
};

document.getElementById('btn-import-gastos').onclick = () => {
    const file = document.getElementById('csv-gastos').files[0];
    if (!file) return alert('Selecione um arquivo CSV');
    const reader = new FileReader();
    reader.onload = async () => {
        const rows = parseCSV(reader.result);
        let count = 0;
        rows.forEach(([descricao, valor, data, categoria]) => {
            if (descricao) {
                let dataFmt = data || '';
                if (dataFmt.includes('/')) { const [d, m, y] = dataFmt.split('/'); dataFmt = `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`; }
                dados.gastos.push({ id: Date.now().toString() + Math.random(), descricao, valor: parseFloat(valor) || 0, data: dataFmt, categoria: categoria || 'Outros' });
                count++;
            }
        });
        logActivity(`Importou ${count} gastos via CSV`);
        await saveDados();
        showImportLog(`✅ <strong>${count}</strong> gastos importados.`);
    };
    reader.readAsText(file);
};
