// Confere, com o SDK REAL do Firebase, que o site carrega com a CSP/cabeçalhos,
// que o quadro fica bloqueado sem login e que o login responde (senha errada).
// Não usa nenhuma credencial real.
// Uso: npm run teste:login                       (site local, com firebase.json)
//      npm run teste:login -- https://...web.app/  (site publicado)
const { iniciarServidor } = require("./servidor-local");
const { abrirNavegador } = require("./navegador");

const urlInformada = process.argv[2];

(async () => {
  const servidor = urlInformada ? null : await iniciarServidor();
  const url = urlInformada || "http://127.0.0.1:5055/";
  const browser = await abrirNavegador();
  const page = await browser.newPage();
  const violacoes = [], erros = [];

  await page.evaluateOnNewDocument(() => document.addEventListener("securitypolicyviolation",
    e => console.log("CSP_VIOLACAO " + e.violatedDirective + " " + e.blockedURI)));
  page.on("console", m => {
    const t = m.text();
    if (t.startsWith("CSP_VIOLACAO")) violacoes.push(t);
    else if (m.type() === "error" && !t.includes("status of 400")) erros.push(t); // 400 = senha errada (esperado)
  });
  page.on("pageerror", e => erros.push(e.message));

  await page.goto(url, { waitUntil: "networkidle0" });
  await page.waitForFunction(() => !document.getElementById("telaLogin").hidden, { timeout: 15000 });
  await page.type("#loginEmail", "teste-inexistente@chaymdf.com");
  await page.type("#loginSenha", "senhaErrada123");
  await page.click("#btnEntrar");
  await page.waitForFunction(() => document.getElementById("loginErro").textContent.length > 0, { timeout: 15000 });

  const mensagem = await page.$eval("#loginErro", e => e.textContent);
  const quadro = await page.$eval("#board", e => e.querySelectorAll(".cartao, .coluna").length);
  console.log("Site:", url);
  console.log("Mensagem de login:", mensagem);
  console.log("Cards/colunas visíveis sem login:", quadro);
  console.log("Violações de CSP:", violacoes.length ? violacoes : "nenhuma");
  console.log("Erros de JS:", erros.length ? erros : "nenhum");

  await browser.close();
  if (servidor) servidor.close();
  const passou = mensagem === "E-mail ou senha incorretos." && quadro === 0 && !violacoes.length && !erros.length;
  console.log(passou ? "\nResultado: OK" : "\nResultado: FALHOU");
  process.exit(passou ? 0 : 1);
})().catch(e => { console.error("FALHA:", e.message); process.exit(1); });
