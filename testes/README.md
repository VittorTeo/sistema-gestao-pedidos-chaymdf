# Testes automatizados · ChayMDF

Testes de interface que abrem o sistema num Chrome (ou Edge) de verdade, controlado por script.

| Arquivo | O que testa |
|---|---|
| `teste-kanban.js` | Kanban completo com **Firebase simulado** (não toca no banco real): migração das colunas antigas, pedido órfão e malformado, XSS, criar/editar/excluir coluna, arrastar card e coluna com efeito 3D, teclado, nova comanda, cubo 3D, CSP. Salva capturas de tela em `capturas/`. |
| `teste-login.js` | Com o **SDK real do Firebase**: o site carrega com a CSP, o quadro fica bloqueado sem login e o login responde. Não usa credenciais reais. |
| `servidor-local.js` | Serve a pasta `public/` com os mesmos cabeçalhos do `firebase.json`. |
| `mock-firebase.js` | Firebase simulado em memória, usado pelo `teste-kanban.js`. |

## Como rodar

Requisitos: Node.js e Google Chrome (ou Microsoft Edge) instalados.

```
cd testes
npm install
npm test
```

- Só o Kanban: `npm run teste:kanban`
- Só o login: `npm run teste:login`
- Login no site publicado: `npm run teste:login -- https://sistema-gestao-pedidos-c-d2398.web.app/`
- Navegador em outro caminho: defina a variável `CHROME_PATH`.
