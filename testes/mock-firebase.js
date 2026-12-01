// Firebase simulado (em memória) para testar a interface sem o banco real
(function () {
  var SENTINELA = { __serverTimestamp: true };
  function ts(ms) { return { toMillis: function () { return ms; } }; }

  var semente = window.__SEMENTE__ || { pedidos: {}, colunas: {} };
  var dados = { pedidos: {}, colunas: {} };
  Object.keys(semente).forEach(function (col) {
    Object.keys(semente[col]).forEach(function (id) {
      var d = Object.assign({}, semente[col][id]);
      if (typeof d.criadoEm === "number") d.criadoEm = ts(d.criadoEm);
      dados[col][id] = d;
    });
  });
  var ouvintes = { pedidos: [], colunas: [] };
  var contador = 0;
  window.__MOCK__ = { dados: dados, operacoes: [] };

  function resolver(d) {
    var r = {};
    Object.keys(d).forEach(function (k) { r[k] = d[k] === SENTINELA ? ts(Date.now()) : d[k]; });
    return r;
  }
  function snapshot(nome) {
    var docs = Object.keys(dados[nome]).map(function (id) {
      return { id: id, data: function () { return Object.assign({}, dados[nome][id]); } };
    });
    return { docs: docs, empty: docs.length === 0, metadata: { fromCache: false } };
  }
  function notificar(nome) {
    setTimeout(function () { ouvintes[nome].forEach(function (cb) { cb(snapshot(nome)); }); }, 0);
  }
  function referencia(nome, id) {
    return {
      set: function (d) { dados[nome][id] = resolver(d); window.__MOCK__.operacoes.push(["set", nome, id]); notificar(nome); return Promise.resolve(); },
      update: function (d) {
        if (!dados[nome][id]) return Promise.reject({ code: "not-found" });
        Object.assign(dados[nome][id], resolver(d)); window.__MOCK__.operacoes.push(["update", nome, id, d]); notificar(nome); return Promise.resolve();
      },
      delete: function () { delete dados[nome][id]; window.__MOCK__.operacoes.push(["delete", nome, id]); notificar(nome); return Promise.resolve(); }
    };
  }
  function colecao(nome) {
    return {
      onSnapshot: function (cb, erro) {
        // __NEGAR__: simula conta logada que NÃO está em "funcionarios"
        if (window.__NEGAR__) {
          setTimeout(function () { erro({ code: "permission-denied" }); }, 0);
          return function () {};
        }
        ouvintes[nome].push(cb); notificar(nome);
        return function () { ouvintes[nome] = ouvintes[nome].filter(function (f) { return f !== cb; }); };
      },
      add: function (d) {
        var id = "Auto" + (++contador) + "xYz09AbCdEfGhIjK";
        dados[nome][id] = resolver(d); window.__MOCK__.operacoes.push(["add", nome, id]); notificar(nome);
        return Promise.resolve({ id: id });
      },
      doc: function (id) { return referencia(nome, id); }
    };
  }
  var db = {
    collection: colecao,
    batch: function () {
      var ops = [];
      return {
        set: function (r, d) { ops.push(function () { return r.set(d); }); },
        update: function (r, d) { ops.push(function () { return r.update(d); }); },
        delete: function (r) { ops.push(function () { return r.delete(); }); },
        commit: function () { ops.forEach(function (f) { f(); }); return Promise.resolve(); }
      };
    }
  };
  var firestore = function () { return db; };
  firestore.FieldValue = { serverTimestamp: function () { return SENTINELA; } };

  var usuario = { email: "teste@chaymdf.com", uid: "UidDeTeste123" };
  var aoMudarLogin = null;
  window.__MOCK__.sairChamado = 0;

  window.firebase = {
    initializeApp: function () {},
    auth: function () {
      return {
        onAuthStateChanged: function (cb) { aoMudarLogin = cb; setTimeout(function () { cb(usuario); }, 0); },
        signOut: function () {
          window.__MOCK__.sairChamado++;
          setTimeout(function () { aoMudarLogin && aoMudarLogin(null); }, 0);
          return Promise.resolve();
        },
        signInWithEmailAndPassword: function () { return Promise.resolve(); }
      };
    },
    firestore: firestore
  };
})();
