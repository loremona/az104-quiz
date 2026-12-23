// Logica pura dell'app quiz: niente DOM. Tutto in window.Motore.
(function () {
  "use strict";
  const PESI_ESAME = { ID: 11, ST: 8, CO: 11, NE: 9, MO: 6 }; // 45 sparse + 1 case study da 5 = 50
  const NUOVI = new Set(["c", "k", "d"]);
  const SOGLIA = 80; // percentuale per superare l'esame

  function rng(seme) { // mulberry32
    let a = (seme >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function mescola(arr, r) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const insiemeUguale = (a, b) => a.length === b.length && a.every(x => b.includes(x));

  // --- valutazione -------------------------------------------------------------------------------
  function giusteClic(q) { return q.opzioni.filter(o => o.ok).map(o => o.t); }
  function haCampi(q) { return q.tipo === "c" || (q.tipo === "d" && q.campi); }

  /** r: s/yn indice; m indici; o passi; c/d-campi testi per campo; k testi per coppia; d-clic id dei nodi. */
  function valuta(q, r) {
    let dettagli;
    if (q.tipo === "s" || q.tipo === "yn") {
      const ok = r !== null && r !== undefined && !!(q.opzioni[r] || {}).ok;
      return { ok, dettagli: [ok] };
    }
    if (q.tipo === "m") {
      const giuste = q.opzioni.map((o, i) => (o.ok ? i : -1)).filter(i => i >= 0);
      const ok = Array.isArray(r) && insiemeUguale(r, giuste);
      return { ok, dettagli: [ok] };
    }
    if (q.tipo === "o") dettagli = q.passi.map((p, i) => Array.isArray(r) && r[i] === p);
    else if (haCampi(q)) dettagli = q.campi.map((c, i) => Array.isArray(r) && r[i] === c.giusta);
    else if (q.tipo === "k") dettagli = q.coppie.map((c, i) => Array.isArray(r) && r[i] === c.giusta);
    else if (q.tipo === "d") {
      const ok = Array.isArray(r) && insiemeUguale(r, giusteClic(q));
      return { ok, dettagli: [ok] };
    } else return { ok: false, dettagli: [false] };
    return { ok: dettagli.every(Boolean), dettagli };
  }

  /** La risposta è completa (tutti i campi riempiti)? */
  function completa(q, r) {
    if (q.tipo === "s" || q.tipo === "yn") return r !== null && r !== undefined;
    if (!Array.isArray(r)) return false;
    if (q.tipo === "m") return r.length === q.opzioni.filter(o => o.ok).length;
    if (q.tipo === "d" && !q.campi) return r.length === giusteClic(q).length;
    const n = q.tipo === "o" ? q.passi.length : q.tipo === "k" ? q.coppie.length : q.campi.length;
    return r.length === n && r.every(x => x !== "" && x !== null && x !== undefined);
  }

  function risposteCollega(q) {
    return Array.from(new Set(q.coppie.map(c => c.giusta).concat(q.extra || [])));
  }

  function numerica(q) {
    return q.opzioni.every(o => /^[\d.,\s%]+$/.test(o.t.trim()));
  }
  /** Ordine in cui mostrare le opzioni s/m (indici dell'originale). */
  function ordineOpzioni(q, seme) {
    const idx = q.opzioni.map((_, i) => i);
    if ((q.tipo !== "s" && q.tipo !== "m") || numerica(q)) return idx;
    return mescola(idx, rng(seme));
  }

  // --- scelta delle domande ----------------------------------------------------------------------
  /** Unità indivisibili: gruppi yn (stesso gruppo) e case study (stesso caso), nell'ordine della banca. */
  function unita(domande) {
    const out = [], idx = {};
    for (const q of domande) {
      const chiave = q.caso ? "caso:" + q.part + ":" + q.caso : q.gruppo ? "gr:" + q.gruppo : null;
      if (chiave && chiave in idx) out[idx[chiave]].push(q);
      else {
        if (chiave) idx[chiave] = out.length;
        out.push([q]);
      }
    }
    return out;
  }

  function filtra(domande, o) {
    o = o || {};
    let qs = domande;
    if (o.ids) { // unità intere: un'affermazione Yes/No porta con sé il suo gruppo (lo Scenario sta nella prima)
      const s = new Set(o.ids);
      return unita(qs).filter(u => u.some(q => s.has(q.id))).flat();
    }
    if (o.sezione) return qs.filter(q => (q.rif || q.part) === o.sezione.part && q.sezione === o.sezione.n);
    if (o.parti && o.parti.length) qs = qs.filter(q => o.parti.includes(q.part));
    else qs = qs.filter(q => !q.caso);
    if (o.formato === "nuovi") qs = qs.filter(q => NUOVI.has(q.tipo));
    if (o.formato === "classici") qs = qs.filter(q => !NUOVI.has(q.tipo));
    return qs;
  }

  /** o: {n (0 = tutte), parti, formato, sezione, ids, seme} */
  function scegli(domande, o) {
    o = o || {};
    const r = rng(o.seme || Date.now());
    const blocchi = mescola(unita(filtra(domande, o)), r);
    const out = [];
    for (const b of blocchi) {
      if (o.n && out.length >= o.n) break;
      if (o.n && out.length + b.length > o.n && out.length > 0 && b.length > 1) continue;
      out.push(...b);
    }
    return out;
  }

  // Regole dell'esame: max 30 a risposta singola, almeno 15 sparse con materiale da leggere, almeno una serie
  // Yes/No, max 3 domande corte (testo sotto i 100 caratteri senza niente da leggere). Pesi per area fissi.
  const ESAME = { singole: 30, lettura: 15, corte: 3 };
  const corta = q => !q.lettura && (q.testo || "").length < 100;
  const singole = u => u.filter(q => q.tipo === "s").length;
  const daLeggere = u => u.filter(q => q.lettura).length;

  function tentativoEsame(blocchi, caso, r) {
    const tot = Object.values(PESI_ESAME).reduce((a, b) => a + b, 0);
    const maxS = ESAME.singole - singole(caso);
    const presi = new Set(), out = [];
    let s = 0, corte = 0, lett = 0;
    const per = {};
    for (const a in PESI_ESAME) per[a] = 0;
    const entra = (b, rigido) => {
      const a = b[0].area;
      if (presi.has(b) || per[a] + b.length > PESI_ESAME[a]) return false;
      if (rigido && (s + singole(b) > maxS || (corta(b[0]) && corte >= ESAME.corte))) return false;
      presi.add(b); out.push(b); per[a] += b.length; s += singole(b); lett += daLeggere(b); corte += corta(b[0]) ? 1 : 0;
      return true;
    };
    const yn = mescola(blocchi.filter(b => b[0].tipo === "yn"), r);
    for (const b of yn) if (entra(b, true)) break;
    for (const a of mescola(Object.keys(PESI_ESAME), r)) {
      const qui = mescola(blocchi.filter(b => b[0].area === a), r);
      const quota = Math.ceil(PESI_ESAME[a] * ESAME.lettura / tot) + 1;
      for (const b of qui) if (per[a] < quota && daLeggere(b) && entra(b, true)) continue;
      const capS = Math.ceil(PESI_ESAME[a] * maxS / tot);
      let sQui = out.filter(u => u[0].area === a).reduce((n, u) => n + singole(u), 0);
      for (const b of qui) {
        if (per[a] === PESI_ESAME[a]) break;
        if (singole(b) && sQui + singole(b) > capS) continue;
        if (entra(b, true)) sQui += singole(b);
      }
      for (const b of qui) { if (per[a] === PESI_ESAME[a]) break; entra(b, true); }
      for (const b of qui) { if (per[a] === PESI_ESAME[a]) break; entra(b, false); }
    }
    const casoS = singole(caso), errori = Math.max(0, s + casoS - ESAME.singole) + Math.max(0, corte - ESAME.corte)
      + Math.max(0, ESAME.lettura - lett) + (out.some(b => b[0].tipo === "yn") || !yn.length ? 0 : 1);
    return { out, errori };
  }

  function scegliEsame(domande, seme) {
    const r = rng(seme || Date.now());
    const blocchi = unita(domande.filter(q => !q.caso && PESI_ESAME[q.area]));
    const casi = unita(domande.filter(q => q.caso));
    let meglio = null;
    for (let i = 0; i < 60; i++) {
      const caso = casi.length ? casi[Math.floor(r() * casi.length)] : [];
      const t = tentativoEsame(blocchi, caso, r);
      if (!meglio || t.errori < meglio.errori) meglio = Object.assign(t, { caso });
      if (!meglio.errori) break;
    }
    const sparse = [];
    for (const b of mescola(meglio.out, r)) sparse.push(...b);
    return sparse.concat(meglio.caso);
  }

  function punteggio(esiti) {
    const giuste = esiti.filter(Boolean).length, totale = esiti.length;
    const p = totale ? Math.round(100 * giuste / totale) : 0;
    return { percentuale: p, superato: p >= SOGLIA, giuste, totale };
  }

  // --- progressi ---------------------------------------------------------------------------------
  function statoVuoto() { return { v: 1, domande: {}, sbagliate: {}, segnalazioni: [], esami: [], letti: {} }; }

  function registra(stato, id, ok, ora) {
    const s = JSON.parse(JSON.stringify(stato));
    const d = s.domande[id] || { n: 0, giuste: 0, ultima: 0, esito: false };
    d.n += 1; d.giuste += ok ? 1 : 0; d.ultima = ora; d.esito = ok;
    s.domande[id] = d;
    if (!ok) s.sbagliate[id] = 0;
    else if (id in s.sbagliate) {
      s.sbagliate[id] += 1;
      if (s.sbagliate[id] >= 2) delete s.sbagliate[id];
    }
    return s;
  }

  function statistiche(stato, domande) {
    const vuoto = () => ({ totale: 0, viste: 0, giuste: 0 });
    const out = { parti: {}, aree: {}, totale: vuoto() };
    for (const q of domande) {
      const d = stato.domande[q.id];
      for (const g of [out.parti[q.part] = out.parti[q.part] || vuoto(), out.aree[q.area] = out.aree[q.area] || vuoto(), out.totale]) {
        g.totale += 1;
        if (d) { g.viste += 1; g.giuste += d.esito ? 1 : 0; }
      }
    }
    return out;
  }

  function valida(x) {
    const oggetto = v => !!v && typeof v === "object" && !Array.isArray(v);
    const lista = v => Array.isArray(v) && v.every(oggetto);
    return oggetto(x) && x.v === 1 && oggetto(x.domande) && oggetto(x.sbagliate) && lista(x.segnalazioni) && lista(x.esami)
      && (x.letti === undefined || oggetto(x.letti)) && Object.values(x.domande).every(oggetto);
  }

  function unisci(a, b) {
    const u = statoVuoto();
    const ids = new Set(Object.keys(a.domande).concat(Object.keys(b.domande)));
    for (const id of ids) {
      const da = a.domande[id], db = b.domande[id];
      const vince = !db || (da && da.ultima >= db.ultima) ? a : b;
      u.domande[id] = vince.domande[id];
      if (id in vince.sbagliate) u.sbagliate[id] = vince.sbagliate[id];
    }
    for (const s of [a, b]) for (const id in s.sbagliate) if (!ids.has(id)) u.sbagliate[id] = s.sbagliate[id];
    const unici = (lista, chiave) => {
      const visti = new Set();
      return lista.filter(x => { const k = chiave(x); if (visti.has(k)) return false; visti.add(k); return true; });
    };
    u.segnalazioni = unici(a.segnalazioni.concat(b.segnalazioni), x => x.id + "|" + x.data + "|" + x.nota);
    u.esami = unici(a.esami.concat(b.esami), x => String(x.data)).sort((x, y) => x.data - y.data);
    for (const s of [a.letti || {}, b.letti || {}]) for (const k in s) u.letti[k] = Math.max(u.letti[k] || 0, s[k]);
    return u;
  }

  window.Motore = { rng, mescola, valuta, completa, risposteCollega, ordineOpzioni, unita, filtra, scegli, scegliEsame,
    punteggio, statoVuoto, registra, statistiche, valida, unisci, PESI_ESAME, SOGLIA, ESAME, corta };
})();
