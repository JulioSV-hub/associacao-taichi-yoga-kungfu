# Associação Taichi - Yoga - Kung Fu (App Desktop)

## Passo a passo para gerar o instalador .exe

### 1. Instale o Node.js
- Acesse https://nodejs.org
- Baixe a versão LTS
- Instale normalmente (Next, Next, Finish)

### 2. Descompacte esta pasta no seu PC
Exemplo: C:\AssociacaoApp

### 3. Abra o terminal na pasta
- No VS Code: File → Open Folder → Terminal → New Terminal
- Ou: no Explorador, clique na barra de endereço, digite "cmd", Enter

### 4. Instale as dependências
```
npm install
```
(Demora ~2 min na primeira vez)

### 5. Testar a aplicação (sem gerar instalador)
```
npm start
```
Abre a janela do app direto!

### 6. Gerar o instalador .exe
```
npm run build
```
O instalador aparece na pasta dist/
Duplo clique no .exe → instala como programa normal.

## Credenciais padrão
- Usuário: admin
- Senha: admin123
- Senha VIP: VIP2024

## Onde ficam os dados?
Windows: C:\Users\SEU_USUARIO\AppData\Roaming\associacao-taichi-yoga-kungfu\dados.json

Para backup, copie esse arquivo.

## Funciona 100% offline!
Não precisa de internet para nada.
