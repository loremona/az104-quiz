// Interfaccia dell'app quiz AZ-104. Dati in window.DATI, logica in window.Motore.
(function () {
  "use strict";
  const D = window.DATI, M = window.Motore;
  const PER_ID = {};
  D.domande.forEach(q => { PER_ID[q.id] = q; });
  const CHIAVE = "az104quiz.v1", CHIAVE_ESAME = "az104quiz.esame";
  const DURATA_ESAME = 100 * 60 * 1000;
  const NOMI_TIPO = { s: "Risposta singola", m: "Risposta multipla", yn: "Yes / No", o: "Ordinamento",
    c: "Completa", k: "Collega", d: "Diagramma" };
  const PARTI = Object.keys(D.parti).sort();

  let stato = caricaStato();
  let vista = "home";
  let sessione = null;      // esercitazione in corso
  let esame = caricaEsame(); // esame in corso o appena consegnato
  let timer = null;
  let tesseraScelta = null;

  // --- utilità ---------------------------------------------------------------------------------
  const $ = s => document.querySelector(s);
  function h(tag, attrs, ...figli) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "html") el.innerHTML = v;
      else if (k === "class") el.className = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    aggiungi(el, figli);
    return el;
  }
  function aggiungi(el, figli) {
    for (const f of figli.flat(Infinity)) {
      if (f === null || f === undefined || f === false) continue;
      el.appendChild(typeof f === "string" || typeof f === "number" ? document.createTextNode(String(f)) : f);
    }
  }
  const NS = "http://www.w3.org/2000/svg";
  function s(tag, attrs, ...figli) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    aggiungi(el, figli);
    return el;
  }
  const pct = (a, b) => (b ? Math.round(100 * a / b) : 0);
  function avviso(testo) {
    const a = $("#avviso");
    a.textContent = testo; a.hidden = false;
    clearTimeout(avviso.t); avviso.t = setTimeout(() => { a.hidden = true; }, 3500);
  }
  function finestra(contenuto) {
    const f = $("#finestra"), box = $("#finestra-box");
    box.innerHTML = ""; aggiungi(box, [contenuto]); f.hidden = false;
  }
  function chiudiFinestra() { $("#finestra").hidden = true; }
  function conferma(testo, si, etichetta) {
    finestra([h("p", {}, testo), h("div", { class: "riga" }, h("span", { class: "spazio" }),
      h("button", { class: "btn", onclick: chiudiFinestra }, "Annulla"),
      h("button", { class: "btn pieno", onclick: () => { chiudiFinestra(); si(); } }, etichetta || "Conferma"))]);
  }
  function nomePart(p) { return (/^\d/.test(p) ? "Part " + p + " · " : "") + (D.parti[p] || p); }
  const rif = q => q.rif || q.part; // Part degli appunti dove si studia la domanda (i case study puntano lì)
  function sezione(part, n) {
    const a = D.appunti[part];
    return a && n ? a.sezioni.find(x => x.n === n) : null;
  }

  // --- progressi -------------------------------------------------------------------------------
  function caricaStato() {
    try {
      const x = JSON.parse(localStorage.getItem(CHIAVE));
      if (M.valida(x)) { x.letti = x.letti || {}; return x; }
    } catch (e) { /* stato illeggibile: si riparte */ }
    return M.statoVuoto();
  }
  function salva() {
    try { localStorage.setItem(CHIAVE, JSON.stringify(stato)); } catch (e) { avviso("Non riesco a salvare i progressi nel browser."); }
    aggiornaContatore();
  }
  function caricaEsame() {
    try {
      const e = JSON.parse(localStorage.getItem(CHIAVE_ESAME));
      const ogg = v => !!v && typeof v === "object" && !Array.isArray(v);
      if (ogg(e) && Array.isArray(e.domande) && e.domande.length && e.domande.every(id => PER_ID[id]) && ogg(e.risposte)
        && ogg(e.segnate) && typeof e.fine === "number" && typeof e.inizio === "number") return e;
    } catch (err) { /* niente esame */ }
    return null;
  }
  function salvaEsame() {
    if (esame) localStorage.setItem(CHIAVE_ESAME, JSON.stringify(esame));
    else localStorage.removeItem(CHIAVE_ESAME);
  }
  function aggiornaContatore() {
    const n = Object.keys(stato.sbagliate).filter(id => PER_ID[id]).length;
    $("#n-sbagliate").textContent = n ? String(n) : "";
  }
  function registra(q, ok) { stato = M.registra(stato, q.id, ok, Date.now()); }

  function esporta() {
    const blob = new Blob([JSON.stringify(stato, null, 1)], { type: "application/json" });
    const a = h("a", { href: URL.createObjectURL(blob), download: "az104-progressi-" + new Date().toISOString().slice(0, 10) + ".json" });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    avviso("Progressi esportati.");
  }
  function importa(file) {
    const r = new FileReader();
    r.onload = () => {
      let x;
      try { x = JSON.parse(r.result); } catch (e) { x = null; }
      if (!M.valida(x)) { avviso("Il file non è un file di progressi di questa app: niente è cambiato."); return; }
      try { stato = M.unisci(stato, x); } catch (e) { avviso("Il file è danneggiato: niente è cambiato."); return; }
      salva();
      avviso("Progressi importati e uniti a quelli di questo dispositivo.");
      mostra(vista);
    };
    r.readAsText(file);
  }

  // --- testo delle domande -----------------------------------------------------------------------
  /** Righe rientrate di 4 spazi = blocco da leggere (tabella, JSON, comando). */
  function testoDomanda(testo) {
    const righe = testo.split("\n"), parti = [];
    let i = 0;
    while (i < righe.length) {
      if (/^ {4}/.test(righe[i])) {
        const b = [];
        while (i < righe.length && (/^ {4}/.test(righe[i]) || (!righe[i].trim() && /^ {4}/.test(righe[i + 1] || "")))) b.push(righe[i++].slice(4));
        parti.push('<span class="blocco">' + window.esc(b.join("\n")) + "</span>");
      } else parti.push(window.mdInline(righe[i++]) + "\n");
    }
    return h("div", { class: "testo-domanda", html: parti.join("").replace(/\n+(<span class="blocco">)/g, "\n$1").trim() });
  }

  // --- render delle domande ----------------------------------------------------------------------
  /** ctx: {risposta, mostra, seme, cambia(r)} */
  function renderDomanda(q, ctx) {
    const corpo = h("div", { class: ctx.mostra ? "bloccata" : "" });
    if (q.caso && D.casi[q.caso]) {
      corpo.appendChild(h("details", { class: "caso", open: true }, h("summary", {}, "Case study: " + q.caso),
        h("div", { class: "appunti", html: window.md(D.casi[q.caso]) })));
    }
    corpo.appendChild(testoDomanda(q.testo));
    const R = { s: renderScelta, yn: renderScelta, m: renderScelta, o: renderOrdine, c: renderCompleta, k: renderCollega, d: renderDiagramma };
    corpo.appendChild((R[q.tipo] || (() => h("p", {}, "Formato sconosciuto")))(q, ctx));
    return corpo;
  }

  function renderScelta(q, ctx) {
    const multipla = q.tipo === "m";
    const giuste = q.opzioni.filter(o => o.ok).length;
    const ordine = M.ordineOpzioni(q, ctx.seme);
    const scelti = multipla ? (ctx.risposta || []) : [ctx.risposta];
    const box = h("div", {});
    if (multipla) box.appendChild(h("div", { class: "suggerimento" }, "Seleziona " + giuste + " risposte."));
    const lista = h("div", { class: "opzioni" });
    for (const i of ordine) {
      const o = q.opzioni[i], preso = scelti.includes(i);
      let cls = "opzione";
      if (ctx.mostra && o.ok) cls += " giusto";
      else if (ctx.mostra && preso) cls += " sbagliato";
      const input = h("input", { type: multipla ? "checkbox" : "radio", name: "op-" + q.id, checked: preso, disabled: ctx.mostra });
      const perche = ctx.mostra && o.perche ? h("span", { class: "perche" }, (o.ok ? "✔ " : "✘ ") + o.perche) : null;
      lista.appendChild(h("label", { class: cls, onclick: e => {
        e.preventDefault();
        if (ctx.mostra) return;
        if (!multipla) ctx.cambia(i);
        else ctx.cambia(preso ? scelti.filter(x => x !== i) : scelti.concat(i));
      } }, input, h("span", {}, o.t, perche)));
    }
    box.appendChild(lista);
    return box;
  }

  function renderOrdine(q, ctx) {
    const data = Array.isArray(ctx.risposta);
    const r = data ? ctx.risposta : M.mescola(q.passi, M.rng(ctx.seme));
    const sposta = (i, d) => { const a = r.slice(); [a[i], a[i + d]] = [a[i + d], a[i]]; ctx.cambia(a); };
    const box = h("div", {}, h("div", { class: "suggerimento" }, "Metti i passaggi nell'ordine giusto con le frecce."
      + (!data && !ctx.mostra ? " Se l'ordine ti sembra già giusto, premi \"Questo ordine va bene\"." : "")));
    const lista = h("div", { class: "passi" });
    r.forEach((p, i) => {
      const cls = ctx.mostra && data ? (p === q.passi[i] ? "passo giusto" : "passo sbagliato") : "passo";
      lista.appendChild(h("div", { class: cls }, h("span", { class: "n" }, i + 1 + "."), h("span", { class: "t" }, p),
        ctx.mostra ? null : h("button", { class: "btn piccolo", disabled: i === 0, onclick: () => sposta(i, -1), "aria-label": "Su" }, "↑"),
        ctx.mostra ? null : h("button", { class: "btn piccolo", disabled: i === r.length - 1, onclick: () => sposta(i, 1), "aria-label": "Giù" }, "↓")));
    });
    box.appendChild(lista);
    if (!data && !ctx.mostra) box.appendChild(h("p", {}, h("button", { class: "btn piccolo", onclick: () => ctx.cambia(r.slice()) }, "Questo ordine va bene")));
    return box;
  }

  /** Sostituisce {n} con menu a tendina; restituisce frammenti DOM. */
  function conCampi(testo, q, ctx) {
    const r = ctx.risposta || q.campi.map(() => "");
    const pezzi = [];
    let ultimo = 0;
    testo.replace(/\{(\d+)\}/g, (m, n, pos) => {
      pezzi.push(testo.slice(ultimo, pos));
      const i = Number(n) - 1, c = q.campi[i];
      let cls = "campo";
      if (ctx.mostra) cls += r[i] === c.giusta ? " giusto" : " sbagliato";
      const sel = h("select", { class: cls, disabled: ctx.mostra, "aria-label": "Campo " + n, onchange: e => {
        const a = r.slice(); a[i] = e.target.value; ctx.cambia(a);
      } }, h("option", { value: "" }, "— " + n + " —"));
      for (const x of M.mescola(c.scelte, M.rng(ctx.seme + i))) sel.appendChild(h("option", { value: x, selected: r[i] === x }, x));
      pezzi.push(sel);
      ultimo = pos + m.length;
      return m;
    });
    pezzi.push(testo.slice(ultimo));
    return pezzi;
  }

  function renderCompleta(q, ctx) {
    const codice = q.modello.includes("\n") || /^(az |azcopy|\{|"|param|Perf|Get-|Set-|New-)/.test(q.modello);
    return h("div", { class: "modello" + (codice ? " codice" : "") }, conCampi(q.modello, q, ctx));
  }

  function renderCollega(q, ctx) {
    const r = ctx.risposta || q.coppie.map(() => "");
    const metti = (i, val) => { const a = r.slice(); a[i] = val; tesseraScelta = null; ctx.cambia(a); };
    const sinistra = h("div", {}, h("div", { class: "suggerimento" },
      "Trascina una risposta su ogni voce (o clicca la risposta e poi la voce). Una risposta si può usare più volte o mai."));
    q.coppie.forEach((c, i) => {
      let cls = "slot" + (r[i] ? " pieno" : "");
      if (ctx.mostra) cls += r[i] === c.giusta ? " giusto" : " sbagliato";
      const slot = h("div", { class: cls,
        ondragover: e => { if (!ctx.mostra) { e.preventDefault(); slot.classList.add("sopra"); } },
        ondragleave: () => slot.classList.remove("sopra"),
        ondrop: e => { e.preventDefault(); if (!ctx.mostra) metti(i, e.dataTransfer.getData("text/plain")); },
        onclick: () => { if (ctx.mostra) return; if (tesseraScelta !== null) metti(i, tesseraScelta); else if (r[i]) metti(i, ""); } },
      r[i] || "Trascina qui una risposta");
      sinistra.appendChild(h("div", { class: "voce" }, h("strong", {}, c.voce), slot));
    });
    const tessere = h("div", { class: "tessere" });
    if (!ctx.mostra) {
      for (const t of M.mescola(M.risposteCollega(q), M.rng(ctx.seme))) {
        tessere.appendChild(h("div", { class: "tessera" + (tesseraScelta === t ? " scelta" : ""), draggable: "true",
          ondragstart: e => e.dataTransfer.setData("text/plain", t),
          onclick: () => { tesseraScelta = tesseraScelta === t ? null : t; ctx.cambia(r, true); ctx.ridisegna(); } }, t));
      }
    }
    return h("div", { class: "collega" }, sinistra, h("div", {}, ctx.mostra ? null : h("div", { class: "suggerimento" }, "Risposte"), tessere));
  }

  const CW = 124, CH = 66, PAD = 14;
  function bordo(n, verso) { // punto sul bordo del rettangolo n verso il punto 'verso'
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2, dx = verso.x - cx, dy = verso.y - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    const sx = n.w / 2 / Math.abs(dx || 1e-9), sy = n.h / 2 / Math.abs(dy || 1e-9), k = Math.min(sx, sy);
    return { x: cx + dx * k, y: cy + dy * k };
  }
  function renderDiagramma(q, ctx) {
    const dg = q.diagramma, clic = !q.campi;
    const px = n => ({ id: n.id, x: PAD + n.x * CW, y: PAD + n.y * CH, w: n.w * CW, h: n.h * CH, box: n.box, testo: n.testo });
    const nodi = dg.nodi.map(px), per = {};
    nodi.forEach(n => { per[n.id] = n; });
    const W = Math.max(...nodi.map(n => n.x + n.w)) + PAD, H = Math.max(...nodi.map(n => n.y + n.h)) + PAD;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img" },
      s("defs", {}, s("marker", { id: "freccia-" + q.id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto-start-reverse" },
        s("path", { d: "M0,0 L10,5 L0,10 z", fill: "#5a6b85" }))));
    const r = ctx.risposta || [];
    const giuste = clic ? q.opzioni.filter(o => o.ok).map(o => o.t) : [];
    const cliccabili = clic ? new Set(q.opzioni.map(o => o.t)) : new Set();
    const scegli = id => {
      if (ctx.mostra) return;
      if (giuste.length === 1) ctx.cambia(r[0] === id ? [] : [id]);
      else ctx.cambia(r.includes(id) ? r.filter(x => x !== id) : r.concat(id));
    };
    const disegnaNodo = n => {
      let cls = n.box ? "nodo-box" : "nodo";
      if (cliccabili.has(n.id)) {
        cls += " cliccabile";
        if (ctx.mostra && giuste.includes(n.id)) cls += " giusto";
        else if (ctx.mostra && r.includes(n.id)) cls += " sbagliato";
        else if (r.includes(n.id)) cls += " scelto";
      }
      const g = s("g", { onclick: cliccabili.has(n.id) ? () => scegli(n.id) : null });
      g.appendChild(s("rect", { class: cls, x: n.x, y: n.y, width: n.w, height: n.h, rx: 6 }));
      const fo = s("foreignObject", { x: n.x, y: n.y, width: n.w, height: n.box ? Math.min(n.h, 36) : n.h });
      const div = document.createElement("div");
      div.className = "fo-testo" + (n.box ? " box" : "");
      div.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
      aggiungi(div, [q.campi ? conCampi(n.testo, q, ctx) : n.testo]);
      fo.appendChild(div);
      g.appendChild(fo);
      return g;
    };
    nodi.filter(n => n.box).forEach(n => svg.appendChild(disegnaNodo(n)));
    for (const a of dg.archi) {
      const A = per[a.da], B = per[a.a];
      if (!A || !B) continue;
      const p1 = bordo(A, { x: B.x + B.w / 2, y: B.y + B.h / 2 }), p2 = bordo(B, { x: A.x + A.w / 2, y: A.y + A.h / 2 });
      svg.appendChild(s("line", { class: "arco" + (a.tratto ? " tratto" : ""), x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
        "marker-end": `url(#freccia-${q.id})` }));
      if (a.testo) svg.appendChild(s("text", { class: "etichetta-arco", x: (p1.x + p2.x) / 2 + 4, y: (p1.y + p2.y) / 2 - 5 }, a.testo));
    }
    nodi.filter(n => !n.box).forEach(n => svg.appendChild(disegnaNodo(n)));
    const sugg = clic ? (giuste.length > 1 ? "Clicca " + giuste.length + " elementi del diagramma." : "Clicca un elemento del diagramma.")
      : "Scegli il valore giusto in ogni riquadro.";
    return h("div", {}, h("div", { class: "suggerimento" }, sugg), h("div", { class: "diagramma" }, svg));
  }

  // --- soluzione ---------------------------------------------------------------------------------
  function etichettaNodo(q, id) {
    const n = q.diagramma.nodi.find(x => x.id === id);
    return n ? n.testo : id;
  }
  function soluzione(q, r, opzioni) {
    const v = M.valuta(q, r);
    const box = h("div", { class: "soluzione " + (v.ok ? "ok" : "ko") },
      h("div", { class: "verdetto" }, v.ok ? "✔ Risposta giusta" : "✘ Risposta sbagliata"));
    const lista = h("ul", {});
    const voce = (ok, testo, tua) => lista.appendChild(h("li", {}, (ok ? "✔ " : "✘ ") , testo, tua ? h("span", { class: "tenue" }, " (tua: " + tua + ")") : null));
    if (q.tipo === "o") q.passi.forEach((p, i) => voce(v.dettagli[i], (i + 1) + ". " + p));
    else if (q.tipo === "c" || (q.tipo === "d" && q.campi)) q.campi.forEach((c, i) => voce(v.dettagli[i],
      h("span", {}, h("strong", {}, "{" + (i + 1) + "} " + c.giusta), " — " + c.perche), !v.dettagli[i] ? ((r || [])[i] || "vuoto") : null));
    else if (q.tipo === "k") q.coppie.forEach((c, i) => voce(v.dettagli[i],
      h("span", {}, h("strong", {}, c.voce + " → " + c.giusta), " — " + c.perche), !v.dettagli[i] ? ((r || [])[i] || "vuoto") : null));
    else if (q.tipo === "d") q.opzioni.forEach(o => voce(o.ok, h("span", {}, h("strong", {}, etichettaNodo(q, o.t)), " — " + o.perche)));
    if (lista.children.length) box.appendChild(lista);
    if (q.spiegazione) box.appendChild(h("div", { class: "appunti", html: window.md(q.spiegazione) }));
    const azioni = h("div", { class: "azioni-sol" });
    if (sezione(rif(q), q.sezione)) azioni.appendChild(h("button", { class: "btn pieno", onclick: () => apriConcetto(rif(q), q.sezione) },
      "Rivedi il concetto → " + rif(q) + " §" + q.sezione));
    if (q.fonte) azioni.appendChild(h("a", { class: "btn", href: q.fonte, target: "_blank", rel: "noopener" }, "Microsoft Learn ↗"));
    azioni.appendChild(h("button", { class: "btn", onclick: () => segnala(q) }, "Segnala domanda"));
    if (opzioni && opzioni.extra) azioni.appendChild(opzioni.extra);
    box.appendChild(azioni);
    return box;
  }

  function apriConcetto(part, n) {
    const sz = sezione(part, n);
    if (!sz) return;
    $("#cassetto-titolo").textContent = nomePart(part) + " — §" + n + " " + sz.titolo;
    const corpo = $("#cassetto-corpo");
    corpo.innerHTML = window.md(sz.md);
    corpo.appendChild(h("p", {}, h("button", { class: "btn", onclick: () => { chiudiCassetto(); studiaApri = { part, n }; mostra("studia"); } }, "Apri in Studia")));
    corpo.scrollTop = 0;
    $("#cassetto").hidden = false;
  }
  function chiudiCassetto() { $("#cassetto").hidden = true; }

  function segnala(q) {
    const ta = h("textarea", { placeholder: "Cosa non va? (risposta dubbia, testo poco chiaro, errore…)" });
    finestra([h("h2", {}, "Segnala domanda"), h("p", { class: "tenue" }, q.testo.slice(0, 120) + (q.testo.length > 120 ? "…" : "")), ta,
      h("div", { class: "riga", style: "margin-top:10px" }, h("span", { class: "spazio" }),
        h("button", { class: "btn", onclick: chiudiFinestra }, "Annulla"),
        h("button", { class: "btn pieno", onclick: () => {
          const nota = ta.value.trim();
          if (!nota) { ta.focus(); return; }
          stato.segnalazioni.push({ id: q.id, nota, data: Date.now(), testo: q.testo.slice(0, 100) });
          salva(); chiudiFinestra(); avviso("Segnalazione salvata: la trovi in Statistiche e nel file esportato.");
        } }, "Salva"))]);
    setTimeout(() => ta.focus(), 30);
  }

  // --- intestazione di una domanda ----------------------------------------------------------------
  function testaDomanda(q, i, n) {
    const sz = sezione(rif(q), q.sezione);
    return h("div", { class: "testa-domanda" }, h("span", { class: "num" }, "Domanda " + (i + 1) + " di " + n),
      h("span", {}, nomePart(q.part)), sz ? h("span", {}, "§" + q.sezione + " " + sz.titolo) : null,
      h("span", {}, NOMI_TIPO[q.tipo] || ""), h("span", { class: "spazio" }),
      h("button", { class: "btn piccolo", onclick: () => segnala(q), title: "Segnala un problema con questa domanda" }, "⚑ Segnala"));
  }

  // --- home ----------------------------------------------------------------------------------------
  function vistaHome(main) {
    const st = M.statistiche(stato, D.domande);
    main.appendChild(h("div", { class: "carta" }, h("h1", {}, "Preparazione AZ-104"),
      h("p", {}, "Studia gli appunti, esercitati con la soluzione dopo ogni domanda, poi prova l'esame senza aiuti. Dopo ogni risposta puoi rileggere il concetto negli appunti."),
      h("p", { class: "tenue" }, D.domande.length + " domande · viste " + st.totale.viste + " · giuste all'ultimo tentativo " + st.totale.giuste +
        " · da ripassare " + Object.keys(stato.sbagliate).length)));
    const card = (titolo, testo, bottone, azione) => h("div", { class: "carta" }, h("h2", {}, titolo), h("p", {}, testo),
      h("button", { class: "btn pieno", onclick: azione }, bottone));
    if (esame && !esame.consegnato) main.appendChild(card("Esame in corso", "Hai un esame non consegnato: il tempo continua a scorrere.", "Riprendi l'esame", () => mostra("esame")));
    if (sessione) main.appendChild(card("Esercitazione in corso", "Domanda " + (sessione.i + 1) + " di " + sessione.domande.length + ".", "Riprendi", () => mostra("esercitazione")));
    main.appendChild(card("Studia", "Gli appunti per Part e sezione, con le domande di ogni sezione.", "Apri gli appunti", () => mostra("studia")));
    main.appendChild(card("Esercitazione", "Scegli quante domande, mischiate o per argomento, e anche solo i formati nuovi (completa, collega, diagramma).", "Nuova esercitazione", () => { sessione = null; mostra("esercitazione"); }));
    main.appendChild(card("Esame", "50 domande, 100 minuti, nessuna soluzione fino alla consegna. Obiettivo: almeno l'" + M.SOGLIA + "% di risposte giuste.", "Vai all'esame", () => mostra("esame")));
  }

  // --- esercitazione ---------------------------------------------------------------------------------
  let impostazioni = { n: 20, parti: [], formato: "tutti" };
  function vistaEsercitazione(main) {
    if (sessione) return disegnaSessione(main);
    const chip = (testo, on, azione) => h("button", { class: "chip" + (on ? " on" : ""), onclick: azione }, testo);
    const ridisegna = () => mostra("esercitazione");
    const disponibili = M.filtra(D.domande, { parti: impostazioni.parti, formato: impostazioni.formato }).length;
    main.appendChild(h("div", { class: "carta" }, h("h1", {}, "Nuova esercitazione"),
      h("p", { class: "tenue" }, "Dopo ogni risposta vedi la soluzione, il perché di ogni scelta e il collegamento agli appunti."),
      h("h2", {}, "Quante domande"),
      h("div", { class: "scelte-chip" }, [10, 20, 30, 50, 0].map(n => chip(n ? String(n) : "Tutte", impostazioni.n === n, () => { impostazioni.n = n; ridisegna(); }))),
      h("h2", { style: "margin-top:16px" }, "Argomenti"),
      h("div", { class: "scelte-chip" }, chip("Tutti mischiati", !impostazioni.parti.length, () => { impostazioni.parti = []; ridisegna(); }),
        PARTI.map(p => chip(nomePart(p), impostazioni.parti.includes(p), () => {
          const a = impostazioni.parti;
          impostazioni.parti = a.includes(p) ? a.filter(x => x !== p) : a.concat(p); ridisegna();
        }))),
      h("h2", { style: "margin-top:16px" }, "Formati"),
      h("div", { class: "scelte-chip" }, [["tutti", "Tutti"], ["nuovi", "Solo completa, collega, diagramma"], ["classici", "Solo risposta singola, multipla, Yes/No, ordine"]]
        .map(([k, t]) => chip(t, impostazioni.formato === k, () => { impostazioni.formato = k; ridisegna(); }))),
      h("div", { class: "piede" }, h("button", { class: "btn pieno", disabled: !disponibili, onclick: () => avvia({ n: impostazioni.n, parti: impostazioni.parti, formato: impostazioni.formato }, "Esercitazione") }, "Inizia"),
        h("span", { class: "tenue" }, disponibili + " domande disponibili con questi filtri"))));
  }

  function avvia(filtri, titolo) {
    const seme = Date.now() % 1e9;
    const qs = M.scegli(D.domande, Object.assign({ seme }, filtri));
    if (!qs.length) { avviso("Nessuna domanda con questi filtri."); return; }
    sessione = { titolo, domande: qs.map(q => q.id), i: 0, risposte: {}, confermate: {}, esiti: {}, seme };
    mostra("esercitazione");
  }

  function disegnaSessione(main) {
    const ss = sessione;
    if (ss.i >= ss.domande.length) return riepilogoSessione(main);
    const q = PER_ID[ss.domande[ss.i]], confermata = !!ss.confermate[q.id];
    const carta = h("div", { class: "carta" });
    const area = h("div", {});
    const ctx = {
      risposta: ss.risposte[q.id], mostra: confermata, seme: ss.seme + ss.i,
      cambia: (r, muto) => { ss.risposte[q.id] = r; ctx.risposta = r; if (!muto) disegna(); else aggiornaPulsanti(); },
      ridisegna: () => disegna(),
    };
    const conf = h("button", { class: "btn pieno", onclick: () => {
      const ok = M.valuta(q, ss.risposte[q.id]).ok;
      ss.confermate[q.id] = true; ss.esiti[q.id] = ok; registra(q, ok); salva(); mostra("esercitazione");
    } }, "Conferma");
    const avanti = h("button", { class: "btn pieno", onclick: () => { ss.i += 1; tesseraScelta = null; mostra("esercitazione"); } },
      ss.i + 1 < ss.domande.length ? "Avanti" : "Vedi il riepilogo");
    function aggiornaPulsanti() { conf.disabled = !M.completa(q, ss.risposte[q.id]); }
    function disegna() {
      area.innerHTML = "";
      area.appendChild(renderDomanda(q, ctx));
      if (confermata) area.appendChild(soluzione(q, ss.risposte[q.id]));
      aggiornaPulsanti();
    }
    disegna();
    carta.appendChild(testaDomanda(q, ss.i, ss.domande.length));
    carta.appendChild(area);
    carta.appendChild(h("div", { class: "piede" },
      confermata ? avanti : conf,
      !confermata ? h("button", { class: "btn", onclick: () => { ss.risposte[q.id] = undefined; ss.confermate[q.id] = true; ss.esiti[q.id] = false; registra(q, false); salva(); mostra("esercitazione"); } }, "Non lo so: mostra la soluzione") : null,
      h("span", { class: "spazio" }),
      h("span", { class: "tenue" }, ss.titolo + " · giuste " + Object.values(ss.esiti).filter(Boolean).length + "/" + Object.keys(ss.esiti).length),
      h("button", { class: "btn", onclick: () => conferma("Vuoi chiudere l'esercitazione? Le risposte date restano nelle statistiche.", () => { ss.domande = ss.domande.slice(0, ss.i + (confermata ? 1 : 0)); ss.i = ss.domande.length; mostra("esercitazione"); }, "Chiudi") }, "Termina")));
    main.appendChild(carta);
  }

  function riepilogoSessione(main) {
    const ss = sessione;
    const ids = ss.domande.filter(id => id in ss.esiti);
    const giuste = ids.filter(id => ss.esiti[id]).length;
    const sbagliate = ids.filter(id => !ss.esiti[id]);
    const carta = h("div", { class: "carta" }, h("h1", {}, "Riepilogo"),
      h("p", { class: "punteggio " + (pct(giuste, ids.length) >= M.SOGLIA ? "ok" : "ko") }, pct(giuste, ids.length) + "%"),
      h("p", {}, giuste + " giuste su " + ids.length + "."));
    if (sbagliate.length) {
      carta.appendChild(h("h2", {}, "Da rivedere"));
      const ul = h("ul", {});
      for (const id of sbagliate) {
        const q = PER_ID[id], sz = sezione(rif(q), q.sezione);
        ul.appendChild(h("li", {}, q.testo.split("\n")[0].slice(0, 110), " ",
          sz ? h("a", { href: "#", onclick: e => { e.preventDefault(); apriConcetto(rif(q), q.sezione); } }, "(" + rif(q) + " §" + q.sezione + " " + sz.titolo + ")") : null));
      }
      carta.appendChild(ul);
    }
    carta.appendChild(h("div", { class: "piede" },
      sbagliate.length ? h("button", { class: "btn pieno", onclick: () => avvia({ ids: sbagliate }, "Ripasso errori") }, "Rifai le sbagliate") : null,
      h("button", { class: "btn", onclick: () => { sessione = null; mostra("esercitazione"); } }, "Nuova esercitazione")));
    main.appendChild(carta);
  }

  // --- esame -------------------------------------------------------------------------------------------
  function vistaEsame(main) {
    if (!esame) {
      const n = M.scegliEsame(D.domande, 1).length;
      main.appendChild(h("div", { class: "carta" }, h("h1", {}, "Simulazione d'esame"),
        h("ul", {}, h("li", {}, n + " domande: " + (n - 5) + " sparse pesate come l'esame (identità, storage, compute, rete, monitoraggio) e 1 case study da 5 in fondo."),
          h("li", {}, "100 minuti. Il tempo scorre anche se chiudi la pagina."),
          h("li", {}, "Nessuna soluzione fino alla consegna. Puoi segnare le domande e tornarci dal riepilogo."),
          h("li", {}, "Risultato in percentuale di risposte giuste. Obiettivo: " + M.SOGLIA + "%."),
          h("li", {}, "Come all'esame vero: tanti formati (non più di 30 a risposta singola), almeno 15 domande con materiale da leggere, almeno una serie Yes/No e un case study in fondo."),
          h("li", {}, "Le domande senza risposta contano come sbagliate nel risultato, ma non finiscono tra le Sbagliate da ripassare.")),
        h("div", { class: "piede" }, h("button", { class: "btn pieno", onclick: iniziaEsame }, "Inizia l'esame"))));
      const vecchi = stato.esami.slice(-5).reverse();
      if (vecchi.length) main.appendChild(h("div", { class: "carta" }, h("h2", {}, "Ultimi esami"), tabellaEsami(vecchi)));
      return;
    }
    if (!esame.consegnato && Date.now() >= esame.fine) consegna(true, true);
    if (esame.consegnato) return risultatoEsame(main);
    if (esame.riepilogo) return riepilogoEsame(main);
    domandaEsame(main);
  }

  function iniziaEsame() {
    const seme = Date.now() % 1e9;
    const qs = M.scegliEsame(D.domande, seme);
    esame = { domande: qs.map(q => q.id), i: 0, risposte: {}, segnate: {}, inizio: Date.now(), fine: Date.now() + DURATA_ESAME, seme, consegnato: false };
    salvaEsame(); mostra("esame");
  }

  function avviaTimer(el) {
    clearInterval(timer);
    const tick = () => {
      const resto = esame.fine - Date.now();
      if (resto <= 0) { clearInterval(timer); consegna(true); return; }
      const m = Math.floor(resto / 60000), sec = Math.floor(resto / 1000) % 60;
      el.textContent = m + ":" + String(sec).padStart(2, "0");
      el.classList.toggle("poco", resto < 10 * 60000);
    };
    tick();
    if (!esame.consegnato) timer = setInterval(tick, 1000);
  }

  function barraEsame(destra) {
    const t = h("span", { class: "timer" });
    avviaTimer(t);
    const fatte = esame.domande.filter(id => M.completa(PER_ID[id], esame.risposte[id])).length;
    return h("div", { class: "barra-esame" }, h("strong", {}, "Esame"), h("span", { class: "tenue" }, "risposte " + fatte + "/" + esame.domande.length),
      h("span", { class: "spazio" }), destra, h("span", { class: "tenue" }, "Tempo"), t);
  }

  function domandaEsame(main) {
    const q = PER_ID[esame.domande[esame.i]];
    const area = h("div", {});
    const ctx = {
      risposta: esame.risposte[q.id], mostra: false, seme: esame.seme + esame.i,
      cambia: (r, muto) => { esame.risposte[q.id] = r; ctx.risposta = r; salvaEsame(); if (!muto) disegna(); },
      ridisegna: () => disegna(),
    };
    function disegna() { area.innerHTML = ""; area.appendChild(renderDomanda(q, ctx)); }
    disegna();
    const vai = i => { esame.i = i; tesseraScelta = null; salvaEsame(); mostra("esame"); };
    const segnata = !!esame.segnate[q.id];
    main.appendChild(barraEsame(h("button", { class: "btn piccolo", onclick: () => { esame.riepilogo = true; salvaEsame(); mostra("esame"); } }, "Riepilogo")));
    main.appendChild(h("div", { class: "carta" },
      h("div", { class: "testa-domanda" }, h("span", { class: "num" }, "Domanda " + (esame.i + 1) + " di " + esame.domande.length),
        h("span", {}, NOMI_TIPO[q.tipo]), h("span", { class: "spazio" }),
        h("button", { class: "btn piccolo", onclick: () => { esame.segnate[q.id] = !segnata; salvaEsame(); mostra("esame"); } }, segnata ? "★ Segnata per revisione" : "☆ Segna per revisione")),
      area,
      h("div", { class: "piede" },
        h("button", { class: "btn", disabled: esame.i === 0, onclick: () => vai(esame.i - 1) }, "← Precedente"),
        esame.i + 1 < esame.domande.length
          ? h("button", { class: "btn pieno", onclick: () => vai(esame.i + 1) }, "Successiva →")
          : h("button", { class: "btn pieno", onclick: () => { esame.riepilogo = true; salvaEsame(); mostra("esame"); } }, "Vai al riepilogo"))));
  }

  function riepilogoEsame(main) {
    const senza = esame.domande.filter(id => !M.completa(PER_ID[id], esame.risposte[id])).length;
    const griglia = h("div", { class: "griglia" });
    esame.domande.forEach((id, i) => {
      let cls = "cella";
      if (M.completa(PER_ID[id], esame.risposte[id])) cls += " risposta";
      if (esame.segnate[id]) cls += " segnata";
      griglia.appendChild(h("button", { class: cls, onclick: () => { esame.i = i; esame.riepilogo = false; salvaEsame(); mostra("esame"); } }, String(i + 1)));
    });
    main.appendChild(barraEsame(null));
    main.appendChild(h("div", { class: "carta" }, h("h1", {}, "Riepilogo"),
      h("div", { class: "legenda" }, h("span", {}, "Azzurro = risposta data"), h("span", {}, "Bianco = senza risposta"), h("span", {}, "Bordo arancione = segnata per revisione")),
      griglia,
      h("div", { class: "piede" },
        h("button", { class: "btn", onclick: () => { esame.riepilogo = false; salvaEsame(); mostra("esame"); } }, "Torna alle domande"),
        h("span", { class: "spazio" }),
        h("button", { class: "btn pieno", onclick: () => conferma(
          senza ? "Ci sono " + senza + " domande senza risposta: contano come sbagliate. Consegni lo stesso?" : "Consegni l'esame?",
          () => consegna(false), "Consegna") }, "Consegna l'esame"))));
  }

  function consegna(scaduto, silenzioso) {
    clearInterval(timer);
    if (!esame || esame.consegnato) return;
    chiudiFinestra();
    const esiti = esame.domande.map(id => M.valuta(PER_ID[id], esame.risposte[id]).ok);
    const p = M.punteggio(esiti);
    const aree = {};
    esame.domande.forEach((id, i) => {
      const a = PER_ID[id].area;
      aree[a] = aree[a] || [0, 0]; aree[a][0] += esiti[i] ? 1 : 0; aree[a][1] += 1;
      if (M.completa(PER_ID[id], esame.risposte[id])) registra(PER_ID[id], esiti[i]);
    });
    const secondi = Math.round((Math.min(Date.now(), esame.fine) - esame.inizio) / 1000);
    stato.esami.push({ data: Date.now(), percentuale: p.percentuale, giuste: p.giuste, totale: p.totale, secondi, aree });
    salva();
    Object.assign(esame, { consegnato: true, riepilogo: false, esiti, risultato: p, secondi, scaduto, rivedi: null });
    salvaEsame();
    if (scaduto) avviso("Tempo scaduto: l'esame è stato consegnato.");
    if (vista === "esame" && !silenzioso) mostra("esame");
  }

  function risultatoEsame(main) {
    if (esame.rivedi !== null && esame.rivedi !== undefined) return rivediEsame(main);
    const p = M.punteggio(esame.esiti || []); // ricalcolato: gli esami salvati prima avevano il punteggio su 1000
    const griglia = h("div", { class: "griglia" });
    esame.domande.forEach((id, i) => griglia.appendChild(h("button", { class: "cella " + (esame.esiti[i] ? "giusto" : "sbagliato"),
      onclick: () => { esame.rivedi = i; salvaEsame(); mostra("esame"); } }, String(i + 1))));
    const aree = {};
    esame.domande.forEach((id, i) => { const a = PER_ID[id].area; aree[a] = aree[a] || [0, 0]; aree[a][0] += esame.esiti[i] ? 1 : 0; aree[a][1] += 1; });
    main.appendChild(h("div", { class: "carta" }, h("h1", {}, "Risultato"),
      h("div", { class: "punteggio " + (p.superato ? "ok" : "ko") }, p.percentuale + "%"),
      h("p", {}, (p.superato ? "Obiettivo raggiunto" : "Obiettivo non raggiunto (serve " + M.SOGLIA + "%)") + " · " + p.giuste + " giuste su " + p.totale +
        " · tempo " + Math.floor(esame.secondi / 60) + " min" + (esame.scaduto ? " (scaduto)" : "")),
      h("h2", {}, "Per area"), barreEsame(Object.entries(aree).map(([a, [g, t]]) => [D.aree[a] || a, g, t])),
      h("h2", { style: "margin-top:16px" }, "Revisione"), h("p", { class: "tenue" }, "Clicca una domanda per vedere la soluzione e il collegamento agli appunti."),
      griglia,
      h("div", { class: "piede" }, h("button", { class: "btn pieno", onclick: () => { esame = null; salvaEsame(); mostra("esame"); } }, "Chiudi e torna all'esame"),
        h("button", { class: "btn", onclick: () => {
          const sb = esame.domande.filter((id, i) => !esame.esiti[i]);
          esame = null; salvaEsame(); avvia({ ids: sb }, "Errori dell'esame");
        } }, "Esercitati sulle sbagliate"))));
  }

  function rivediEsame(main) {
    const i = esame.rivedi, q = PER_ID[esame.domande[i]];
    const vai = j => { esame.rivedi = j; salvaEsame(); mostra("esame"); };
    main.appendChild(h("div", { class: "carta" }, testaDomanda(q, i, esame.domande.length),
      renderDomanda(q, { risposta: esame.risposte[q.id], mostra: true, seme: esame.seme + i, cambia: () => {}, ridisegna: () => {} }),
      soluzione(q, esame.risposte[q.id]),
      h("div", { class: "piede" },
        h("button", { class: "btn", disabled: i === 0, onclick: () => vai(i - 1) }, "← Precedente"),
        h("button", { class: "btn", disabled: i + 1 >= esame.domande.length, onclick: () => vai(i + 1) }, "Successiva →"),
        h("span", { class: "spazio" }),
        h("button", { class: "btn pieno", onclick: () => vai(null) }, "Torna al risultato"))));
  }

  function tabellaEsami(lista) {
    return h("table", { class: "semplice" }, h("thead", {}, h("tr", {}, h("th", {}, "Data"), h("th", {}, "Risultato"), h("th", {}, "Giuste"), h("th", {}, "Tempo"))),
      h("tbody", {}, lista.map(e => h("tr", {}, h("td", {}, new Date(e.data).toLocaleString("it-IT")),
        h("td", {}, h("strong", { style: "color:" + (percentuale(e) >= M.SOGLIA ? "var(--giusto)" : "var(--sbagliato)") }, percentuale(e) + "%")),
        h("td", {}, e.giuste + "/" + e.totale), h("td", {}, Math.round((e.secondi || 0) / 60) + " min")))));
  }

  // --- sbagliate ---------------------------------------------------------------------------------------
  function vistaSbagliate(main) {
    const ids = Object.keys(stato.sbagliate).filter(id => PER_ID[id]);
    const carta = h("div", { class: "carta" }, h("h1", {}, "Domande sbagliate"),
      h("p", { class: "tenue" }, "Ogni domanda sbagliata finisce qui. Esce quando la azzecchi 2 volte di fila."));
    if (!ids.length) { carta.appendChild(h("p", {}, "Nessuna domanda da ripassare.")); main.appendChild(carta); return; }
    carta.appendChild(h("div", { class: "piede" }, h("button", { class: "btn pieno", onclick: () => avvia({ ids }, "Ripasso errori") }, "Ripassa tutte (" + ids.length + ")")));
    const perPart = {};
    ids.forEach(id => { const p = PER_ID[id].part; (perPart[p] = perPart[p] || []).push(id); });
    const tab = h("table", { class: "semplice" }, h("tbody", {}, Object.keys(perPart).sort().map(p => h("tr", {},
      h("td", {}, nomePart(p)), h("td", {}, perPart[p].length + " da ripassare"),
      h("td", {}, h("button", { class: "btn piccolo", onclick: () => avvia({ ids: perPart[p] }, "Ripasso " + nomePart(p)) }, "Ripassa"))))));
    carta.appendChild(tab);
    main.appendChild(carta);
  }

  // --- statistiche --------------------------------------------------------------------------------------
  function barre(righe) { // [etichetta, giuste, viste, totale]
    return h("div", { class: "barre" }, righe.map(([et, g, v, t]) => h("div", { class: "barra-stat" }, h("span", {}, et),
      h("div", { class: "traccia", title: "viste " + v + "/" + t + ", giuste " + g },
        h("div", { class: "riempi viste", style: "width:" + pct(v, t) + "%" }), h("div", { class: "riempi", style: "width:" + pct(g, t) + "%" })),
      h("span", { class: "tenue" }, (v ? pct(g, v) + "% giuste" : "—") + " · " + pct(v, t) + "% viste"))));
  }
  function barreEsame(righe) { // [etichetta, giuste, totale]
    return h("div", { class: "barre" }, righe.map(([et, g, t]) => h("div", { class: "barra-stat" }, h("span", {}, et),
      h("div", { class: "traccia" }, h("div", { class: "riempi", style: "width:" + pct(g, t) + "%" })),
      h("span", { class: "tenue" }, g + "/" + t + " giuste (" + pct(g, t) + "%)"))));
  }
  // Esami salvati prima della percentuale: avevano il punteggio su 1000.
  function percentuale(e) { return typeof e.percentuale === "number" ? e.percentuale : Math.round((e.punteggio || 0) / 10); }
  function vistaStatistiche(main) {
    const st = M.statistiche(stato, D.domande);
    main.appendChild(h("div", { class: "carta" }, h("h1", {}, "Statistiche"),
      h("p", {}, "Viste " + st.totale.viste + " su " + st.totale.totale + " · giuste all'ultimo tentativo " + st.totale.giuste +
        " (" + pct(st.totale.giuste, st.totale.viste) + "% delle viste)"),
      h("p", { class: "tenue" }, "Barra chiara = domande viste; barra blu = giuste all'ultimo tentativo."),
      h("h2", {}, "Per area d'esame"), barre(Object.entries(st.aree).map(([a, x]) => [D.aree[a] || a, x.giuste, x.viste, x.totale])),
      h("h2", { style: "margin-top:16px" }, "Per Part"), barre(PARTI.filter(p => st.parti[p]).map(p => [nomePart(p), st.parti[p].giuste, st.parti[p].viste, st.parti[p].totale]))));
    if (stato.esami.length) main.appendChild(h("div", { class: "carta" }, h("h2", {}, "Esami"), tabellaEsami(stato.esami.slice().reverse())));
    const seg = h("div", { class: "carta" }, h("h2", {}, "Segnalazioni (" + stato.segnalazioni.length + ")"));
    if (stato.segnalazioni.length) {
      seg.appendChild(h("table", { class: "semplice" }, h("tbody", {}, stato.segnalazioni.map((x, i) => h("tr", {},
        h("td", {}, new Date(x.data).toLocaleDateString("it-IT")), h("td", {}, h("div", {}, x.nota), h("div", { class: "tenue" }, (x.testo || "") + " [" + x.id + "]")),
        h("td", {}, h("button", { class: "btn piccolo rosso", onclick: () => { stato.segnalazioni.splice(i, 1); salva(); mostra("statistiche"); } }, "Elimina")))))));
      seg.appendChild(h("div", { class: "piede" }, h("button", { class: "btn", onclick: () => {
        const testo = stato.segnalazioni.map(x => "[" + x.id + "] " + (x.testo || "") + "\n→ " + x.nota).join("\n\n");
        navigator.clipboard.writeText(testo).then(() => avviso("Segnalazioni copiate."), () => avviso("Copia non riuscita: usa Esporta."));
      } }, "Copia tutte")));
    } else seg.appendChild(h("p", { class: "tenue" }, "Nessuna segnalazione. Usa ⚑ Segnala su una domanda dubbia."));
    main.appendChild(seg);
    main.appendChild(h("div", { class: "carta" }, h("h2", {}, "Progressi"),
      h("p", { class: "tenue" }, "I progressi stanno solo in questo browser. Usa Esporta per salvarli in un file e Importa per caricarli su un altro dispositivo (vengono uniti)."),
      h("button", { class: "btn rosso", onclick: () => conferma("Cancellare tutti i progressi di questo browser? Esporta prima se vuoi tenerli.", () => {
        stato = M.statoVuoto(); salva(); mostra("statistiche"); avviso("Progressi cancellati.");
      }, "Cancella") }, "Cancella tutti i progressi")));
  }

  // --- studia --------------------------------------------------------------------------------------------
  let studiaApri = null;
  function vistaStudia(main) {
    const parti = Object.keys(D.appunti).sort();
    let { part, n } = studiaApri || { part: parti[0], n: null };
    const indice = h("nav", { class: "indice" });
    for (const p of parti) {
      indice.appendChild(h("div", { class: "part", onclick: () => { studiaApri = { part: p, n: null }; mostra("studia"); } }, nomePart(p)));
      if (p !== part) continue;
      for (const sz of D.appunti[p].sezioni) {
        if (!sz.n) continue;
        const letta = stato.letti[p + "-" + sz.n];
        indice.appendChild(h("div", { class: "sez" + (sz.n === n ? " on" : "") + (letta ? " letta" : "") + (sz.segno === "○" ? " fuori" : ""),
          onclick: () => { studiaApri = { part: p, n: sz.n }; mostra("studia"); window.scrollTo(0, 0); } },
        h("span", { class: "segno" }, sz.segno || ""), h("span", {}, sz.n + ". " + sz.titolo)));
      }
    }
    const a = D.appunti[part];
    const testo = h("div", { class: "carta appunti" });
    if (!n) {
      testo.appendChild(h("h1", {}, a.titolo));
      testo.innerHTML += window.md(a.intro);
      const nd = D.domande.filter(q => q.part === part).length;
      testo.appendChild(h("p", { class: "tenue" }, "★ = da sapere bene · ◐ = da sapere a grandi linee · ○ = fuori programma. " + nd + " domande su questa Part."));
      const altre = a.sezioni.filter(x => !x.n);
      if (altre.length) testo.appendChild(h("p", {}, altre.map(x => h("button", { class: "btn piccolo", style: "margin:0 6px 6px 0", onclick: () => {
        $("#cassetto-titolo").textContent = x.titolo; $("#cassetto-corpo").innerHTML = window.md(x.md); $("#cassetto").hidden = false;
      } }, x.titolo))));
      testo.appendChild(h("div", { class: "piede" }, h("button", { class: "btn pieno", onclick: () => { studiaApri = { part, n: a.sezioni.find(x => x.n).n }; mostra("studia"); } }, "Inizia dalla prima sezione"),
        h("button", { class: "btn", onclick: () => avvia({ n: 20, parti: [part] }, "Esercitazione " + nomePart(part)) }, "20 domande su questa Part")));
    } else {
      const sz = sezione(part, n);
      const numerate = a.sezioni.filter(x => x.n);
      const k = numerate.indexOf(sz);
      const domande = D.domande.filter(q => rif(q) === part && q.sezione === n).length;
      const chiave = part + "-" + n;
      testo.appendChild(h("h1", {}, (sz.segno ? sz.segno + " " : "") + n + ". " + sz.titolo));
      if (sz.segno === "○") testo.appendChild(h("p", { class: "tenue" }, "Sezione fuori programma: utile come contesto, non serve per l'esame."));
      testo.innerHTML += window.md(sz.md);
      testo.appendChild(h("div", { class: "piede" },
        h("button", { class: "btn", disabled: k <= 0, onclick: () => { studiaApri = { part, n: numerate[k - 1].n }; mostra("studia"); window.scrollTo(0, 0); } }, "← Precedente"),
        h("button", { class: "btn" + (stato.letti[chiave] ? "" : " pieno"), onclick: () => {
          if (stato.letti[chiave]) delete stato.letti[chiave]; else stato.letti[chiave] = Date.now();
          salva(); mostra("studia");
        } }, stato.letti[chiave] ? "✓ Letta" : "Segna come letta"),
        domande ? h("button", { class: "btn pieno", onclick: () => avvia({ sezione: { part, n } }, "Sezione " + part + " §" + n) }, "Fai le domande di questa sezione (" + domande + ")") : h("span", { class: "tenue" }, "Nessuna domanda su questa sezione"),
        h("span", { class: "spazio" }),
        h("button", { class: "btn", disabled: k >= numerate.length - 1, onclick: () => { studiaApri = { part, n: numerate[k + 1].n }; mostra("studia"); window.scrollTo(0, 0); } }, "Successiva →")));
    }
    main.appendChild(h("div", { class: "studia" }, indice, testo));
  }

  // --- navigazione ----------------------------------------------------------------------------------------
  const VISTE = { home: vistaHome, studia: vistaStudia, esercitazione: vistaEsercitazione, esame: vistaEsame, sbagliate: vistaSbagliate, statistiche: vistaStatistiche };
  function mostra(nome) {
    clearInterval(timer);
    vista = nome;
    document.querySelectorAll("#menu button").forEach(b => b.classList.toggle("attivo", b.dataset.vista === nome));
    const main = $("#vista");
    const y = window.scrollY, stessa = mostra.ultima === nome;
    main.innerHTML = "";
    VISTE[nome](main);
    if (!stessa || nome !== "esercitazione") window.scrollTo(0, nome === "esercitazione" ? y : 0);
    mostra.ultima = nome;
  }

  document.querySelectorAll("#menu button").forEach(b => b.addEventListener("click", () => mostra(b.dataset.vista)));
  $(".marchio").addEventListener("click", () => mostra("home"));
  $("#esporta").addEventListener("click", esporta);
  $("#importa").addEventListener("click", () => $("#file-import").click());
  $("#file-import").addEventListener("change", e => { if (e.target.files[0]) importa(e.target.files[0]); e.target.value = ""; });
  $("#cassetto-chiudi").addEventListener("click", chiudiCassetto);
  $("#finestra").addEventListener("click", e => { if (e.target.id === "finestra") chiudiFinestra(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") { chiudiCassetto(); chiudiFinestra(); } });
  window.addEventListener("storage", e => { if (e.key === CHIAVE) { stato = caricaStato(); aggiornaContatore(); } });

  aggiornaContatore();
  mostra(esame && !esame.consegnato ? "esame" : "home");
})();
