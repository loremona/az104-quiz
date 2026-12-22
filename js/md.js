// Markdown minimo per gli appunti: titoli, paragrafi, liste annidate, tabelle, codice, citazioni, inline.
(function () {
  "use strict";
  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function inline(s) {
    const codici = [];
    s = esc(s).replace(/`([^`]+)`/g, (_, c) => { codici.push(c); return "\u0000" + (codici.length - 1) + "\u0000"; });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, testo, url) =>
      /^https?:\/\//.test(url) ? `<a href="${url}" target="_blank" rel="noopener">${testo}</a>` : testo);
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => "<code>" + codici[i] + "</code>");
  }

  const RE_LI = /^(\s*)([-*]|\d+\.)\s+(.*)$/;

  function lista(righe, i) {
    // righe[i] è un elemento di lista; costruisce la lista con quel rientro e restituisce [html, indice successivo]
    const base = righe[i].match(RE_LI)[1].length;
    const tag = /\d/.test(righe[i].match(RE_LI)[2]) ? "ol" : "ul";
    let html = "<" + tag + ">";
    while (i < righe.length) {
      const m = righe[i].match(RE_LI);
      if (!m || m[1].length < base) break;
      if (m[1].length > base) { const [h, j] = lista(righe, i); html = html.replace(/<\/li>$/, h + "</li>"); i = j; continue; }
      let testo = m[3];
      i++;
      while (i < righe.length && righe[i].trim() && !RE_LI.test(righe[i]) && /^\s+/.test(righe[i])) testo += " " + righe[i].trim(), i++;
      html += "<li>" + inline(testo) + "</li>";
    }
    return [html + "</" + tag + ">", i];
  }

  const celle = r => r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());

  function md(testo) {
    const righe = (testo || "").replace(/\r/g, "").split("\n");
    let out = "", i = 0;
    while (i < righe.length) {
      const r = righe[i];
      if (!r.trim()) { i++; continue; }
      if (/^```/.test(r)) {
        const corpo = [];
        i++;
        while (i < righe.length && !/^```/.test(righe[i])) corpo.push(righe[i++]);
        i++;
        out += "<pre><code>" + esc(corpo.join("\n")) + "</code></pre>";
        continue;
      }
      const h = r.match(/^(#{1,6})\s+(.*)$/);
      if (h) { out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; i++; continue; }
      if (/^\s*(---|\*\*\*)\s*$/.test(r)) { out += "<hr>"; i++; continue; }
      if (/^>/.test(r)) {
        const corpo = [];
        while (i < righe.length && /^>/.test(righe[i])) corpo.push(righe[i++].replace(/^>\s?/, ""));
        out += "<blockquote>" + md(corpo.join("\n")) + "</blockquote>";
        continue;
      }
      if (/^\s*\|/.test(r) && i + 1 < righe.length && /^\s*\|?\s*:?-{2,}/.test(righe[i + 1])) {
        const testa = celle(r);
        i += 2;
        let t = "<table><thead><tr>" + testa.map(c => "<th>" + inline(c) + "</th>").join("") + "</tr></thead><tbody>";
        while (i < righe.length && /^\s*\|/.test(righe[i])) {
          t += "<tr>" + celle(righe[i++]).map(c => "<td>" + inline(c) + "</td>").join("") + "</tr>";
        }
        out += '<div class="tabella">' + t + "</tbody></table></div>";
        continue;
      }
      if (RE_LI.test(r)) { const [h2, j] = lista(righe, i); out += h2; i = j; continue; }
      const par = [];
      while (i < righe.length && righe[i].trim() && !/^(#{1,6}\s|```|>|\s*\||\s*([-*]|\d+\.)\s)/.test(righe[i])) par.push(righe[i++].trim());
      if (!par.length) par.push(righe[i++].trim());
      out += "<p>" + inline(par.join(" ")) + "</p>";
    }
    return out;
  }

  window.md = md;
  window.mdInline = inline;
  window.esc = esc;
})();
