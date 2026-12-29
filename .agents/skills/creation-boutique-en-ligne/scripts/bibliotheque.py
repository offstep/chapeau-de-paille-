"""Chargement et validation des fiches de modules."""
import json, pathlib

RACINE = pathlib.Path(__file__).resolve().parents[1]
COUCHES = ("sections", "features", "shared", "integrations", "themes")
LISTES = ("stacks", "variants", "requires", "requires_capabilities", "provides", "conflicts", "integration", "tests")
TEXTES = ("id", "layer", "name", "description", "maturity", "compatibility")


def charger(racine=RACINE):
    modules, erreurs = {}, []
    for f in sorted((racine / "modules").glob("*/*.json")):
        try:
            m = json.loads(f.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            erreurs.append(f"{f.name} : JSON invalide ({e})")
            continue
        manque = [k for k in TEXTES if not isinstance(m.get(k), str) or not m[k].strip()]
        manque += [k for k in LISTES if not isinstance(m.get(k), list)]
        manque += [] if isinstance(m.get("props"), dict) else ["props"]
        if manque:
            erreurs.append(f"{f.name} : champs absents ou mal typés : {manque}")
            continue
        if m["id"] != f.stem or m["layer"] != f.parent.name or m["layer"] not in COUCHES:
            erreurs.append(f"{f.name} : id ou couche incohérents avec le chemin")
        if m["id"] in modules:
            erreurs.append(f"identifiant en double : {m['id']}")
        if not (m["variants"] and m["integration"] and m["tests"]):
            erreurs.append(f"{m['id']} : variantes, intégration et tests obligatoires")
        if m["maturity"] not in ("implemented", "spec"):
            erreurs.append(f"{m['id']} : maturity inconnue")
        if m["maturity"] == "implemented" and not (m.get("code") and (racine / m["code"]).is_file()):
            erreurs.append(f"{m['id']} : déclaré implémenté mais code introuvable")
        modules[m["id"]] = m
    for m in modules.values():
        for d in m["requires"] + m["conflicts"]:
            if d not in modules:
                erreurs.append(f"{m['id']} : référence inconnue {d}")

    def cycle(i, pile=()):
        if i in pile:
            erreurs.append("dépendance circulaire : " + " > ".join(pile + (i,)))
        elif i in modules:
            for d in modules[i]["requires"]:
                cycle(d, pile + (i,))
    for i in modules:
        cycle(i)
    return modules, sorted(set(erreurs))


if __name__ == "__main__":
    mods, err = charger()
    print("\n".join(err) or f"{len(mods)} modules valides ({sum(m['maturity'] == 'implemented' for m in mods.values())} avec code).")
    raise SystemExit(1 if err else 0)