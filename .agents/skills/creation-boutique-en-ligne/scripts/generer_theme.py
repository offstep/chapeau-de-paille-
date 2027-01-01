#!/usr/bin/env python3
"""Propose un thème éloigné de ceux déjà enregistrés (bibliothèque standard seulement)."""
import argparse, colorsys, json, os, pathlib, random, sys, tempfile

# Les valeurs de accueil, carte et navigation correspondent à des variantes de modules.
AXES = {
    "accueil": ["plein-ecran", "magazine", "piece-unique", "mosaique", "video"],
    "carte": ["photo-etiquette", "bord-fin", "ticket", "polaroid", "liste"],
    "navigation": ["barre-flottante", "onglets-colles", "bouton-rond", "en-tete-categories"],
    "formes": ["0px", "8px", "22px", "999px 999px 8px 8px", "0px 18px"],
    "titres": ["Archivo", "Fraunces", "Bebas Neue", "Nunito", "Space Mono", "DM Serif Display", "Syne"],
    "matiere": ["aplats", "verre", "grain papier", "ombres nettes", "contours"],
    "mouvement": ["carrousel 3D", "parallaxe légère", "cascade", "presque aucun"],
}
TEINTES = {"mode": (0, 360), "beaute": (300, 400), "alimentaire": (10, 130), "tech": (190, 280), "maison": (20, 170), "bijoux": (250, 420)}


def hexa(h, l, s):
    return "#%02x%02x%02x" % tuple(round(v * 255) for v in colorsys.hls_to_rgb((h % 360) / 360, l, s))


def lum(c):
    v = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    v = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in v]
    return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]


def contraste(a, b):
    x, y = sorted((lum(a), lum(b)), reverse=True)
    return (x + .05) / (y + .05)


def ecart(a, b):
    d = abs(a - b) % 360
    return min(d, 360 - d)


def proposer(secteur, rng):
    h = rng.uniform(*TEINTES[secteur]) % 360
    sombre = rng.random() < .3
    fond = hexa(h + rng.choice([0, 30, 180]), .08 if sombre else .96, .2)
    texte = hexa(h, .95 if sombre else .09, .15)
    accent = hexa(h, .68 if sombre else .36, .62)
    sur = max(("#ffffff", "#111111"), key=lambda c: contraste(c, accent))
    return {"teinte": round(h), "couleurs": {"fond": fond, "texte": texte, "accent": accent, "sur_accent": sur},
            **{k: rng.choice(v) for k, v in AXES.items()}}


def lisible(t):
    c = t["couleurs"]
    return contraste(c["texte"], c["fond"]) >= 7 and contraste(c["sur_accent"], c["accent"]) >= 4.5 and contraste(c["accent"], c["fond"]) >= 3


def assez_different(t, anciens, seuil):
    """Les champs absents d'une ancienne entrée ne comptent ni pour ni contre."""
    for i, a in enumerate(reversed(anciens)):  # du plus récent au plus ancien
        connus = [k for k in AXES if k in a]
        differents = sum(t[k] != a[k] for k in connus)
        if differents < min(len(connus), 5 if i < 4 else 3):
            return False
        if i < 4 and a.get("accueil") == t["accueil"]:
            return False
        if i < 8 and isinstance(a.get("teinte"), (int, float)) and ecart(t["teinte"], a["teinte"]) < seuil:
            return False
    return True


def lire_registre(chemin):
    if not chemin.exists() or not chemin.read_text(encoding="utf-8").strip():
        return []
    try:
        reg = json.loads(chemin.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        sys.exit(f"Registre illisible, laissé intact : {e}")
    if not isinstance(reg, list) or not all(isinstance(t, dict) for t in reg):
        sys.exit("Registre invalide (liste d'objets attendue), laissé intact.")
    return reg


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--nom", required=True)
    p.add_argument("--secteur", default="mode", choices=TEINTES)
    p.add_argument("--registre", default="themes.json")
    p.add_argument("--graine", type=int)
    p.add_argument("--remplacer", action="store_true", help="refaire le thème d'une boutique déjà enregistrée")
    a = p.parse_args(argv)
    f = pathlib.Path(a.registre)
    reg = lire_registre(f)
    existant = next((t for t in reg if t.get("nom") == a.nom), None)
    if existant and not a.remplacer:
        print(json.dumps(existant, ensure_ascii=False, indent=2))
        print("Thème déjà enregistré (--remplacer pour le refaire).", file=sys.stderr)
        return
    anciens = [t for t in reg if t.get("nom") != a.nom]
    rng = random.Random(a.graine)
    for seuil in (50, 35, 25, 10, 0):
        for _ in range(3000):
            t = proposer(a.secteur, rng)
            if lisible(t) and assez_different(t, anciens, seuil):
                t = {"nom": a.nom, "secteur": a.secteur, **t}
                fd, tmp = tempfile.mkstemp(dir=f.parent, suffix=".tmp")
                with os.fdopen(fd, "w", encoding="utf-8") as out:
                    json.dump(anciens + [t], out, ensure_ascii=False, indent=2)
                os.replace(tmp, f)
                print(json.dumps(t, ensure_ascii=False, indent=2))
                return
    sys.exit("Aucun thème assez différent : composer à la main (references/identite.md).")


if __name__ == "__main__":
    main()