"""Genera js/dati.js dall'archivio di studio AZ-104 (banca domande + appunti).

Uso: python3 costruisci.py [cartella AZ-104]   (default ~/studio/AZ-104)
"""
import json, re, sys
from pathlib import Path

QUI = Path(__file__).parent
STUDIO = Path(sys.argv[1]).expanduser() if len(sys.argv) > 1 else Path.home() / "studio" / "AZ-104"
RE_SEZ = re.compile(r"^## (?:(\d+)\.\s*)?(.+?)\s*([★◐○])?\s*$")
NOMI_PART = {"01": "Fondamenti", "02": "Identity", "03": "Governance", "04": "Backup e resilienza", "05": "Storage",
             "06": "Networking", "07": "VM e scale set", "08": "App Service e container", "10": "Monitoring",
             "11": "IaC (ARM, Bicep, CLI)", "S1": "Simulazione 1", "S2": "Simulazione 2", "CS": "Case study"}


def segni(part):
    """Segni ★/◐/○ delle sezioni numerate, presi dagli appunti con i segni."""
    out = {}
    for f in (STUDIO / "appunti").glob(f"{part}-*.md"):
        for riga in f.read_text().splitlines():
            m = RE_SEZ.match(riga)
            if m and m.group(1):
                out[int(m.group(1))] = m.group(3) or ""
    return out


def dividi(testo):
    """Divide un file di appunti in introduzione e sezioni '## '."""
    titolo, intro, sezioni, cur = "", [], [], None
    for riga in testo.splitlines():
        if riga.startswith("# ") and not titolo:
            titolo = riga[2:].strip()
            continue
        m = RE_SEZ.match(riga) if riga.startswith("## ") else None
        if m:
            cur = dict(n=int(m.group(1)) if m.group(1) else None, titolo=m.group(2).strip(), righe=[])
            sezioni.append(cur)
        elif cur is None:
            intro.append(riga)
        else:
            cur["righe"].append(riga)
    for s in sezioni:
        s["md"] = "\n".join(s.pop("righe")).strip().removesuffix("---").strip()
    return titolo, "\n".join(intro).strip().strip("-").strip(), sezioni


def appunti():
    out = {}
    for f in sorted((STUDIO / "appunti" / "base").glob("[0-9][0-9]-*.md")):
        part = f.name[:2]
        titolo, intro, sezioni = dividi(f.read_text())
        sg = segni(part)
        for s in sezioni:
            s["segno"] = sg.get(s["n"], "") if s["n"] else ""
        out[part] = dict(titolo=titolo, intro=intro, sezioni=sezioni)
    return out


def costruisci():
    banca = json.loads((STUDIO / "strumenti" / "banca" / "banca.json").read_text())
    dati = dict(versione=banca["versione"], aree=banca["aree"], casi=banca["casi"], parti=NOMI_PART,
                domande=banca["domande"], appunti=appunti())
    dest = QUI / "js" / "dati.js"
    dest.write_text("// Generato da costruisci.py: non modificare a mano.\nwindow.DATI = "
                    + json.dumps(dati, ensure_ascii=False, separators=(",", ":")) + ";\n")
    n_sez = sum(len(p["sezioni"]) for p in dati["appunti"].values())
    print(f"scritto {dest}: {len(dati['domande'])} domande, {len(dati['appunti'])} Part di appunti, {n_sez} sezioni")


if __name__ == "__main__":
    costruisci()
