// Configuração do projeto Firebase (Console do Firebase → Configurações do projeto → Seus apps → Web).
// Estes valores não são segredos: aparecem no navegador de qualquer visitante.
// Quem protege os dados são as regras do arquivo firestore.rules.
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
};

// Desenvolvimento: em localhost, localStorage 'associacao.emulator' = '1' usa os emuladores locais do Firebase.
export const useEmulator = ['localhost', '127.0.0.1'].includes(location.hostname)
  && localStorage.getItem('associacao.emulator') === '1';

export const isConfigured = useEmulator || Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
