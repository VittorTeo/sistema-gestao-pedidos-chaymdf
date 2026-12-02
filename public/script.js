(function () {
  "use strict";

  /* =========================================================
     CONFIGURAÇÕES DE SEGURANÇA
     ========================================================= */
  // S2 · Login de funcionários (Firebase Authentication, e-mail/senha).
  // Com "true", o quadro só carrega depois que um funcionário entra.
  var EXIGIR_LOGIN = true;

  // S6 · Remove pedidos que versões antigas do sistema guardavam no
  // navegador (dados de clientes sem criptografia).
  try { localStorage.removeItem("chaymdf_pedidos_v1"); } catch (erro) { /* armazenamento indisponível */ }

  /* =========================================================
     TEMA (diurno / noturno) — aplicado primeiro para evitar "piscar"
     ========================================================= */
  var CHAVE_TEMA = "chaymdf_tema";

  function lerTemaSalvo() {
    try {
      // Só aceita os dois valores conhecidos: qualquer outra coisa vira "diurno"
      return localStorage.getItem(CHAVE_TEMA) === "noturno" ? "noturno" : "diurno";
    } catch (erro) {
      return "diurno"; // padrão quando o armazenamento não está disponível
    }
  }

  function aplicarTema(tema) {
    if (tema === "noturno") {
      document.documentElement.setAttribute("data-tema", "noturno");
    } else {
      document.documentElement.removeAttribute("data-tema");
    }
    var btnTema = document.getElementById("btnTema");
    if (btnTema) {
      btnTema.setAttribute("aria-pressed", tema === "noturno" ? "true" : "false");
      document.getElementById("btnTemaTexto").textContent =
        tema === "noturno" ? "Modo diurno" : "Modo noturno";
    }
  }

  var temaAtual = lerTemaSalvo();
  aplicarTema(temaAtual);

  document.getElementById("btnTema").addEventListener("click", function () {
    temaAtual = temaAtual === "noturno" ? "diurno" : "noturno";
    aplicarTema(temaAtual);
    try {
      localStorage.setItem(CHAVE_TEMA, temaAtual);
    } catch (erro) {
      console.warn("Não foi possível salvar o tema:", erro);
    }
  });

  /* =========================================================
     CONSTANTES DO QUADRO
     ========================================================= */
  // Paleta harmônica para o indicador das colunas (funciona nos dois temas)
  var PALETA = [
    { nome: "Azul",     cor: "#3b6fb6" },
    { nome: "Âmbar",    cor: "#e0a100" },
    { nome: "Verde",    cor: "#2e9e64" },
    { nome: "Vermelho", cor: "#d0453a" },
    { nome: "Roxo",     cor: "#7c5cc4" },
    { nome: "Ciano",    cor: "#1f9aa8" },
    { nome: "Rosa",     cor: "#c94f8a" },
    { nome: "Grafite",  cor: "#6b7380" }
  ];
  var COR_PADRAO = "#6b7380";

  // Colunas padrão do quadro: Pedidos · Fazendo · Concluídos.
  // Os IDs são os mesmos que os pedidos já usam no campo "status" desde
  // a primeira versão, então nenhum pedido antigo perde a coluna.
  // "nomeAntigo": nome que a coluna tinha antes (renomeado automaticamente).
  var COLUNAS_PADRAO = [
    { id: "lancamento",  nome: "Pedidos",    nomeAntigo: "Lançamento",  cor: "#3b6fb6", ordem: 0 },
    { id: "andamento",   nome: "Fazendo",    nomeAntigo: "Andamento",   cor: "#e0a100", ordem: 1 },
    { id: "finalizados", nome: "Concluídos", nomeAntigo: "Finalizados", cor: "#2e9e64", ordem: 2 }
  ];

  var MAX_COLUNAS = 20;
  var MAX_NOME_COLUNA = 40;
  var REGEX_ID = /^[A-Za-z0-9_-]{1,40}$/;  // IDs de documento aceitos
  var REGEX_COR = /^#[0-9a-fA-F]{6}$/;     // só cores #RRGGBB (evita injeção de CSS)

  // Ícones fixos (texto constante do código, nunca dado do usuário)
  var ICONE_ALCA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.8"/><circle cx="15" cy="5" r="1.8"/><circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="9" cy="19" r="1.8"/><circle cx="15" cy="19" r="1.8"/></svg>';
  var ICONE_LAPIS = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 20H8L18.5 9.5L14.5 5.5L4 16V20Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M13 7L17 11" stroke="currentColor" stroke-width="1.8"/></svg>';
  var ICONE_MAIS = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5V19M5 12H19" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

  /* =========================================================
     ESTADO
     ========================================================= */
  var pedidos = [];                 // preenchido em tempo real pelo Firestore
  var colunas = [];                 // idem, já ordenadas por "ordem"
  var carregou = { pedidos: false, colunas: false };
  var estadoConexao = "carregando"; // "carregando" | "ok" | "erro"
  var colecaoPedidos = null;        // referência à coleção "pedidos"
  var colecaoColunas = null;        // referência à coleção "colunas"
  var paradasEscuta = [];           // encerram os onSnapshot (usado ao sair)
  var migrandoColunas = false;

  var arraste = null;               // estado do arraste em andamento (cards ou colunas)
  var renderPendente = false;       // chegou atualização do banco durante um arraste
  var focoPendente = null;          // seletor a focar depois de renderizar (teclado)

  /* =========================================================
     ELEMENTOS
     ========================================================= */
  var board = document.getElementById("board");

  var modalOverlay = document.getElementById("modalOverlay");
  var formComanda = document.getElementById("formComanda");
  var btnNovaComanda = document.getElementById("btnNovaComanda");

  var modalColunaOverlay = document.getElementById("modalColunaOverlay");
  var formColuna = document.getElementById("formColuna");
  var campoColunaNome = document.getElementById("campoColunaNome");
  var paletaCores = document.getElementById("paletaCores");
  var btnExcluirColuna = document.getElementById("btnExcluirColuna");
  var modalColunaTitulo = document.getElementById("modalColunaTitulo");

  var toast = document.getElementById("toast");
  var toastTexto = document.getElementById("toastTexto");
  var toastTimeout = null;

  /* =========================================================
     PERSISTÊNCIA · CLOUD FIRESTORE
     Coleção "pedidos": { nome, descricao, quantidade, prazo, status, criadoEm }
       → "status" guarda o ID da coluna em que o pedido está
     Coleção "colunas": { nome, cor, ordem }
     ========================================================= */
  function iniciarApp() {
    if (typeof firebase === "undefined" || !window.FIREBASE_CONFIG) {
      falhaConexao("SDK do Firebase ou firebase-config.js não carregou.");
      return;
    }

    firebase.initializeApp(window.FIREBASE_CONFIG);

    if (!EXIGIR_LOGIN) {
      btnNovaComanda.hidden = false;
      document.querySelector(".conta").hidden = true;
      iniciarFirestore();
      return;
    }

    // S2 · Só conecta ao banco depois que o funcionário entrar.
    // O Firebase lembra o login: quem já entrou não precisa digitar de novo.
    firebase.auth().onAuthStateChanged(function (usuario) {
      if (usuario) {
        esconderLogin(usuario);
        iniciarFirestore();
      } else {
        pararFirestore();
        mostrarLogin();
      }
    });
  }

  function iniciarFirestore() {
    if (paradasEscuta.length) return; // já conectado
    var db = firebase.firestore();
    colecaoPedidos = db.collection("pedidos");
    colecaoColunas = db.collection("colunas");

    // Escuta em tempo real: roda agora e a cada mudança feita por QUALQUER usuário
    paradasEscuta.push(colecaoColunas.onSnapshot(function (snapshot) {
      // Formato antigo (sem coleção "colunas"): cria as 3 colunas padrão uma vez
      if (snapshot.empty && !snapshot.metadata.fromCache) {
        criarColunasPadrao();
        return;
      }
      colunas = snapshot.docs.map(normalizarColuna).filter(Boolean);
      colunas.sort(function (a, b) { return a.ordem - b.ordem || a.nome.localeCompare(b.nome); });
      renomearColunasPadraoAntigas();
      carregou.colunas = colunas.length > 0;
      atualizarEstado();
    }, falhaConexao));

    paradasEscuta.push(colecaoPedidos.onSnapshot(function (snapshot) {
      // S3 · Documentos fora do formato são ignorados em vez de travar o quadro
      pedidos = snapshot.docs.map(normalizarPedido).filter(Boolean);
      pedidos.sort(function (a, b) { return b.criadoEm - a.criadoEm; }); // mais recentes primeiro
      carregou.pedidos = true;
      atualizarEstado();
    }, falhaConexao));
  }

  function atualizarEstado() {
    if (carregou.pedidos && carregou.colunas) {
      estadoConexao = "ok";
      if (semPermissao) { semPermissao = false; atualizarConta(); }
    }
    renderizarQuadro();
  }

  function pararFirestore() {
    paradasEscuta.forEach(function (parar) { parar(); });
    paradasEscuta = [];
    colecaoPedidos = null;
    colecaoColunas = null;
    pedidos = [];
    colunas = [];
    carregou = { pedidos: false, colunas: false };
    estadoConexao = "carregando";
    semPermissao = false;
    cancelarArraste();
    renderizarQuadro();
  }

  // Migração automática: IDs fixos tornam a operação segura mesmo se
  // dois computadores abrirem o sistema ao mesmo tempo (o "set" é idempotente).
  function criarColunasPadrao() {
    if (migrandoColunas) return;
    migrandoColunas = true;
    var lote = firebase.firestore().batch();
    COLUNAS_PADRAO.forEach(function (c) {
      lote.set(colecaoColunas.doc(c.id), { nome: c.nome, cor: c.cor, ordem: c.ordem });
    });
    lote.commit()
      .catch(falhaConexao)
      .then(function () { migrandoColunas = false; });
  }

  // Quadros criados com os nomes antigos (Lançamento/Andamento/Finalizados)
  // passam a se chamar Pedidos/Fazendo/Concluídos. Só renomeia a coluna se
  // ela ainda tiver EXATAMENTE o nome antigo: nomes personalizados ficam.
  var renomeacaoFeita = false;
  function renomearColunasPadraoAntigas() {
    if (renomeacaoFeita) return;
    renomeacaoFeita = true;
    var lote = firebase.firestore().batch();
    var algum = false;
    COLUNAS_PADRAO.forEach(function (padrao) {
      var coluna = buscarColuna(padrao.id);
      if (coluna && coluna.nome === padrao.nomeAntigo) {
        coluna.nome = padrao.nome; // resposta imediata na tela
        lote.update(colecaoColunas.doc(padrao.id), { nome: padrao.nome });
        algum = true;
      }
    });
    if (algum) {
      lote.commit().catch(function (erro) {
        console.error("Erro ao renomear colunas padrão:", erro);
        renomeacaoFeita = false; // tenta de novo na próxima atualização
      });
    }
  }

  // S3 · Nunca confia no formato do que vem do banco
  function normalizarPedido(doc) {
    // "estimate": enquanto o servidor não confirma a data, usa a hora local
    var d = doc.data({ serverTimestamps: "estimate" }) || {};

    if (typeof d.nome !== "string" || typeof d.prazo !== "string" ||
        typeof d.status !== "string" || !REGEX_ID.test(d.status)) {
      console.warn("Pedido ignorado (formato inválido):", doc.id);
      return null;
    }

    return {
      id: doc.id,
      nome: d.nome,
      descricao: typeof d.descricao === "string" ? d.descricao : "",
      quantidade: Number.isInteger(d.quantidade) ? d.quantidade : 0,
      prazo: d.prazo,
      status: d.status,
      criadoEm: (d.criadoEm && typeof d.criadoEm.toMillis === "function") ? d.criadoEm.toMillis() : 0
    };
  }

  function normalizarColuna(doc) {
    var d = doc.data() || {};
    if (!REGEX_ID.test(doc.id) || typeof d.nome !== "string" || !d.nome.trim()) {
      console.warn("Coluna ignorada (formato inválido):", doc.id);
      return null;
    }
    return {
      id: doc.id,
      nome: d.nome.trim().slice(0, MAX_NOME_COLUNA),
      cor: REGEX_COR.test(d.cor) ? d.cor : COR_PADRAO,
      ordem: (typeof d.ordem === "number" && isFinite(d.ordem)) ? d.ordem : 0
    };
  }

  function falhaConexao(erro) {
    console.error("Erro no Firestore:", erro);
    estadoConexao = "erro";
    semPermissao = !!(erro && erro.code === "permission-denied");
    atualizarConta();
    renderizarQuadro();
    exibirToast(mensagemDeErro(erro));
  }

  function mensagemDeErro(erro) {
    if (erro && erro.code === "permission-denied") {
      return EXIGIR_LOGIN
        ? "Seu usuário não tem permissão. Peça ao administrador para cadastrá-lo como funcionário."
        : "Sem permissão no banco de dados (verifique as regras do Firestore).";
    }
    if (erro && erro.code === "unavailable") {
      return "Sem conexão com o banco de dados. Verifique a internet.";
    }
    return "Não foi possível acessar o banco de dados.";
  }

  /* =========================================================
     CONSULTAS AO ESTADO
     ========================================================= */
  function buscarColuna(id) {
    for (var i = 0; i < colunas.length; i++) {
      if (colunas[i].id === id) return colunas[i];
    }
    return null;
  }

  // Pedido "órfão" (coluna apagada ou inexistente) aparece na primeira
  // coluna em vez de sumir; ao ser movido, volta a ter uma coluna válida.
  function colunaDoPedido(pedido) {
    return buscarColuna(pedido.status) ? pedido.status : (colunas[0] && colunas[0].id);
  }

  function pedidosDaColuna(idColuna) {
    return pedidos.filter(function (p) { return colunaDoPedido(p) === idColuna; });
  }

  /* =========================================================
     RENDERIZAÇÃO DO QUADRO
     Tudo que vem do usuário (nomes, descrições, títulos de coluna)
     entra no DOM por textContent — nunca por innerHTML.
     ========================================================= */
  function renderizarQuadro() {
    // Não redesenha no meio de um arraste: aplica quando a peça for solta
    if (arraste && arraste.ativo) {
      renderPendente = true;
      return;
    }
    renderPendente = false;

    var rolagem = board.scrollLeft;
    var foco = focoPendente || seletorDoFoco();
    focoPendente = null;
    board.textContent = "";

    if (estadoConexao !== "ok") {
      var aviso = criarElemento("div", "coluna-vazia quadro-aviso");
      if (estadoConexao === "carregando") {
        aviso.textContent = "Carregando quadro...";
      } else if (semPermissao && usuarioAtual) {
        // Entrou, mas a conta não está em "funcionarios": mostra qual é e como resolver
        aviso.textContent = "A conta " + (usuarioAtual.email || "atual") +
          " entrou, mas não está cadastrada como funcionário.\n" +
          "Abra o menu da conta (canto superior direito) para copiar o UID e enviar ao administrador, " +
          "ou entre com outra conta.";
        var acoes = criarElemento("div", "aviso-acoes");
        var btnOutra = criarElemento("button", "btn-salvar");
        btnOutra.type = "button";
        btnOutra.textContent = "Entrar com outra conta";
        btnOutra.addEventListener("click", sairDaConta);
        acoes.appendChild(btnOutra);
        aviso.appendChild(acoes);
      } else {
        aviso.textContent = "Não foi possível carregar os pedidos.";
      }
      board.appendChild(aviso);
      return;
    }

    colunas.forEach(function (coluna, indice) {
      board.appendChild(criarColuna(coluna, pedidosDaColuna(coluna.id), indice === 0));
    });
    board.appendChild(criarBotaoNovaColuna());

    board.scrollLeft = rolagem;

    // Devolve o foco ao mesmo card/botão (atualizações em tempo real não
    // podem "roubar" o foco de quem usa o teclado)
    if (foco) {
      var alvo = board.querySelector(foco);
      if (alvo) alvo.focus({ preventScroll: true });
    }
  }

  // Descreve o elemento focado no quadro por um seletor estável (ID do documento)
  function seletorDoFoco() {
    var ativo = document.activeElement;
    if (!ativo || !board.contains(ativo)) return null;
    var cartao = ativo.closest(".cartao");
    if (cartao) return '.cartao[data-id="' + CSS.escape(cartao.dataset.id) + '"]';
    var coluna = ativo.closest(".coluna");
    if (coluna) {
      var classe = ativo.classList.contains("coluna-editar") ? ".coluna-editar" : ".coluna-alca";
      return '.coluna[data-coluna="' + CSS.escape(coluna.dataset.coluna) + '"] ' + classe;
    }
    return ativo.classList.contains("coluna-nova") ? ".coluna-nova" : null;
  }

  function criarElemento(tag, classe) {
    var el = document.createElement(tag);
    if (classe) el.className = classe;
    return el;
  }

  function criarColuna(coluna, lista, ehPrimeira) {
    var secao = criarElemento("section", "coluna");
    secao.dataset.coluna = coluna.id;
    secao.style.setProperty("--cor-coluna", coluna.cor); // cor já validada (#RRGGBB)
    secao.setAttribute("aria-label", "Coluna " + coluna.nome);

    // ---- Cabeçalho: alça · indicador · título | contagem · editar ----
    var cabecalho = criarElemento("div", "coluna-cabecalho");
    var titulo = criarElemento("div", "coluna-titulo");

    var alca = criarElemento("button", "coluna-alca");
    alca.type = "button";
    alca.innerHTML = ICONE_ALCA; // constante do código
    alca.title = "Arraste para mover a coluna (ou use as setas ← →)";
    alca.setAttribute("aria-label", "Mover coluna " + coluna.nome + " (setas esquerda e direita)");
    alca.addEventListener("pointerdown", function (e) { prepararArraste(e, "coluna", coluna.id, secao); });
    alca.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        moverColunaPorTeclado(coluna.id, e.key === "ArrowLeft" ? -1 : 1);
      }
    });

    var indicador = criarElemento("span", "coluna-indicador");
    var h2 = criarElemento("h2");
    h2.textContent = coluna.nome;
    h2.title = "Clique duas vezes para editar";
    h2.addEventListener("dblclick", function () { abrirModalColuna(coluna); });

    titulo.appendChild(alca);
    titulo.appendChild(indicador);
    titulo.appendChild(h2);

    var acoes = criarElemento("div", "coluna-acoes");
    var contagem = criarElemento("span", "coluna-contagem");
    contagem.textContent = lista.length;
    var editar = criarElemento("button", "coluna-editar");
    editar.type = "button";
    editar.innerHTML = ICONE_LAPIS; // constante do código
    editar.title = "Editar nome e cor";
    editar.setAttribute("aria-label", "Editar coluna " + coluna.nome);
    editar.addEventListener("click", function () { abrirModalColuna(coluna); });
    acoes.appendChild(contagem);
    acoes.appendChild(editar);

    cabecalho.appendChild(titulo);
    cabecalho.appendChild(acoes);

    // ---- Lista de cartões ----
    var corpo = criarElemento("div", "coluna-lista");
    if (lista.length === 0) {
      var vazio = criarElemento("div", "coluna-vazia");
      vazio.textContent = ehPrimeira
        ? "Nenhum pedido aqui.\nClique em “+ Nova Comanda” para cadastrar."
        : "Arraste um pedido\npara esta coluna.";
      corpo.appendChild(vazio);
    } else {
      lista.forEach(function (pedido) { corpo.appendChild(criarCartao(pedido)); });
    }

    secao.appendChild(cabecalho);
    secao.appendChild(corpo);
    return secao;
  }

  function criarBotaoNovaColuna() {
    var botao = criarElemento("button", "coluna-nova");
    botao.type = "button";
    botao.innerHTML = ICONE_MAIS; // constante do código
    var texto = criarElemento("span");
    texto.textContent = "Nova Coluna";
    botao.appendChild(texto);
    botao.addEventListener("click", function () { abrirModalColuna(null); });
    return botao;
  }

  function criarCartao(pedido) {
    var cartao = criarElemento("article", "cartao");
    cartao.dataset.id = pedido.id;
    cartao.tabIndex = 0;
    cartao.setAttribute("aria-roledescription", "cartão de pedido arrastável");
    cartao.setAttribute("aria-label", pedido.nome + ". Use as setas esquerda e direita para mudar de coluna.");

    var topo = criarElemento("div", "cartao-topo");
    var nome = criarElemento("span", "cartao-nome");
    var remover = criarElemento("button", "cartao-remover");
    remover.type = "button";
    remover.title = "Remover pedido";
    remover.setAttribute("aria-label", "Remover pedido");
    remover.textContent = "×";
    topo.appendChild(nome);
    topo.appendChild(remover);

    var descricao = criarElemento("p", "cartao-descricao");
    var rodape = criarElemento("div", "cartao-rodape");
    var qtd = criarElemento("span", "badge badge-qtd");
    var prazo = criarElemento("span", "badge badge-prazo");
    rodape.appendChild(qtd);
    rodape.appendChild(prazo);

    // Dados do usuário: sempre textContent
    nome.textContent = pedido.nome;
    descricao.textContent = pedido.descricao;
    qtd.textContent = pedido.quantidade + "x peça(s)";
    prazo.textContent = pedido.prazo;

    cartao.appendChild(topo);
    cartao.appendChild(descricao);
    cartao.appendChild(rodape);

    remover.addEventListener("click", function (evento) {
      evento.stopPropagation();
      removerPedido(pedido);
    });

    // Arrastar (mouse, caneta ou toque longo) e teclado (setas)
    cartao.addEventListener("pointerdown", function (e) { prepararArraste(e, "pedido", pedido.id, cartao); });
    cartao.addEventListener("contextmenu", function (e) { if (arraste) e.preventDefault(); });
    cartao.addEventListener("keydown", function (e) {
      if (e.target !== cartao) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        moverPedidoPorTeclado(pedido, e.key === "ArrowLeft" ? -1 : 1);
      }
    });

    return cartao;
  }

  /* =========================================================
     AÇÕES · PEDIDOS
     ========================================================= */
  function removerPedido(pedido) {
    // O banco é compartilhado: confirma antes de apagar para todos
    if (!window.confirm("Remover o pedido \"" + pedido.nome + "\"? Esta ação não pode ser desfeita.")) return;

    colecaoPedidos.doc(pedido.id).delete()
      .then(function () { exibirToast("Pedido removido."); })
      .catch(function (erro) {
        console.error("Erro ao remover:", erro);
        exibirToast(mensagemDeErro(erro));
      });
    // O quadro se atualiza sozinho pelo onSnapshot
  }

  function moverPedido(idPedido, idColuna) {
    var pedido = pedidos.find(function (p) { return p.id === idPedido; });
    var coluna = buscarColuna(idColuna);
    if (!pedido || !coluna || pedido.status === idColuna) return false;

    pedido.status = idColuna; // resposta imediata na tela
    colecaoPedidos.doc(idPedido).update({ status: idColuna })
      .catch(function (erro) {
        console.error("Erro ao mover:", erro);
        exibirToast(mensagemDeErro(erro));
      });
    exibirToast("Pedido movido para \"" + coluna.nome + "\".");
    return true;
  }

  function moverPedidoPorTeclado(pedido, direcao) {
    var indice = colunas.findIndex(function (c) { return c.id === colunaDoPedido(pedido); });
    var destino = colunas[indice + direcao];
    if (!destino) return;
    focoPendente = '.cartao[data-id="' + CSS.escape(pedido.id) + '"]';
    moverPedido(pedido.id, destino.id);
    renderizarQuadro();
  }

  /* =========================================================
     AÇÕES · COLUNAS
     ========================================================= */
  function salvarOrdemColunas(idsEmOrdem) {
    var lote = firebase.firestore().batch();
    var mudou = false;
    idsEmOrdem.forEach(function (id, indice) {
      var coluna = buscarColuna(id);
      if (coluna && coluna.ordem !== indice) {
        coluna.ordem = indice; // resposta imediata na tela
        lote.update(colecaoColunas.doc(id), { ordem: indice });
        mudou = true;
      }
    });
    if (!mudou) return false;

    colunas.sort(function (a, b) { return a.ordem - b.ordem; });
    lote.commit().catch(function (erro) {
      console.error("Erro ao reordenar colunas:", erro);
      exibirToast(mensagemDeErro(erro));
    });
    return true;
  }

  function moverColunaPorTeclado(idColuna, direcao) {
    var ids = colunas.map(function (c) { return c.id; });
    var de = ids.indexOf(idColuna);
    var para = de + direcao;
    if (de < 0 || para < 0 || para >= ids.length) return;
    ids.splice(para, 0, ids.splice(de, 1)[0]);
    focoPendente = '.coluna[data-coluna="' + CSS.escape(idColuna) + '"] .coluna-alca';
    if (salvarOrdemColunas(ids)) {
      renderizarQuadro();
      exibirToast("Coluna movida.");
    }
  }

  /* =========================================================
     ARRASTAR E SOLTAR COM EFEITO 3D (Pointer Events)
     Funciona com mouse, caneta e toque (toque longo nos cards).
     O original vira um "encaixe" tracejado e uma cópia levantada
     (fantasma) segue o ponteiro, inclinando conforme a velocidade.
     ========================================================= */
  var LIMIAR_MOUSE = 5;      // px antes de começar a arrastar com o mouse
  var ESPERA_TOQUE = 280;    // ms de toque parado para "pegar" um card no celular
  var LIMIAR_TOQUE = 8;      // px: se o dedo andar antes disso, é rolagem

  function prepararArraste(evento, tipo, id, elemento) {
    if (arraste || evento.button !== 0) return;
    if (tipo === "pedido" && evento.target.closest("button")) return; // ex.: botão remover

    var toqueComEspera = evento.pointerType === "touch" && tipo === "pedido";
    if (evento.pointerType !== "touch") evento.preventDefault(); // evita selecionar texto

    arraste = {
      tipo: tipo, id: id, origem: elemento, ativo: false,
      toqueComEspera: toqueComEspera, pointerId: evento.pointerId,
      x0: evento.clientX, y0: evento.clientY, x: evento.clientX, y: evento.clientY,
      ultimoX: evento.clientX, inclinacao: 0, alvo: null, fantasma: null, timer: null
    };

    if (toqueComEspera) {
      arraste.timer = setTimeout(function () {
        if (arraste && !arraste.ativo) ativarArraste();
      }, ESPERA_TOQUE);
    }

    document.addEventListener("pointermove", aoMoverPonteiro);
    document.addEventListener("pointerup", aoSoltarPonteiro);
    document.addEventListener("pointercancel", cancelarArraste);
  }

  function aoMoverPonteiro(evento) {
    if (!arraste || evento.pointerId !== arraste.pointerId) return;
    arraste.x = evento.clientX;
    arraste.y = evento.clientY;

    if (!arraste.ativo) {
      var distancia = Math.hypot(arraste.x - arraste.x0, arraste.y - arraste.y0);
      if (arraste.toqueComEspera) {
        if (distancia > LIMIAR_TOQUE) cancelarArraste(); // o usuário está rolando a tela
        return;
      }
      if (distancia < LIMIAR_MOUSE) return;
      ativarArraste();
    }

    moverFantasma();
    rolarQuadroNasBordas();
    atualizarAlvo();
  }

  function ativarArraste() {
    var origem = arraste.origem;
    var ret = origem.getBoundingClientRect();
    arraste.ativo = true;
    arraste.desvioX = arraste.x0 - ret.left;
    arraste.desvioY = arraste.y0 - ret.top;

    // Cópia "levantada" da peça (estilos aplicados via CSSOM: compatível com a CSP)
    var fantasma = origem.cloneNode(true);
    fantasma.classList.add("fantasma-arraste", arraste.tipo === "coluna" ? "fantasma-coluna" : "fantasma-pedido");
    fantasma.setAttribute("aria-hidden", "true");
    fantasma.removeAttribute("tabindex");
    fantasma.style.width = ret.width + "px";
    fantasma.style.height = ret.height + "px";
    fantasma.style.left = ret.left + "px";
    fantasma.style.top = ret.top + "px";
    if (arraste.tipo === "coluna") {
      var coluna = buscarColuna(arraste.id);
      if (coluna) fantasma.style.setProperty("--cor-coluna", coluna.cor);
    }
    document.body.appendChild(fantasma);
    arraste.fantasma = fantasma;

    origem.classList.add("placeholder-arraste");
    document.body.classList.add("arrastando-algo");
    if (arraste.toqueComEspera && navigator.vibrate) navigator.vibrate(12);

    // No quadro seguinte, "levanta" a peça (a transição do CSS anima a inclinação)
    requestAnimationFrame(function () {
      if (arraste && arraste.fantasma === fantasma) fantasma.classList.add("levantado");
    });
  }

  function moverFantasma() {
    var f = arraste.fantasma;
    f.style.left = (arraste.x - arraste.desvioX) + "px";
    f.style.top = (arraste.y - arraste.desvioY) + "px";

    // Inclinação física: acompanha a velocidade horizontal e volta ao repouso
    var velocidade = arraste.x - arraste.ultimoX;
    arraste.ultimoX = arraste.x;
    arraste.inclinacao = Math.max(-9, Math.min(9, arraste.inclinacao * 0.75 + velocidade * 0.6));
    f.style.setProperty("--inclinacao", (2 + arraste.inclinacao).toFixed(1) + "deg");
  }

  function rolarQuadroNasBordas() {
    var ret = board.getBoundingClientRect();
    var margem = 60;
    if (arraste.x > ret.right - margem) board.scrollLeft += 16;
    else if (arraste.x < ret.left + margem) board.scrollLeft -= 16;
  }

  function atualizarAlvo() {
    if (arraste.tipo === "pedido") {
      // O fantasma ignora o ponteiro (pointer-events: none), então
      // elementFromPoint encontra a coluna que está embaixo dele
      var sob = document.elementFromPoint(arraste.x, arraste.y);
      var coluna = sob && sob.closest(".board .coluna");
      if (coluna !== arraste.alvo) {
        if (arraste.alvo) arraste.alvo.classList.remove("drag-over");
        if (coluna) coluna.classList.add("drag-over");
        arraste.alvo = coluna;
      }
      return;
    }

    // Coluna: reordena ao vivo, encaixando antes da primeira coluna cujo
    // meio esteja à direita do ponteiro
    var outras = Array.prototype.filter.call(board.querySelectorAll(".coluna"), function (c) {
      return c !== arraste.origem;
    });
    var referencia = board.querySelector(".coluna-nova");
    for (var i = 0; i < outras.length; i++) {
      var r = outras[i].getBoundingClientRect();
      if (arraste.x < r.left + r.width / 2) { referencia = outras[i]; break; }
    }
    if (arraste.origem.nextElementSibling !== referencia) {
      board.insertBefore(arraste.origem, referencia);
    }
  }

  function aoSoltarPonteiro(evento) {
    if (!arraste || evento.pointerId !== arraste.pointerId) return;
    var dados = arraste;
    var estavaAtivo = dados.ativo;
    var alvo = dados.alvo;
    var novaOrdem = dados.tipo === "coluna"
      ? Array.prototype.map.call(board.querySelectorAll(".coluna"), function (c) { return c.dataset.coluna; })
      : null;

    encerrarArraste();
    if (!estavaAtivo) return; // foi só um clique

    if (dados.tipo === "pedido" && alvo) {
      moverPedido(dados.id, alvo.dataset.coluna);
    } else if (dados.tipo === "coluna" && novaOrdem) {
      if (salvarOrdemColunas(novaOrdem)) exibirToast("Coluna movida.");
    }
    renderizarQuadro();
  }

  function cancelarArraste() {
    if (!arraste) return;
    var estavaAtivo = arraste.ativo;
    encerrarArraste();
    if (estavaAtivo) renderizarQuadro(); // desfaz a reordenação ao vivo
  }

  function encerrarArraste() {
    document.removeEventListener("pointermove", aoMoverPonteiro);
    document.removeEventListener("pointerup", aoSoltarPonteiro);
    document.removeEventListener("pointercancel", cancelarArraste);
    if (!arraste) return;
    clearTimeout(arraste.timer);
    if (arraste.fantasma) arraste.fantasma.remove();
    if (arraste.alvo) arraste.alvo.classList.remove("drag-over");
    arraste.origem.classList.remove("placeholder-arraste");
    document.body.classList.remove("arrastando-algo");
    arraste = null;
  }

  // No celular, impede a tela de rolar enquanto um card está "levantado"
  document.addEventListener("touchmove", function (evento) {
    if (arraste && arraste.ativo) evento.preventDefault();
  }, { passive: false });

  /* =========================================================
     MODAIS (genéricos)
     ========================================================= */
  function abrirOverlay(overlay, campoFoco) {
    overlay.classList.add("aberto");
    document.body.style.overflow = "hidden";
    if (campoFoco) setTimeout(function () { campoFoco.focus(); }, 150);
  }

  function fecharOverlay(overlay) {
    overlay.classList.remove("aberto");
    if (!document.querySelector(".modal-overlay.aberto")) document.body.style.overflow = "";
  }

  function fecharModais() {
    document.querySelectorAll(".modal-overlay.aberto").forEach(fecharOverlay);
  }

  document.querySelectorAll(".modal-overlay").forEach(function (overlay) {
    // Fecha ao clicar fora do conteúdo do modal
    overlay.addEventListener("click", function (evento) {
      if (evento.target === overlay) fecharOverlay(overlay);
    });
    // Botões "×" e "Cancelar"
    overlay.querySelectorAll("[data-fechar]").forEach(function (botao) {
      botao.addEventListener("click", function () { fecharOverlay(overlay); });
    });
  });

  // ESC: cancela um arraste ou fecha o modal aberto
  document.addEventListener("keydown", function (evento) {
    if (evento.key !== "Escape") return;
    if (arraste) { cancelarArraste(); return; }
    fecharModais();
  });

  function limparErrosFormulario(form) {
    form.querySelectorAll(".campo").forEach(function (campo) {
      campo.classList.remove("invalido");
    });
  }

  function marcarInvalido(nomeCampo) {
    var campo = document.querySelector('[data-campo="' + nomeCampo + '"]');
    if (campo) campo.classList.add("invalido");
  }

  /* =========================================================
     MODAL · NOVA COMANDA
     ========================================================= */
  btnNovaComanda.addEventListener("click", function () {
    limparErrosFormulario(formComanda);
    formComanda.reset();
    abrirOverlay(modalOverlay, document.getElementById("campoNome"));
  });

  formComanda.addEventListener("submit", function (evento) {
    evento.preventDefault();
    limparErrosFormulario(formComanda);

    var nome = document.getElementById("campoNome").value.trim();
    var descricao = document.getElementById("campoDescricao").value.trim();
    var quantidadeStr = document.getElementById("campoQuantidade").value.trim();
    var prazo = document.getElementById("campoPrazo").value.trim();
    var quantidade = parseInt(quantidadeStr, 10);

    var valido = true;

    if (!nome) { marcarInvalido("nome"); valido = false; }
    if (!descricao) { marcarInvalido("descricao"); valido = false; }
    if (!quantidadeStr || isNaN(quantidade) || quantidade < 1) { marcarInvalido("quantidade"); valido = false; }
    if (!dataValida(prazo)) { marcarInvalido("prazo"); valido = false; }

    if (!valido) return;

    var primeira = colunas[0];
    if (!colecaoPedidos || !primeira) {
      exibirToast("Sem conexão com o banco de dados.");
      return;
    }

    colecaoPedidos.add({
      nome: nome,
      descricao: descricao,
      quantidade: quantidade,
      prazo: prazo,
      status: primeira.id, // toda nova comanda entra na primeira coluna
      criadoEm: firebase.firestore.FieldValue.serverTimestamp()
    }).catch(function (erro) {
      console.error("Erro ao salvar:", erro);
      exibirToast(mensagemDeErro(erro));
    });

    // O Firestore mostra o cartão na hora (antes mesmo da confirmação do servidor)
    fecharOverlay(modalOverlay);
    exibirToast("Comanda \"" + nome + "\" criada em \"" + primeira.nome + "\".");
  });

  /* =========================================================
     MODAL · NOVA COLUNA / EDITAR COLUNA
     ========================================================= */
  var colunaEditando = null;   // null = criando uma coluna nova
  var corSelecionada = PALETA[0].cor;

  PALETA.forEach(function (item) {
    var amostra = criarElemento("button", "amostra-cor");
    amostra.type = "button";
    amostra.dataset.cor = item.cor;
    amostra.title = item.nome;
    amostra.setAttribute("role", "radio");
    amostra.setAttribute("aria-label", item.nome);
    amostra.style.setProperty("--cor-amostra", item.cor);
    amostra.addEventListener("click", function () { selecionarCor(item.cor); });
    paletaCores.appendChild(amostra);
  });

  function selecionarCor(cor) {
    corSelecionada = REGEX_COR.test(cor) ? cor : COR_PADRAO;
    paletaCores.querySelectorAll(".amostra-cor").forEach(function (amostra) {
      amostra.setAttribute("aria-checked", amostra.dataset.cor === corSelecionada ? "true" : "false");
    });
  }

  // Sugere uma cor que ainda não está em uso
  function proximaCorLivre() {
    var usadas = colunas.map(function (c) { return c.cor; });
    var livre = PALETA.find(function (p) { return usadas.indexOf(p.cor) === -1; });
    return (livre || PALETA[colunas.length % PALETA.length]).cor;
  }

  function abrirModalColuna(coluna) {
    if (estadoConexao !== "ok") return;
    colunaEditando = coluna || null;
    limparErrosFormulario(formColuna);
    modalColunaTitulo.textContent = coluna ? "Editar Coluna" : "Nova Coluna";
    campoColunaNome.value = coluna ? coluna.nome : "";
    selecionarCor(coluna ? coluna.cor : proximaCorLivre());
    btnExcluirColuna.hidden = !coluna;
    abrirOverlay(modalColunaOverlay, campoColunaNome);
  }

  formColuna.addEventListener("submit", function (evento) {
    evento.preventDefault();
    limparErrosFormulario(formColuna);

    var nome = campoColunaNome.value.trim();
    if (!nome || nome.length > MAX_NOME_COLUNA) {
      marcarInvalido("colunaNome");
      return;
    }

    var promessa, mensagem;
    if (colunaEditando) {
      promessa = colecaoColunas.doc(colunaEditando.id).update({ nome: nome, cor: corSelecionada });
      mensagem = "Coluna \"" + nome + "\" atualizada.";
    } else {
      if (colunas.length >= MAX_COLUNAS) {
        exibirToast("Limite de " + MAX_COLUNAS + " colunas atingido.");
        return;
      }
      var maiorOrdem = colunas.reduce(function (m, c) { return Math.max(m, c.ordem); }, -1);
      promessa = colecaoColunas.add({ nome: nome, cor: corSelecionada, ordem: maiorOrdem + 1 });
      mensagem = "Coluna \"" + nome + "\" criada.";
    }

    promessa.catch(function (erro) {
      console.error("Erro ao salvar coluna:", erro);
      exibirToast(mensagemDeErro(erro));
    });
    fecharOverlay(modalColunaOverlay);
    exibirToast(mensagem);
  });

  btnExcluirColuna.addEventListener("click", function () {
    var coluna = colunaEditando;
    if (!coluna) return;

    // Integridade: nunca deixa pedidos sem coluna nem o quadro sem colunas
    var quantidade = pedidosDaColuna(coluna.id).length;
    if (quantidade > 0) {
      exibirToast("Mova os " + quantidade + " pedido(s) desta coluna antes de excluí-la.");
      return;
    }
    if (colunas.length <= 1) {
      exibirToast("O quadro precisa de pelo menos uma coluna.");
      return;
    }
    if (!window.confirm("Excluir a coluna \"" + coluna.nome + "\"?")) return;

    colecaoColunas.doc(coluna.id).delete()
      .then(function () { exibirToast("Coluna excluída."); })
      .catch(function (erro) {
        console.error("Erro ao excluir coluna:", erro);
        exibirToast(mensagemDeErro(erro));
      });
    fecharOverlay(modalColunaOverlay);
  });

  /* =========================================================
     MÁSCARA DE DATA · DD/MM/AAAA HH:MM
     ========================================================= */
  var campoPrazo = document.getElementById("campoPrazo");

  // Bloqueia letras e símbolos já na digitação (as barras são automáticas)
  campoPrazo.addEventListener("beforeinput", function (evento) {
    if (evento.data && /\D/.test(evento.data) && evento.inputType !== "insertFromPaste") {
      evento.preventDefault();
    }
  });

  // Reformata a cada alteração (digitação, colar, apagar)
  campoPrazo.addEventListener("input", function () {
    campoPrazo.value = formatarData(campoPrazo.value);
  });

  // Monta "DD/MM/AAAA HH:MM" a partir de até 12 dígitos
  function formatarData(texto) {
    var n = texto.replace(/\D/g, "").slice(0, 12); // só dígitos, no máximo 12
    var resultado = n.slice(0, 2);
    if (n.length > 2)  resultado += "/" + n.slice(2, 4);   // mês
    if (n.length > 4)  resultado += "/" + n.slice(4, 8);   // ano
    if (n.length > 8)  resultado += " " + n.slice(8, 10);  // hora
    if (n.length > 10) resultado += ":" + n.slice(10, 12); // minutos
    return resultado;
  }

  // Confere o formato, se a data existe no calendário (ex.: 31/02 é inválido)
  // e se a hora está entre 00:00 e 23:59
  function dataValida(texto) {
    var partes = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/.exec(texto);
    if (!partes) return false;

    var dia = parseInt(partes[1], 10);
    var mes = parseInt(partes[2], 10);
    var ano = parseInt(partes[3], 10);
    var hora = parseInt(partes[4], 10);
    var minuto = parseInt(partes[5], 10);
    if (ano < 1900 || hora > 23 || minuto > 59) return false;

    var data = new Date(ano, mes - 1, dia);
    return data.getFullYear() === ano &&
           data.getMonth() === mes - 1 &&
           data.getDate() === dia;
  }

  /* =========================================================
     LOGIN DE FUNCIONÁRIOS (S2)
     ========================================================= */
  var telaLogin = document.getElementById("telaLogin");
  var formLogin = document.getElementById("formLogin");
  var loginErro = document.getElementById("loginErro");
  var btnEntrar = document.getElementById("btnEntrar");
  var btnSair = document.getElementById("btnSair");
  var btnConta = document.getElementById("btnConta");
  var btnContaTexto = document.getElementById("btnContaTexto");
  var menuConta = document.getElementById("menuConta");
  var menuContaEmail = document.getElementById("menuContaEmail");
  var menuContaStatus = document.getElementById("menuContaStatus");
  var menuContaUid = document.getElementById("menuContaUid");
  var btnCopiarUid = document.getElementById("btnCopiarUid");
  var cabecalho = document.querySelector(".app-header");

  var usuarioAtual = null;   // conta logada (ou null)
  var semPermissao = false;  // logou, mas o banco recusou (não é funcionário)

  function mostrarLogin() {
    usuarioAtual = null;
    fecharModais();
    fecharMenuConta();
    document.body.classList.add("sem-login");
    // A tela de login começa logo abaixo do header (que fica visível por cima)
    telaLogin.style.paddingTop = (cabecalho.offsetHeight + 20) + "px";
    telaLogin.hidden = false;
    btnNovaComanda.hidden = true;
    loginErro.textContent = "";
    atualizarConta();
    setTimeout(function () { document.getElementById("loginEmail").focus(); }, 50);
  }

  function esconderLogin(usuario) {
    usuarioAtual = usuario;
    document.body.classList.remove("sem-login");
    telaLogin.hidden = true;
    btnNovaComanda.hidden = false;
    formLogin.reset();
    atualizarConta();
  }

  // Botão da conta no canto superior direito: "Entrar" ou o nome de quem entrou
  function atualizarConta() {
    if (!EXIGIR_LOGIN) return;
    // "Nova Comanda" só para quem entrou E tem permissão no banco
    btnNovaComanda.hidden = !usuarioAtual || semPermissao;
    if (!usuarioAtual) {
      btnConta.classList.add("deslogado");
      btnContaTexto.textContent = "Entrar";
      btnConta.title = "Entrar";
      btnConta.setAttribute("aria-haspopup", "false");
      return;
    }
    var email = usuarioAtual.email || "funcionário";
    btnConta.classList.remove("deslogado");
    btnContaTexto.textContent = email.split("@")[0];
    btnConta.title = "Conta: " + email;
    btnConta.setAttribute("aria-haspopup", "true");
    menuContaEmail.textContent = email;
    menuContaUid.textContent = usuarioAtual.uid || "—";
    if (semPermissao) {
      menuContaStatus.textContent = "Não cadastrada como funcionário";
      menuContaStatus.classList.add("sem-permissao");
    } else if (estadoConexao === "ok") {
      menuContaStatus.textContent = "Funcionário autorizado";
      menuContaStatus.classList.remove("sem-permissao");
    } else {
      menuContaStatus.textContent = "";
    }
  }

  function abrirMenuConta() {
    atualizarConta();
    menuConta.hidden = false;
    btnConta.setAttribute("aria-expanded", "true");
  }

  function fecharMenuConta() {
    menuConta.hidden = true;
    btnConta.setAttribute("aria-expanded", "false");
  }

  btnConta.addEventListener("click", function () {
    if (!usuarioAtual) {
      // Sem login: leva direto ao formulário
      document.getElementById("loginEmail").focus();
      return;
    }
    if (menuConta.hidden) abrirMenuConta(); else fecharMenuConta();
  });

  // Fecha o menu ao clicar fora ou apertar Esc
  document.addEventListener("click", function (evento) {
    if (!menuConta.hidden && !evento.target.closest(".conta")) fecharMenuConta();
  });
  document.addEventListener("keydown", function (evento) {
    if (evento.key === "Escape" && !menuConta.hidden) {
      fecharMenuConta();
      btnConta.focus();
    }
  });

  btnCopiarUid.addEventListener("click", function () {
    var uid = usuarioAtual && usuarioAtual.uid;
    if (!uid) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(uid)
        .then(function () { exibirToast("UID copiado."); })
        .catch(function () { exibirToast("Selecione o código e copie com Ctrl+C."); });
    } else {
      exibirToast("Selecione o código e copie com Ctrl+C.");
    }
  });

  function sairDaConta() {
    fecharMenuConta();
    firebase.auth().signOut();
  }

  formLogin.addEventListener("submit", function (evento) {
    evento.preventDefault();
    var email = document.getElementById("loginEmail").value.trim();
    var senha = document.getElementById("loginSenha").value;
    if (!email || !senha) {
      loginErro.textContent = "Informe e-mail e senha.";
      return;
    }

    btnEntrar.disabled = true;
    btnEntrar.textContent = "Entrando...";
    loginErro.textContent = "";

    // Se der certo, o onAuthStateChanged esconde a tela e carrega o quadro
    firebase.auth().signInWithEmailAndPassword(email, senha)
      .catch(function (erro) {
        loginErro.textContent = mensagemErroLogin(erro);
      })
      .then(function () {
        btnEntrar.disabled = false;
        btnEntrar.textContent = "Entrar";
      });
  });

  btnSair.addEventListener("click", sairDaConta);

  // Se a janela mudar de tamanho, o header pode quebrar em duas linhas
  window.addEventListener("resize", function () {
    if (!telaLogin.hidden) telaLogin.style.paddingTop = (cabecalho.offsetHeight + 20) + "px";
  });

  function mensagemErroLogin(erro) {
    switch (erro && erro.code) {
      case "auth/invalid-credential":
      case "auth/invalid-login-credentials":
      case "auth/wrong-password":
      case "auth/user-not-found":
      case "auth/invalid-email":
        return "E-mail ou senha incorretos.";
      case "auth/user-disabled":
        return "Este usuário foi desativado.";
      case "auth/too-many-requests":
        return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
      case "auth/network-request-failed":
        return "Sem conexão. Verifique a internet.";
      default:
        console.error("Erro no login:", erro);
        return "Não foi possível entrar. Tente novamente.";
    }
  }

  /* =========================================================
     TOAST
     ========================================================= */
  function exibirToast(mensagem) {
    toastTexto.textContent = mensagem;
    toast.classList.add("visivel");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(function () {
      toast.classList.remove("visivel");
    }, 2600);
  }

  /* =========================================================
     INICIALIZAÇÃO
     ========================================================= */
  renderizarQuadro();  // mostra "Carregando quadro..."
  iniciarApp();        // inicia o Firebase, pede login e conecta ao banco

})();
