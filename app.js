// Associação Taichi - Yoga - Kung Fu: controle de mensalidades.
// Login pelo Firebase Authentication e dados compartilhados no Firestore.
// Quem pode ler e gravar cada coleção está definido em firestore.rules.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {
    getAuth, initializeAuth, inMemoryPersistence, connectAuthEmulator, onAuthStateChanged,
    signInWithEmailAndPassword, signOut, sendPasswordResetEmail, createUserWithEmailAndPassword, updateProfile
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import {
    getFirestore, connectFirestoreEmulator, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
    addDoc, onSnapshot, writeBatch, query, orderBy, limit, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { firebaseConfig, useEmulator, isConfigured } from './firebase-config.js';

const $ = id => document.getElementById(id);

if (!isConfigured) {
    $('login-error').textContent = 'O Firebase ainda não foi configurado. Veja o arquivo SETUP-FIREBASE.md.';
    $('login-error').style.display = 'block';
    $('form-login').querySelector('button').disabled = true;
    throw new Error('Firebase não configurado (firebase-config.js)');
}

// --- Firebase ---
const config = useEmulator
    ? { apiKey: 'demo-key', projectId: 'demo-associacao', authDomain: 'demo-associacao.firebaseapp.com' }
    : firebaseConfig;
const app = initializeApp(config);
const auth = getAuth(app);
const db = getFirestore(app);
// Segunda instância usada só para criar contas de novos usuários sem deslogar o admin.
const appSecundario = initializeApp(config, 'criar-usuarios');
const authSecundario = initializeAuth(appSecundario, { persistence: inMemoryPersistence });

if (useEmulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectAuthEmulator(authSecundario, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', Number(localStorage.getItem('associacao.emulator.firestorePort')) || 8080);
}

// --- Estado ---
let dados = { alunos: [], pagamentos: [], gastos: [] };
let currentUser = null;
let currentMonth = new Date();
let mensMonth = new Date();
let filtroSport = 'todos';
let pararListeners = [];
let acabouDeEntrar = false;
let erroLoginPendente = '';
let solicitacoes = [];
let chartInstance = null;

// --- Utilitários ---
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = v => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const novoId = () => doc(collection(db, 'alunos')).id;
const pagamentoId = (alunoId, mes) => `${alunoId}_${mes}`;

function mostrarErro(e) {
    console.error(e);
    const msgs = {
        'permission-denied': 'Você não tem permissão para esta ação.',
        'unavailable': 'Sem conexão com o servidor. Verifique a internet.',
    };
    alert(msgs[e?.code] || e?.message || 'Erro inesperado.');
}

function logActivity(action) {
    if (!currentUser) return;
    addDoc(collection(db, 'logs'), { usuario: currentUser.email, action: String(action).slice(0, 200), criadoEm: serverTimestamp() })
        .catch(e => console.error('log', e));
}

async function gravarEmLotes(ops) {
    for (let i = 0; i < ops.length; i += 400) {
        const lote = writeBatch(db);
        ops.slice(i, i + 400).forEach(o => lote.set(doc(db, o.col, o.id), o.data));
        await lote.commit();
    }
}

function limparAluno(a) {
    return {
        nome: String(a.nome || '').trim().slice(0, 120),
        telefone: String(a.telefone || '').trim().slice(0, 40),
        modalidades: (Array.isArray(a.modalidades) ? a.modalidades : []).map(String).slice(0, 10),
        plano: String(a.plano || 'Mensal').slice(0, 20),
        valor: Number.isFinite(Number(a.valor)) ? Number(a.valor) : 0,
    };
}

function limparGasto(g) {
    return {
        descricao: String(g.descricao || '').trim().slice(0, 200),
        valor: Number.isFinite(Number(g.valor)) ? Number(g.valor) : 0,
        data: String(g.data || '').slice(0, 10),
        categoria: String(g.categoria || 'Outros').slice(0, 40),
    };
}

// --- Ícones, tema claro/escuro e menu no celular ---
const svg = corpo => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${corpo}</svg>`;
const ICONES = {
    olho: svg('<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
    olhoFechado: svg('<path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'),
    sol: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>'),
    lua: svg('<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'),
};

const corTema = nome => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();

function aplicarTema(tema) {
    document.documentElement.dataset.tema = tema;
    const escuro = tema === 'escuro';
    document.querySelectorAll('.btn-tema').forEach(b => {
        b.innerHTML = escuro ? ICONES.sol : ICONES.lua;
        b.title = b.ariaLabel = escuro ? 'Usar tema claro' : 'Usar tema escuro';
    });
    if (chartInstance) renderChart();
}

document.querySelectorAll('.btn-tema').forEach(b => b.addEventListener('click', () => {
    const novo = document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro';
    localStorage.setItem('associacao.tema', novo);
    aplicarTema(novo);
}));
aplicarTema(document.documentElement.dataset.tema || 'claro');

$('btn-menu').onclick = () => $('sidebar').classList.toggle('aberto');

// --- Login ---
function mostrarTelaLogin(qual) {
    $('form-login').style.display = qual === 'login' ? '' : 'none';
    $('form-cadastro').style.display = qual === 'cadastro' ? '' : 'none';
    $('aguardando').style.display = qual === 'aguardando' ? '' : 'none';
}

function mostrarLogin() {
    $('app-container').style.display = 'none';
    $('login-screen').style.display = 'flex';
    $('form-login').reset();
    $('form-cadastro').reset();
    $('cadastro-error').style.display = 'none';
    mostrarTelaLogin('login');
    $('login-error').textContent = erroLoginPendente;
    $('login-error').style.display = erroLoginPendente ? 'block' : 'none';
    erroLoginPendente = '';
}

function mostrarAguardando(msg) {
    $('app-container').style.display = 'none';
    $('login-screen').style.display = 'flex';
    $('aguardando-msg').textContent = msg;
    mostrarTelaLogin('aguardando');
}

// Mostrar/ocultar senha (botão de olho ao lado dos campos de senha)
document.querySelectorAll('.toggle-senha').forEach(btn => {
    btn.innerHTML = ICONES.olho;
    btn.addEventListener('click', () => {
        const input = btn.parentElement.querySelector('input');
        const mostrar = input.type === 'password';
        input.type = mostrar ? 'text' : 'password';
        btn.innerHTML = mostrar ? ICONES.olhoFechado : ICONES.olho;
        btn.classList.toggle('ativo', mostrar);
        btn.title = btn.ariaLabel = mostrar ? 'Ocultar senha' : 'Mostrar senha';
        input.focus();
    });
});

$('btn-ir-cadastro').onclick = e => { e.preventDefault(); $('login-error').style.display = 'none'; mostrarTelaLogin('cadastro'); };
$('btn-ir-login').onclick = e => { e.preventDefault(); mostrarTelaLogin('login'); };
$('btn-sair-aguardando').onclick = () => signOut(auth);

// Cadastro: cria a conta no Firebase Auth; o pedido de acesso (solicitacoes/{uid})
// é criado em onAuthStateChanged, e um admin aprova ou recusa.
let nomeCadastro = '';
$('form-cadastro').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const erroEl = $('cadastro-error');
    erroEl.style.display = 'none';
    if (fd.get('senha') !== fd.get('senha2')) {
        erroEl.textContent = 'As senhas não são iguais.';
        erroEl.style.display = 'block';
        return;
    }
    const botao = e.target.querySelector('button[type=submit]');
    botao.disabled = true;
    nomeCadastro = String(fd.get('nome')).trim().slice(0, 80);
    try {
        const cred = await createUserWithEmailAndPassword(auth, String(fd.get('email')).trim().toLowerCase(), fd.get('senha'));
        updateProfile(cred.user, { displayName: nomeCadastro }).catch(err => console.error(err));
    } catch (err) {
        console.error(err);
        const msgs = {
            'auth/email-already-in-use': 'Já existe uma conta com este e-mail. Use "Já tenho conta" para entrar ou "Esqueci minha senha".',
            'auth/invalid-email': 'E-mail inválido.',
            'auth/weak-password': 'Senha fraca: use pelo menos 6 caracteres.',
            'auth/operation-not-allowed': 'O cadastro está desativado no Firebase.',
            'auth/admin-restricted-operation': 'O cadastro está desativado no Firebase.',
        };
        erroEl.textContent = msgs[err.code] || 'Não foi possível criar a conta. Tente de novo.';
        erroEl.style.display = 'block';
        nomeCadastro = '';
    } finally {
        botao.disabled = false;
    }
});

// Usuário logado sem perfil em /usuarios: mostra a situação do pedido de acesso (e o cria se não existir).
async function tratarSemAcesso(user) {
    const ref = doc(db, 'solicitacoes', user.uid);
    try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
            const s = snap.data();
            if (s.status === 'recusado') {
                mostrarAguardando('Seu pedido de acesso foi recusado. Se achar que é um engano, fale com a administração da associação.');
            } else {
                mostrarAguardando(`Olá, ${s.nome}! Seu cadastro foi recebido e está aguardando aprovação de um administrador. Volte mais tarde.`);
            }
            return;
        }
        const nome = (nomeCadastro || user.displayName || user.email.split('@')[0]).slice(0, 80);
        await setDoc(ref, { nome, email: user.email, status: 'pendente', criadoEm: serverTimestamp() });
        nomeCadastro = '';
        mostrarAguardando(`Cadastro feito, ${nome}! Agora um administrador precisa aprovar seu acesso. Volte mais tarde.`);
    } catch (e) {
        console.error('solicitacao', e);
        erroLoginPendente = 'Este e-mail não tem acesso ao sistema. Fale com o administrador.';
        await signOut(auth);
    }
}

function mostrarApp() {
    $('login-screen').style.display = 'none';
    $('app-container').style.display = 'flex';
    $('user-label').textContent = `${currentUser.nome || currentUser.email} · ${currentUser.tipo === 'admin' ? 'Admin' : 'Usuário'}`;
    $('nav-admin').style.display = currentUser.tipo === 'admin' ? '' : 'none';
    irPara('dashboard');
}

onAuthStateChanged(auth, async user => {
    pararListeners.forEach(f => f());
    pararListeners = [];
    dados = { alunos: [], pagamentos: [], gastos: [] };
    solicitacoes = [];
    $('badge-solicitacoes').style.display = 'none';
    currentUser = null;
    if (!user) { mostrarLogin(); return; }

    let perfil = null;
    try {
        const snap = await getDoc(doc(db, 'usuarios', user.uid));
        if (snap.exists()) perfil = snap.data();
    } catch (e) { console.error('perfil', e); }

    if (!perfil) {
        acabouDeEntrar = false;
        await tratarSemAcesso(user);
        return;
    }
    currentUser = { uid: user.uid, email: user.email, nome: perfil.nome, tipo: perfil.tipo };
    if (acabouDeEntrar) { logActivity('Login'); acabouDeEntrar = false; }
    iniciarListeners();
    mostrarApp();
});

$('form-login').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    $('login-error').style.display = 'none';
    try {
        acabouDeEntrar = true;
        await signInWithEmailAndPassword(auth, String(fd.get('email')).trim(), fd.get('senha'));
    } catch (err) {
        acabouDeEntrar = false;
        console.error(err);
        $('login-error').textContent = err.code === 'auth/too-many-requests'
            ? 'Muitas tentativas. Aguarde alguns minutos ou redefina a senha.'
            : 'E-mail ou senha incorretos.';
        $('login-error').style.display = 'block';
    }
});

$('btn-esqueci').onclick = async e => {
    e.preventDefault();
    const email = String(new FormData($('form-login')).get('email') || '').trim();
    if (!email) return alert('Digite seu e-mail no campo acima e clique de novo em "Esqueci minha senha".');
    try { await sendPasswordResetEmail(auth, email); } catch (err) { console.error(err); }
    alert('Se este e-mail tiver acesso, você vai receber um link para criar uma nova senha. Confira também o spam.');
};

$('btn-logout').onclick = () => signOut(auth);

// --- Dados em tempo real ---
function iniciarListeners() {
    const ordenar = {
        alunos: l => l.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
        gastos: l => l.sort((a, b) => (b.data || '').localeCompare(a.data || '')),
        pagamentos: l => l,
    };
    pararListeners = Object.keys(ordenar).map(col => onSnapshot(collection(db, col), snap => {
        dados[col] = ordenar[col](snap.docs.map(d => ({ id: d.id, ...d.data() })));
        renderPaginaAtual();
    }, mostrarErro));

    if (currentUser.tipo === 'admin') {
        pararListeners.push(onSnapshot(collection(db, 'solicitacoes'), snap => {
            solicitacoes = snap.docs.map(d => ({ id: d.id, ...d.data() }))
                .sort((a, b) => (a.status === 'pendente' ? 0 : 1) - (b.status === 'pendente' ? 0 : 1) || (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
            const pendentes = solicitacoes.filter(s => s.status === 'pendente').length;
            $('badge-solicitacoes').textContent = pendentes;
            $('badge-solicitacoes').style.display = pendentes ? '' : 'none';
            renderSolicitacoes();
        }, e => console.error('solicitacoes', e)));
    }
}

// --- Administração: solicitações de acesso ---

function renderSolicitacoes() {
    const tbody = document.querySelector('#table-solicitacoes tbody');
    $('sem-solicitacoes').style.display = solicitacoes.length ? 'none' : '';
    $('table-solicitacoes').style.display = solicitacoes.length ? '' : 'none';
    tbody.innerHTML = solicitacoes.map(s => `<tr>
        <td>${esc(s.nome)}</td><td>${esc(s.email)}</td>
        <td><span class="badge ${s.status === 'pendente' ? 'badge-aviso' : 'badge-pendente'}">${s.status === 'pendente' ? 'Aguardando' : 'Recusado'}</span></td>
        <td>
            <button class="btn btn-sm btn-green" data-sol="usuario" data-id="${esc(s.id)}">Aprovar como usuário</button>
            <button class="btn btn-sm btn-green" data-sol="admin" data-id="${esc(s.id)}">Aprovar como admin</button>
            ${s.status === 'pendente'
                ? `<button class="btn btn-sm btn-gray" data-sol="recusar" data-id="${esc(s.id)}">Recusar</button>`
                : `<button class="btn btn-sm btn-gray" data-sol="apagar" data-id="${esc(s.id)}">Apagar</button>`}
        </td>
    </tr>`).join('');
}

$('table-solicitacoes').addEventListener('click', async e => {
    const btn = e.target.closest('button[data-sol]');
    if (!btn) return;
    const s = solicitacoes.find(x => x.id === btn.dataset.id);
    if (!s) return;
    const acao = btn.dataset.sol;
    try {
        if (acao === 'usuario' || acao === 'admin') {
            if (!confirm(`Aprovar ${s.email} como ${acao}?`)) return;
            const lote = writeBatch(db);
            lote.set(doc(db, 'usuarios', s.id), { nome: String(s.nome || '').slice(0, 80), email: s.email, tipo: acao, criadoEm: serverTimestamp() });
            lote.delete(doc(db, 'solicitacoes', s.id));
            await lote.commit();
            logActivity(`Aprovou ${s.email} como ${acao}`);
            renderAdmin();
        }
        if (acao === 'recusar') {
            if (!confirm(`Recusar o acesso de ${s.email}?`)) return;
            await updateDoc(doc(db, 'solicitacoes', s.id), { status: 'recusado' });
            logActivity(`Recusou acesso de ${s.email}`);
        }
        if (acao === 'apagar') {
            if (!confirm(`Apagar a solicitação recusada de ${s.email}? A pessoa poderá pedir acesso de novo ao entrar.`)) return;
            await deleteDoc(doc(db, 'solicitacoes', s.id));
        }
    } catch (err) { mostrarErro(err); }
});

// --- Navegação ---
const renderizadores = {
    dashboard: () => renderDashboard(),
    alunos: () => renderAlunos(),
    mensalidades: () => renderMensalidades(),
    gastos: () => renderGastos(),
    admin: () => renderAdmin(),
};

function paginaAtual() { return document.querySelector('.sidebar a.active')?.dataset.page; }
function renderPaginaAtual() { const p = paginaAtual(); if (p && p !== 'admin') renderizadores[p]?.(); }

function irPara(page) {
    $('sidebar').classList.remove('aberto');
    document.querySelectorAll('.sidebar a').forEach(l => l.classList.toggle('active', l.dataset.page === page));
    document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === 'page-' + page));
    renderizadores[page]?.();
}

document.querySelectorAll('.sidebar a').forEach(link => {
    link.addEventListener('click', e => { e.preventDefault(); irPara(link.dataset.page); });
});

// --- Modal ---
const modalOverlay = $('modal-overlay');
const modalContent = $('modal-content');
function openModal(html) { modalContent.innerHTML = html; modalOverlay.classList.add('active'); }
function closeModal() { modalOverlay.classList.remove('active'); }
$('modal-close').onclick = closeModal;
modalOverlay.addEventListener('click', e => { if (e.target === modalOverlay) closeModal(); });

// --- Administração: usuários ---
$('btn-add-user').onclick = () => openModal(`
    <h2>Novo Usuário</h2>
    <form id="form-new-user">
        <div class="form-group"><label>Nome</label><input name="nome" required maxlength="80"></div>
        <div class="form-group"><label>E-mail</label><input name="email" type="email" required></div>
        <div class="form-group"><label>Tipo</label><select name="tipo"><option value="usuario">Usuário</option><option value="admin">Admin</option></select></div>
        <p class="texto-sec texto-peq" style="margin-bottom:16px;">A pessoa recebe um e-mail com um link para criar a própria senha.</p>
        <button class="btn" type="submit">Criar</button>
    </form>
`);

async function criarUsuario(nome, email, tipo) {
    const senhaTemporaria = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('') + 'Aa1!';
    let cred;
    try {
        cred = await createUserWithEmailAndPassword(authSecundario, email, senhaTemporaria);
    } catch (e) {
        if (e.code === 'auth/email-already-in-use') {
            throw new Error('Este e-mail já tem uma conta no Firebase. Exclua essa conta no Console do Firebase (Authentication → Users) e tente de novo.');
        }
        if (e.code === 'auth/operation-not-allowed' || e.code === 'auth/admin-restricted-operation') {
            throw new Error('A criação de contas está desativada no Firebase. Veja o passo 3 do SETUP-FIREBASE.md.');
        }
        if (e.code === 'auth/invalid-email') throw new Error('E-mail inválido.');
        throw e;
    } finally {
        signOut(authSecundario).catch(() => {});
    }
    await setDoc(doc(db, 'usuarios', cred.user.uid), { nome, email, tipo, criadoEm: serverTimestamp() });
    await sendPasswordResetEmail(auth, email);
}

document.addEventListener('submit', async e => {
    if (e.target.id !== 'form-new-user') return;
    e.preventDefault();
    const fd = new FormData(e.target);
    const nome = String(fd.get('nome')).trim();
    const email = String(fd.get('email')).trim().toLowerCase();
    const tipo = fd.get('tipo') === 'admin' ? 'admin' : 'usuario';
    const botao = e.target.querySelector('button');
    botao.disabled = true; botao.textContent = 'Criando...';
    try {
        await criarUsuario(nome, email, tipo);
        logActivity(`Criou usuário: ${email} (${tipo})`);
        closeModal();
        alert(`Usuário criado. ${email} vai receber um e-mail para criar a senha.`);
        renderAdmin();
    } catch (err) {
        mostrarErro(err);
        botao.disabled = false; botao.textContent = 'Criar';
    }
});

let usuariosCache = [];

async function renderAdmin() {
    if (currentUser?.tipo !== 'admin') return;
    renderSolicitacoes();
    const tbody = document.querySelector('#table-users tbody');
    try {
        const snap = await getDocs(collection(db, 'usuarios'));
        usuariosCache = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
        tbody.innerHTML = usuariosCache.map(u => `<tr>
            <td>${esc(u.nome)}</td><td>${esc(u.email)}</td>
            <td><span class="badge badge-papel ${u.tipo === 'admin' ? 'admin' : ''}">${u.tipo === 'admin' ? 'Admin' : 'Usuário'}</span></td>
            <td>${u.id === currentUser.uid ? '<em>você</em>' : `
                <button class="btn btn-sm btn-green" data-acao="tipo" data-id="${esc(u.id)}">${u.tipo === 'admin' ? 'Tornar usuário' : 'Tornar admin'}</button>
                <button class="btn btn-sm btn-green" data-acao="senha" data-id="${esc(u.id)}">Enviar link de senha</button>
                <button class="btn btn-sm btn-gray" data-acao="remover" data-id="${esc(u.id)}">Remover acesso</button>`}</td>
        </tr>`).join('');
    } catch (e) { mostrarErro(e); }

    try {
        const logs = await getDocs(query(collection(db, 'logs'), orderBy('criadoEm', 'desc'), limit(50)));
        $('activity-log').innerHTML = logs.docs.map(d => {
            const l = d.data();
            const quando = l.criadoEm?.toDate ? l.criadoEm.toDate().toLocaleString('pt-BR') : '';
            return `<div class="log-item"><span><strong>${esc(l.usuario)}</strong> — ${esc(l.action)}</span><span class="log-quando">${esc(quando)}</span></div>`;
        }).join('');
    } catch (e) { console.error('logs', e); }

    const temLocal = Boolean(localStorage.getItem('associacao-taichi-dados'));
    $('btn-import-local').style.display = temLocal ? '' : 'none';
}

$('table-users').addEventListener('click', async e => {
    const btn = e.target.closest('button[data-acao]');
    if (!btn) return;
    const u = usuariosCache.find(x => x.id === btn.dataset.id);
    if (!u) return;
    try {
        if (btn.dataset.acao === 'tipo') {
            const novo = u.tipo === 'admin' ? 'usuario' : 'admin';
            if (!confirm(`Mudar ${u.email} para ${novo}?`)) return;
            await updateDoc(doc(db, 'usuarios', u.id), { tipo: novo });
            logActivity(`Mudou ${u.email} para ${novo}`);
        }
        if (btn.dataset.acao === 'senha') {
            await sendPasswordResetEmail(auth, u.email);
            logActivity(`Enviou link de senha para ${u.email}`);
            alert(`Link enviado para ${u.email}.`);
        }
        if (btn.dataset.acao === 'remover') {
            if (!confirm(`Remover o acesso de ${u.email}? A pessoa não vai mais conseguir entrar.`)) return;
            await deleteDoc(doc(db, 'usuarios', u.id));
            logActivity(`Removeu acesso de ${u.email}`);
        }
        renderAdmin();
    } catch (err) { mostrarErro(err); }
});

// --- Administração: importar backup do app antigo ---
async function importarBackup(backup) {
    const ops = [];
    const idSeguro = id => String(id).replace(/[/.]/g, '-');
    const alunoIds = new Map();
    (backup.alunos || []).forEach(a => {
        if (!a?.nome) return;
        const id = idSeguro(a.id || novoId());
        alunoIds.set(String(a.id), id);
        ops.push({ col: 'alunos', id, data: limparAluno(a) });
    });
    (backup.gastos || []).forEach(g => {
        if (!g?.descricao) return;
        ops.push({ col: 'gastos', id: idSeguro(g.id || novoId()), data: limparGasto(g) });
    });

    let comprovantesIgnorados = 0;
    const comprovantes = backup.comprovantes || {};
    const pagamentos = [];
    for (const p of backup.pagamentos || []) {
        const alunoId = alunoIds.get(String(p.alunoId));
        if (!alunoId || !/^\d{4}-\d{2}$/.test(p.mes || '')) continue;
        const pag = { alunoId, mes: p.mes, dataPagamento: String(p.dataPagamento || '').slice(0, 10) };
        const comp = p.comprovanteId && comprovantes[p.comprovanteId];
        if (comp?.data) {
            if (comp.data.length <= LIMITE_COMPROVANTE && /^data:(image\/[\w.+-]+|application\/pdf);base64,/.test(comp.data)) {
                pag.comprovanteId = idSeguro(p.comprovanteId);
                pagamentos.push({ pag, comp: { data: comp.data, name: String(comp.name || '').slice(0, 200), type: String(comp.type || '').slice(0, 100), alunoId, mes: p.mes } });
            } else {
                comprovantesIgnorados++;
                pagamentos.push({ pag });
            }
        } else {
            pagamentos.push({ pag });
        }
    }
    pagamentos.forEach(({ pag }) => ops.push({ col: 'pagamentos', id: pagamentoId(pag.alunoId, pag.mes), data: pag }));

    // Comprovantes são grandes: um por vez, antes dos pagamentos que apontam para eles.
    for (const { pag, comp } of pagamentos) {
        if (comp) await setDoc(doc(db, 'comprovantes', pag.comprovanteId), comp);
    }
    await gravarEmLotes(ops);
    return { alunos: alunoIds.size, gastos: (backup.gastos || []).length, pagamentos: pagamentos.length, comprovantesIgnorados };
}

async function executarImportacaoBackup(texto, origem) {
    let backup;
    try { backup = JSON.parse(texto); } catch { return alert('Arquivo inválido: não é um JSON.'); }
    if (!confirm(`Importar ${backup.alunos?.length || 0} alunos, ${backup.pagamentos?.length || 0} pagamentos e ${backup.gastos?.length || 0} gastos? Itens com o mesmo ID serão substituídos. Usuários e senhas do app antigo não são importados.`)) return;
    try {
        const r = await importarBackup(backup);
        logActivity(`Importou backup (${origem}): ${r.alunos} alunos, ${r.pagamentos} pagamentos, ${r.gastos} gastos`);
        alert(`Importado: ${r.alunos} alunos, ${r.pagamentos} pagamentos, ${r.gastos} gastos.` +
            (r.comprovantesIgnorados ? `\n${r.comprovantesIgnorados} comprovantes eram grandes demais e não foram importados.` : ''));
    } catch (e) { mostrarErro(e); }
}

$('btn-import-backup').onclick = () => {
    const file = $('backup-file').files[0];
    if (!file) return alert('Selecione o arquivo dados.json');
    file.text().then(t => executarImportacaoBackup(t, 'arquivo'));
};

$('btn-import-local').onclick = () => executarImportacaoBackup(localStorage.getItem('associacao-taichi-dados'), 'navegador');

// --- Alunos ---
function opcoesModalidades(selecionadas = []) {
    return ['Kung Fu', 'Taichi', 'Yoga', 'Karate'].map(m =>
        `<label><input type="checkbox" name="modalidades" value="${m}" ${selecionadas.includes(m) ? 'checked' : ''}> ${m}</label>`).join('');
}
function opcoesPlano(atual = 'Mensal') {
    return ['Mensal', 'Trimestral', 'Semestral', 'Anual'].map(p => `<option ${p === atual ? 'selected' : ''}>${p}</option>`).join('');
}
function formAluno(a = {}) {
    return `
        <h2>${a.id ? 'Editar' : 'Novo'} Aluno</h2>
        <form id="form-aluno">
            <input type="hidden" name="id" value="${esc(a.id || '')}">
            <div class="form-group"><label>Nome</label><input name="nome" value="${esc(a.nome || '')}" required maxlength="120"></div>
            <div class="form-group"><label>Telefone</label><input name="telefone" value="${esc(a.telefone || '')}" maxlength="40"></div>
            <div class="form-group"><label>Modalidades</label>
                <div class="opcoes-check">${opcoesModalidades(a.modalidades || [])}</div>
            </div>
            <div class="form-group"><label>Plano</label><select name="plano">${opcoesPlano(a.plano)}</select></div>
            <div class="form-group"><label>Valor (R$)</label><input name="valor" type="number" step="0.01" min="0" value="${esc(a.valor ?? '')}" required></div>
            <button class="btn" type="submit">Salvar</button>
        </form>`;
}

$('btn-add-aluno').onclick = () => openModal(formAluno());

function renderAlunos() {
    const tbody = document.querySelector('#table-alunos tbody');
    tbody.innerHTML = dados.alunos.map(a => `<tr>
        <td>${esc(a.nome)}</td><td>${esc(a.telefone || '-')}</td><td>${esc((a.modalidades || []).join(', ') || '-')}</td><td>${esc(a.plano)}</td><td>R$ ${brl(a.valor)}</td>
        <td><button class="btn btn-sm btn-green" onclick="editAluno('${esc(a.id)}')">Editar</button>
            ${currentUser?.tipo === 'admin' ? `<button class="btn btn-sm btn-gray" onclick="deleteAluno('${esc(a.id)}')">Excluir</button>` : ''}</td>
    </tr>`).join('');
}

window.editAluno = id => {
    const a = dados.alunos.find(x => x.id === id);
    if (a) openModal(formAluno(a));
};

window.deleteAluno = async id => {
    if (currentUser.tipo !== 'admin') return alert('Apenas administradores podem excluir alunos.');
    if (!confirm('Excluir este aluno?')) return;
    const aluno = dados.alunos.find(a => a.id === id);
    try {
        await deleteDoc(doc(db, 'alunos', id));
        logActivity(`Excluiu aluno: ${aluno?.nome || ''}`);
    } catch (e) { mostrarErro(e); }
};

// --- Formulários (aluno, gasto, pagamento) ---
document.addEventListener('submit', async e => {
    const id = e.target.id;
    if (!['form-aluno', 'form-gasto', 'form-pagamento'].includes(id)) return;
    e.preventDefault();
    const fd = new FormData(e.target);
    const botao = e.target.querySelector('button[type=submit]');
    botao.disabled = true;
    try {
        if (id === 'form-aluno') {
            const existente = fd.get('id');
            const aluno = limparAluno({ nome: fd.get('nome'), telefone: fd.get('telefone'), modalidades: fd.getAll('modalidades'), plano: fd.get('plano'), valor: fd.get('valor') });
            await setDoc(doc(db, 'alunos', existente || novoId()), aluno);
            logActivity(`${existente ? 'Editou' : 'Cadastrou'} aluno: ${aluno.nome}`);
        }
        if (id === 'form-gasto') {
            const gasto = limparGasto({ descricao: fd.get('descricao'), valor: fd.get('valor'), data: fd.get('data'), categoria: fd.get('categoria') });
            await setDoc(doc(db, 'gastos', novoId()), gasto);
            logActivity(`Adicionou gasto: ${gasto.descricao}`);
        }
        if (id === 'form-pagamento') {
            const alunoId = fd.get('alunoId');
            const mes = fd.get('mes');
            const pag = { alunoId, mes, dataPagamento: fd.get('dataPagamento') };
            const file = e.target.querySelector('[name=comprovante]').files[0];
            if (file) {
                botao.textContent = 'Enviando comprovante...';
                const dataUrl = await prepararComprovante(file);
                const compId = novoId();
                await setDoc(doc(db, 'comprovantes', compId), { data: dataUrl, name: file.name.slice(0, 200), type: dataUrl.slice(5, dataUrl.indexOf(';')), alunoId, mes });
                pag.comprovanteId = compId;
            }
            await setDoc(doc(db, 'pagamentos', pagamentoId(alunoId, mes)), pag);
            const aluno = dados.alunos.find(a => a.id === alunoId);
            logActivity(`Registrou pgto: ${aluno?.nome || ''} - ${mes}`);
        }
        closeModal();
    } catch (err) {
        mostrarErro(err);
        botao.disabled = false;
        if (id === 'form-pagamento') botao.textContent = 'Confirmar';
    }
});

// --- Comprovantes ---
// Cada comprovante vira um documento do Firestore (limite de 1 MiB), então imagens são comprimidas.
const LIMITE_COMPROVANTE = 900_000; // caracteres do data URL

async function prepararComprovante(file) {
    if (file.type.startsWith('image/')) {
        const img = await createImageBitmap(file);
        let lado = 1600;
        for (let tentativa = 0; tentativa < 8; tentativa++) {
            const escala = Math.min(1, lado / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * escala);
            canvas.height = Math.round(img.height * escala);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
            if (dataUrl.length <= LIMITE_COMPROVANTE) return dataUrl;
            lado = Math.round(lado * 0.75);
        }
        throw new Error('Não foi possível reduzir a imagem. Tente uma foto menor.');
    }
    if (file.type !== 'application/pdf') throw new Error('Envie uma imagem ou um PDF.');
    const dataUrl = await new Promise((ok, falha) => {
        const r = new FileReader();
        r.onload = () => ok(r.result);
        r.onerror = () => falha(r.error);
        r.readAsDataURL(file);
    });
    if (dataUrl.length > LIMITE_COMPROVANTE) throw new Error('PDF muito grande (máximo de 650 KB). Envie uma foto do comprovante.');
    return dataUrl;
}

window.viewComprovante = async id => {
    try {
        const snap = await getDoc(doc(db, 'comprovantes', id));
        const comp = snap.data();
        if (!comp?.data) return alert('Comprovante não encontrado.');
        if (comp.data.startsWith('data:application/pdf;base64,')) {
            openModal(`<embed src="${esc(comp.data)}" width="100%" height="500px" type="application/pdf">`);
        } else if (/^data:image\/[\w.+-]+;base64,/.test(comp.data)) {
            openModal(`<img src="${esc(comp.data)}" style="width:100%;border-radius:8px;">`);
        }
    } catch (e) { mostrarErro(e); }
};

// --- Mensalidades ---
function monthKey(date) { return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`; }
function monthLabel(date) { const t = date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); }

function renderMensalidades() {
    $('month-label-mens').textContent = monthLabel(mensMonth);
    const key = monthKey(mensMonth);
    const tbody = document.querySelector('#table-mensalidades tbody');
    tbody.innerHTML = dados.alunos.map(a => {
        const pag = dados.pagamentos.find(p => p.alunoId === a.id && p.mes === key);
        const status = pag ? 'pago' : 'pendente';
        return `<tr>
            <td>${esc(a.nome)}</td>
            <td>R$ ${brl(a.valor)}</td>
            <td><span class="badge badge-${status}">${pag ? 'Pago' : 'Pendente'}</span></td>
            <td>${esc(pag ? pag.dataPagamento : '-')}</td>
            <td>${pag?.comprovanteId ? `<button class="btn btn-sm btn-gray" onclick="viewComprovante('${esc(pag.comprovanteId)}')">📎 Ver</button>` : '-'}</td>
            <td>${!pag ? `<button class="btn btn-sm btn-green" onclick="marcarPago('${esc(a.id)}','${key}')">Registrar Pgto</button>` : `<button class="btn btn-sm btn-gray" onclick="cancelarPago('${esc(a.id)}','${key}')">Cancelar</button>`}</td>
        </tr>`;
    }).join('');
}

window.marcarPago = (alunoId, mes) => openModal(`
    <h2>Registrar Pagamento</h2>
    <form id="form-pagamento">
        <input type="hidden" name="alunoId" value="${esc(alunoId)}">
        <input type="hidden" name="mes" value="${esc(mes)}">
        <div class="form-group"><label>Data do Pagamento</label><input name="dataPagamento" type="date" required></div>
        <div class="form-group"><label>Comprovante (imagem/PDF)</label><input name="comprovante" type="file" accept="image/*,.pdf"></div>
        <button class="btn btn-green" type="submit">Confirmar</button>
    </form>
`);

window.cancelarPago = async (alunoId, mes) => {
    if (!confirm('Cancelar este pagamento?')) return;
    const aluno = dados.alunos.find(a => a.id === alunoId);
    const pag = dados.pagamentos.find(p => p.alunoId === alunoId && p.mes === mes);
    try {
        await deleteDoc(doc(db, 'pagamentos', pag?.id || pagamentoId(alunoId, mes)));
        if (pag?.comprovanteId) await deleteDoc(doc(db, 'comprovantes', pag.comprovanteId)).catch(e => console.error(e));
        logActivity(`Cancelou pgto: ${aluno?.nome || ''} - ${mes}`);
    } catch (e) { mostrarErro(e); }
};

$('prev-month-mens').onclick = () => { mensMonth.setMonth(mensMonth.getMonth() - 1); renderMensalidades(); };
$('next-month-mens').onclick = () => { mensMonth.setMonth(mensMonth.getMonth() + 1); renderMensalidades(); };

// --- Gastos ---
$('btn-add-gasto').onclick = () => openModal(`
    <h2>Novo Gasto</h2>
    <form id="form-gasto">
        <div class="form-group"><label>Descrição</label><input name="descricao" required maxlength="200"></div>
        <div class="form-group"><label>Valor (R$)</label><input name="valor" type="number" step="0.01" min="0" required></div>
        <div class="form-group"><label>Data</label><input name="data" type="date" required></div>
        <div class="form-group"><label>Categoria</label><select name="categoria"><option>Aluguel</option><option>Energia</option><option>Água</option><option>Material</option><option>Manutenção</option><option>Outros</option></select></div>
        <button class="btn" type="submit">Salvar</button>
    </form>
`);

function renderGastos() {
    const tbody = document.querySelector('#table-gastos tbody');
    tbody.innerHTML = dados.gastos.map(g => `<tr>
        <td>${esc(g.descricao)}</td><td>R$ ${brl(g.valor)}</td><td>${esc(g.data)}</td><td>${esc(g.categoria)}</td>
        <td><button class="btn btn-sm btn-gray" onclick="deleteGasto('${esc(g.id)}')">Excluir</button></td>
    </tr>`).join('');
    const total = dados.gastos.reduce((s, g) => s + (Number(g.valor) || 0), 0);
    $('total-gastos').innerHTML = `<strong>Total de Gastos: R$ ${brl(total)}</strong>`;
}

window.deleteGasto = async id => {
    if (!confirm('Excluir este gasto?')) return;
    const gasto = dados.gastos.find(g => g.id === id);
    try {
        await deleteDoc(doc(db, 'gastos', id));
        logActivity(`Excluiu gasto: ${gasto?.descricao || ''}`);
    } catch (e) { mostrarErro(e); }
};

// --- Dashboard ---
function getAlunosFiltrados() {
    if (filtroSport === 'todos') return dados.alunos;
    return dados.alunos.filter(a => (a.modalidades || []).includes(filtroSport));
}

function renderDashboard() {
    const key = monthKey(currentMonth);
    const alunos = getAlunosFiltrados();
    const pagosDoMes = dados.pagamentos.filter(p => p.mes === key && alunos.find(a => a.id === p.alunoId));
    const pagos = pagosDoMes.length;
    const pendentes = alunos.length - pagos;
    const receita = pagosDoMes.reduce((s, p) => s + (Number(alunos.find(a => a.id === p.alunoId)?.valor) || 0), 0);
    const totalGastos = dados.gastos.filter(g => g.data && g.data.startsWith(key)).reduce((s, g) => s + (Number(g.valor) || 0), 0);

    $('stats').innerHTML = `
        <div class="stat-card"><div class="label">Alunos</div><div class="number">${alunos.length}</div></div>
        <div class="stat-card"><div class="label">Pagos</div><div class="number sucesso">${pagos}</div></div>
        <div class="stat-card"><div class="label">Pendentes</div><div class="number ${pendentes ? 'erro' : ''}">${pendentes}</div></div>
        <div class="stat-card"><div class="label">Receita</div><div class="number sucesso">R$ ${brl(receita)}</div></div>
        <div class="stat-card"><div class="label">Gastos</div><div class="number aviso">R$ ${brl(totalGastos)}</div></div>
    `;

    $('current-month-label').textContent = monthLabel(currentMonth);
    $('dashboard-grid').innerHTML = alunos.map(a => {
        const pag = dados.pagamentos.find(p => p.alunoId === a.id && p.mes === key);
        const status = pag ? 'pago' : 'pendente';
        return `<div class="grid-card ${status}"><div class="name">${esc(a.nome)}</div><div class="status">${pag ? '✅ Pago' : '❌ Pendente'}</div></div>`;
    }).join('');
    renderChart();
}

document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        filtroSport = btn.dataset.sport;
        renderDashboard();
    });
});

// --- Gráfico ---
function renderChart() {
    const ctx = $('chart-receita-gastos');
    if (!ctx) return;
    const labels = [], receitas = [], despesas = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = monthKey(d);
        labels.push(d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }));
        receitas.push(dados.pagamentos.filter(p => p.mes === key).reduce((s, p) => s + (Number(dados.alunos.find(a => a.id === p.alunoId)?.valor) || 0), 0));
        despesas.push(dados.gastos.filter(g => g.data && g.data.startsWith(key)).reduce((s, g) => s + (Number(g.valor) || 0), 0));
    }
    if (chartInstance) chartInstance.destroy();
    chartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                { label: 'Receita', data: receitas, backgroundColor: corTema('--grafico-receita'), borderRadius: 4 },
                { label: 'Despesas', data: despesas, backgroundColor: corTema('--grafico-despesa'), borderRadius: 4 }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', labels: { color: corTema('--grafico-texto'), usePointStyle: true, pointStyle: 'rectRounded' } } },
            scales: {
                x: { ticks: { color: corTema('--grafico-texto') }, grid: { display: false }, border: { color: corTema('--grafico-grade') } },
                y: { ticks: { color: corTema('--grafico-texto'), callback: v => 'R$ ' + v }, grid: { color: corTema('--grafico-grade') }, border: { display: false } }
            }
        }
    });
}

$('prev-month').onclick = () => { currentMonth.setMonth(currentMonth.getMonth() - 1); renderDashboard(); };
$('next-month').onclick = () => { currentMonth.setMonth(currentMonth.getMonth() + 1); renderDashboard(); };

// --- Importar CSV / Google Sheets ---
function parseCSV(text) { return text.trim().split(/\r?\n/).slice(1).map(line => line.split(/[,;]/).map(c => c.trim())); }
function parseTSV(text) { return text.trim().split(/\r?\n/).map(line => line.split('\t').map(c => c.trim())); }
function showImportLog(msg) { $('import-log').innerHTML = `<div class="alerta alerta-sucesso">${msg}</div>`; }

async function importarAlunos(rows) {
    const nomes = new Set(dados.alunos.map(a => a.nome.toLowerCase().trim()));
    const ops = [];
    let duplicados = 0;
    rows.forEach(([nome, telefone, modalidades, plano, valor]) => {
        if (!nome) return;
        const chave = nome.toLowerCase().trim();
        if (nomes.has(chave)) { duplicados++; return; }
        nomes.add(chave);
        const mods = modalidades ? modalidades.split('/').map(m => m.trim()).filter(Boolean) : [];
        ops.push({ col: 'alunos', id: novoId(), data: limparAluno({ nome, telefone, modalidades: mods, plano, valor: parseFloat(valor) || 0 }) });
    });
    await gravarEmLotes(ops);
    return { importados: ops.length, duplicados };
}

function resumoImportacao({ importados, duplicados }) {
    return `✅ <strong>${importados}</strong> alunos importados. ${duplicados > 0 ? `⚠️ <strong>${duplicados}</strong> ignorados (nome duplicado).` : ''}`;
}

$('btn-import-sheets').onclick = async () => {
    const text = $('sheets-paste').value;
    if (!text.trim()) return alert('Cole os dados do Google Sheets primeiro');
    let rows = parseTSV(text);
    if (rows.length > 0 && rows[0][0].toLowerCase().includes('nome')) rows.shift();
    try {
        const r = await importarAlunos(rows);
        logActivity(`Importou ${r.importados} alunos via Sheets`);
        showImportLog(resumoImportacao(r));
        $('sheets-paste').value = '';
    } catch (e) { mostrarErro(e); }
};

$('btn-import-alunos').onclick = async () => {
    const file = $('csv-alunos').files[0];
    if (!file) return alert('Selecione um arquivo CSV');
    try {
        const r = await importarAlunos(parseCSV(await file.text()));
        logActivity(`Importou ${r.importados} alunos via CSV`);
        showImportLog(resumoImportacao(r));
    } catch (e) { mostrarErro(e); }
};

$('btn-import-gastos').onclick = async () => {
    const file = $('csv-gastos').files[0];
    if (!file) return alert('Selecione um arquivo CSV');
    try {
        const ops = [];
        parseCSV(await file.text()).forEach(([descricao, valor, data, categoria]) => {
            if (!descricao) return;
            let dataFmt = data || '';
            if (dataFmt.includes('/')) { const [d, m, y] = dataFmt.split('/'); dataFmt = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`; }
            ops.push({ col: 'gastos', id: novoId(), data: limparGasto({ descricao, valor: parseFloat(valor) || 0, data: dataFmt, categoria }) });
        });
        await gravarEmLotes(ops);
        logActivity(`Importou ${ops.length} gastos via CSV`);
        showImportLog(`✅ <strong>${ops.length}</strong> gastos importados.`);
    } catch (e) { mostrarErro(e); }
};
