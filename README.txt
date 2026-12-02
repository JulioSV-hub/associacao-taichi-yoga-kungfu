# Associação Taichi - Yoga - Kung Fu (Controle de Mensalidades)

Site: https://juliosv-hub.github.io/associacao-taichi-yoga-kungfu/

Login e dados ficam no Firebase (Authentication + Firestore), compartilhados
entre todos os computadores e celulares. Configuração inicial: SETUP-FIREBASE.md.

## Credenciais
Não há senha padrão. O primeiro administrador é criado no Console do Firebase
(SETUP-FIREBASE.md, passo 5); os demais usuários são criados pelo admin no app.

## App de computador (opcional)
O app Electron só abre o site numa janela própria (precisa de internet).

    npm install
    npm start          # testar
    npm run build      # gerar o instalador .exe em dist/ (precisa de um icon.png na pasta)

## Dados do app antigo
O app de computador antigo guardava tudo em
C:\Users\SEU_USUARIO\AppData\Roaming\associacao-taichi-yoga-kungfu\dados.json.
Para levar esses dados para o Firebase: no site, entre como admin e use
Administração → Importar dados do app antigo.
