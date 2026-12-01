// Servidor estático que serve a pasta public/ aplicando os MESMOS cabeçalhos
// do firebase.json (CSP etc.), para testar o site localmente como no Firebase.
const http = require("http");
const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };

function iniciarServidor(porta = 5055) {
  const cfg = JSON.parse(fs.readFileSync(path.join(RAIZ, "firebase.json"), "utf8")).hosting;
  const pub = path.join(RAIZ, cfg.public);
  const cabecalhos = {};
  (cfg.headers || []).forEach(h => h.headers.forEach(x => { cabecalhos[x.key] = x.value; }));

  const servidor = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p === "/") p = "/index.html";
    const arquivo = path.join(pub, path.normalize(p));
    if (!arquivo.startsWith(pub) || !fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, Object.assign({ "Content-Type": TIPOS[path.extname(arquivo)] || "application/octet-stream" }, cabecalhos));
    fs.createReadStream(arquivo).pipe(res);
  });

  return new Promise(resolve => servidor.listen(porta, "127.0.0.1", () => resolve(servidor)));
}

module.exports = { iniciarServidor };

// Uso direto: node servidor-local.js  → http://127.0.0.1:5055
if (require.main === module) {
  iniciarServidor().then(() => console.log("Servidor local em http://127.0.0.1:5055"));
}
