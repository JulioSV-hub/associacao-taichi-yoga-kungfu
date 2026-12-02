// Configuração do projeto Firebase (Console do Firebase → Configurações do projeto → Seus apps → Web).
// Estes valores não são segredos: aparecem no navegador de qualquer visitante.
// Quem protege os dados são as regras do arquivo firestore.rules.
export const firebaseConfig = {
  apiKey: 'AIzaSyDWhqXJe3Cywwb8NKb92iOmi5NVXKL-BlA',
  authDomain: 'associacao-taichi.firebaseapp.com',
  projectId: 'associacao-taichi',
  storageBucket: 'associacao-taichi.firebasestorage.app',
  messagingSenderId: '733345478356',
  appId: '1:733345478356:web:3ea41786918baaeedaad41',
};

// Desenvolvimento: em localhost, localStorage 'associacao.emulator' = '1' usa os emuladores locais do Firebase.
export const useEmulator = ['localhost', '127.0.0.1'].includes(location.hostname)
  && localStorage.getItem('associacao.emulator') === '1';

export const isConfigured = useEmulator || Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
