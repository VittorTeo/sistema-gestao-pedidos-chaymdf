// Abre o Chrome/Edge instalado no computador (via puppeteer-core) com um perfil temporário
const puppeteer = require("puppeteer-core");
const fs = require("fs");
const os = require("os");
const path = require("path");

const CANDIDATOS = [
  process.env.CHROME_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].filter(Boolean);

function abrirNavegador(opcoes = {}) {
  const executavel = CANDIDATOS.find(c => fs.existsSync(c));
  if (!executavel) throw new Error("Chrome/Edge não encontrado. Defina a variável CHROME_PATH.");
  return puppeteer.launch(Object.assign({
    executablePath: executavel,
    headless: true,
    userDataDir: fs.mkdtempSync(path.join(os.tmpdir(), "chaymdf-teste-"))
  }, opcoes));
}

module.exports = { abrirNavegador };
