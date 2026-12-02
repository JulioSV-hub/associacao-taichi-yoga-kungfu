# Configurar o Firebase (login e banco de dados)

Leva uns 15 minutos. Tudo cabe no plano gratuito (Spark).

> **Recomendado:** crie o projeto com a conta Google da associação e adicione a sua como colaborador (Configurações do projeto → Usuários e permissões). Assim os dados dos alunos ficam com a associação.

## 1. Criar o projeto

1. Acesse <https://console.firebase.google.com> e clique em **Criar projeto**.
2. Dê um nome (ex.: `associacao-taichi`). O Google Analytics pode ficar **desativado**.

## 2. Registrar o app web

1. Na página do projeto, clique no ícone **Web** (`</>`) e registre um app. Não é preciso configurar o Firebase Hosting.
2. O console mostra um bloco `firebaseConfig`. Copie os valores para [`firebase-config.js`](firebase-config.js).

Esses valores não são segredos: aparecem no navegador de qualquer visitante. Quem protege os dados são as regras do passo 4.

## 3. Ativar o login

1. Abra **Authentication → Primeiros passos → Método de login**, ative **E-mail/senha** e salve.
2. Deixe **ligada** a opção **Authentication → Configurações → Ações do usuário → Ativar criação (inscrição)**. O app precisa dela para que o admin crie usuários pela tela de Administração. Uma conta criada fora do app não acessa nada: as regras só liberam quem tem perfil em `usuarios`.
3. Em **Authentication → Configurações → Domínios autorizados**, adicione `juliosv-hub.github.io`.
4. Em **Authentication → Modelos → Redefinição de senha**, mude o idioma para **Português (Brasil)** (opcional).

## 4. Criar o banco e publicar as regras

1. Abra **Firestore Database → Criar banco de dados**.
2. Escolha **Edição Standard**, local **`southamerica-east1` (São Paulo)** e **modo de produção**.
3. Na aba **Regras**, apague o conteúdo, cole o arquivo [`firestore.rules`](firestore.rules) inteiro e clique em **Publicar**.

## 5. Criar o primeiro administrador

Só o primeiro é feito pelo console. Os demais usuários são criados no próprio app.

1. Em **Authentication → Usuários → Adicionar usuário**, informe o e-mail do administrador e uma senha provisória.
2. Copie o **UID do usuário** (coluna "UID do usuário").
3. Em **Firestore Database → Dados → Iniciar coleção**, use o ID de coleção `usuarios` e, como ID do documento, **o UID copiado**.
4. Adicione três campos do tipo string:
   - `nome`: nome da pessoa
   - `email`: o mesmo e-mail do passo 1
   - `tipo`: `admin`
5. Salve.

## 6. Publicar e entrar

1. Faça commit e push. O GitHub Pages atualiza o site em 1 ou 2 minutos.
2. Acesse <https://juliosv-hub.github.io/associacao-taichi-yoga-kungfu/>, digite o e-mail do admin e clique em **Esqueci minha senha** para criar a própria senha (ou entre com a senha provisória).
3. Se você tinha dados no app de computador antigo, vá em **Administração → Importar dados do app antigo** e envie o arquivo `dados.json`.

## Gerenciar usuários (no app, aba Administração)

- **Cadastro pela própria pessoa:** na tela de login, ela clica em **Criar conta** e informa nome, e-mail e senha. O pedido aparece em **Administração → Solicitações de acesso** (o menu mostra um contador). O admin escolhe **Aprovar como usuário**, **Aprovar como admin** ou **Recusar**. Enquanto isso, a pessoa vê uma mensagem de "aguardando aprovação".
- **Novo usuário:** informe nome, e-mail e tipo. A pessoa recebe um e-mail com o link para criar a senha. O admin nunca fica sabendo a senha de ninguém.
- **Enviar link de senha:** para quem esqueceu a senha.
- **Tornar admin / Tornar usuário:** muda a permissão.
- **Remover acesso:** a pessoa não entra mais. A conta continua existindo no Firebase Authentication; para apagá-la de vez (por exemplo, para recadastrar o mesmo e-mail), exclua-a em **Authentication → Usuários**.
- Um admin não consegue mudar nem remover o próprio perfil, para o sistema nunca ficar sem administrador.

## O que cada tipo pode fazer

| Ação | Usuário | Admin |
|---|---|---|
| Ver e cadastrar alunos, mensalidades, gastos | ✅ | ✅ |
| Excluir alunos | ❌ | ✅ |
| Aprovar cadastros, gerenciar usuários, ver histórico, importar backup | ❌ | ✅ |

## O que fica onde

| Dado | Coleção |
|---|---|
| Alunos | `alunos` |
| Pagamentos (um por aluno e mês) | `pagamentos` |
| Comprovantes (imagem ou PDF) | `comprovantes` |
| Gastos | `gastos` |
| Histórico de atividades | `logs` |
| Quem tem acesso e o tipo | `usuarios` |
| Pedidos de acesso (Criar conta) | `solicitacoes` |

## Recomendações

- **Comprovantes:** ficam no próprio Firestore (o Firebase Storage exige plano pago). Fotos são reduzidas automaticamente; PDFs precisam ter até ~650 KB.
- **Limite a chave da API** (opcional): no Google Cloud Console, **APIs e serviços → Credenciais**, abra a "Browser key", escolha **Referenciadores HTTP** e adicione `https://juliosv-hub.github.io/*`.
- **Backup:** o plano gratuito não faz backup automático. Evite excluir itens em massa.
- **Limites do plano gratuito:** 50 mil leituras e 20 mil gravações por dia. Cada vez que alguém abre o app, ele lê todos os alunos, pagamentos e gastos uma vez; com algumas centenas de alunos isso dá dezenas de acessos por dia com folga.

## Testar localmente com o emulador (desenvolvedor)

Precisa do Java 11+ e do `firebase-tools`.

```bash
npx firebase-tools emulators:start --only firestore,auth --project demo-associacao
python -m http.server 8000
```

Em `http://localhost:8000`, rode no console do navegador `localStorage.setItem('associacao.emulator', '1')` e recarregue.

> O emulador (Java) não abre arquivos em pastas com nome em japonês, como `プロジェクト`. Rode-o a partir de uma cópia do `firebase.json` e do `firestore.rules` em outra pasta.
