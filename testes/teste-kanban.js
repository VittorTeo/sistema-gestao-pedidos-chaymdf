// Teste de ponta a ponta do Kanban (Sprint 04) com Firebase SIMULADO + CSP real.
// Não toca no banco de verdade: o SDK do gstatic é trocado por mock-firebase.js.
// Uso: npm run teste:kanban  (dentro da pasta testes/)
const fs = require("fs");
const path = require("path");
const { iniciarServidor } = require("./servidor-local");
const { abrirNavegador } = require("./navegador");

const mock = fs.readFileSync(path.join(__dirname, "mock-firebase.js"), "utf8");
const url = "http://127.0.0.1:5055/";
const CAPTURAS = path.join(__dirname, "capturas"); // prints de tela (fora do git)
fs.mkdirSync(CAPTURAS, { recursive: true });
const agora = Date.now();

// Dados no FORMATO ANTIGO (sem coleção "colunas") para testar a migração
const SEMENTE = {
  colunas: {},
  pedidos: {
    p1: { nome: "Marcenaria Horizonte", descricao: "12 portas", quantidade: 12, prazo: "20/12/2026 10:00", status: "lancamento", criadoEm: agora - 1000 },
    p2: { nome: "<img src=x onerror=window.__xss=1>", descricao: "<script>window.__xss=2</script>", quantidade: 1, prazo: "21/12/2026 10:00", status: "andamento", criadoEm: agora - 2000 },
    p3: { nome: "Cliente João", descricao: "6 prateleiras", quantidade: 6, prazo: "22/12/2026 10:00", status: "finalizados", criadoEm: agora - 3000 },
    p4: { nome: { malicioso: true }, prazo: "x", status: "lancamento" },
    p5: { nome: "Pedido órfão", descricao: "coluna apagada", quantidade: 2, prazo: "23/12/2026 10:00", status: "colunaApagada", criadoEm: agora - 4000 }
  }
};

let ok = 0, falhas = 0;
function verificar(cond, texto) { if (cond) { ok++; console.log("  ✔ " + texto); } else { falhas++; console.log("  ✘ " + texto); } }
const espera = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const servidor = await iniciarServidor();
  const browser = await abrirNavegador({ defaultViewport: { width: 1400, height: 860 } });
  const page = await browser.newPage();
  const violacoes = [], erros = [];
  await page.evaluateOnNewDocument((s) => {
    window.__SEMENTE__ = s;
    document.addEventListener("securitypolicyviolation", e => console.log("CSP_VIOLACAO " + e.violatedDirective + " " + e.blockedURI));
  }, SEMENTE);
  page.on("console", m => { const t = m.text(); if (t.startsWith("CSP_VIOLACAO")) violacoes.push(t); else if (m.type() === "error") erros.push(t); });
  page.on("pageerror", e => erros.push("pageerror: " + e.message));
  page.on("dialog", d => d.accept());
  await page.setRequestInterception(true);
  page.on("request", r => {
    const u = r.url();
    if (u.includes("gstatic.com/firebasejs/")) {
      return r.respond({ status: 200, contentType: "text/javascript", body: u.includes("firebase-app-compat") ? mock : "/* simulado */" });
    }
    r.continue();
  });

  const colunasDOM = () => page.$$eval(".board .coluna", cs => cs.map(c => ({ id: c.dataset.coluna, nome: c.querySelector("h2").textContent, cards: [...c.querySelectorAll(".cartao")].map(x => x.dataset.id) })));
  const mockDados = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__MOCK__.dados)));
  const toast = () => page.$eval("#toastTexto", e => e.textContent);

  async function arrastar(seletorOrigem, alvoX, alvoY, fotoNoMeio) {
    const o = await (await page.$(seletorOrigem)).boundingBox();
    const sx = o.x + o.width / 2, sy = o.y + Math.min(o.height / 2, 18);
    await page.mouse.move(sx, sy); await page.mouse.down();
    const passos = 18;
    for (let i = 1; i <= passos; i++) {
      await page.mouse.move(sx + (alvoX - sx) * i / passos, sy + (alvoY - sy) * i / passos);
      await espera(16);
      if (i === Math.round(passos * 0.6) && fotoNoMeio) {
        const f = await page.evaluate(() => { const g = document.querySelector(".fantasma-arraste"); return g && { levantado: g.classList.contains("levantado"), transform: getComputedStyle(g).transform, sombra: getComputedStyle(g).boxShadow !== "none" }; });
        await page.screenshot({ path: path.join(CAPTURAS, fotoNoMeio) });
        verificar(f && f.levantado && f.transform !== "none" && f.sombra, "durante o arraste: fantasma levantado com transformação 3D e sombra (" + (f && f.transform.slice(0, 40)) + "...)");
        const ph = await page.$(".placeholder-arraste");
        verificar(!!ph, "durante o arraste: original vira encaixe tracejado");
      }
    }
    await page.mouse.up();
    await espera(150);
  }

  await page.goto(url, { waitUntil: "networkidle0" });
  await page.waitForSelector(".board .coluna");
  await espera(200);

  console.log("1. Migração do formato antigo");
  let cols = await colunasDOM();
  verificar(JSON.stringify(cols.map(c => c.nome)) === JSON.stringify(["Pedidos", "Fazendo", "Concluídos"]), "3 colunas padrão criadas: " + cols.map(c => c.nome).join(", "));
  let d = await mockDados();
  verificar(["lancamento", "andamento", "finalizados"].every(id => d.colunas[id]), "colunas salvas no banco com os IDs antigos");
  verificar(cols[0].cards.includes("p1") && cols[2].cards.includes("p3"), "pedidos antigos continuam nas colunas certas");

  console.log("2. Integridade e XSS");
  verificar(cols[0].cards.includes("p5"), "pedido órfão (coluna apagada) aparece na primeira coluna");
  verificar(!cols.some(c => c.cards.includes("p4")), "pedido malformado é ignorado");
  const xss = await page.evaluate(() => ({ flag: window.__xss, imgs: document.querySelectorAll(".board img").length, texto: document.querySelector('.cartao[data-id="p2"] .cartao-nome').textContent }));
  verificar(xss.flag === undefined && xss.imgs === 0 && xss.texto.startsWith("<img"), "nome com <img onerror> aparece como texto e não executa");

  await page.screenshot({ path: path.join(CAPTURAS, "s4-1-quadro-diurno.png") });

  console.log("3. Criar coluna (nome + cor)");
  await page.click(".coluna-nova");
  await page.waitForSelector("#modalColunaOverlay.aberto");
  await espera(200);
  await page.type("#campoColunaNome", "Acabamento <b>x</b>");
  await page.click('.amostra-cor[data-cor="#7c5cc4"]');
  await page.screenshot({ path: path.join(CAPTURAS, "s4-2-modal-coluna.png") });
  await page.click('#formColuna button[type="submit"]');
  await espera(150);
  cols = await colunasDOM();
  d = await mockDados();
  const nova = Object.entries(d.colunas).find(([, c]) => c.nome.startsWith("Acabamento"));
  verificar(cols.length === 4 && cols[3].nome === "Acabamento <b>x</b>", "4ª coluna criada, nome exibido como texto puro");
  verificar(nova && nova[1].cor === "#7c5cc4" && nova[1].ordem === 3, "salva no banco com cor #7c5cc4 e ordem 3");
  const idNova = nova[0];

  console.log("4. Editar nome e cor");
  await page.click('.coluna[data-coluna="' + idNova + '"] .coluna-editar');
  await page.waitForSelector("#modalColunaOverlay.aberto"); await espera(200);
  await page.$eval("#campoColunaNome", e => { e.value = ""; });
  await page.type("#campoColunaNome", "Acabamento");
  await page.click('.amostra-cor[data-cor="#1f9aa8"]');
  await page.click('#formColuna button[type="submit"]'); await espera(150);
  d = await mockDados();
  const corDOM = await page.$eval('.coluna[data-coluna="' + idNova + '"] .coluna-indicador', e => getComputedStyle(e).backgroundColor);
  verificar(d.colunas[idNova].nome === "Acabamento" && d.colunas[idNova].cor === "#1f9aa8", "nome e cor atualizados no banco");
  verificar(corDOM === "rgb(31, 154, 168)", "indicador vertical mostra a nova cor (" + corDOM + ")");
  await page.$eval("#campoColunaNome", e => e.value);

  console.log("5. Arrastar card para outra coluna (efeito 3D)");
  const alvo = await (await page.$('.coluna[data-coluna="' + idNova + '"] .coluna-lista')).boundingBox();
  await arrastar('.cartao[data-id="p1"]', alvo.x + alvo.width / 2, alvo.y + 60, "s4-3-arrastando-card.png");
  d = await mockDados();
  verificar(d.pedidos.p1.status === idNova, "pedido p1 salvo na coluna Acabamento");
  verificar(!(await page.$(".fantasma-arraste")) && !(await page.$(".placeholder-arraste")), "fantasma e encaixe removidos ao soltar");

  console.log("6. Arrastar coluna para mudar a ordem");
  const primeira = await (await page.$('.coluna[data-coluna="lancamento"]')).boundingBox();
  await arrastar('.coluna[data-coluna="' + idNova + '"] .coluna-alca', primeira.x + 20, primeira.y + 18, "s4-4-arrastando-coluna.png");
  cols = await colunasDOM(); d = await mockDados();
  verificar(cols[0].id === idNova, "coluna Acabamento agora é a primeira: " + cols.map(c => c.nome).join(" | "));
  verificar(d.colunas[idNova].ordem === 0 && d.colunas.lancamento.ordem === 1 && d.colunas.finalizados.ordem === 3, "nova ordem salva no banco");

  console.log("7. Teclado (acessibilidade)");
  await page.focus('.cartao[data-id="p3"]');
  await page.keyboard.press("ArrowLeft"); await espera(150);
  d = await mockDados();
  verificar(d.pedidos.p3.status === "andamento", "seta ← move o card para a coluna anterior");
  verificar(await page.evaluate(() => document.activeElement && document.activeElement.dataset.id === "p3"), "foco continua no card depois de mover");
  await page.focus('.coluna[data-coluna="finalizados"] .coluna-alca');
  await page.keyboard.press("ArrowLeft"); await espera(150);
  cols = await colunasDOM();
  verificar(cols[2].id === "finalizados", "seta ← na alça move a coluna para a esquerda");

  console.log("8. Excluir coluna (com e sem pedidos)");
  await page.click('.coluna[data-coluna="' + idNova + '"] .coluna-editar'); await espera(250);
  await page.click("#btnExcluirColuna"); await espera(100);
  verificar((await toast()).startsWith("Mova os"), "coluna com pedidos não pode ser excluída: \"" + (await toast()) + "\"");
  await page.keyboard.press("Escape"); await espera(250);
  await page.click(".coluna-nova"); await espera(250);
  await page.type("#campoColunaNome", "Temporária");
  await page.click('#formColuna button[type="submit"]'); await espera(150);
  d = await mockDados();
  const idTemp = Object.entries(d.colunas).find(([, c]) => c.nome === "Temporária")[0];
  await page.click('.coluna[data-coluna="' + idTemp + '"] .coluna-editar'); await espera(250);
  await page.click("#btnExcluirColuna"); await espera(150);
  d = await mockDados();
  verificar(!d.colunas[idTemp], "coluna vazia excluída");

  console.log("9. Nova comanda entra na primeira coluna");
  await page.click("#btnNovaComanda"); await espera(250);
  await page.type("#campoNome", "Teste Sprint 4");
  await page.type("#campoDescricao", "Painel ripado");
  await page.type("#campoQuantidade", "3");
  await page.type("#campoPrazo", "151220261430");
  await page.click('#formComanda button[type="submit"]'); await espera(150);
  d = await mockDados();
  const criado = Object.values(d.pedidos).find(p => p.nome === "Teste Sprint 4");
  verificar(criado && criado.status === idNova && criado.prazo === "15/12/2026 14:30", "criada em \"Acabamento\" (primeira coluna) com prazo 15/12/2026 14:30");

  console.log("10. Visual e segurança");
  const lerCubo = () => page.evaluate(() => { const c = document.querySelector(".cubo"); const s = getComputedStyle(c); return { faces: document.querySelectorAll(".cubo-face").length, preserve: s.transformStyle, anim: s.animationName, transform: s.transform }; });
  const cubo = await lerCubo();
  verificar(cubo.faces === 6 && cubo.preserve === "preserve-3d" && cubo.transform !== "none", "cubo 3D: 6 faces, preserve-3d, em ângulo");
  await espera(800);
  verificar(cubo.anim === "none" && (await lerCubo()).transform === cubo.transform, "cubo fixo: sem animação e na mesma posição após 0,8 s");
  await page.hover(".cubo-cena"); await espera(300);
  verificar((await lerCubo()).transform === cubo.transform, "cubo não se mexe ao passar o mouse");
  const cena = await (await page.$(".cubo-cena")).boundingBox();
  await page.screenshot({ path: path.join(CAPTURAS, "s4-8-cubo-zoom.png"), clip: { x: cena.x - 12, y: cena.y - 12, width: cena.width + 36, height: cena.height + 24 } });
  await page.screenshot({ path: path.join(CAPTURAS, "s4-5-quadro-final.png") });
  await page.click("#btnTema"); await espera(400);
  await page.screenshot({ path: path.join(CAPTURAS, "s4-6-quadro-noturno.png") });
  verificar(violacoes.length === 0, "nenhuma violação de CSP" + (violacoes.length ? ": " + violacoes.join(" | ") : ""));
  verificar(erros.length === 0, "nenhum erro de JavaScript" + (erros.length ? ": " + erros.join(" | ") : ""));

  await page.setViewport({ width: 390, height: 800, isMobile: true, hasTouch: true });
  await page.click("#btnTema"); await espera(400);
  await page.screenshot({ path: path.join(CAPTURAS, "s4-7-celular.png") });

  console.log("11. Renomeação das colunas antigas (banco criado antes da mudança de nomes)");
  const pagina2 = await browser.newPage();
  await pagina2.evaluateOnNewDocument((s) => { window.__SEMENTE__ = s; }, {
    pedidos: {},
    colunas: {
      lancamento:  { nome: "Lançamento",   cor: "#3b6fb6", ordem: 0 },
      andamento:   { nome: "Em produção",  cor: "#e0a100", ordem: 1 }, // nome personalizado: não muda
      finalizados: { nome: "Finalizados",  cor: "#2e9e64", ordem: 2 }
    }
  });
  await pagina2.setRequestInterception(true);
  pagina2.on("request", r => r.url().includes("gstatic.com/firebasejs/")
    ? r.respond({ status: 200, contentType: "text/javascript", body: r.url().includes("firebase-app-compat") ? mock : "" })
    : r.continue());
  await pagina2.goto(url, { waitUntil: "networkidle0" });
  await pagina2.waitForSelector(".board .coluna"); await espera(200);
  const nomes2 = await pagina2.$$eval(".board .coluna h2", hs => hs.map(h => h.textContent));
  const banco2 = await pagina2.evaluate(() => Object.fromEntries(Object.entries(window.__MOCK__.dados.colunas).map(([id, c]) => [id, c.nome])));
  verificar(JSON.stringify(nomes2) === JSON.stringify(["Pedidos", "Em produção", "Concluídos"]), "nomes antigos viram Pedidos/Concluídos; nome personalizado fica: " + nomes2.join(", "));
  verificar(banco2.lancamento === "Pedidos" && banco2.andamento === "Em produção" && banco2.finalizados === "Concluídos", "renomeação salva no banco");

  // Abre uma página nova (desktop) com o Firebase simulado
  async function novaPagina(semente, negar) {
    const p = await browser.newPage();
    await p.setViewport({ width: 1280, height: 800 });
    await p.evaluateOnNewDocument((s, n) => {
      window.__SEMENTE__ = s; window.__NEGAR__ = n;
      document.addEventListener("securitypolicyviolation", e => console.log("CSP_VIOLACAO " + e.violatedDirective));
    }, semente, negar);
    p.on("console", m => { const t = m.text(); if (t.startsWith("CSP_VIOLACAO")) violacoes.push(t); });
    p.on("pageerror", e => erros.push("pageerror: " + e.message));
    await p.setRequestInterception(true);
    p.on("request", r => r.url().includes("gstatic.com/firebasejs/")
      ? r.respond({ status: 200, contentType: "text/javascript", body: r.url().includes("firebase-app-compat") ? mock : "" })
      : r.continue());
    await p.goto(url, { waitUntil: "networkidle0" });
    await espera(250);
    return p;
  }
  const visivel = (p, sel) => p.$eval(sel, e => !e.hidden && e.offsetParent !== null && getComputedStyle(e).display !== "none");

  console.log("12. Botão de conta no canto superior direito");
  const p3 = await novaPagina(SEMENTE, false);
  await p3.waitForSelector(".board .coluna");
  verificar(await p3.$eval("#btnContaTexto", e => e.textContent) === "teste", "logado: botão mostra o nome da conta (\"teste\")");
  const posConta = await (await p3.$("#btnConta")).boundingBox();
  verificar(posConta.x + posConta.width > 1280 - 60 && posConta.y < 120, "botão fica no canto superior direito");
  await p3.click("#btnConta"); await espera(150);
  const menu = await p3.evaluate(() => ({
    aberto: !document.getElementById("menuConta").hidden,
    email: document.getElementById("menuContaEmail").textContent,
    uid: document.getElementById("menuContaUid").textContent,
    status: document.getElementById("menuContaStatus").textContent,
    expandido: document.getElementById("btnConta").getAttribute("aria-expanded")
  }));
  verificar(menu.aberto && menu.email === "teste@chaymdf.com" && menu.uid === "UidDeTeste123" && menu.status === "Funcionário autorizado" && menu.expandido === "true",
    "menu mostra e-mail, UID e \"Funcionário autorizado\"");
  await p3.screenshot({ path: path.join(CAPTURAS, "s4-9-menu-conta.png") });
  await p3.mouse.click(400, 500); await espera(100);
  verificar(await p3.$eval("#menuConta", e => e.hidden), "clicar fora fecha o menu");
  await p3.click("#btnConta"); await espera(100);
  await p3.click("#btnSair"); await espera(200);
  const saiu = await p3.evaluate(() => ({
    sair: window.__MOCK__.sairChamado,
    login: !document.getElementById("telaLogin").hidden,
    texto: document.getElementById("btnContaTexto").textContent,
    nova: document.getElementById("btnNovaComanda").hidden
  }));
  verificar(saiu.sair === 1 && saiu.login && saiu.texto === "Entrar" && saiu.nova, "Sair: volta à tela de login, botão vira \"Entrar\" e some o \"Nova Comanda\"");
  const centro = await (await p3.$("#btnConta")).boundingBox();
  const noTopo = await p3.evaluate((x, y) => !!document.elementFromPoint(x, y).closest("#btnConta"), centro.x + centro.width / 2, centro.y + centro.height / 2);
  verificar(noTopo && await visivel(p3, "#formLogin"), "na tela de login o header (com \"Entrar\") continua visível por cima");
  await p3.screenshot({ path: path.join(CAPTURAS, "s4-10-login-com-header.png") });

  console.log("13. Conta logada que não é funcionário");
  const p4 = await novaPagina(SEMENTE, true);
  await p4.waitForSelector(".quadro-aviso");
  const aviso = await p4.$eval(".quadro-aviso", e => e.textContent);
  verificar(aviso.includes("teste@chaymdf.com") && aviso.includes("não está cadastrada"), "aviso diz qual conta entrou e que ela não é funcionário");
  await p4.click("#btnConta"); await espera(100);
  verificar(await p4.$eval("#menuContaStatus", e => e.textContent) === "Não cadastrada como funcionário", "menu mostra \"Não cadastrada como funcionário\" + UID para o administrador");
  await p4.screenshot({ path: path.join(CAPTURAS, "s4-11-sem-permissao.png") });
  await p4.keyboard.press("Escape"); await espera(100);
  await p4.click(".quadro-aviso .btn-salvar"); await espera(200);
  verificar(await p4.evaluate(() => window.__MOCK__.sairChamado === 1 && !document.getElementById("telaLogin").hidden), "botão \"Entrar com outra conta\" sai e abre o login");
  verificar(violacoes.length === 0 && erros.length === 0, "seções 12–13 sem violação de CSP nem erro de JS" + (violacoes.length + erros.length ? ": " + violacoes.concat(erros).join(" | ") : ""));

  console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
  await browser.close();
  servidor.close();
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error("FALHA NO TESTE:", e); process.exit(1); });
