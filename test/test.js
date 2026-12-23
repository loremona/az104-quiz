// Test di motore.js e md.js. Si aprono con test/test.html (anche da Chrome headless con --dump-dom).
(function () {
  const M = window.Motore, md = window.md;
  const esiti = [];
  function t(nome, f) {
    try { f(); esiti.push(["PASS", nome]); } catch (e) { esiti.push(["FAIL", nome + " — " + e.message]); }
  }
  function eq(a, b, msg) {
    const sa = JSON.stringify(a), sb = JSON.stringify(b);
    if (sa !== sb) throw new Error((msg || "") + " atteso " + sb + " ottenuto " + sa);
  }
  function ok(x, msg) { if (!x) throw new Error(msg || "falso"); }

  const O = (giusta, n) => Array.from({ length: n || 4 }, (_, i) => ({ t: "o" + i, ok: i === giusta, perche: "p" }));
  const Q = (id, extra) => Object.assign({ id, part: "06", area: "NE", tipo: "s", testo: "Q" + id, opzioni: O(0), sezione: 1 }, extra || {});

  // --- valutazione
  t("singola giusta e sbagliata", () => {
    eq(M.valuta(Q("a"), 0).ok, true); eq(M.valuta(Q("a"), 2).ok, false); eq(M.valuta(Q("a"), null).ok, false);
  });
  t("multipla: serve l'insieme esatto", () => {
    const q = Q("m", { tipo: "m", opzioni: [{ t: "a", ok: true }, { t: "b", ok: true }, { t: "c", ok: false }] });
    eq(M.valuta(q, [1, 0]).ok, true); eq(M.valuta(q, [0]).ok, false); eq(M.valuta(q, [0, 1, 2]).ok, false);
  });
  t("ordinamento", () => {
    const q = Q("o", { tipo: "o", passi: ["x", "y", "z"] });
    eq(M.valuta(q, ["x", "y", "z"]).ok, true); eq(M.valuta(q, ["y", "x", "z"]).dettagli, [false, false, true]);
  });
  t("completa: dettagli per campo", () => {
    const q = Q("c", { tipo: "c", campi: [{ scelte: ["a", "b", "c"], giusta: "a" }, { scelte: ["x", "y", "z"], giusta: "z" }] });
    eq(M.valuta(q, ["a", "z"]).ok, true); eq(M.valuta(q, ["a", "y"]).dettagli, [true, false]); eq(M.valuta(q, ["a"]).ok, false);
  });
  t("collega: risposta per ogni voce", () => {
    const q = Q("k", { tipo: "k", coppie: [{ voce: "L", giusta: "1" }, { voce: "Z", giusta: "3" }, { voce: "G", giusta: "1" }], extra: ["0"] });
    eq(M.valuta(q, ["1", "3", "1"]).ok, true); eq(M.valuta(q, ["1", "1", "1"]).dettagli, [true, false, true]);
    eq(M.risposteCollega(q).sort(), ["0", "1", "3"]);
  });
  t("diagramma a clic e a campi", () => {
    const qc = Q("d1", { tipo: "d", diagramma: { nodi: [], archi: [] }, opzioni: [{ t: "a", ok: true }, { t: "b", ok: true }, { t: "c", ok: false }] });
    eq(M.valuta(qc, ["b", "a"]).ok, true); eq(M.valuta(qc, ["a"]).ok, false);
    const qf = Q("d2", { tipo: "d", diagramma: { nodi: [], archi: [] }, campi: [{ scelte: ["x", "y", "z"], giusta: "y" }] });
    eq(M.valuta(qf, ["y"]).ok, true);
  });
  t("risposta completa o no", () => {
    const q = Q("c", { tipo: "c", campi: [{ giusta: "a" }, { giusta: "b" }] });
    eq(M.completa(q, ["a", ""]), false); eq(M.completa(q, ["a", "b"]), true); eq(M.completa(Q("s"), 0), true);
    eq(M.completa(Q("s"), null), false);
  });

  // --- scelta delle domande
  const banca = [];
  for (let i = 0; i < 30; i++) banca.push(Q("n" + i, { area: ["NE", "ID", "ST", "CO", "MO"][i % 5], part: ["06", "02", "05", "07", "10"][i % 5] }));
  banca.push(Q("g1", { tipo: "yn", gruppo: "06-g", opzioni: [{ t: "Yes", ok: true }, { t: "No", ok: false }] }));
  banca.push(Q("g2", { tipo: "yn", gruppo: "06-g", opzioni: [{ t: "Yes", ok: false }, { t: "No", ok: true }] }));
  banca.push(Q("g3", { tipo: "yn", gruppo: "06-g", opzioni: [{ t: "Yes", ok: true }, { t: "No", ok: false }] }));
  for (let i = 0; i < 5; i++) banca.push(Q("c" + i, { part: "S1", area: "CO", caso: "Contoso" }));
  banca.push(Q("x1", { tipo: "k", part: "06", coppie: [] }));

  t("i gruppi restano uniti e in ordine", () => {
    for (let seme = 1; seme < 30; seme++) {
      const ids = M.scegli(banca, { n: 10, seme }).map(q => q.id);
      const i = ids.indexOf("g1");
      if (i >= 0) eq(ids.slice(i, i + 3), ["g1", "g2", "g3"], "seme " + seme);
      else ok(!ids.includes("g2") && !ids.includes("g3"));
    }
  });
  t("scegli rispetta n e le Part", () => {
    const qs = M.scegli(banca, { n: 5, parti: ["02"], seme: 3 });
    eq(qs.length, 5); ok(qs.every(q => q.part === "02"));
    eq(M.scegli(banca, { n: 0, parti: ["02"], seme: 3 }).length, 6, "0 = tutte");
  });
  t("filtro formati nuovi e case study esclusi se non richiesti", () => {
    eq(M.scegli(banca, { n: 0, formato: "nuovi", seme: 1 }).map(q => q.id), ["x1"]);
    ok(!M.scegli(banca, { n: 0, seme: 1 }).some(q => q.caso));
    eq(M.scegli(banca, { n: 0, parti: ["S1"], seme: 1 }).length, 5);
  });
  t("scegli per sezione e per elenco di id", () => {
    eq(M.scegli(banca, { n: 0, sezione: { part: "02", n: 1 }, seme: 1 }).length, 6);
    eq(M.scegli(banca, { n: 0, ids: ["n1", "n2"], seme: 1 }).map(q => q.id).sort(), ["n1", "n2"]);
  });
  t("esame: case study in fondo, niente doppioni, stesso seme stesso esame", () => {
    const a = M.scegliEsame(banca, 7), b = M.scegliEsame(banca, 7);
    eq(a.map(q => q.id), b.map(q => q.id));
    eq(new Set(a.map(q => q.id)).size, a.length);
    eq(a.slice(-5).map(q => q.caso), Array(5).fill("Contoso"));
  });
  t("esame: pesi per area su una banca grande", () => {
    const grande = [];
    for (let i = 0; i < 400; i++) grande.push(Q("q" + i, { area: ["NE", "ID", "ST", "CO", "MO", "FO"][i % 6] }));
    for (let i = 0; i < 5; i++) grande.push(Q("cs" + i, { part: "S2", area: "CO", caso: "Fabrikam" }));
    const e = M.scegliEsame(grande, 1);
    eq(e.length, 50);
    const n = a => e.filter(q => q.area === a && !q.caso).length;
    eq([n("ID"), n("ST"), n("CO"), n("NE"), n("MO"), n("FO")], [11, 8, 11, 9, 6, 0]);
  });
  t("esame: max 30 singole, almeno 15 da leggere, una serie Yes/No, max 3 corte, pesi per area", () => {
    const B = [], lungo = "x".repeat(150), corto = "Short question?";
    let k = 0;
    for (const a of ["ID", "ST", "CO", "NE", "MO", "FO"]) {
      for (let i = 0; i < 40; i++) B.push(Q("s" + k++, { area: a, testo: corto }));
      for (let i = 0; i < 20; i++) B.push(Q("s" + k++, { area: a, testo: lungo }));
      for (let i = 0; i < 10; i++) B.push(Q("s" + k++, { area: a, testo: lungo, lettura: true }));
      for (let i = 0; i < 10; i++) B.push(Q("s" + k++, { area: a, tipo: "m", testo: lungo }));
      for (let i = 0; i < 6; i++) B.push(Q("s" + k++, { area: a, tipo: "c", testo: corto, lettura: true }));
    }
    for (const a of ["NE", "ID"]) for (let g = 0; g < 2; g++) for (let i = 0; i < 3; i++)
      B.push(Q("y" + k++, { area: a, tipo: "yn", gruppo: a + g, testo: i ? corto : "**Scenario** " + lungo, lettura: !i }));
    for (const c of ["A", "B"]) for (let i = 0; i < 5; i++) B.push(Q("k" + k++, { area: "CO", caso: c, testo: corto, lettura: true }));
    for (let seme = 1; seme <= 25; seme++) {
      const e = M.scegliEsame(B, seme), sparse = e.filter(q => !q.caso);
      eq(e.length, 50, "lunghezza");
      const n = a => sparse.filter(q => q.area === a).length;
      eq([n("ID"), n("ST"), n("CO"), n("NE"), n("MO"), n("FO")], [11, 8, 11, 9, 6, 0], "pesi");
      ok(e.filter(q => q.tipo === "s").length <= 30, "singole " + seme);
      ok(sparse.filter(q => q.lettura).length >= 15, "lettura " + seme);
      ok(e.some(q => q.tipo === "yn"), "Yes/No " + seme);
      ok(M.unita(e).filter(u => M.corta(u[0])).length <= 3, "corte " + seme);
      eq(new Set(e.slice(-5).map(q => q.caso)).size, 1, "case study in fondo");
    }
  });
  t("sezione degli appunti: prende anche le domande dei case study che puntano lì (rif)", () => {
    const B = [Q("a1", { part: "06", sezione: 6 }), Q("a2", { part: "CS", rif: "06", sezione: 6, caso: "X" }), Q("a3", { part: "06", sezione: 7 })];
    eq(M.filtra(B, { sezione: { part: "06", n: 6 } }).map(q => q.id).sort(), ["a1", "a2"]);
  });
  t("elenco di id: i gruppi Yes/No tornano interi", () => {
    eq(M.scegli(banca, { n: 0, ids: ["g2"], seme: 1 }).map(q => q.id), ["g1", "g2", "g3"]);
    eq(M.scegli(banca, { n: 0, ids: ["c3"], seme: 1 }).length, 5);
  });
  t("valida rifiuta campi null o liste con elementi non oggetto", () => {
    const s = M.statoVuoto();
    ok(!M.valida(Object.assign({}, s, { sbagliate: null })));
    ok(!M.valida(Object.assign({}, s, { segnalazioni: [null] })));
    ok(!M.valida(Object.assign({}, s, { esami: [3] })));
    ok(!M.valida(Object.assign({}, s, { domande: [] })));
  });
  t("percentuale, si passa con l'80%", () => {
    eq(M.punteggio([true, true, true, false]), { percentuale: 75, superato: false, giuste: 3, totale: 4 });
    eq(M.punteggio([true, true, true, true, false]).superato, true);
    eq(M.punteggio([true, true, true, true, false]).percentuale, 80);
    eq(M.punteggio([]).percentuale, 0);
  });

  // --- progressi
  t("sbagliate: entrano con un errore, escono dopo 2 giuste di fila", () => {
    let s = M.statoVuoto();
    s = M.registra(s, "a", false, 1);
    ok("a" in s.sbagliate);
    s = M.registra(s, "a", true, 2); ok("a" in s.sbagliate);
    s = M.registra(s, "a", false, 3); s = M.registra(s, "a", true, 4); ok("a" in s.sbagliate, "serie azzerata");
    s = M.registra(s, "a", true, 5); ok(!("a" in s.sbagliate));
    eq(s.domande.a, { n: 5, giuste: 3, ultima: 5, esito: true });
    s = M.registra(s, "b", true, 6); ok(!("b" in s.sbagliate), "una giusta non entra");
  });
  t("statistiche per Part e area sull'ultima risposta", () => {
    let s = M.statoVuoto();
    s = M.registra(s, "n0", false, 1); s = M.registra(s, "n0", true, 2); s = M.registra(s, "n1", false, 3);
    const st = M.statistiche(s, banca);
    eq(st.parti["06"].viste, 1); eq(st.parti["06"].giuste, 1); eq(st.parti["02"].giuste, 0);
    eq(st.aree.NE.viste, 1); eq(st.totale.viste, 2);
  });
  t("valida rifiuta file estranei", () => {
    ok(!M.valida(null)); ok(!M.valida({ foo: 1 })); ok(!M.valida({ v: 2, domande: {} }));
    ok(M.valida(M.statoVuoto()));
  });
  t("unisci: vince la risposta più recente, liste unite senza doppioni", () => {
    let a = M.statoVuoto(), b = M.statoVuoto();
    a = M.registra(a, "x", false, 10); b = M.registra(b, "x", true, 5); b = M.registra(b, "x", true, 6);
    b = M.registra(b, "y", false, 7);
    a.segnalazioni.push({ id: "x", nota: "dubbio", data: 1 }); b.segnalazioni.push({ id: "x", nota: "dubbio", data: 1 }, { id: "y", nota: "altro", data: 2 });
    a.esami.push({ data: 100, punteggio: 700 }); b.esami.push({ data: 100, punteggio: 700 }, { data: 200, punteggio: 800 });
    a.letti["06-1"] = 3; b.letti["06-1"] = 9; b.letti["06-2"] = 1;
    const u = M.unisci(a, b);
    eq(u.domande.x.ultima, 10); ok("x" in u.sbagliate); ok("y" in u.sbagliate);
    eq(u.segnalazioni.length, 2); eq(u.esami.length, 2); eq(u.letti, { "06-1": 9, "06-2": 1 });
  });
  t("ordine opzioni a video: mescola le singole, non le numeriche né Yes/No", () => {
    const q = Q("s", { opzioni: [{ t: "alpha" }, { t: "beta" }, { t: "gamma" }, { t: "delta" }] });
    const giri = new Set();
    for (let s = 1; s < 20; s++) giri.add(M.ordineOpzioni(q, s).join(""));
    ok(giri.size > 1);
    eq(M.ordineOpzioni(Q("n", { opzioni: [{ t: "1" }, { t: "2" }, { t: "3" }] }), 5), [0, 1, 2]);
    eq(M.ordineOpzioni(Q("y", { tipo: "yn", opzioni: [{ t: "Yes" }, { t: "No" }] }), 5), [0, 1]);
  });

  // --- markdown
  t("md: titoli, grassetto, codice, escape", () => {
    const h = md("### Titolo\n\nTesto **forte** e `az vm` <b>x</b>");
    ok(h.includes("<h3>Titolo</h3>")); ok(h.includes("<strong>forte</strong>")); ok(h.includes("<code>az vm</code>"));
    ok(h.includes("&lt;b&gt;x&lt;/b&gt;"));
  });
  t("md: liste annidate", () => {
    const h = md("- uno\n  - due\n- tre");
    eq((h.match(/<ul>/g) || []).length, 2); ok(h.indexOf("due") < h.indexOf("tre"));
  });
  t("md: liste numerate", () => { ok(md("1. a\n2. b").includes("<ol>")); });
  t("md: tabelle", () => {
    const h = md("| A | B |\n|---|---|\n| 1 | **2** |");
    ok(h.includes("<table>")); ok(h.includes("<th>A</th>")); ok(h.includes("<td><strong>2</strong></td>"));
  });
  t("md: blocco di codice senza inline", () => {
    const h = md("```json\n{ \"a\": \"**no**\" }\n```");
    ok(h.includes("<pre><code>")); ok(h.includes("**no**"));
  });
  t("md: citazioni e link", () => {
    ok(md("> nota").includes("<blockquote>"));
    ok(md("[Learn](https://learn.microsoft.com)").includes('<a href="https://learn.microsoft.com" target="_blank" rel="noopener">Learn</a>'));
    ok(!md("[x](javascript:alert(1))").includes("href=\"javascript"));
  });

  const falliti = esiti.filter(e => e[0] === "FAIL").length;
  document.getElementById("out").textContent = esiti.map(e => e.join(" ")).join("\n") + "\n" + falliti + " falliti";
  document.title = falliti ? "FAIL" : "OK";
})();
