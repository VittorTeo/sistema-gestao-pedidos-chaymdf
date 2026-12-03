# Sistema de Gestão de Pedidos - ChayMDF

Projeto extensionista desenvolvido para a disciplina de **Programação Básica Aplicada** do curso Superior de Tecnologia em Análise e Desenvolvimento de Sistemas da **Universidade Evangélica de Goiás (UniEVANGÉLICA)**.

🔗 **Sistema publicado:** https://sistema-gestao-pedidos-c-d2398.web.app (acesso restrito a funcionários cadastrados)

## 📌 Sobre o Projeto

O **Sistema de Gestão de Pedidos ChayMDF** é uma aplicação web que organiza as encomendas da **ChayMDF**, empresa de peças personalizadas em MDF situada em Anápolis-GO. Ele substitui o controle em caderno e mensagens por um quadro Kanban compartilhado entre a **loja** (onde os pedidos são lançados) e a **área de corte a laser** (onde a produção avança). As alterações aparecem em tempo real nos dois computadores.

O sistema está em uso na rotina da empresa desde a Sprint 03.

## 🏢 Instituição Parceira e Diagnóstico

- **Instituição:** ChayMDF – Artefatos e Peças Personalizadas em MDF (Anápolis/GO)
- **Representante:** Fernanda, proprietária e gestora operacional e comercial
- **Problema identificado:**
  - os pedidos eram controlados por anotações em caderno e mensagens de WhatsApp;
  - isso causava esquecimento de prazos e falta de padronização das informações;
  - a loja e a área de corte se comunicavam com dificuldade.
- **Necessidade validada:** um quadro único, visível nos computadores da loja e da produção, em que cada encomenda seja registrada com informações mínimas padronizadas e acompanhada até a entrega.
- **Restrições:**
  - sem servidor próprio nem orçamento para infraestrutura, por isso o plano gratuito do Firebase;
  - uso pelo navegador, sem instalar programas;
  - dependência de internet;
  - acesso restrito por envolver nomes de clientes.

## 📋 Requisitos

| ID | Requisito funcional | Situação |
|---|---|---|
| RF01 | Cadastro de pedidos com nome, descrição, quantidade e prazo `DD/MM/AAAA HH:MM` | ✅ Atendido |
| RF02 | Movimentação dos pedidos entre as colunas do Kanban | ✅ Atendido |
| RF03 | Armazenamento em nuvem e sincronização em tempo real entre loja e produção | ✅ Atendido |
| RF04 | Exclusão de pedidos mediante confirmação | ✅ Atendido |
| RF05 | Login e saída de funcionários autorizados | ✅ Atendido |

| ID | Requisito não funcional | Situação |
|---|---|---|
| RNF01 | Interface clara, legível e responsiva (computador e celular) | ✅ Atendido |
| RNF02 | Hospedagem em nuvem com HTTPS, sem custo para a instituição | ✅ Atendido |
| RNF03 | Código modular (estrutura, estilo e lógica separados) | ✅ Atendido |
| RNF04 | Leitura e alteração somente por funcionários autenticados e cadastrados | ✅ Atendido |
| RNF05 | Validação dos dados na interface e no banco de dados | ✅ Atendido |

## 🚀 Funcionalidades

- **Quadro Kanban dinâmico:** colunas padrão *Pedidos*, *Fazendo* e *Concluídos*. É possível criar, renomear, trocar a cor, reordenar e excluir colunas. Uma coluna que ainda tem pedidos não pode ser excluída.
- **Nova Comanda:** cadastro com nome do pedido, descrição da peça, quantidade e prazo no formato `DD/MM/AAAA HH:MM`, com máscara automática e rejeição de datas inexistentes (ex.: 31/02).
- **Arrastar e soltar em 3D:** cartões e colunas são movidos com mouse, caneta ou toque longo (Pointer Events), com efeito de profundidade e rolagem automática.
- **Acessibilidade por teclado:** as setas ← e → movem o cartão ou a coluna selecionada.
- **Sincronização em tempo real** entre computadores pelo Cloud Firestore.
- **Login de funcionários** (Firebase Authentication), com botão de conta no canto superior direito que mostra a conta conectada, a situação (autorizada ou não) e a opção de sair ou trocar de conta.
- **Identidade visual:** cubo 3D com a logo da ChayMDF no cabeçalho e interface com profundidade (botões, cartões e colunas).
- **Modo diurno e noturno** (Regra 60-30-10), com a preferência salva no navegador.
- **Layout responsivo** para computador e celular.

## 🔒 Segurança

- **Acesso restrito:** só usuários autenticados **e** cadastrados na coleção `funcionarios` podem ler ou alterar pedidos e colunas.
- **Regras do Firestore** (`firestore.rules`):
  - validam tipo, tamanho e formato de cada campo;
  - um pedido só pode apontar para uma coluna existente;
  - mover um cartão só pode alterar a coluna (status) do pedido.
- **Cabeçalhos HTTP** no Firebase Hosting (`firebase.json`): Content-Security-Policy, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy e Cross-Origin-Opener-Policy.
- **Proteção contra dados maliciosos:**
  - nomes e descrições são exibidos como texto puro, nunca como HTML;
  - registros malformados são ignorados;
  - pedidos sem coluna válida vão para a primeira coluna.
- **Configuração fora do repositório:** o arquivo `public/firebase-config.js` não é versionado (está no `.gitignore`).

## 🛠️ Tecnologias Utilizadas

- **HTML5, CSS3 e JavaScript (sem frameworks):** interface, efeitos 3D em CSS e lógica do quadro.
- **Firebase Hosting:** publicação com HTTPS.
- **Cloud Firestore:** banco de dados em nuvem com sincronização em tempo real.
- **Firebase Authentication:** login por e-mail e senha.
- **Node.js e puppeteer-core:** testes automatizados de interface.
- **Git / GitHub:** controle de versão, com branches e Pull Requests por sprint.

## 📁 Estrutura do Projeto

```
sistema-gestao-pedidos-chaymdf/
├── public/                  # site publicado no Firebase Hosting
│   ├── index.html           # estrutura da página
│   ├── style.css            # estilos, temas e efeitos 3D
│   ├── script.js            # quadro Kanban, colunas, login e Firestore
│   ├── firebase-config.js   # chaves do Firebase (NÃO versionado, criar localmente)
│   └── *.png / *.jfif       # logo, cubo e favicon
├── testes/                  # testes automatizados de interface (ver testes/README.md)
├── firestore.rules          # regras de segurança do banco
├── firebase.json            # configuração do Hosting e cabeçalhos de segurança
└── .firebaserc              # projeto Firebase vinculado
```

## ⚙️ Como Executar

### Uso na empresa
Acesse https://sistema-gestao-pedidos-c-d2398.web.app em qualquer navegador moderno e entre com o e-mail e a senha de funcionário.

### Execução local (desenvolvimento)
1. Clone o repositório:
   ```
   git clone https://github.com/VittorTeo/sistema-gestao-pedidos-chaymdf.git
   ```
2. Crie o arquivo `public/firebase-config.js` com as chaves do app web (Console do Firebase → Configurações do projeto → Seus apps → Configuração do SDK):
   ```js
   window.FIREBASE_CONFIG = {
     apiKey: "...",
     authDomain: "sistema-gestao-pedidos-c-d2398.firebaseapp.com",
     projectId: "sistema-gestao-pedidos-c-d2398",
     storageBucket: "...",
     messagingSenderId: "...",
     appId: "..."
   };
   ```
3. Sirva a pasta `public/` com um servidor local, por exemplo a extensão **Live Server** do VS Code ou `npm run servidor` dentro de `testes/`. É necessária conexão com a internet.

### Publicação
Com a Firebase CLI instalada e autenticada:
```
firebase deploy
```
O comando publica o site e as regras do Firestore. No Windows/PowerShell, se aparecer erro de execução de scripts, use `firebase.cmd deploy`.

### Cadastro de funcionários (administração)
1. No Console do Firebase, em **Authentication**, crie o usuário com e-mail e senha.
2. No **Firestore**, crie um documento na coleção `funcionarios` cujo ID seja o **UID** desse usuário. O UID também aparece no menu da conta, com o botão "Copiar".
3. Para retirar o acesso, apague esse documento ou desative o usuário.

## 🧪 Testes Automatizados

```
cd testes
npm install
npm test
```

- `teste-kanban.js`: 41 verificações com Firebase simulado e CSP real:
  - migração das colunas antigas;
  - XSS e dados malformados;
  - CRUD de colunas;
  - arrastar em 3D e teclado;
  - nova comanda, cubo 3D e botão de conta.
- `teste-login.js`: com o SDK real, confirma que o quadro fica bloqueado sem login.

Requer Node.js e Google Chrome ou Microsoft Edge. Para o teste do Kanban, o arquivo `public/firebase-config.js` precisa existir. Detalhes em [`testes/README.md`](testes/README.md).

## 📅 Evolução por Sprint

| Sprint | Período | Principais entregas |
|---|---|---|
| 01 | 01/10 a 23/10/2026 | MVP local: Kanban de 3 colunas, nova comanda, arrastar e soltar, persistência em localStorage |
| 02 | 24/10 a 31/10/2026 | Publicação no Firebase Hosting e sanitização do repositório (`.gitignore`) |
| 03 | 01/11 a 30/11/2026 | Separação em HTML/CSS/JS, modo noturno, máscara de prazo, identidade visual, Cloud Firestore, login e regras de segurança |
| 04 | 30/11 a 02/12/2026 | Kanban dinâmico, interface 3D/tátil, acessibilidade por teclado, testes automatizados, botão de conta e reforço de segurança |

## ✅ Validação com a Instituição

O sistema é utilizado diariamente na ChayMDF:
- os pedidos são lançados no computador da **loja**;
- a montagem acontece na **área do laser**, que atualiza o quadro a cada etapa concluída;
- da loja, a proprietária acompanha em tempo real se cada pedido está em espera, em preparo ou pronto, sem precisar ir até a produção nem trocar mensagens.

Segundo a representante, o sistema tem sido muito útil e trouxe ganho de tempo na rotina da empresa.

## 🗂️ Gestão do Projeto

- **Metodologia:** desenvolvimento incremental em 4 sprints, com backlog em quadro Kanban.
- **Kanban (Trello):** https://trello.com/b/YzeZK9UO/sistema-de-gestao-de-pedidos-chaymdf
  - colunas: Backlog · Em andamento · Em teste/revisão · Concluído;
  - cards numerados e citados nas mensagens de commit, para rastreabilidade.
- **Versionamento:**
  - uma branch por entrega (ex.: `seguranca-sprint3`, `sprint-4`, `menu-conta`);
  - integração à `main` por Pull Request.
- **Documentação acadêmica:** a evolução completa está registrada no Relatório Técnico Incremental da disciplina.

## 👨‍💻 Autoria e Orientação

- **Estudante / Desenvolvedor:** Vittor Hugo Oliveira Teodoro
- **Instituição parceira:** ChayMDF – Anápolis/GO
- **Instituição de ensino:** UniEVANGÉLICA
- **Docente Responsável:** Profª. Natasha Sophie
- **Apoio:** assistente de IA Claude (Anthropic) na revisão de código, segurança e testes
